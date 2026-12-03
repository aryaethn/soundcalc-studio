// Loads the confirm dialog's code only when a question is first asked.

import { lazy, Suspense } from 'react'
import type { ConfirmProps } from './ConfirmDialogContent'

const Content = lazy(() => import('./ConfirmDialogContent').then((m) => ({ default: m.ConfirmDialogContent })))

export function ConfirmDialog(props: ConfirmProps) {
  return (
    <Suspense fallback={null}>
      <Content {...props} />
    </Suspense>
  )
}
