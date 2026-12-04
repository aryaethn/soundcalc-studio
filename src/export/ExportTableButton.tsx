// "Export" on a table (decision 29g): Markdown, LaTeX or CSV. The button is
// in the page's bundle; the menu (and the writers) load on intent.

import { lazy, Suspense, useState } from 'react'
import { Download } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Popover, PopoverTrigger } from '@/components/ui/popover'
import type { TableModel } from './table'

const loadPanel = () => import('./ExportTablePanel')
const ExportTablePanel = lazy(() => loadPanel().then((m) => ({ default: m.ExportTablePanel })))

export type TableExport = {
  /** Accessible name and the menu's title, e.g. "Export the per-round table". */
  label: string
  /** File name without extension. */
  fileName: string
  /** Built when a format is chosen (not on every render): the tables in that scope. */
  tables: (scope: string) => TableModel[]
  /** Choices of what to include, e.g. this circuit or all of them. The first is the default. */
  scopes?: { value: string; label: string }[]
}

export function ExportTableButton(props: TableExport) {
  const [open, setOpen] = useState(false)
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        render={<Button size="xs" variant="ghost" />}
        aria-label={props.label}
        onPointerEnter={() => void loadPanel()}
        onFocus={() => void loadPanel()}
      >
        <Download aria-hidden />
        Export
      </PopoverTrigger>
      {open && (
        <Suspense fallback={null}>
          <ExportTablePanel {...props} />
        </Suspense>
      )}
    </Popover>
  )
}
