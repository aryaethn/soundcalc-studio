// One circuit's worst-case proof size, which arrives later than the rest
// (second worker). Shows "…" until it does, the previous value dimmed while
// an edit recomputes, and "–" if soundcalc couldn't compute it.

import { useWorstCase } from '@/engine/queries'
import { useStudio } from '@/state/studio'

export function WorstCaseSize({ circuitName }: { circuitName: string }) {
  const presetId = useStudio((s) => s.presetId)
  const worstCase = useWorstCase(presetId)
  const circuit = worstCase.data?.find((c) => c.name === circuitName)

  if (worstCase.isError && !worstCase.isFetching) return <span>–</span>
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
      aria-busy={worstCase.isPlaceholderData}
      className={`font-mono tabular-nums ${worstCase.isPlaceholderData ? 'opacity-50 transition-opacity delay-150' : ''}`}
    >
      {circuit.worstProofSizeKib === null ? 'TODO' : `${circuit.worstProofSizeKib} KiB`}
    </span>
  )
}
