// "Share": builds a link to the working scenario, copies it, and shows it.

import { useState } from 'react'
import { Link2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverDescription, PopoverTitle, PopoverTrigger } from '@/components/ui/popover'
import { useEngineStatus } from '@/engine/queries'
import { useStudio } from '@/state/studio'
import { encodeShareFragment, shareUrl } from './link'

type CopyState = 'idle' | 'copied' | 'failed'

export function ShareButton() {
  const status = useEngineStatus()
  const [link, setLink] = useState('')
  const [copy, setCopy] = useState<CopyState>('idle')

  async function onOpenChange(open: boolean) {
    if (!open || status.stage !== 'ready') return
    // Read the store at click time (getState) rather than subscribing: the
    // button doesn't need to re-render on every edit, only to read once.
    const { presetId, overrides, selectedCircuit } = useStudio.getState()
    const url = shareUrl(
      encodeShareFragment({ presetId, overrides, circuit: selectedCircuit, commit: status.source.commit }),
    )
    setLink(url)
    try {
      // The Clipboard API needs a secure page (https or localhost) and a
      // user action, both true here; it can still be refused.
      await navigator.clipboard.writeText(url)
      setCopy('copied')
    } catch {
      setCopy('failed')
    }
  }

  return (
    <Popover onOpenChange={onOpenChange}>
      <PopoverTrigger
        render={<Button variant="outline" size="sm" disabled={status.stage !== 'ready'} />}
        aria-label="Share this scenario"
      >
        <Link2 aria-hidden />
        Share
      </PopoverTrigger>
      <PopoverContent align="end" className="w-96">
        <PopoverTitle>Share this scenario</PopoverTitle>
        <PopoverDescription>
          Opens read-only for whoever you send it to. The scenario is stored in the link itself, after the #, which is
          never sent to a server.
        </PopoverDescription>
        <label className="text-xs text-muted-foreground">
          Link
          <input
            readOnly
            value={link}
            onFocus={(e) => e.currentTarget.select()}
            className="mt-1 w-full rounded-md border border-input bg-background px-2 py-1 font-mono text-xs"
          />
        </label>
        {/* role="status": the result is announced without moving focus. */}
        <p role="status" className="text-xs">
          {copy === 'copied' && 'Copied to the clipboard.'}
          {copy === 'failed' && 'Couldn’t copy automatically: select the link above and copy it.'}
        </p>
      </PopoverContent>
    </Popover>
  )
}
