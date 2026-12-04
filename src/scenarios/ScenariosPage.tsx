// The saved scenarios library: open, rename, duplicate, delete, and pick
// two to four to compare. Each row's numbers are computed live (in
// milliseconds each), never stored.

import { useRef, useState } from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import { Columns3, Copy, Pencil, Trash2 } from 'lucide-react'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { Hint } from '@/components/Hint'
import { Button } from '@/components/ui/button'
import { useEngineStatus, useZkvmResult } from '@/engine/queries'
import { ExportTomlButton } from '@/export/ExportTomlButton'
import { baseName, useBase } from '@/imports/bases'
import { countEdits } from '@/state/overrides'
import { useReplaceWorking } from '@/state/useReplaceWorking'
import { formatColumns, MAX_COLUMNS } from './columns'
import { type SavedScenario, useScenarios } from './store'

const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' })

export function ScenariosPage() {
  const scenarios = useScenarios((s) => s.scenarios)
  const navigate = useNavigate()
  const { replace, dialog } = useReplaceWorking('this scenario')
  const [selected, setSelected] = useState<string[]>([])
  const [deleting, setDeleting] = useState<SavedScenario | null>(null)

  // Most recently saved first.
  const sorted = [...scenarios].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
  // Selection can outlive a scenario deleted in another tab.
  const picked = selected.filter((id) => scenarios.some((sc) => sc.id === id))

  function toggle(id: string) {
    setSelected((current) => (current.includes(id) ? current.filter((x) => x !== id) : [...current, id]))
  }

  function open(scenario: SavedScenario) {
    replace(
      {
        presetId: scenario.presetId,
        overrides: scenario.overrides,
        selectedCircuit: null,
        openScenarioId: scenario.id,
      },
      () => navigate({ to: '/workbench' }),
    )
  }

  return (
    <div className="h-full overflow-auto">
      <div className="mx-auto flex max-w-6xl flex-col gap-6 px-6 py-8">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div className="flex flex-col gap-1">
            <h1 className="text-2xl font-semibold tracking-tight">Saved scenarios</h1>
            <p className="text-sm text-muted-foreground">
              Kept in this browser. Use Backup in the workbench to keep a copy as a file.
            </p>
          </div>
          <Button
            disabled={picked.length < 2 || picked.length > MAX_COLUMNS}
            onClick={() =>
              navigate({ to: '/compare', search: { c: formatColumns(picked.map((id) => ({ kind: 'saved', id }))) } })
            }
          >
            <Columns3 aria-hidden />
            Compare selected ({picked.length})
          </Button>
        </header>

        {sorted.length === 0 ? (
          <p className="rounded-lg border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
            No saved scenarios yet. In the{' '}
            <Link to="/workbench" className="text-foreground underline underline-offset-4">
              workbench
            </Link>
            , use Save to keep the current zkVM and its edits here.
          </p>
        ) : (
          <div className="overflow-x-auto border-y border-border">
            <table className="w-full text-sm">
              <caption className="sr-only">Saved scenarios. Select two to {MAX_COLUMNS} to compare them.</caption>
              <thead className="border-b border-border text-left text-xs text-muted-foreground">
                <tr>
                  <th scope="col" className="w-10 px-3 py-2">
                    <span className="sr-only">Select</span>
                  </th>
                  <th scope="col" className="px-3 py-2 font-medium">
                    Name
                  </th>
                  <th scope="col" className="px-3 py-2 font-medium">
                    zkVM
                  </th>
                  <th scope="col" className="px-3 py-2 text-right font-medium">
                    Edits
                  </th>
                  <th scope="col" className="px-3 py-2 text-right font-medium">
                    Security
                  </th>
                  <th scope="col" className="px-3 py-2 text-right font-medium">
                    Expected size
                  </th>
                  <th scope="col" className="px-3 py-2 font-medium">
                    Saved
                  </th>
                  <th scope="col" className="px-3 py-2">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {sorted.map((scenario) => (
                  <ScenarioRow
                    key={scenario.id}
                    scenario={scenario}
                    selected={picked.includes(scenario.id)}
                    // Up to four: the others can't be ticked once four are.
                    selectable={picked.includes(scenario.id) || picked.length < MAX_COLUMNS}
                    onToggle={() => toggle(scenario.id)}
                    onOpen={() => open(scenario)}
                    onDelete={() => setDeleting(scenario)}
                  />
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      {deleting && (
        <ConfirmDialog
          title={`Delete “${deleting.name}”?`}
          description="It’s removed from this browser. A backup file you downloaded earlier still has it."
          confirmLabel="Delete"
          onConfirm={() => {
            useScenarios.getState().remove(deleting.id)
            setDeleting(null)
          }}
          onCancel={() => setDeleting(null)}
        />
      )}
      {dialog}
    </div>
  )
}

function ScenarioRow({
  scenario,
  selected,
  selectable,
  onToggle,
  onOpen,
  onDelete,
}: {
  scenario: SavedScenario
  selected: boolean
  selectable: boolean
  onToggle: () => void
  onOpen: () => void
  onDelete: () => void
}) {
  const [renaming, setRenaming] = useState(false)
  const preset = useBase(scenario.presetId)
  const result = useZkvmResult(scenario.presetId, scenario.overrides)
  const status = useEngineStatus()
  const runningCommit = status.stage === 'ready' ? `${status.source.repo}@${status.source.commit}` : null
  const olderSoundcalc = scenario.soundcalc !== null && runningCommit !== null && scenario.soundcalc !== runningCommit
  const final = result.data?.circuits.at(-1)

  return (
    <tr className={selected ? 'bg-muted/40' : 'hover:bg-muted/20'}>
      <td className="px-3 py-2">
        <input
          type="checkbox"
          checked={selected}
          disabled={!selectable}
          onChange={onToggle}
          aria-label={`Select ${scenario.name} to compare`}
          className="size-4 accent-primary"
        />
      </td>
      <th scope="row" className="px-3 py-2 text-left font-medium">
        {renaming ? (
          <RenameField
            name={scenario.name}
            onDone={(name) => {
              if (name && name !== scenario.name) useScenarios.getState().update(scenario.id, { name })
              setRenaming(false)
            }}
          />
        ) : (
          <button
            type="button"
            onClick={onOpen}
            aria-label={`Open ${scenario.name} in the workbench`}
            className="rounded-sm text-left underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            {scenario.name}
          </button>
        )}
      </th>
      <td className="px-3 py-2 whitespace-nowrap">{baseName(preset, scenario.presetId)}</td>
      <td className="px-3 py-2 text-right tabular-nums">{countEdits(scenario.overrides)}</td>
      <td className="px-3 py-2 text-right whitespace-nowrap tabular-nums">
        {result.isError ? (
          <span className="text-destructive">rejected by soundcalc</span>
        ) : result.data ? (
          <>
            {result.data.verdict.securityBits} bits{' '}
            <span className="text-xs text-muted-foreground">{result.data.verdict.regime}</span>
          </>
        ) : (
          <span className="text-muted-foreground">…</span>
        )}
      </td>
      <td className="px-3 py-2 text-right whitespace-nowrap tabular-nums">
        {final ? (final.expectedProofSizeKib === null ? 'TODO' : `${final.expectedProofSizeKib} KiB`) : ''}
      </td>
      <td className="px-3 py-2 text-xs whitespace-nowrap text-muted-foreground">
        {dateFormat.format(new Date(scenario.updatedAt))}
        {olderSoundcalc && (
          <Hint
            text={`Saved while the Studio ran soundcalc ${scenario.soundcalc!.split('@')[1].slice(0, 7)}. The numbers shown are computed by the soundcalc running now.`}
            className="ml-1.5 underline decoration-dotted underline-offset-2"
          >
            older soundcalc
          </Hint>
        )}
      </td>
      <td className="px-3 py-2">
        <div className="flex justify-end gap-1">
          <Button
            size="icon-sm"
            variant="ghost"
            aria-label={`Rename ${scenario.name}`}
            onClick={() => setRenaming(true)}
          >
            <Pencil aria-hidden />
          </Button>
          <Button
            size="icon-sm"
            variant="ghost"
            aria-label={`Duplicate ${scenario.name}`}
            onClick={() => useScenarios.getState().duplicate(scenario.id)}
          >
            <Copy aria-hidden />
          </Button>
          <ExportTomlButton
            iconOnly
            label={`Export ${scenario.name}`}
            scenario={{ presetId: scenario.presetId, overrides: scenario.overrides, name: scenario.name }}
          />
          <Button size="icon-sm" variant="ghost" aria-label={`Delete ${scenario.name}`} onClick={onDelete}>
            <Trash2 aria-hidden />
          </Button>
        </div>
      </td>
    </tr>
  )
}

/** Enter or leaving the field saves; Escape cancels. */
function RenameField({ name, onDone }: { name: string; onDone: (name: string | null) => void }) {
  const [value, setValue] = useState(name)
  // Removing a focused input can fire a blur, which would save right after
  // Escape cancelled. A ref (not state: no re-render needed) records that
  // the field is already done, so only the first outcome counts.
  const done = useRef(false)
  const finish = (result: string | null) => {
    if (done.current) return
    done.current = true
    onDone(result)
  }
  return (
    <input
      value={value}
      onChange={(e) => setValue(e.target.value)}
      autoFocus
      onFocus={(e) => e.currentTarget.select()}
      onBlur={() => finish(value.trim() || null)}
      onKeyDown={(e) => {
        if (e.key === 'Enter') finish(value.trim() || null)
        if (e.key === 'Escape') finish(null)
      }}
      aria-label={`New name for ${name}`}
      maxLength={120}
      className="w-full rounded-md border border-input bg-card transition-colors duration-150 hover:border-foreground/30 px-2 py-0.5 text-sm font-medium"
    />
  )
}
