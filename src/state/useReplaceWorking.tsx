// Replacing the working scenario (opening a shared copy, restoring a
// backup) would discard the user's current edits. Ask first, but only when
// there are edits to lose. The dialog's code loads only when it's needed.

import { type ReactNode, useState } from 'react'
import { LazyReplaceDialog } from './LazyReplaceDialog'
import type { Overrides } from './scenario'
import { useStudio } from './studio'

type Incoming = { presetId: string; overrides: Overrides; selectedCircuit: string | null }

function countEdits(overrides: Overrides) {
  return Object.values(overrides).reduce((n, fields) => n + Object.keys(fields).length, 0)
}

/**
 * Returns `replace(scenario, then)` and a `dialog` element to render.
 * `then` runs after the scenario is loaded (e.g. navigate to the workbench).
 */
export function useReplaceWorking(source: string): {
  replace: (scenario: Incoming, then?: () => void) => void
  dialog: ReactNode
} {
  const [pending, setPending] = useState<{ scenario: Incoming; then?: () => void; editCount: number } | null>(null)

  function load(scenario: Incoming, then?: () => void) {
    useStudio.getState().loadScenario(scenario)
    then?.()
  }

  function replace(scenario: Incoming, then?: () => void) {
    const editCount = countEdits(useStudio.getState().overrides)
    if (editCount === 0) load(scenario, then)
    else setPending({ scenario, then, editCount })
  }

  const dialog = pending && (
    <LazyReplaceDialog
      source={source}
      editCount={pending.editCount}
      onCancel={() => setPending(null)}
      onReplace={() => {
        load(pending.scenario, pending.then)
        setPending(null)
      }}
    />
  )

  return { replace, dialog }
}
