// Running a sweep as a TanStack query whose data grows as results stream in.
//
// streamedQuery turns an async iterable into a query: data starts empty and
// each chunk is folded in by the reducer, so the chart redraws as batches
// arrive. The query key holds every input, so a finished sweep is cached:
// coming back to the page (or reloading it) shows it without recomputing.

// Marked experimental by TanStack (its API may still change); our version
// is pinned in the lockfile, and the browser tests cover it.
import { experimental_streamedQuery as streamedQuery, useQuery, useQueryClient } from '@tanstack/react-query'
import { sizeEngine } from '@/engine/client'
import type { SweepChunk, SweepPointResult, SweepValues } from '@/engine/protocol'
import { usePresetToml } from '@/engine/queries'
import { buildScenarioToml, type Overrides } from '@/state/scenario'
import type { SweepSettings } from './model'

/**
 * The worker reports progress through a callback; an async generator turns
 * that into something `for await` can read. Chunks that arrive while the
 * consumer is busy wait in a queue.
 */
async function* sweepStream(
  request: { toml: string; circuit: string; points: SweepValues[]; worstCase: boolean },
  signal: AbortSignal,
): AsyncGenerator<SweepChunk> {
  const queue: SweepChunk[] = []
  let wake: (() => void) | null = null
  let finished = false
  let failure: unknown = null

  // The background worker (it also computes worst-case sizes).
  sizeEngine
    .request(
      { type: 'sweep', ...request },
      {
        signal,
        onProgress: (chunk) => {
          queue.push(chunk)
          wake?.()
        },
      },
    )
    .catch((error: unknown) => {
      failure = error
    })
    .finally(() => {
      finished = true
      wake?.()
    })

  while (true) {
    if (queue.length > 0) {
      yield queue.shift()!
      continue
    }
    if (finished) break
    // Sleep until the next chunk or the end.
    await new Promise<void>((resolve) => (wake = resolve))
    wake = null
  }
  if (failure) throw failure
}

export type SweepRun = { presetId: string; overrides: Overrides; settings: SweepSettings; points: SweepValues[] }

export function sweepKey(run: SweepRun) {
  return ['sweep', run.presetId, run.overrides, run.settings] as const
}

export function useSweep(run: SweepRun | null) {
  const presetToml = usePresetToml(run?.presetId ?? '', { enabled: run !== null })
  const toml = run && presetToml.data !== undefined ? buildScenarioToml(presetToml.data, run.overrides) : null

  return useQuery({
    queryKey: run ? sweepKey(run) : ['sweep', 'none'],
    queryFn: streamedQuery({
      streamFn: ({ signal }) =>
        sweepStream(
          { toml: toml!, circuit: run!.settings.circuit, points: run!.points, worstCase: run!.settings.worstCase },
          signal,
        ),
      // Results arrive in order, batch after batch.
      reducer: (results: SweepPointResult[], chunk: SweepChunk) => results.concat(chunk.results),
      initialValue: [],
    }),
    enabled: run !== null && toml !== null,
  })
}

/** Stop a running sweep but keep what it has computed so far. */
export function useCancelSweep() {
  const queryClient = useQueryClient()
  return (run: SweepRun) => queryClient.cancelQueries({ queryKey: sweepKey(run) }, { revert: false })
}
