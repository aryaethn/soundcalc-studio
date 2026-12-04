// The guided tour (decisions 30e, 30g): a popover pointing at one element of
// the page per step, with Skip, Back and Next. Loaded when the tour starts.
//
// Built on Base UI's popover, anchored to the step's element instead of a
// trigger button. It isn't modal: the "Try it" step wants you to type into
// the form, so clicks outside don't close it. Escape skips the tour. Focus
// moves to the Next button at each step, so the keyboard can follow. The
// popover is a dialog named by its title, so a screen reader announces each
// step's title as focus moves into it.
//
// While the tour runs, the whole app is `inert`: nothing in it can be
// clicked, focused or reached with Tab, not even the element a step points
// at (a click there could change what the next steps point at). The popup
// is rendered at the end of <body>, outside the app, so it stays usable.

import { useEffect, useRef, useState } from 'react'
import { Popover } from '@base-ui/react/popover'
import { useNavigate } from '@tanstack/react-router'
import { Button } from '@/components/ui/button'
import { endTour, useTour } from './state'
import { Spotlight } from './Spotlight'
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

  // Freeze the app for the length of the tour.
  useEffect(() => {
    const app = document.getElementById('root')
    app?.setAttribute('inert', '')
    return () => app?.removeAttribute('inert')
  }, [])

  // Outline the element the step is about.
  useEffect(() => {
    if (!anchor) return
    anchor.setAttribute('data-tour-highlight', '')
    return () => anchor.removeAttribute('data-tour-highlight')
  }, [anchor])

  return (
    <>
      {/* Mounted for the whole tour: while the next step's element is being
          found, the hole stays on the last one, then glides over. */}
      <Spotlight target={found?.element ?? null} step={step} />
      {anchor && (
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
                className="relative flex w-80 flex-col gap-2 rounded-lg bg-tour p-3 text-sm text-tour-foreground shadow-2xl ring-1 ring-tour-accent/70 outline-none"
              >
                {/* A small square, turned 45°, half hidden under the popup: the
                arrow pointing at the element. Base UI places it along the
                edge facing the element and says which (data-side). */}
                <Popover.Arrow className="size-3 rotate-45 bg-tour ring-1 ring-tour-accent/70 [clip-path:polygon(0_0,100%_0,0_100%)] data-[side=bottom]:-top-1.5 data-[side=left]:-right-1.5 data-[side=left]:rotate-[135deg] data-[side=right]:-left-1.5 data-[side=right]:-rotate-45 data-[side=top]:-bottom-1.5 data-[side=top]:rotate-[225deg]" />
                <Popover.Title className="font-medium">{current.title}</Popover.Title>
                <Popover.Description className="text-tour-muted">{current.body}</Popover.Description>
                <div className="mt-1 flex items-center gap-2">
                  <span className="text-xs text-tour-muted tabular-nums">
                    {step + 1} of {STEPS.length}
                  </span>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="ml-auto text-tour-foreground hover:bg-tour-accent/20 hover:text-tour-foreground"
                    onClick={endTour}
                  >
                    Skip
                  </Button>
                  {step > 0 && (
                    <Button
                      size="sm"
                      variant="outline"
                      className="border-tour-accent/60 bg-transparent text-tour-foreground hover:bg-tour-accent/20 hover:text-tour-foreground dark:bg-transparent"
                      onClick={() => setStep(step - 1)}
                    >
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
      )}
    </>
  )
}
