// Replacing the working scenario (opening a shared copy, restoring a
// backup) would discard the user's current edits. Ask first, but only when
// there are edits to lose.

import { type ReactNode, useState } from 'react'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import type { Overrides } from './scenario'
import { useStudio } from './studio'

type Incoming = { presetId: string; overrides: Overrides; selectedCircuit: string | null }

/**
 * Returns `replace(scenario, then)` and a `dialog` element to render.
 * `then` runs after the scenario is loaded (e.g. navigate to the workbench).
 */
export function useReplaceWorking(source: string): {
  replace: (scenario: Incoming, then?: () => void) => void
  dialog: ReactNode
} {
  const [pending, setPending] = useState<{ scenario: Incoming; then?: () => void } | null>(null)

  function load(scenario: Incoming, then?: () => void) {
    useStudio.getState().loadScenario(scenario)
    then?.()
  }

  function replace(scenario: Incoming, then?: () => void) {
    const working = useStudio.getState()
    const editCount = Object.values(working.overrides).reduce((n, fields) => n + Object.keys(fields).length, 0)
    if (editCount === 0) load(scenario, then)
    else setPending({ scenario, then })
  }

  const editCount = Object.values(useStudio.getState().overrides).reduce(
    (n, fields) => n + Object.keys(fields).length,
    0,
  )

  const dialog = (
    // An alert dialog is modal: focus moves into it and stays there until
    // the user chooses, and Escape cancels. Base UI handles all of that.
    <AlertDialog open={pending !== null} onOpenChange={(open) => !open && setPending(null)}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Replace your current edits?</AlertDialogTitle>
          <AlertDialogDescription>
            Your workbench has {editCount} edited parameter{editCount === 1 ? '' : 's'}. Opening {source} replaces them.
            Download a backup first if you want to keep them.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Keep my edits</AlertDialogCancel>
          <AlertDialogAction
            onClick={() => {
              if (pending) load(pending.scenario, pending.then)
              setPending(null)
            }}
          >
            Replace
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )

  return { replace, dialog }
}
