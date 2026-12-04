// React hooks over the engine. Components call these instead of talking to
// the worker directly. TanStack Query caches each result by its key, and
// several components asking for the same key share one request.

import { useSyncExternalStore } from 'react'
import { type QueryClient, queryOptions, useQuery, useQueryClient } from '@tanstack/react-query'
import { importedText, isImportId } from '@/imports/store'
import type { Overrides } from '@/state/scenario'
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

// Query definitions (key + function), shared by the single-scenario hooks
// below and by pages that load several at once with useQueries. The same
// key means the same cache entry, wherever it's asked from.

/**
 * A base's TOML text: a preset's from the engine, an import's from this
 * browser (src/imports/store.ts). `presetId` is either kind of id.
 */
export const presetTomlQuery = (presetId: string) =>
  queryOptions({
    queryKey: ['presetToml', presetId],
    queryFn: () => (isImportId(presetId) ? importedText(presetId) : engine.request({ type: 'presetToml', presetId })),
  })

/**
 * The scenario's TOML, from a builder loaded on first use: the Overview
 * (the first page) never builds one, so the TOML writer stays out of the
 * first download.
 */
const scenarioToml = async (base: string, overrides: Overrides) =>
  (await import('@/state/scenario')).buildScenarioToml(base, overrides)

/** Needs the preset's TOML text; pass `enabled: false` until it's there. */
export const zkvmQuery = (presetId: string, overrides: Overrides, presetToml: string | undefined) =>
  queryOptions({
    queryKey: ['zkvm', presetId, overrides],
    queryFn: async () => engine.request({ type: 'computeToml', toml: await scenarioToml(presetToml!, overrides) }),
    enabled: presetToml !== undefined,
  })

export const worstCaseQuery = (presetId: string, overrides: Overrides, presetToml: string | undefined) =>
  queryOptions({
    queryKey: ['worstCase', presetId, overrides],
    queryFn: async ({ signal }) =>
      sizeEngine.request({ type: 'worstCase', toml: await scenarioToml(presetToml!, overrides) }, { signal }),
    enabled: presetToml !== undefined,
  })

/** The preset's original TOML text (cached forever: presets never change). */
export function usePresetToml(presetId: string, { enabled = true }: { enabled?: boolean } = {}) {
  return useQuery({ ...presetTomlQuery(presetId), enabled })
}

/**
 * soundcalc's results for a scenario: the preset plus overrides, sent as
 * edited TOML through soundcalc's public loader. The scenario is passed in
 * (not read from the store), so the same hook serves the working scenario
 * and a shared one.
 */
export function useZkvmResult(presetId: string, overrides: Overrides) {
  const presetToml = usePresetToml(presetId)

  return useQuery({
    // The key holds every input the result depends on. TanStack Query
    // compares keys by content, so an equal overrides object hits the
    // cache. A dependent query: it waits until the preset's TOML arrives.
    ...zkvmQuery(presetId, overrides, presetToml.data),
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

type DisplayOptions = {
  /**
   * When soundcalc rejects the scenario, show the most recent accepted
   * result for the same preset instead. Right for the user's own edits;
   * wrong for a shared scenario, where it would show someone else's numbers.
   */
  keepLastAccepted: boolean
}

/**
 * What the results panes should show. On top of useZkvmResult, it can keep
 * the last accepted result on screen when soundcalc rejects an edit, so
 * the user still sees numbers (marked out of date) next to the error.
 */
export function useDisplayedResult(
  presetId: string,
  overrides: Overrides,
  { keepLastAccepted }: DisplayOptions,
): DisplayedResult {
  const query = useZkvmResult(presetId, overrides)
  const queryClient = useQueryClient()

  if (query.isSuccess && !query.isPlaceholderData) return { state: 'current', data: query.data }
  const fallback =
    query.data ?? (keepLastAccepted ? lastAccepted<ZkvmResult>(queryClient, ['zkvm', presetId]) : undefined)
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
export function useWorstCase(presetId: string, overrides: Overrides) {
  const presetToml = usePresetToml(presetId)
  return useQuery({
    ...worstCaseQuery(presetId, overrides, presetToml.data),
    placeholderData: (previous, previousQuery) => (previousQuery?.queryKey[1] === presetId ? previous : undefined),
  })
}

/**
 * Worst-case sizes to show, consistent with useDisplayedResult: when an
 * edit is rejected, fall back to the last accepted worst case too, so the
 * page never mixes numbers from two different scenarios.
 */
export function useDisplayedWorstCase(
  presetId: string,
  overrides: Overrides,
  { keepLastAccepted }: DisplayOptions,
): {
  data: WorstCaseCircuit[] | undefined
  stale: boolean
  failed: boolean
} {
  const query = useWorstCase(presetId, overrides)
  const queryClient = useQueryClient()
  if (query.isSuccess && !query.isPlaceholderData) return { data: query.data, stale: false, failed: false }
  const fallback =
    query.data ??
    (keepLastAccepted ? lastAccepted<WorstCaseCircuit[]>(queryClient, ['worstCase', presetId]) : undefined)
  return { data: fallback, stale: fallback !== undefined, failed: query.isError && fallback === undefined }
}
