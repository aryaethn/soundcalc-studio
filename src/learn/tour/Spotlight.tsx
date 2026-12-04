// The tour's curtain (decision 31): the page dimmed and lightly blurred,
// except a rounded hole over the element the step is about.
//
// The hole is cut with clip-path, using an "even-odd" path: the whole
// screen, then a rounded rectangle inside it. With even-odd filling, a
// region inside two shapes counts as outside, so the rectangle becomes a
// hole. clip-path (unlike mask) also cuts where the layer catches clicks:
// clicks on the dimmed part land on the curtain and do nothing, clicks in
// the hole reach the element (the "Try it" step needs that, 31c).
//
// The element can move: the workbench panes scroll on their own, results
// arrive and change the layout. So the hole follows it every animation
// frame, writing the style directly (no React re-render per frame).

import { useEffect, useRef } from 'react'

const PAD = 6
const RADIUS = 8

/** The screen minus a rounded rectangle around `r`, as SVG path data. */
function holePath(r: DOMRect, width: number, height: number): string {
  const screen = `M0 0H${width}V${height}H0Z`
  if (r.width === 0 && r.height === 0) return screen
  // Kept on screen, so the rounded corners stay valid when it's partly off.
  const x0 = Math.max(r.left - PAD, 0)
  const y0 = Math.max(r.top - PAD, 0)
  const x1 = Math.min(r.right + PAD, width)
  const y1 = Math.min(r.bottom + PAD, height)
  const k = Math.max(Math.min(RADIUS, (x1 - x0) / 2, (y1 - y0) / 2), 0)
  const round = (n: number) => Math.round(n * 10) / 10
  const [a, b, c, d] = [x0, y0, x1, y1].map(round)
  return (
    `${screen} M${a + k} ${b}H${c - k}A${k} ${k} 0 0 1 ${c} ${b + k}V${d - k}` +
    `A${k} ${k} 0 0 1 ${c - k} ${d}H${a + k}A${k} ${k} 0 0 1 ${a} ${d - k}V${b + k}A${k} ${k} 0 0 1 ${a + k} ${b}Z`
  )
}

export function Spotlight({ target, step }: { target: Element | null; step: number }) {
  const curtain = useRef<HTMLDivElement>(null)

  // Between steps the hole glides to the next element; while following a
  // scroll it must keep up, so the transition is on only briefly. (Declared
  // before the effect below: effects run in order, so the transition is set
  // before the new hole is drawn.)
  useEffect(() => {
    const element = curtain.current
    if (!element) return
    element.style.transition = 'clip-path 250ms ease'
    const off = setTimeout(() => (element.style.transition = ''), 300)
    return () => clearTimeout(off)
  }, [step])

  useEffect(() => {
    let frame = 0
    let last = ''
    const draw = () => {
      const element = curtain.current
      if (element) {
        const rect = target ? target.getBoundingClientRect() : new DOMRect()
        const path = holePath(rect, window.innerWidth, window.innerHeight)
        if (path !== last) {
          element.style.clipPath = `path(evenodd, "${path}")`
          last = path
        }
      }
      frame = requestAnimationFrame(draw)
    }
    draw()
    return () => cancelAnimationFrame(frame)
  }, [target])

  return (
    <div
      ref={curtain}
      aria-hidden
      data-testid="tour-curtain"
      className="fixed inset-0 z-40 bg-black/40 backdrop-blur-[2px] dark:bg-black/55"
    />
  )
}
