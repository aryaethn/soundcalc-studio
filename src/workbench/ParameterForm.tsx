// Middle pane: the selected circuit's parameters, plus the zkVM-wide
// tables it reads ([zkevm], and [swirl] for SWIRL circuits), its rounds and
// its lookups. The form comes from the preset's TOML and the metadata in
// families.ts; edits are stored as overrides, only the changed fields.

import { useMemo } from 'react'
import type { TomlTable, TomlValue } from 'smol-toml'
import { Button } from '@/components/ui/button'
import { usePresetToml } from '@/engine/queries'
import { applyOverrides, readEdit } from '@/state/edits'
import { parseToml } from '@/state/scenario'
import { type ScenarioView, useScenario, useScenarioResult } from '@/state/scenario-context'
import { TABLES } from './families'
import { FieldRow } from './ParameterFields'
import { buildFormModel, type FormField, formatValue, sameValue } from './params'
import { RoundsTable } from './RoundsTable'

export function ParameterForm() {
  const { presetId, selectedCircuit: circuitName, overrides, edit } = useScenario()
  const presetToml = usePresetToml(presetId)
  const shown = useScenarioResult()

  // Parsing is cheap but not free: redo it only when its inputs change.
  const config = useMemo(() => (presetToml.data ? parseToml(presetToml.data) : undefined), [presetToml.data])
  const model = useMemo(
    () => (config && circuitName ? buildFormModel(config, circuitName) : null),
    [config, circuitName],
  )
  // The values in effect: preset plus edits (for inherited values and
  // fields that depend on another field).
  const current = useMemo(() => {
    if (!config) return undefined
    try {
      return applyOverrides(config, overrides)
    } catch {
      return config
    }
  }, [config, overrides])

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
  if (!model || !current) return <p className="text-sm text-muted-foreground">Loading parameters…</p>

  const circuitOverrides = overrides[circuitName] ?? {}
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
          This Studio doesn’t know soundcalc’s {model.family} circuits yet, so their values are shown read-only.
        </p>
      )}

      <FieldGroup section={circuitName} fields={model.fields} config={current} overrides={overrides} edit={edit} />

      {model.rounds && (
        <RoundsTable
          spec={model.rounds.spec}
          fields={model.rounds.fields}
          values={Object.fromEntries(model.rounds.fields.map((f) => [f.key, readEdit(current, circuitName, f.key)]))}
          editedKeys={new Set(Object.keys(circuitOverrides))}
          onSet={edit ? (values) => edit.setParams(circuitName, values) : undefined}
        />
      )}

      {model.lookups.length > 0 && (
        <section aria-labelledby="lookups-title" className="mt-4">
          <h3 id="lookups-title" className="text-sm font-medium">
            Lookups ({model.lookups.length})
          </h3>
          {model.lookups.map((lookup) => {
            const editedHere = lookup.fields.filter((f) => f.key in circuitOverrides).length
            return (
              // <details>: a native disclosure widget, keyboard and
              // screen-reader support included.
              <details key={lookup.name} className="mt-1 rounded-md border border-border px-3 py-1.5">
                <summary className="cursor-pointer text-sm">
                  {lookup.name}
                  {editedHere > 0 && <span className="ml-2 text-xs text-primary">{editedHere} edited</span>}
                </summary>
                <FieldGroup
                  section={circuitName}
                  fields={lookup.fields}
                  config={current}
                  overrides={overrides}
                  edit={edit}
                />
              </details>
            )
          })}
        </section>
      )}

      {model.tables.map((table) => {
        const editedHere = Object.keys(overrides[table.section] ?? {}).length
        return (
          <details
            key={table.section}
            className="mt-4 rounded-md border border-border px-3 py-1.5"
            open={editedHere > 0}
          >
            <summary className="cursor-pointer text-sm font-medium">
              {table.title}
              <span className="ml-2 text-xs font-normal text-muted-foreground">
                {editedHere > 0 ? `${editedHere} edited · ` : ''}applies to every{' '}
                {table.section === '@zkevm' ? '' : 'SWIRL '}
                circuit
              </span>
            </summary>
            <FieldGroup
              section={table.section}
              fields={table.fields}
              config={current}
              overrides={overrides}
              edit={edit}
            />
          </details>
        )
      })}

      {model.unread.length > 0 && (
        <details className="mt-4 text-xs text-muted-foreground">
          <summary className="cursor-pointer">In the TOML but not read by soundcalc ({model.unread.length})</summary>
          <p className="mt-1">
            soundcalc’s {model.family} loader doesn’t read these keys, so changing them would change nothing.
          </p>
          <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
            {model.unread.map(({ key, value }) => (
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

/** Field rows for one section ("Main", or a zkVM-wide table like "@swirl"). */
function FieldGroup({
  section,
  fields,
  config,
  overrides,
  edit,
}: {
  section: string
  fields: FormField[]
  /** The config with every edit applied: the values in effect. */
  config: TomlTable
  overrides: ScenarioView['overrides']
  edit: ScenarioView['edit']
}) {
  const sectionOverrides = overrides[section] ?? {}
  return (
    <div className="mt-2 divide-y divide-border">
      {fields.map((field) => {
        const { spec } = field
        // Fields that only mean something for one value of another field.
        if (spec.showIf && readEdit(config, section, spec.showIf.key) !== spec.showIf.equals) return null
        const edited = field.key in sectionOverrides
        const own = readEdit(config, section, field.key)
        const inherited =
          own === undefined && spec.inherits
            ? inheritedValue(
                config,
                section,
                spec.inherits,
                (key) => fields.find((f) => f.key === key)?.spec.label ?? key,
              )
            : undefined
        return (
          <FieldRow
            key={field.key}
            field={field}
            value={own ?? inherited?.value ?? field.original}
            edited={edited}
            inherited={inherited}
            onCommit={
              edit
                ? (value: TomlValue) =>
                    // Back to the preset's value (or to soundcalc's default,
                    // "" in an optional choice) removes the edit.
                    value === '' || (field.original !== undefined && sameValue(value, field.original))
                      ? edit.resetParam(section, field.key)
                      : edit.setParam(section, field.key, value)
                : undefined
            }
            onReset={edit ? () => edit.resetParam(section, field.key) : undefined}
          />
        )
      })}
    </div>
  )
}

/** The first set value along an inheritance chain, e.g. soundness_num_airs → num_airs. */
function inheritedValue(config: TomlTable, section: string, chain: string[], labelOf: (key: string) => string) {
  for (const link of chain) {
    const dot = link.indexOf('.')
    const [where, key] = link.startsWith('@') ? [link.slice(0, dot), link.slice(dot + 1)] : [section, link]
    const value = readEdit(config, where, key)
    if (value === undefined) continue
    const table = where.slice(1)
    const from =
      where === section
        ? labelOf(key)
        : table === 'zkevm'
          ? `the zkVM’s ${TABLES.zkevm.fields[key]?.label.toLowerCase() ?? key}`
          : `[${table}] ${TABLES[table]?.fields[key]?.label ?? key}`
    return { from, value }
  }
  return undefined
}

function lastLine(message: string) {
  return message.trim().split('\n').at(-1)
}
