// Loads ReplaceDialog's file only when the dialog is first shown.

import { type ComponentProps, lazy, Suspense } from 'react'
import type { ReplaceDialog } from './ReplaceDialog'

const Dialog = lazy(() => import('./ReplaceDialog').then((m) => ({ default: m.ReplaceDialog })))

export function LazyReplaceDialog(props: ComponentProps<typeof ReplaceDialog>) {
  return (
    <Suspense fallback={null}>
      <Dialog {...props} />
    </Suspense>
  )
}
