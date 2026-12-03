// Per-round lists (STIR, WHIR, SWIRL's WHIR queries) as one table.
//
// These lists depend on each other: as many entries as rounds (one fewer
// for the "between rounds" ones), and `num_iterations` must equal the
// count. Edited one by one they could disagree. Here the count is DERIVED
// from the lists, and adding or removing a round changes every list in one
// update, so an inconsistent combination can't be entered.

import type { TomlValue } from 'smol-toml'
import { Minus, Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import type { RoundsSpec } from './families'
import { NumberControl } from './ParameterFields'
import { type FormField, sameValue } from './params'

type Lists = Record<string, TomlValue | undefined>

export function RoundsTable({
  spec,
  fields,
  values,
  editedKeys,
  onSet,
}: {
  spec: RoundsSpec
  fields: FormField[]
  /** Current (edited) values of the rounds' keys. */
  values: Lists
  editedKeys: Set<string>
  /** Several keys at once; undefined removes an edit. Absent when read-only. */
  onSet?: (values: Record<string, TomlValue | undefined>) => void
}) {
  const field = (key: string) => fields.find((f) => f.key === key)
  const list = (key: string) => (Array.isArray(values[key]) ? (values[key] as number[]) : [])
  const rounds = list(spec.each[0]).length
  const matrix = spec.perStep ? (values[spec.perStep.key] as number[][] | undefined) : undefined

  /** Edits that equal the preset's value are removed, as everywhere in the form. */
  function commit(changes: Lists) {
    if (!onSet) return
    const normalized: Record<string, TomlValue | undefined> = {}
    for (const [key, value] of Object.entries(changes)) {
      normalized[key] = sameValue(value, field(key)?.original) ? undefined : value
    }
    onSet(normalized)
  }

  function setEntry(key: string, index: number, value: number) {
    const next = list(key).map((v, i) => (i === index ? value : v))
    const changes: Lists = { [key]: next }
    // WHIR: each round has one grinding entry per folding step.
    if (spec.perStep && key === spec.perStep.lengthFrom && matrix) {
      changes[spec.perStep.key] = matrix.map((row, i) => (i === index ? resize(row, value) : row))
    }
    commit(changes)
  }

  function setStep(round: number, step: number, value: number) {
    if (!spec.perStep || !matrix) return
    commit({
      [spec.perStep.key]: matrix.map((row, i) => (i === round ? row.map((v, j) => (j === step ? value : v)) : row)),
    })
  }

  function addRound() {
    const changes: Lists = {}
    // The new round starts as a copy of the last one.
    for (const key of spec.each) changes[key] = [...list(key), list(key).at(-1) ?? 1]
    for (const key of spec.between)
      changes[key] = [...list(key), list(key).at(-1) ?? (key.includes('grinding') ? 0 : 1)]
    if (spec.perStep && matrix) changes[spec.perStep.key] = [...matrix, [...(matrix.at(-1) ?? [])]]
    if (spec.count) changes[spec.count] = rounds + 1
    commit(changes)
  }

  function removeRound() {
    const changes: Lists = {}
    for (const key of spec.each) changes[key] = list(key).slice(0, -1)
    for (const key of spec.between) changes[key] = list(key).slice(0, -1)
    if (spec.perStep && matrix) changes[spec.perStep.key] = matrix.slice(0, -1)
    if (spec.count) changes[spec.count] = rounds - 1
    commit(changes)
  }

  const header = (key: string) => (
    <th key={key} scope="col" className="px-2 py-1.5 text-left font-medium">
      {field(key)?.spec.label ?? key}
      {editedKeys.has(key) && (
        <>
          <span aria-hidden className="ml-1 text-primary">
            ●
          </span>
          <span className="sr-only"> (edited)</span>
        </>
      )}
      <div className="font-mono text-[10px] font-normal">{key}</div>
    </th>
  )

  const cell = (key: string, index: number, value: number | undefined, label: string) => {
    const spec = field(key)?.spec
    if (value === undefined || !spec) return <span className="text-muted-foreground">—</span>
    if (!onSet) return <span className="font-mono tabular-nums">{value}</span>
    return (
      <NumberControl
        id={`round-${key}-${index}`}
        spec={spec.kind === 'intList' || spec.kind === 'intMatrix' ? { ...spec, kind: 'int' } : spec}
        value={value}
        label={label}
        narrow
        onCommit={(next) => setEntry(key, index, next as number)}
      />
    )
  }

  return (
    <section aria-labelledby="rounds-title" className="mt-4">
      <div className="flex items-center justify-between gap-2">
        <h3 id="rounds-title" className="text-sm font-medium">
          Rounds ({rounds})
        </h3>
        {onSet && spec.resizable && (
          <div className="flex gap-1">
            <Button size="xs" variant="outline" onClick={removeRound} disabled={rounds <= 1}>
              <Minus aria-hidden /> Remove last round
            </Button>
            <Button size="xs" variant="outline" onClick={addRound}>
              <Plus aria-hidden /> Add round
            </Button>
          </div>
        )}
      </div>
      {spec.count && (
        <p className="mt-1 text-xs text-muted-foreground">
          <span className="font-mono">{spec.count}</span> follows the number of rows.
        </p>
      )}
      <div className="mt-2 overflow-x-auto">
        <table className="text-sm">
          <thead className="text-xs text-muted-foreground">
            <tr>
              <th scope="col" className="px-2 py-1.5 text-left font-medium">
                Round
              </th>
              {spec.each.map(header)}
              {spec.between.map(header)}
              {spec.perStep && header(spec.perStep.key)}
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {Array.from({ length: rounds }, (_, i) => (
              <tr key={i}>
                <th scope="row" className="px-2 py-1 text-left font-normal tabular-nums">
                  {i + 1}
                </th>
                {spec.each.map((key) => (
                  <td key={key} className="px-2 py-1">
                    {cell(key, i, list(key)[i], `${field(key)?.spec.label ?? key}, round ${i + 1}`)}
                  </td>
                ))}
                {spec.between.map((key) => (
                  <td key={key} className="px-2 py-1">
                    {cell(key, i, list(key)[i], `${field(key)?.spec.label ?? key}, after round ${i + 1}`)}
                  </td>
                ))}
                {spec.perStep && (
                  <td className="px-2 py-1">
                    <div className="flex gap-1">
                      {(matrix?.[i] ?? []).map((v, j) =>
                        onSet ? (
                          <NumberControl
                            key={j}
                            id={`round-steps-${i}-${j}`}
                            spec={{ kind: 'int', label: 'step', min: 0 }}
                            value={v}
                            label={`${field(spec.perStep!.key)?.spec.label ?? 'Step'}, round ${i + 1}, step ${j + 1}`}
                            narrow
                            onCommit={(next) => setStep(i, j, next as number)}
                          />
                        ) : (
                          <span key={j} className="font-mono tabular-nums">
                            {v}
                          </span>
                        ),
                      )}
                    </div>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}

/** A list resized to `length`: extra entries copy the last one. */
function resize(row: number[], length: number): number[] {
  if (length <= row.length) return row.slice(0, Math.max(length, 0))
  return [...row, ...Array.from({ length: length - row.length }, () => row.at(-1) ?? 0)]
}
