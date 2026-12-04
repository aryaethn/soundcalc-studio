// The guided tour (decisions 30e, 30g): a popover pointing at one element of
// the page per step, with Skip, Back and Next. Loaded when the tour starts.
//
// Built on Base UI's popover, anchored to the step's element instead of a
// trigger button. It isn't modal: the "Try it" step wants you to type into
// the form, so clicks outside don't close it. Escape skips the tour. Focus
// moves to the Next button at each step, so the keyboard can follow. The
// popover is a dialog named by its title, so a screen reader announces each
// step's title as focus moves into it.

import { useEffect, useRef, useState } from 'react'
import { Popover } from '@base-ui/react/popover'
import { useNavigate } from '@tanstack/react-router'
import { Button } from '@/components/ui/button'
import { endTour, useTour } from './state'
import { STEPS } from './steps'
import { waitFor } from './wait'

export function Tour() {
  const step = useTour((s) => s.step)
  const setStep = useTour((s) => s.setStep)
  const navigate = useNavigate()
  // The element found for a step, tagged with that step: while the next
  // step's element is being found, the old one isn't shown (no reset needed).
  const [found, setFound] = useState<{ step: number; element: Element | null } | null>(null)
  const anchor = found?.step === step ? found.element : null
  const next = useRef<HTMLButtonElement>(null)
  const current = STEPS[step]
  const last = step === STEPS.length - 1

  // Each step: go to its page, prepare it, find its element.
  useEffect(() => {
    let cancelled = false
    void (async () => {
      await navigate({ to: current.route })
      await current.prepare?.()
      // Not found (a narrow screen, say): point at the page header instead.
      const element = (await waitFor(`[data-tour="${current.anchor}"]`)) ?? document.querySelector('header')
      if (cancelled) return
      element?.scrollIntoView({ block: 'nearest' })
      setFound({ step, element })
    })()
    return () => {
      cancelled = true
    }
  }, [current, step, navigate])

  // Outline the element the step is about.
  useEffect(() => {
    if (!anchor) return
    anchor.setAttribute('data-tour-highlight', '')
    return () => anchor.removeAttribute('data-tour-highlight')
  }, [anchor])

  if (!anchor) return null

  return (
    <Popover.Root
      open
      onOpenChange={(open, details) => {
        if (!open && details.reason === 'escape-key') endTour()
      }}
    >
      <Popover.Portal>
        <Popover.Positioner anchor={anchor} side="bottom" sideOffset={10} collisionPadding={12} className="z-50">
          <Popover.Popup
            initialFocus={next}
            finalFocus={false}
            className="flex w-80 flex-col gap-2 rounded-lg bg-popover p-3 text-sm text-popover-foreground shadow-lg ring-1 ring-foreground/15 outline-none"
          >
            <Popover.Title className="font-medium">{current.title}</Popover.Title>
            <Popover.Description className="text-muted-foreground">{current.body}</Popover.Description>
            <div className="mt-1 flex items-center gap-2">
              <span className="text-xs text-muted-foreground tabular-nums">
                {step + 1} of {STEPS.length}
              </span>
              <Button size="sm" variant="ghost" className="ml-auto" onClick={endTour}>
                Skip
              </Button>
              {step > 0 && (
                <Button size="sm" variant="outline" onClick={() => setStep(step - 1)}>
                  Back
                </Button>
              )}
              <Button ref={next} size="sm" onClick={() => (last ? endTour() : setStep(step + 1))}>
                {last ? 'Finish' : 'Next'}
              </Button>
            </div>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  )
}
