// The workbench: a toolbar above three panes (circuits | parameters | results).
// On large screens each pane scrolls on its own; below lg they stack.

import { useStudio } from '@/state/studio'
import { CircuitList } from './CircuitList'
import { CircuitSummary } from './CircuitSummary'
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
          <p className="text-sm text-muted-foreground">The parameter form arrives in Phase D.</p>
        </section>
        <section aria-label="Results" className={`${pane} lg:border-l`}>
          <CircuitSummary />
        </section>
      </div>
    </div>
  )
}
