// "Saves": explains autosave and offers backup download / restore.

import { useRef, useState } from 'react'
import { Download, HardDrive, Upload } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverDescription, PopoverTitle, PopoverTrigger } from '@/components/ui/popover'
import { useTheme } from '@/app/theme'
import { useReplaceWorking } from '@/state/useReplaceWorking'
import { applyRestoredSettings, downloadBackup, makeBackup, readBackup } from './backup'

export function SavesMenu() {
  const theme = useTheme()
  const fileInput = useRef<HTMLInputElement>(null)
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null)
  const { replace, dialog } = useReplaceWorking('this backup')

  async function onFile(file: File | undefined) {
    if (!file) return
    const restored = await readBackup(file)
    if (!restored.ok) {
      setMessage({ ok: false, text: restored.error })
      return
    }
    const { presetId, overrides, selectedCircuit } = restored.value
    replace({ presetId, overrides, selectedCircuit }, () => {
      applyRestoredSettings(restored.value)
      setMessage({ ok: true, text: `Restored from ${file.name}.` })
    })
  }

  return (
    <>
      <Popover onOpenChange={(open) => open && setMessage(null)}>
        <PopoverTrigger render={<Button variant="outline" size="sm" />}>
          <HardDrive aria-hidden />
          Saves
        </PopoverTrigger>
        <PopoverContent align="end" className="w-96">
          <PopoverTitle>Autosaved in this browser</PopoverTitle>
          <PopoverDescription>
            Your zkVM, edits and view settings are saved here as you work. Clearing this site’s data, a private window,
            or (in Safari) 7 days without a visit erases them. Download a backup to keep a copy.
          </PopoverDescription>
          <div className="flex gap-2">
            <Button size="sm" onClick={() => downloadBackup(makeBackup(theme))}>
              <Download aria-hidden />
              Download backup
            </Button>
            <Button size="sm" variant="outline" onClick={() => fileInput.current?.click()}>
              <Upload aria-hidden />
              Restore from file…
            </Button>
          </div>
          {/* Hidden: browsers only let a page read a file the user picks
              through a file input. The visible button above opens it. */}
          <input
            ref={fileInput}
            type="file"
            accept="application/json,.json"
            className="hidden"
            aria-label="Backup file to restore"
            onChange={(e) => {
              void onFile(e.target.files?.[0])
              // Clear it, so picking the same file again still fires onChange.
              e.target.value = ''
            }}
          />
          <p role="status" className={`text-xs ${message?.ok === false ? 'text-destructive' : ''}`}>
            {message?.text}
          </p>
        </PopoverContent>
      </Popover>
      {dialog}
    </>
  )
}
