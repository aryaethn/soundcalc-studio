import { useState } from 'react'
import { Trash2 } from 'lucide-react'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { Button } from '@/components/ui/button'
import { baseLabel, useBases } from '@/imports/bases'
import { isImportId, useImports } from '@/imports/store'
import { useScenarios } from '@/scenarios/store'
import { DEFAULT_PRESET, useStudio } from '@/state/studio'

export function PresetPicker() {
  // Each selector picks one value, so this component re-renders only when
  // that value changes, not on every change to the store.
  const presetId = useStudio((s) => s.presetId)
  const selectPreset = useStudio((s) => s.selectPreset)
  const bases = useBases()
  const presets = bases?.filter((b) => !b.imported)
  const imports = bases?.filter((b) => b.imported) ?? []

  return (
    <div className="flex items-center gap-1" data-tour="zkvm-picker">
      <label className="flex items-center gap-2 text-sm text-muted-foreground">
        zkVM
        <select
          className="h-8 max-w-64 rounded-md border border-input bg-card px-2 text-sm font-medium transition-colors duration-150 hover:border-foreground/30"
          value={presetId}
          onChange={(event) => selectPreset(event.target.value)}
          disabled={!presets}
        >
          {presets ? (
            <>
              <optgroup label="soundcalc presets">
                {presets.map((p) => (
                  // Presets soundcalc can't load stay visible but can't be picked,
                  // so it's clear they exist and why they're unavailable.
                  <option key={p.id} value={p.id} disabled={p.problem !== null} title={p.problem ?? undefined}>
                    {baseLabel(p, p.id)}
                    {p.problem && (p.problem.startsWith('KeyError') ? ' (incomplete config)' : ' (can’t be loaded)')}
                  </option>
                ))}
              </optgroup>
              {imports.length > 0 && (
                <optgroup label="Imported">
                  {imports.map((b) => (
                    <option key={b.id} value={b.id}>
                      {[b.name, b.version].filter(Boolean).join(' ')} · {b.source}
                    </option>
                  ))}
                </optgroup>
              )}
            </>
          ) : (
            <option>Loading…</option>
          )}
        </select>
      </label>
      {isImportId(presetId) && <DeleteImport id={presetId} />}
    </div>
  )
}

/**
 * Deleting an import also deletes the saved scenarios built on it: they'd
 * have nothing to compute from. The question names how many.
 */
function DeleteImport({ id }: { id: string }) {
  const [asking, setAsking] = useState(false)
  // Select the stored array itself, then filter: a selector must return the
  // same value while nothing changed. `.filter` inside it would build a new
  // array on every read, which Zustand (comparing with ===) takes for a
  // change, re-rendering forever.
  const scenarios = useScenarios((s) => s.scenarios)
  const dependents = scenarios.filter((sc) => sc.presetId === id)

  function remove() {
    const scenarios = useScenarios.getState()
    for (const sc of dependents) scenarios.remove(sc.id)
    useStudio.getState().selectPreset(DEFAULT_PRESET)
    useImports.getState().remove(id)
    setAsking(false)
  }

  return (
    <>
      <Button size="icon-sm" variant="ghost" aria-label="Delete this import" onClick={() => setAsking(true)}>
        <Trash2 aria-hidden />
      </Button>
      {asking && (
        <ConfirmDialog
          title="Delete this imported file?"
          description={
            dependents.length === 0
              ? 'It’s removed from this browser, along with any edits in the workbench.'
              : `It’s removed from this browser, with the ${dependents.length} saved scenario${dependents.length === 1 ? '' : 's'} built on it (${dependents.map((sc) => `“${sc.name}”`).join(', ')}). Download a backup first to keep them.`
          }
          confirmLabel="Delete"
          onConfirm={remove}
          onCancel={() => setAsking(false)}
        />
      )}
    </>
  )
}
