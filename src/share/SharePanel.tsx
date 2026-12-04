// The Share popover's contents. Loaded on demand (see ShareButton): it
// carries the heavy popup machinery, which the first screen doesn't need.

import { PopoverContent, PopoverDescription, PopoverTitle } from '@/components/ui/popover-content'

export type CopyState = 'idle' | 'copied' | 'failed'

export function SharePanel({ link, copy }: { link: string; copy: CopyState }) {
  return (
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
          className="mt-1 w-full rounded-md border border-input bg-card transition-colors duration-150 hover:border-foreground/30 px-2 py-1 font-mono text-xs"
        />
      </label>
      {/* role="status": the result is announced without moving focus. */}
      <p role="status" className="text-xs">
        {copy === 'copied' && 'Copied to the clipboard.'}
        {copy === 'failed' && 'Couldn’t copy automatically: select the link above and copy it.'}
      </p>
    </PopoverContent>
  )
}
