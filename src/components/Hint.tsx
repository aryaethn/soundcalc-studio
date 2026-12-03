// A hover explanation: wraps an element and shows `text` in a tooltip when
// the pointer rests on it (or keyboard focus reaches it, if it's focusable).
//
// Accessibility: a tooltip is a visual aid; screen readers don't reliably
// read it. So the same text is also linked to the element with
// aria-describedby, which screen readers read after its name. Touch screens
// have no hover, so nothing essential should live only in a Hint.
//
// Code splitting: the popup's positioning code loads when the pointer or
// focus first arrives, during the short delay before the tooltip opens.

import { lazy, type ReactElement, type ReactNode, Suspense, useId, useState } from 'react'
import { Tooltip, TooltipTrigger } from '@/components/ui/tooltip'

const loadContent = () => import('@/components/ui/tooltip-content')
const TooltipContent = lazy(() => loadContent().then((m) => ({ default: m.TooltipContent })))

export function Hint({
  text,
  render,
  children,
  className,
  describe = true,
}: {
  text: string
  /** The element to attach to (default: a <span>, which isn't focusable). */
  render?: ReactElement
  children: ReactNode
  className?: string
  /**
   * Link the text for screen readers (aria-describedby). Turn off when the
   * element's own label already says it all, or inside an SVG, where the
   * hidden HTML <span> this needs can't go.
   */
  describe?: boolean
}) {
  const [open, setOpen] = useState(false)
  const id = useId()
  return (
    <Tooltip open={open} onOpenChange={setOpen}>
      <TooltipTrigger
        render={render ?? <span />}
        className={className}
        delay={300}
        aria-describedby={describe ? id : undefined}
        onPointerEnter={() => void loadContent()}
        onFocus={() => void loadContent()}
      >
        {children}
        {/* hidden: not shown, but aria-describedby still reads its text. */}
        {describe && (
          <span id={id} hidden>
            {text}
          </span>
        )}
      </TooltipTrigger>
      {open && (
        <Suspense fallback={null}>
          <TooltipContent className="max-w-sm">{text}</TooltipContent>
        </Suspense>
      )}
    </Tooltip>
  )
}
