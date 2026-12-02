// React hooks over the engine. Components call these instead of talking to
// the worker directly. TanStack Query caches each result by its key, and
// several components asking for the same key share one request.

import { useSyncExternalStore } from 'react'
import { useQuery } from '@tanstack/react-query'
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

export function useZkvmResult(presetId: string) {
  return useQuery({
    // The key lists every input the result depends on. Parameter edits will
    // join it in Phase D.
    queryKey: ['zkvm', presetId],
    queryFn: () => engine.request({ type: 'compute', presetId }),
  })
}
