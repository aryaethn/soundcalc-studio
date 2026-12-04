// The table export menu's contents. Loaded on demand (ExportTableButton).
// Markdown and LaTeX can be copied (to paste into a post or a paper) or
// downloaded; CSV is downloaded. The text is built at the click, from the
// data the page holds right then.

import { useState } from 'react'
import { Copy, Download } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { PopoverContent, PopoverDescription, PopoverTitle } from '@/components/ui/popover-content'
import { downloadFile } from '@/lib/download'
import type { TableExport } from './ExportTableButton'
import { EXTENSIONS, type TableFormat, writeTables } from './table'

const FORMATS: { format: TableFormat; label: string; hint: string; type: string; copy: boolean }[] = [
  { format: 'markdown', label: 'Markdown', hint: 'GitHub, ethresear.ch', type: 'text/markdown', copy: true },
  { format: 'latex', label: 'LaTeX', hint: 'booktabs', type: 'application/x-tex', copy: true },
  { format: 'csv', label: 'CSV', hint: 'full precision', type: 'text/csv', copy: false },
]

export function ExportTablePanel({ label, fileName, tables, scopes }: TableExport) {
  const [scope, setScope] = useState(scopes?.[0]?.value ?? '')
  const [status, setStatus] = useState('')

  const text = (format: TableFormat) => writeTables(tables(scope), format)

  async function copy(format: TableFormat, name: string) {
    try {
      await navigator.clipboard.writeText(text(format))
      setStatus(`${name} copied to the clipboard.`)
    } catch {
      setStatus('Couldn’t copy automatically; use Download instead.')
    }
  }

  return (
    <PopoverContent align="end" className="w-80">
      <PopoverTitle>{label}</PopoverTitle>
      <PopoverDescription>Numbers as soundcalc gives them, without the screen’s marks and colors.</PopoverDescription>
      {scopes && scopes.length > 1 && (
        <fieldset className="flex flex-col gap-1 text-sm">
          <legend className="sr-only">Include</legend>
          {scopes.map((s) => (
            <label key={s.value} className="flex items-center gap-2">
              <input
                type="radio"
                name="export-scope"
                value={s.value}
                checked={scope === s.value}
                onChange={() => setScope(s.value)}
                className="accent-primary"
              />
              {s.label}
            </label>
          ))}
        </fieldset>
      )}
      <ul className="flex flex-col gap-1.5">
        {FORMATS.map(({ format, label: name, hint, type, copy: canCopy }) => (
          <li key={format} className="flex items-center gap-2 text-sm">
            <span className="min-w-0 flex-1">
              {name} <span className="text-xs text-muted-foreground">{hint}</span>
            </span>
            {canCopy && (
              <Button
                size="xs"
                variant="outline"
                aria-label={`Copy as ${name}`}
                onClick={() => void copy(format, name)}
              >
                <Copy aria-hidden />
                Copy
              </Button>
            )}
            <Button
              size="xs"
              variant="outline"
              aria-label={`Download as ${name}`}
              onClick={() => {
                downloadFile(text(format), `${fileName}.${EXTENSIONS[format]}`, type)
                setStatus('')
              }}
            >
              <Download aria-hidden />.{EXTENSIONS[format]}
            </Button>
          </li>
        ))}
      </ul>
      <p role="status" className="text-xs">
        {status}
      </p>
    </PopoverContent>
  )
}
