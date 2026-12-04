// "Backup": explains autosave and offers backup download / restore.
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
import { useImports } from '@/imports/store'
import { useScenarios } from '@/scenarios/store'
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
    const { presetId, overrides, selectedCircuit, openScenarioId, scenarios, imports, skipped } = restored.value

    // Imported files first: the scenarios point at them.
    const imported = useImports.getState()
    const before = new Set(Object.keys(imported.imports))
    if (!imports.every((entry) => imported.add(entry))) {
      for (const entry of imports) if (!before.has(entry.id)) useImports.getState().remove(entry.id)
      setMessage({ ok: false, text: 'This browser’s storage for the Studio is full: nothing was restored.' })
      return
    }

    // Saved scenarios first: merging never loses anything (a scenario you
    // also have keeps whichever copy was saved more recently), so it needs
    // no confirmation, even if you then keep your current draft.
    const { added, updated } = useScenarios.getState().merge(scenarios)
    const parts = [
      added || updated ? `${added} scenario${added === 1 ? '' : 's'} added, ${updated} updated` : '',
      skipped.length ? `skipped ${skipped.join('; ')}` : '',
    ].filter(Boolean)
    const details = parts.length ? ` (${parts.join('; ')})` : ''
    if (parts.length) setMessage({ ok: skipped.length === 0, text: `Scenarios from ${file.name}${details}.` })

    // Link the draft only if its scenario is actually here now.
    const linked = useScenarios.getState().scenarios.some((sc) => sc.id === openScenarioId) ? openScenarioId : null
    replace({ presetId, overrides, selectedCircuit, openScenarioId: linked }, () => {
      applyRestoredSettings(restored.value)
      setMessage({ ok: skipped.length === 0, text: `Restored from ${file.name}${details}.` })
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
          Backup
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
