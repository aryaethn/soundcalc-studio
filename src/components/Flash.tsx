// A number that just changed gets a brief highlight (decision 33f): after an
// edit, you see which numbers it moved. Nothing flashes on first display.
//
// The previous value is remembered in state; when it differs, the change
// is counted during render (React's documented pattern for "storing
// information from previous renders", no effect needed). The count is the
// span's key, so each change mounts a fresh span and the CSS animation
// starts again. Reduced motion turns the animation off (index.css).

import { type ReactNode, useState } from 'react'

export function Flash({ value, children }: { value: unknown; children: ReactNode }) {
  const [previous, setPrevious] = useState(value)
  const [changes, setChanges] = useState(0)
  if (!Object.is(value, previous)) {
    setPrevious(value)
    setChanges(changes + 1)
  }
  return (
    <span key={changes} className={changes > 0 ? 'animate-flash rounded-sm' : undefined}>
      {children}
    </span>
  )
}
