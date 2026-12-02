// React hooks over the engine. Components call these instead of talking to
// the worker directly. TanStack Query caches each result by its key, and
// several components asking for the same key share one request.

import { useSyncExternalStore } from 'react'
import { type QueryClient, useQuery, useQueryClient } from '@tanstack/react-query'
import { buildScenarioToml } from '@/state/scenario'
import { useStudio } from '@/state/studio'
import { engine, sizeEngine } from './client'
import type { WorstCaseCircuit, ZkvmResult } from './protocol'

/** The live engine's boot status, re-rendering whenever it changes. */
export function useEngineStatus() {
  return useSyncExternalStore(engine.subscribe, engine.getStatus)
}

/** The worst-case size engine's status ('idle' until first used). */
export function useSizeEngineStatus() {
  return useSyncExternalStore(sizeEngine.subscribe, sizeEngine.getStatus)
}

export function usePresets() {
  return useQuery({
    queryKey: ['presets'],
    queryFn: () => engine.request({ type: 'listPresets' }),
  })
}

/** The preset's original TOML text (cached forever: presets never change). */
export function usePresetToml(presetId: string) {
  return useQuery({
    queryKey: ['presetToml', presetId],
    queryFn: () => engine.request({ type: 'presetToml', presetId }),
  })
}

/**
 * soundcalc's results for the current scenario: the preset plus the user's
 * overrides, sent as edited TOML through soundcalc's public loader.
 */
export function useZkvmResult(presetId: string) {
  const overrides = useStudio((s) => s.overrides)
  const presetToml = usePresetToml(presetId)

  return useQuery({
    // Every input the result depends on. TanStack Query compares keys by
    // content, so an equal overrides object hits the cache.
    queryKey: ['zkvm', presetId, overrides],
    queryFn: () => engine.request({ type: 'computeToml', toml: buildScenarioToml(presetToml.data!, overrides) }),
    // A dependent query: wait until the preset's TOML has arrived.
    enabled: presetToml.data !== undefined,
    // While an edit recomputes, keep showing the previous result for the
    // same preset instead of flashing "Computing…". Never carry results
    // over to a different preset.
    placeholderData: (previous, previousQuery) => (previousQuery?.queryKey[1] === presetId ? previous : undefined),
  })
}

export type DisplayedResult =
  | { state: 'current'; data: ZkvmResult }
  /** An edit is being computed; data is the previous result. */
  | { state: 'updating'; data: ZkvmResult }
  /** soundcalc rejected the latest edit; data is the last accepted result. */
  | { state: 'rejected'; data: ZkvmResult; error: Error }
  | { state: 'pending' }
  | { state: 'failed'; error: Error }

/**
 * What the results panes should show. On top of useZkvmResult, it keeps
 * the last accepted result on screen when soundcalc rejects an edit, so
 * the user still sees numbers (marked out of date) next to the error.
 */
export function useDisplayedResult(presetId: string): DisplayedResult {
  const query = useZkvmResult(presetId)
  const queryClient = useQueryClient()

  if (query.isSuccess && !query.isPlaceholderData) return { state: 'current', data: query.data }
  const fallback = query.data ?? lastAccepted<ZkvmResult>(queryClient, ['zkvm', presetId])
  if (query.isError) {
    return fallback
      ? { state: 'rejected', data: fallback, error: query.error }
      : { state: 'failed', error: query.error }
  }
  return fallback ? { state: 'updating', data: fallback } : { state: 'pending' }
}

/**
 * The most recent successful result among cached queries whose key starts
 * with `keyPrefix` (e.g. ['zkvm', presetId]: any overrides).
 */
function lastAccepted<T>(queryClient: QueryClient, keyPrefix: unknown[]): T | undefined {
  const successes = queryClient
    .getQueryCache()
    .findAll({ queryKey: keyPrefix, predicate: (query) => query.state.status === 'success' })
    .sort((a, b) => b.state.dataUpdatedAt - a.state.dataUpdatedAt)
  return successes[0]?.state.data as T | undefined
}

/**
 * Worst-case proof size of every circuit, from the second worker. Slow
 * (up to ~440 ms for ZisK), so it runs beside the live results, never in
 * front of them. TanStack Query passes an AbortSignal and aborts it when
 * the key changes (a new edit) while the job runs; the worker then stops
 * between two circuits instead of finishing outdated work.
 */
export function useWorstCase(presetId: string) {
  const overrides = useStudio((s) => s.overrides)
  const presetToml = usePresetToml(presetId)
  return useQuery({
    queryKey: ['worstCase', presetId, overrides],
    queryFn: ({ signal }) =>
      sizeEngine.request({ type: 'worstCase', toml: buildScenarioToml(presetToml.data!, overrides) }, { signal }),
    enabled: presetToml.data !== undefined,
    placeholderData: (previous, previousQuery) => (previousQuery?.queryKey[1] === presetId ? previous : undefined),
  })
}

/**
 * Worst-case sizes to show, consistent with useDisplayedResult: when an
 * edit is rejected, fall back to the last accepted worst case too, so the
 * page never mixes numbers from two different scenarios.
 */
export function useDisplayedWorstCase(presetId: string): {
  data: WorstCaseCircuit[] | undefined
  stale: boolean
  failed: boolean
} {
  const query = useWorstCase(presetId)
  const queryClient = useQueryClient()
  if (query.isSuccess && !query.isPlaceholderData) return { data: query.data, stale: false, failed: false }
  const fallback = query.data ?? lastAccepted<WorstCaseCircuit[]>(queryClient, ['worstCase', presetId])
  return { data: fallback, stale: fallback !== undefined, failed: query.isError && fallback === undefined }
}
