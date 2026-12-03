// The Saves popover's contents, loaded on demand (see SavesMenu).

import { Download, Upload } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { PopoverContent, PopoverDescription, PopoverTitle } from '@/components/ui/popover-content'

export function SavesPanel({
  onDownload,
  onRestore,
  message,
}: {
  onDownload: () => void
  onRestore: () => void
  message: { ok: boolean; text: string } | null
}) {
  return (
    <PopoverContent align="end" className="w-96">
      <PopoverTitle>Autosaved in this browser</PopoverTitle>
      <PopoverDescription>
        Your workbench, saved scenarios and view settings are kept here as you work. Clearing this site’s data, a
        private window, or (in Safari) 7 days without a visit erases them. Download a backup to keep a copy.
      </PopoverDescription>
      <div className="flex gap-2">
        <Button size="sm" onClick={onDownload}>
          <Download aria-hidden />
          Download backup
        </Button>
        <Button size="sm" variant="outline" onClick={onRestore}>
          <Upload aria-hidden />
          Restore from file…
        </Button>
      </div>
      <p role="status" className={`text-xs ${message?.ok === false ? 'text-destructive' : ''}`}>
        {message?.text}
      </p>
    </PopoverContent>
  )
}
