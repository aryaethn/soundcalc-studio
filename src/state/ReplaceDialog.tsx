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
  onReplace,
  onCancel,
}: {
  source: string
  editCount: number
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
            Your workbench has {editCount} edited parameter{editCount === 1 ? '' : 's'}. Opening {source} replaces them.
            Download a backup first if you want to keep them.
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
