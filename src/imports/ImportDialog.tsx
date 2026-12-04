// "Import TOML": paste or choose a file, check it, open it in the
// workbench. Loaded only when opened (see ImportHost): the checks carry
// the forms' metadata, which the first screen doesn't need.

import { useEffect, useRef, useState } from 'react'
import { CircleX, FileUp, TriangleAlert } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from '@/components/ui/dialog'
import { checkImport, type ImportCheck, MAX_IMPORT_BYTES } from './check'
import { type ImportedToml, useImports } from './store'
import type { Problem } from './validate'

const MAX_SHOWN = 50

export function ImportDialog({
  initialFile,
  onImported,
  onClose,
}: {
  /** A file dropped on the workbench: read and checked right away. */
  initialFile?: File
  onImported: (entry: ImportedToml) => void
  onClose: () => void
}) {
  const [text, setText] = useState('')
  const [file, setFile] = useState<{ name: string; text: string } | null>(null)
  const [state, setState] = useState<'idle' | 'checking'>('idle')
  const [result, setResult] = useState<ImportCheck | null>(null)
  const textarea = useRef<HTMLTextAreaElement>(null)
  const started = useRef(false)

  // The text came from a file only while it's unchanged.
  const source = file && file.text === text ? file.name : 'pasted'

  async function check(value: string, from: string) {
    setState('checking')
    setResult(null)
    const checked = await checkImport(value, from)
    setState('idle')
    if (!checked.ok) return setResult(checked)
    if (!useImports.getState().add(checked.entry)) {
      return setResult({
        ok: false,
        problems: [
          {
            severity: 'error',
            line: null,
            message: 'This browser’s storage for the Studio is full. Delete an import or a scenario, then try again.',
          },
        ],
      })
    }
    // Warnings don't block, but are worth reading before moving on.
    if (checked.problems.length === 0) onImported(checked.entry)
    else setResult(checked)
  }

  async function readFile(picked: File) {
    if (picked.size > MAX_IMPORT_BYTES) {
      setResult({
        ok: false,
        problems: [{ severity: 'error', line: null, message: `${picked.name} is larger than 1 MB.` }],
      })
      return
    }
    const content = await picked.text()
    setFile({ name: picked.name, text: content })
    setText(content)
    await check(content, picked.name)
  }

  // A dropped file is checked as soon as the dialog opens. An effect, not
  // render: reading a file is a side effect, and render must stay pure. The
  // ref keeps it to once (development mode runs effects twice on purpose).
  useEffect(() => {
    if (!initialFile || started.current) return
    started.current = true
    void readFile(initialFile)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, for the file the dialog opened with
  }, [initialFile])

  /** Put the cursor on a reported line, so the user can fix it right there. */
  function goToLine(line: number) {
    const area = textarea.current
    if (!area) return
    const lines = area.value.split('\n')
    const start = lines.slice(0, line - 1).reduce((n, l) => n + l.length + 1, 0)
    area.focus()
    area.setSelectionRange(start, start + (lines[line - 1]?.length ?? 0))
    // Scroll the line into view: its share of the text's height.
    area.scrollTop = ((line - 1) / lines.length) * area.scrollHeight - area.clientHeight / 2
  }

  const problems = result?.problems ?? []
  const errors = problems.filter((p) => p.severity === 'error').length

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogTitle>Import a soundcalc TOML file</DialogTitle>
        <DialogDescription>
          Paste it, choose it, or drop it on the workbench. It’s checked, then opens as a zkVM you can edit, save and
          share. The file stays in this browser.
        </DialogDescription>

        <div className="flex items-center gap-2">
          <label className="cursor-pointer">
            <input
              type="file"
              accept=".toml,text/plain"
              className="peer sr-only"
              onChange={(e) => {
                const picked = e.target.files?.[0]
                e.target.value = '' // choosing the same file again still fires
                if (picked) void readFile(picked)
              }}
            />
            <span className="inline-flex h-7 items-center gap-1 rounded-md border border-input px-2.5 text-sm peer-focus-visible:ring-2 peer-focus-visible:ring-ring hover:bg-muted">
              <FileUp aria-hidden className="size-4" />
              Choose a file…
            </span>
          </label>
          {source !== 'pasted' && <span className="truncate text-xs text-muted-foreground">{source}</span>}
        </div>

        <label className="flex min-h-0 flex-col gap-1 text-sm">
          TOML
          <textarea
            ref={textarea}
            value={text}
            onChange={(e) => {
              setText(e.target.value)
              setResult(null)
            }}
            spellCheck={false}
            rows={14}
            placeholder={'[zkevm]\nname = "My zkVM"\n…'}
            aria-describedby={problems.length ? 'import-problems' : undefined}
            className="min-h-32 resize-y rounded-md border border-input bg-card transition-colors duration-150 hover:border-foreground/30 p-2 font-mono text-xs"
          />
        </label>

        {problems.length > 0 && (
          <div id="import-problems" className="min-h-0 overflow-y-auto">
            <p role="status" className="text-sm font-medium">
              {errors > 0
                ? `${errors} problem${errors === 1 ? '' : 's'} to fix before importing`
                : `Imported, with ${problems.length} note${problems.length === 1 ? '' : 's'}`}
            </p>
            <ul aria-label="Problems" className="mt-1 space-y-1 text-sm">
              {problems.slice(0, MAX_SHOWN).map((problem, i) => (
                <ProblemRow key={i} problem={problem} onGoTo={goToLine} />
              ))}
            </ul>
            {problems.length > MAX_SHOWN && (
              <p className="mt-1 text-xs text-muted-foreground">…and {problems.length - MAX_SHOWN} more.</p>
            )}
          </div>
        )}

        <DialogFooter>
          {state === 'checking' && (
            <span role="status" className="mr-auto text-sm text-muted-foreground">
              Checking with soundcalc…
            </span>
          )}
          <DialogClose render={<Button variant="ghost" size="sm" />}>Cancel</DialogClose>
          {result?.ok ? (
            <Button size="sm" onClick={() => onImported(result.entry)}>
              Open in the workbench
            </Button>
          ) : (
            <Button
              size="sm"
              disabled={text.trim() === '' || state === 'checking'}
              onClick={() => void check(text, source)}
            >
              Check and import
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function ProblemRow({ problem, onGoTo }: { problem: Problem; onGoTo: (line: number) => void }) {
  const Icon = problem.severity === 'error' ? CircleX : TriangleAlert
  return (
    <li className="flex gap-2">
      <Icon
        aria-hidden
        className={`mt-0.5 size-4 shrink-0 ${problem.severity === 'error' ? 'text-destructive' : 'text-status-near'}`}
      />
      <span>
        <span className="sr-only">{problem.severity === 'error' ? 'Error: ' : 'Note: '}</span>
        {problem.line !== null && (
          <button
            type="button"
            onClick={() => onGoTo(problem.line!)}
            className="mr-1 font-mono text-xs underline underline-offset-2"
          >
            Line {problem.line}
            {problem.column !== undefined && `:${problem.column}`}
          </button>
        )}
        {problem.message}
      </span>
    </li>
  )
}
