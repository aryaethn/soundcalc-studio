// The three panes (circuits | parameters | results) for whatever scenario
// the surrounding provider supplies: the workbench's working scenario or a
// shared, read-only one. On large screens each pane scrolls on its own;
// below lg they stack.

import { useEffect } from 'react'
import { useScenario, useScenarioResult } from '@/state/scenario-context'
import { useStudio } from '@/state/studio'
import { CircuitList } from './CircuitList'
import { ParameterForm } from './ParameterForm'
import { ResultsPane } from './ResultsPane'

const pane = 'border-border p-4 lg:min-h-0 lg:overflow-auto'

// The left column widens for the detailed circuit view. Still a fixed grid:
// just two fixed settings, written out whole so Tailwind can find them.
const gridColumns = {
  compact: 'lg:grid-cols-[18rem_1fr_30rem]',
  detailed: 'lg:grid-cols-[26rem_1fr_30rem]',
}

export function ScenarioPanes() {
  const view = useStudio((s) => s.circuitListView)
  useSelectWeakestOnOpen()
  return (
    <div className={`lg:grid lg:min-h-0 lg:flex-1 ${gridColumns[view]}`}>
      <section aria-label="Circuits" data-tour="circuits" className={`${pane} border-b lg:border-r lg:border-b-0`}>
        <CircuitList />
      </section>
      <section aria-label="Parameters" data-tour="parameters" className={`${pane} border-b lg:border-b-0`}>
        <ParameterForm />
      </section>
      <section aria-label="Results" className={`${pane} lg:border-l`}>
        <ResultsPane />
      </section>
    </div>
  )
}

/**
 * When nothing is selected yet (a zkVM just opened, or a link without a
 * circuit hint), select the weakest circuit once the first result arrives.
 * An effect, not a derived value: the choice must stay put afterwards, even
 * if a later edit makes another circuit weakest.
 */
function useSelectWeakestOnOpen() {
  const { selectedCircuit, selectCircuit } = useScenario()
  const shown = useScenarioResult()
  const weakest = 'data' in shown ? shown.data.verdict.weakestCircuit : null

  useEffect(() => {
    if (selectedCircuit === null && weakest !== null) selectCircuit(weakest)
  }, [selectedCircuit, weakest, selectCircuit])
}
