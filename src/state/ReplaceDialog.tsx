// The "Replace your current edits?" dialog. Loaded only when needed (see
// useReplaceWorking): most visits never show it.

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

export function ReplaceDialog({
  source,
  editCount,
  scenarioName,
  onReplace,
  onCancel,
}: {
  source: string
  editCount: number
  /** The saved scenario the draft belongs to, if any. */
  scenarioName: string | null
  onReplace: () => void
  onCancel: () => void
}) {
  return (
    // An alert dialog is modal: focus moves into it and stays there until
    // the user chooses, and Escape cancels. Base UI handles all of that.
    <AlertDialog open onOpenChange={(open) => !open && onCancel()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Replace your current edits?</AlertDialogTitle>
          <AlertDialogDescription>
            {scenarioName
              ? `“${scenarioName}” has ${editCount} unsaved change${editCount === 1 ? '' : 's'}. Opening ${source} replaces them. Save first if you want to keep them.`
              : `Your workbench has ${editCount} unsaved edited parameter${editCount === 1 ? '' : 's'}. Opening ${source} replaces them. Save them as a scenario first if you want to keep them.`}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Keep my edits</AlertDialogCancel>
          <AlertDialogAction onClick={onReplace}>Replace</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
