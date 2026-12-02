// "Saves": explains autosave and offers backup download / restore.
//
// Code splitting, as in ShareButton: the button, the hidden file input and
// the restore logic are in the main bundle; the popover's contents load on
// intent. The file input and the confirm dialog live out here, not in the
// panel, so closing the popover can never unmount them mid-restore.

import { lazy, Suspense, useRef, useState } from 'react'
import { HardDrive } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Popover, PopoverTrigger } from '@/components/ui/popover'
import { useTheme } from '@/app/theme'
import { useReplaceWorking } from '@/state/useReplaceWorking'
import { applyRestoredSettings, downloadBackup, makeBackup, readBackup } from './backup'

const loadPanel = () => import('./SavesPanel')
const SavesPanel = lazy(() => loadPanel().then((m) => ({ default: m.SavesPanel })))

export function SavesMenu() {
  const theme = useTheme()
  const fileInput = useRef<HTMLInputElement>(null)
  const [open, setOpen] = useState(false)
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
      <Popover
        open={open}
        onOpenChange={(next) => {
          setOpen(next)
          if (next) setMessage(null)
        }}
      >
        <PopoverTrigger
          render={<Button variant="outline" size="sm" />}
          onPointerEnter={() => void loadPanel()}
          onFocus={() => void loadPanel()}
        >
          <HardDrive aria-hidden />
          Saves
        </PopoverTrigger>
        {open && (
          <Suspense fallback={null}>
            <SavesPanel
              message={message}
              onDownload={() => downloadBackup(makeBackup(theme))}
              onRestore={() => fileInput.current?.click()}
            />
          </Suspense>
        )}
      </Popover>
      {/* Hidden: browsers only let a page read a file the user picks
          through a file input. The panel's "Restore" button opens it. */}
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
      {dialog}
    </>
  )
}
