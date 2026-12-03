// Replacing the working scenario (opening a saved scenario, a shared copy
// or a zkVM from the overview, restoring a backup) would discard the
// draft's unsaved changes. Ask first, but only when there's something to
// lose: a draft equal to its saved scenario can be replaced freely. The
// dialog's code loads only when it's needed.

import { type ReactNode, useState } from 'react'
import { LazyReplaceDialog } from './LazyReplaceDialog'
import { unsavedChanges } from '@/scenarios/open'
import type { Overrides } from './scenario'
import { useStudio } from './studio'

type Incoming = {
  presetId: string
  overrides: Overrides
  selectedCircuit: string | null
  /** Set when opening a saved scenario: the draft is then linked to it. */
  openScenarioId?: string | null
}

/**
 * Returns `replace(scenario, then)` and a `dialog` element to render.
 * `then` runs after the scenario is loaded (e.g. navigate to the workbench).
 */
export function useReplaceWorking(source: string): {
  replace: (scenario: Incoming, then?: () => void) => void
  dialog: ReactNode
} {
  const [pending, setPending] = useState<{
    scenario: Incoming
    then?: () => void
    editCount: number
    scenarioName: string | null
  } | null>(null)

  function load(scenario: Incoming, then?: () => void) {
    useStudio.getState().loadScenario(scenario)
    then?.()
  }

  function replace(scenario: Incoming, then?: () => void) {
    const { count, scenarioName } = unsavedChanges()
    if (count === 0) load(scenario, then)
    else setPending({ scenario, then, editCount: count, scenarioName })
  }

  const dialog = pending && (
    <LazyReplaceDialog
      source={source}
      editCount={pending.editCount}
      scenarioName={pending.scenarioName}
      onCancel={() => setPending(null)}
      onReplace={() => {
        load(pending.scenario, pending.then)
        setPending(null)
      }}
    />
  )

  return { replace, dialog }
}
