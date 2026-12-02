// "Share": builds a link to the working scenario, copies it, and shows it.
//
// Code splitting: the button is in the main bundle (it must appear
// instantly), the popover's contents are not. Their file starts loading
// when the pointer or keyboard focus reaches the button ("load on intent"),
// so it's usually ready by the click. Building and copying the link stay
// here, in the click itself: browsers allow clipboard writes only shortly
// after a user action, and waiting for a download could miss that window.

import { lazy, Suspense, useState } from 'react'
import { Link2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Popover, PopoverTrigger } from '@/components/ui/popover'
import { useEngineStatus } from '@/engine/queries'
import { useStudio } from '@/state/studio'
import { encodeShareFragment, shareUrl } from './link'
import type { CopyState } from './SharePanel'

// import() with a string the bundler can see becomes a separate file.
// Calling it again later returns the same promise: the file loads once.
const loadPanel = () => import('./SharePanel')
// React.lazy expects a module with a default export; ours is named.
const SharePanel = lazy(() => loadPanel().then((m) => ({ default: m.SharePanel })))

export function ShareButton() {
  const status = useEngineStatus()
  const [open, setOpen] = useState(false)
  const [link, setLink] = useState('')
  const [copy, setCopy] = useState<CopyState>('idle')

  async function onOpenChange(next: boolean) {
    setOpen(next)
    if (!next || status.stage !== 'ready') return
    // Read the store at click time (getState) rather than subscribing: the
    // button doesn't need to re-render on every edit, only to read once.
    const { presetId, overrides, selectedCircuit } = useStudio.getState()
    const url = shareUrl(
      encodeShareFragment({ presetId, overrides, circuit: selectedCircuit, commit: status.source.commit }),
    )
    setLink(url)
    try {
      await navigator.clipboard.writeText(url)
      setCopy('copied')
    } catch {
      setCopy('failed')
    }
  }

  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger
        render={<Button variant="outline" size="sm" disabled={status.stage !== 'ready'} />}
        aria-label="Share this scenario"
        onPointerEnter={() => void loadPanel()}
        onFocus={() => void loadPanel()}
      >
        <Link2 aria-hidden />
        Share
      </PopoverTrigger>
      {/* Suspense shows its fallback (nothing) while the panel's file loads. */}
      {open && (
        <Suspense fallback={null}>
          <SharePanel link={link} copy={copy} />
        </Suspense>
      )}
    </Popover>
  )
}
