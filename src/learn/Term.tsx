// A glossary term in running text (decision 30c): click or focus it for a
// short definition, its sources, and a link to the full glossary. A popover,
// not a hover tooltip: it holds links, works on touch screens, and stays
// open while you move into it. The definitions load on intent.

import { lazy, type ReactNode, Suspense, useState } from 'react'
import { Popover, PopoverTrigger } from '@/components/ui/popover'
import type { TermId } from './glossary'

const loadPanel = () => import('./TermPanel')
const TermPanel = lazy(() => loadPanel().then((m) => ({ default: m.TermPanel })))

export function Term({ id, children }: { id: TermId; children: ReactNode }) {
  const [open, setOpen] = useState(false)
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        render={
          <button
            type="button"
            className="cursor-help rounded-sm underline decoration-muted-foreground/60 decoration-dotted underline-offset-2 hover:decoration-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          />
        }
        onPointerEnter={() => void loadPanel()}
        onFocus={() => void loadPanel()}
      >
        {children}
      </PopoverTrigger>
      {open && (
        <Suspense fallback={null}>
          <TermPanel id={id} />
        </Suspense>
      )}
    </Popover>
  )
}

/** A regime's name as a glossary term: UDR, JBR, or "mixed" (the regime entry). */
export function RegimeTerm({ regime }: { regime: string }) {
  const id: TermId = regime === 'UDR' ? 'udr' : regime === 'JBR' ? 'jbr' : 'regime'
  return <Term id={id}>{regime}</Term>
}
