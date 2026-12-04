// Mounted once, in the app shell. On load it gives the workbench back if a
// tour was interrupted, and starts the tour on a first visit to the
// overview or the workbench (not on a shared link: that visitor came for
// one scenario). The tour's own code loads only when it runs.

import { lazy, Suspense, useEffect } from 'react'
import { useLocation } from '@tanstack/react-router'
import { FIRST_VISIT, giveBackWorkbench, startTour, useTour } from './state'

const Tour = lazy(() => import('./Tour').then((m) => ({ default: m.Tour })))

let checked = false

export function TourHost() {
  const active = useTour((s) => s.active)
  const pathname = useLocation({ select: (l) => l.pathname })

  useEffect(() => {
    if (checked) return
    checked = true
    giveBackWorkbench()
    if (FIRST_VISIT && (pathname === '/' || pathname === '/workbench')) startTour()
  }, [pathname])

  return active ? (
    <Suspense fallback={null}>
      <Tour />
    </Suspense>
  ) : null
}
