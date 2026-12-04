// Importing into the workbench: an "Import TOML…" button, and dropping a
// file anywhere on the page. Both open the same dialog, whose code loads
// only then (or when the pointer reaches the button).
//
// Drag and drop: the browser fires dragenter/dragover on whatever is under
// the pointer while a file is dragged over the page. Calling
// preventDefault() on dragover says "this element accepts drops" (without
// it, dropping a file would make the browser open it, leaving the Studio).

import { createContext, lazy, type ReactNode, Suspense, use, useState } from 'react'
import { FileUp } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useReplaceWorking } from '@/state/useReplaceWorking'
import type { ImportedToml } from './store'

const loadDialog = () => import('./ImportDialog')
const ImportDialog = lazy(() => loadDialog().then((m) => ({ default: m.ImportDialog })))

const OpenImport = createContext<(() => void) | null>(null)

export function ImportHost({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState<{ file?: File } | null>(null)
  const [dragging, setDragging] = useState(false)
  const { replace, dialog } = useReplaceWorking('the imported file')

  const hasFiles = (event: React.DragEvent) => event.dataTransfer.types.includes('Files')

  function imported(entry: ImportedToml) {
    setOpen(null)
    replace({ presetId: entry.id, overrides: {}, selectedCircuit: null })
  }

  return (
    <OpenImport value={() => setOpen({})}>
      <div
        className="relative flex flex-col lg:h-full"
        onDragEnter={(e) => {
          if (!hasFiles(e)) return
          e.preventDefault()
          setDragging(true)
          void loadDialog()
        }}
        onDragOver={(e) => {
          if (hasFiles(e)) e.preventDefault()
        }}
        onDragLeave={(e) => {
          // Fired also when moving onto a child; only leaving the page counts.
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDragging(false)
        }}
        onDrop={(e) => {
          if (!hasFiles(e)) return
          e.preventDefault()
          setDragging(false)
          const file = e.dataTransfer.files[0]
          if (file) setOpen({ file })
        }}
      >
        {children}
        {dragging && (
          <div
            aria-hidden
            className="pointer-events-none absolute inset-2 z-40 flex items-center justify-center rounded-xl border-2 border-dashed border-primary bg-background/80 text-sm font-medium"
          >
            Drop a soundcalc TOML file to import it
          </div>
        )}
      </div>
      {open && (
        <Suspense fallback={null}>
          <ImportDialog initialFile={open.file} onImported={imported} onClose={() => setOpen(null)} />
        </Suspense>
      )}
      {dialog}
    </OpenImport>
  )
}

export function ImportButton() {
  const openImport = use(OpenImport)
  return (
    <Button
      size="sm"
      variant="ghost"
      onClick={() => openImport?.()}
      onPointerEnter={() => void loadDialog()}
      onFocus={() => void loadDialog()}
    >
      <FileUp aria-hidden />
      Import TOML…
    </Button>
  )
}
