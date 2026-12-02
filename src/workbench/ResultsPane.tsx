// Right pane: the selected circuit's totals, size and per-round table.

import { SegmentedSwitch } from '@/components/SegmentedSwitch'
import { useDisplayedResult } from '@/engine/queries'
import { useStudio } from '@/state/studio'
import { RoundTable } from './RoundTable'
import { WorstCaseSize } from './WorstCaseSize'
import { staleClass } from './stale'

export function ResultsPane() {
  const presetId = useStudio((s) => s.presetId)
  const selectedCircuit = useStudio((s) => s.selectedCircuit)
  const view = useStudio((s) => s.roundTableView)
  const setView = useStudio((s) => s.setRoundTableView)
  // Same query key as the circuit list, so this reads the same cached result.
  const shown = useDisplayedResult(presetId)

  const data = 'data' in shown ? shown.data : undefined
  const circuit = data?.circuits.find((c) => c.name === selectedCircuit)
  if (!circuit) return <p className="text-sm text-muted-foreground">Select a circuit.</p>

  const totals = Object.entries(circuit.securityLevels).map(([regime, rounds]) => `${regime} ${rounds.total}`)
  const expected = circuit.expectedProofSizeKib === null ? 'TODO' : `${circuit.expectedProofSizeKib} KiB`

  return (
    <>
      {/* Outside the dimmed block, so the warning itself stays readable. */}
      {shown.state === 'rejected' && (
        <p className="mb-3 text-xs font-medium text-status-misses">Out of date: showing the last accepted result.</p>
      )}
      <div aria-busy={shown.state === 'updating'} className={staleClass(shown.state)}>
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h2 className="truncate font-medium">{circuit.name}</h2>
            <p className="text-sm text-muted-foreground">
              <span className="whitespace-nowrap">{totals.join(' · ')} bits</span> ·{' '}
              <span className="whitespace-nowrap">{expected} expected</span> ·{' '}
              <span className="whitespace-nowrap">
                <WorstCaseSize circuitName={circuit.name} /> worst case
              </span>
            </p>
          </div>
          <SegmentedSwitch
            label="Round table view"
            value={view}
            onChange={setView}
            options={[
              { value: 'numbers', label: 'Numbers' },
              { value: 'strip', label: 'Dot strip' },
            ]}
          />
        </div>
        {view === 'strip' && (
          <p className="mt-2 flex items-center gap-3 text-xs text-muted-foreground" aria-hidden>
            <span className="flex items-center gap-1">
              <span className="inline-block size-2.5 rounded-full border-[1.5px] border-foreground" /> UDR
            </span>
            <span className="flex items-center gap-1">
              <span className="inline-block size-1.5 rounded-full bg-foreground" /> JBR
            </span>
            <span className="flex items-center gap-1">
              <span className="inline-block h-3 w-px bg-muted-foreground" /> target
            </span>
          </p>
        )}
        <RoundTable circuit={circuit} view={view} />
      </div>
    </>
  )
}
