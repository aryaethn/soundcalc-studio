// The width of an element, kept up to date as it resizes: charts draw in
// pixels, so they need to know how wide their container is.

import { useCallback, useState } from 'react'

export function useElementWidth<T extends HTMLElement>(): [
  ref: (element: T | null) => void | (() => void),
  width: number,
] {
  const [width, setWidth] = useState(0)
  // useCallback: the same function on every render. React calls a ref
  // callback again whenever its identity changes, which would disconnect
  // and reconnect the observer on every render.
  const ref = useCallback((element: T | null) => {
    if (!element) return
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width))
    observer.observe(element)
    // React 19: a ref callback may return a cleanup function.
    return () => observer.disconnect()
  }, [])
  return [ref, width]
}
