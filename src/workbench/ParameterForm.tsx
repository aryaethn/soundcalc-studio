// Middle pane: the selected circuit's parameters. Fields come from the
// preset's TOML section (hybrid: inferred, then enriched by params.ts);
// edits are stored as overrides and only the changed fields are kept.

import { useMemo } from 'react'
import type { TomlTable, TomlValue } from 'smol-toml'
import { Button } from '@/components/ui/button'
import { usePresetToml } from '@/engine/queries'
import { parseToml } from '@/state/scenario'
import { useScenario, useScenarioResult } from '@/state/scenario-context'
import { FieldRow } from './ParameterFields'
import { buildFormModel, formatValue, sameValue } from './params'

const NO_OVERRIDES: Record<string, TomlValue> = {}

export function ParameterForm() {
  const { presetId, selectedCircuit: circuitName, overrides, edit } = useScenario()
  const circuitOverrides = (circuitName && overrides[circuitName]) || NO_OVERRIDES
  const presetToml = usePresetToml(presetId)
  const shown = useScenarioResult()

  // Parsing is cheap but not free; redo it only when the TOML or the
  // selected circuit changes, not on every render.
  const model = useMemo(() => {
    if (!presetToml.data || !circuitName) return undefined
    const circuits = (parseToml(presetToml.data).circuits ?? []) as TomlTable[]
    const section = circuits.find((c) => c.name === circuitName)
    return section ? buildFormModel(section) : undefined
  }, [presetToml.data, circuitName])

  const rejected =
    shown.state === 'rejected' ? (
      <div role="alert" className="mb-4 rounded-lg border border-status-misses/40 p-3 text-sm">
        <p className="font-medium text-status-misses">soundcalc rejected this combination</p>
        <p className="mt-1 font-mono text-xs break-words">{lastLine(shown.error.message)}</p>
        <p className="mt-1 text-muted-foreground">
          The results show the last accepted values. Change or reset a parameter to continue.
        </p>
      </div>
    ) : null

  if (!circuitName) {
    return (
      <>
        {rejected}
        <p className="text-sm text-muted-foreground">Select a circuit to edit its parameters.</p>
      </>
    )
  }
  if (!model) return <p className="text-sm text-muted-foreground">Loading parameters…</p>

  const editedCount = Object.keys(circuitOverrides).length

  return (
    <>
      {rejected}
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h2 className="truncate font-medium">{circuitName}</h2>
          <p className="text-xs text-muted-foreground">
            {model.family} · {editedCount === 0 ? 'preset values' : `${editedCount} edited`} ·{' '}
            {edit ? 'changes apply on Enter or when you leave a field' : 'read-only'}
          </p>
        </div>
        {edit && editedCount > 0 && (
          <Button variant="outline" size="sm" onClick={() => edit.resetCircuit(circuitName)}>
            Reset circuit
          </Button>
        )}
      </div>

      {!model.hasMetadata && (
        <p className="mt-3 rounded-md bg-muted p-2 text-xs text-muted-foreground">
          A detailed form for {model.family} circuits comes in v1. These fields are read from the TOML as they are;
          soundcalc may not use every one.
        </p>
      )}

      <div className="mt-2 divide-y divide-border">
        {model.fields.map((field) => (
          <FieldRow
            key={field.key}
            field={field}
            value={field.key in circuitOverrides ? circuitOverrides[field.key] : field.original}
            edited={field.key in circuitOverrides}
            // Read-only scenarios pass no handlers, and the row shows plain
            // values. Setting a field back to its preset value removes the
            // override, so the overrides only ever hold real changes.
            onCommit={
              edit
                ? (value) =>
                    sameValue(value, field.original)
                      ? edit.resetParam(circuitName, field.key)
                      : edit.setParam(circuitName, field.key, value)
                : undefined
            }
            onReset={edit ? () => edit.resetParam(circuitName, field.key) : undefined}
          />
        ))}
      </div>

      {model.lookupCount > 0 && (
        <p className="mt-4 text-xs text-muted-foreground">
          This circuit has {model.lookupCount} lookup{model.lookupCount === 1 ? '' : 's'}; editing lookups comes in v1.
        </p>
      )}

      {model.ignored.length > 0 && (
        // <details> is a native disclosure widget: keyboard and screen-reader
        // support come with the element.
        <details className="mt-4 text-xs text-muted-foreground">
          <summary className="cursor-pointer">In the TOML but not read by soundcalc ({model.ignored.length})</summary>
          <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
            {model.ignored.map(({ key, value }) => (
              <div key={key} className="contents">
                <dt className="font-mono">{key}</dt>
                <dd className="font-mono">{formatValue(value)}</dd>
              </div>
            ))}
          </dl>
        </details>
      )}
    </>
  )
}

function lastLine(message: string) {
  return message.trim().split('\n').at(-1)
}
