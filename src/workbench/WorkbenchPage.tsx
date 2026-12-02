// The workbench: a toolbar above three panes (circuits | parameters | results).
// On large screens each pane scrolls on its own; below lg they stack.

import { useEffect } from 'react'
import { useDisplayedResult } from '@/engine/queries'
import { useStudio } from '@/state/studio'
import { CircuitList } from './CircuitList'
import { ResultsPane } from './ResultsPane'
import { ParameterForm } from './ParameterForm'
import { PresetPicker } from './PresetPicker'

const pane = 'border-border p-4 lg:min-h-0 lg:overflow-auto'

// The left column widens for the detailed circuit view. Still a fixed grid:
// just two fixed settings, written out whole so Tailwind can find them.
const gridColumns = {
  compact: 'lg:grid-cols-[18rem_1fr_30rem]',
  detailed: 'lg:grid-cols-[26rem_1fr_30rem]',
}

export function WorkbenchPage() {
  const view = useStudio((s) => s.circuitListView)
  useSelectWeakestOnOpen()
  return (
    <div className="flex flex-col lg:h-full">
      <div className="flex items-center gap-4 border-b border-border px-4 py-2">
        <PresetPicker />
      </div>
      <div className={`lg:grid lg:min-h-0 lg:flex-1 ${gridColumns[view]}`}>
        <section aria-label="Circuits" className={`${pane} border-b lg:border-r lg:border-b-0`}>
          <CircuitList />
        </section>
        <section aria-label="Parameters" className={`${pane} border-b lg:border-b-0`}>
          <ParameterForm />
        </section>
        <section aria-label="Results" className={`${pane} lg:border-l`}>
          <ResultsPane />
        </section>
      </div>
    </div>
  )
}

/**
 * When a zkVM opens (nothing selected yet), select its weakest circuit once
 * the first result arrives. An effect, not a derived value: the choice must
 * stay put afterwards, even if a later edit makes another circuit weakest.
 */
function useSelectWeakestOnOpen() {
  const presetId = useStudio((s) => s.presetId)
  const selected = useStudio((s) => s.selectedCircuit)
  const selectCircuit = useStudio((s) => s.selectCircuit)
  const shown = useDisplayedResult(presetId)
  const weakest = 'data' in shown ? shown.data.verdict.weakestCircuit : null

  useEffect(() => {
    if (selected === null && weakest !== null) selectCircuit(weakest)
  }, [selected, weakest, selectCircuit])
}
