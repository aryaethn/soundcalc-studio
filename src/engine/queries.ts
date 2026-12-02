// React hooks over the engine. Components call these instead of talking to
// the worker directly. TanStack Query caches each result by its key, and
// several components asking for the same key share one request.

import { useSyncExternalStore } from 'react'
import { useQuery } from '@tanstack/react-query'
import { buildScenarioToml } from '@/state/scenario'
import { useStudio } from '@/state/studio'
import { engine } from './client'

/** The engine's boot status, re-rendering whenever it changes. */
export function useEngineStatus() {
  return useSyncExternalStore(engine.subscribe, engine.getStatus)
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
    placeholderData: (previous, previousQuery) =>
      previousQuery?.queryKey[1] === presetId ? previous : undefined,
  })
}
