// One circuit's worst-case proof size, which arrives later than the rest
// (second worker). Shows "…" until it does, a stale value dimmed while an
// edit recomputes or after a rejected edit, and "–" if there's nothing to
// show.

import { useScenarioWorstCase } from '@/state/scenario-context'

export function WorstCaseSize({ circuitName }: { circuitName: string }) {
  const { data, stale, failed } = useScenarioWorstCase()
  const circuit = data?.find((c) => c.name === circuitName)

  if (failed) return <span>–</span>
  if (!circuit) {
    return (
      <span aria-busy="true">
        <span aria-hidden>…</span>
        <span className="sr-only">computing</span>
      </span>
    )
  }
  return (
    <span
      aria-busy={stale}
      className={`font-mono tabular-nums ${stale ? 'opacity-50 transition-opacity delay-150' : ''}`}
    >
      {circuit.worstProofSizeKib === null ? 'TODO' : `${circuit.worstProofSizeKib} KiB`}
    </span>
  )
}
