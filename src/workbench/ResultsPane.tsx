// Right pane: the selected circuit's totals, size and per-round table.

import { lazy, Suspense } from 'react'
import { SegmentedSwitch } from '@/components/SegmentedSwitch'
import { useExplained } from '@/learn/explained'
import { useEngineStatus } from '@/engine/queries'
import { ExportTableButton } from '@/export/ExportTableButton'
import { slug } from '@/lib/slug'
import { useScenario, useScenarioResult } from '@/state/scenario-context'
import { useStudio } from '@/state/studio'
import { RoundTable } from './RoundTable'
import { roundTables } from './round-table-export'

const WhyPanel = lazy(() => import('@/learn/WhyPanel').then((m) => ({ default: m.WhyPanel })))
import { WorstCaseSize } from './WorstCaseSize'
import { staleClass } from './stale'

export function ResultsPane() {
  const { selectedCircuit } = useScenario()
  const view = useStudio((s) => s.roundTableView)
  const setView = useStudio((s) => s.setRoundTableView)
  // Same query key as the circuit list, so this reads the same cached result.
  const shown = useScenarioResult()
  const status = useEngineStatus()
  const explained = useExplained()
  const explain = useExplained((s) => s.explain)
  const commit = status.stage === 'ready' ? status.source.commit : null

  const data = 'data' in shown ? shown.data : undefined
  const circuit = data?.circuits.find((c) => c.name === selectedCircuit)
  if (!circuit) return <p className="text-sm text-muted-foreground">Select a circuit.</p>

  // Only for this circuit, and only a round it has (an edit can remove one).
  const explainedRound =
    explained.circuit === circuit.name &&
    explained.round !== null &&
    explained.round in Object.values(circuit.securityLevels)[0]
      ? explained.round
      : null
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
          <div className="flex shrink-0 items-center gap-1">
            <ExportTableButton
              label="Export the per-round table"
              fileName={slug(`${data!.name} ${circuit.name} rounds`)}
              scopes={
                data!.circuits.length > 1
                  ? [
                      { value: 'circuit', label: `${circuit.name} only` },
                      { value: 'all', label: `All ${data!.circuits.length} circuits` },
                    ]
                  : undefined
              }
              tables={(scope) => roundTables(data!, circuit.name, scope, commit)}
            />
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
        <p className="mt-2 text-xs text-muted-foreground">Select a round to see why it has these bits.</p>
        {explainedRound && (
          <Suspense fallback={null}>
            <WhyPanel circuit={circuit} round={explainedRound} onClose={() => explain(circuit.name, null)} />
          </Suspense>
        )}
        <div data-tour="round-table">
          <RoundTable
            circuit={circuit}
            view={view}
            explained={explainedRound}
            onExplain={(round) => explain(circuit.name, round)}
          />
        </div>
      </div>
    </>
  )
}
