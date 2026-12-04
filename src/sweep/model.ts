// The sweep's model: which parameters can be swept, their ranges, the grid
// of points, and the frontier. Pure functions, no React.
//
// Ranges are in the units people think in: blowup factors (2, 4, 8) rather
// than rates (0.5, 0.25, 0.125), and powers of two step by doubling.

import type { TomlTable } from 'smol-toml'
import type { SweepPointResult, SweepValues } from '@/engine/protocol'
import type { Overrides } from '@/state/scenario'
import { applyOverrides, parseLookupKey, readEdit } from '@/state/edits'
import { FAMILIES } from '@/workbench/families'
import { type FieldSpec, fieldsFor } from '@/workbench/params'
import { creditedSecurity } from '@/workbench/security'

export const MAX_POINTS = 2500

type NumericSpec = Extract<FieldSpec, { kind: 'int' | 'float' | 'blowup' | 'pow2' | 'log2' }>
const NUMERIC = ['int', 'float', 'blowup', 'pow2', 'log2']

export type SweepField = {
  /** The axis key: "num_queries", a list entry "num_queries[1]", or a lookup's "lookups/keccak/rows_L". */
  key: string
  label: string
  spec: NumericSpec
  /** The draft's current value, in display units (a blowup factor for rho). */
  current: number
  /** The override key a point writes. */
  param: string
  /** For a list entry: its index, and the list it belongs to (the draft's values). */
  index?: number
  base?: number[]
}

/** A range in display units. `step` is ignored for doubling kinds. */
export type Axis = { key: string; from: number; to: number; step: number }

export type SweepSettings = { circuit: string; x: Axis; y: Axis | null; worstCase: boolean }

export const doubles = (spec: NumericSpec) => spec.kind === 'blowup' || spec.kind === 'pow2'

const fromParam = (spec: NumericSpec, value: number) => (spec.kind === 'blowup' ? Math.round(1 / value) : value)

export function formatAxisValue(field: SweepField, value: number): string {
  return field.spec.kind === 'blowup' ? `${value}×` : String(value)
}

/**
 * Everything numeric in one circuit that a sweep can vary: single fields,
 * each entry of a per-round list, and the lookups' fields. Not the
 * zkVM-wide tables: they change every circuit, and a sweep recomputes one.
 */
export function sweepFields(config: TomlTable, circuitName: string, overrides: Overrides): SweepField[] {
  const section = ((config.circuits ?? []) as TomlTable[]).find((c) => c.name === circuitName)
  const family = FAMILIES[String(section?.protocol_family)]
  if (!section || !family) return []
  const current = applyOverrides(config, overrides)
  // A round count follows its lists (see RoundsTable): not swept on its own.
  const derived = family.rounds?.count
  return (fieldsFor(config, circuitName) ?? []).flatMap((field): SweepField[] => {
    if (field.key === derived) return []
    const value = readEdit(current, circuitName, field.key) ?? field.original
    const lookup = parseLookupKey(field.key)?.lookup
    const label = lookup ? `${lookup} · ${field.spec.label}` : field.spec.label
    const { spec } = field
    if (NUMERIC.includes(spec.kind) && typeof value === 'number') {
      const numeric = spec as NumericSpec
      return [{ key: field.key, label, spec: numeric, current: fromParam(numeric, value), param: field.key }]
    }
    if (
      (spec.kind === 'intList' || spec.kind === 'pow2List') &&
      Array.isArray(value) &&
      value.every((v) => typeof v === 'number')
    ) {
      const list = value as number[]
      const entry: NumericSpec =
        spec.kind === 'intList'
          ? { kind: 'int', label: spec.label, min: spec.min }
          : { kind: 'pow2', label: spec.label, minExp: spec.minExp, maxExp: spec.maxExp }
      return list.map((v, index) => ({
        key: `${field.key}[${index}]`,
        label: `${label}, round ${index + 1}`,
        spec: entry,
        current: v,
        param: field.key,
        index,
        base: list,
      }))
    }
    return []
  })
}

/** A sensible first range around the current value. */
export function defaultAxis(field: SweepField): Axis {
  const { spec, current: c, key } = field
  switch (spec.kind) {
    case 'blowup':
      return { key, from: Math.max(2, c / 4), to: c * 4, step: 1 }
    case 'pow2':
      return { key, from: Math.max(2 ** spec.minExp, c / 8), to: Math.min(2 ** spec.maxExp, c * 8), step: 1 }
    case 'float':
      return { key, from: spec.min, to: spec.max, step: +((spec.max - spec.min) / 10).toPrecision(2) }
    case 'log2':
      return { key, from: Math.max(spec.min, c - 2), to: Math.min(spec.max, c + 2), step: 1 }
    case 'int': {
      if (key.startsWith('grinding')) return { key, from: Math.max(spec.min, c - 10), to: c + 10, step: 1 }
      const from = Math.max(spec.min, Math.round(c / 2))
      const to = Math.max(from + 1, Math.round(c * 1.5))
      return { key, from, to, step: Math.max(1, Math.round((to - from) / 40)) }
    }
  }
}

/** The values an axis covers, in display units, or a reason it's invalid. */
export function axisValues(field: SweepField, axis: Axis): number[] | string {
  const { from, to, step } = axis
  if (![from, to, step].every(Number.isFinite)) return 'Enter numbers.'
  if (from > to) return '“From” must not be above “to”.'
  const values: number[] = []
  if (doubles(field.spec)) {
    if (from <= 0 || !Number.isInteger(Math.log2(from))) return 'Start at a power of two.'
    for (let v = from; v <= to && values.length <= MAX_POINTS; v *= 2) values.push(v)
  } else {
    if (step <= 0) return 'The step must be positive.'
    if ((field.spec.kind === 'int' || field.spec.kind === 'log2') && ![from, to, step].every(Number.isInteger))
      return 'Use whole numbers.'
    // Counted in steps, not by adding (0.1 + 0.2 ≠ 0.3 in floating point).
    const count = Math.floor((to - from) / step + 1e-9) + 1
    if (count > MAX_POINTS) return `More than ${MAX_POINTS} values.`
    for (let i = 0; i < count; i++) values.push(+(from + i * step).toPrecision(12))
  }
  if (field.spec.kind === 'int' && values[0] < field.spec.min) return `The minimum is ${field.spec.min}.`
  return values
}

export type Grid = { xs: number[]; ys: number[] | null; points: SweepValues[] }

/** Write one axis's value into a point (a list entry changes only that entry). */
export function assign(point: SweepValues, field: SweepField, display: number) {
  const value = field.spec.kind === 'blowup' ? 1 / display : display
  if (field.index === undefined) {
    point[field.param] = value
    return
  }
  // Both axes can be entries of the same list: start from what's there.
  const list = [...((point[field.param] as number[] | undefined) ?? field.base!)]
  list[field.index] = value
  point[field.param] = list
}

/** Every combination, x varying fastest: point i is (xs[i % nx], ys[floor(i / nx)]). */
export function buildGrid(
  x: { field: SweepField; values: number[] },
  y: { field: SweepField; values: number[] } | null,
): Grid {
  const points: SweepValues[] = []
  for (const yv of y ? y.values : [null]) {
    for (const xv of x.values) {
      const point: SweepValues = {}
      assign(point, x.field, xv)
      if (y && yv !== null) assign(point, y.field, yv)
      points.push(point)
    }
  }
  return { xs: x.values, ys: y ? y.values : null, points }
}

// ---- URL: ?circuit=Main&x=num_queries:60:160:2&y=rho:2:16:1&wc=true ----

export type SweepSearch = { circuit?: string; x?: string; y?: string; wc?: boolean }

const encodeAxis = (a: Axis) => `${a.key}:${a.from}:${a.to}:${a.step}`
function decodeAxis(text: string | undefined): Axis | null {
  const parts = text?.split(':') ?? []
  if (parts.length !== 4) return null
  const [key, ...numbers] = parts
  const [from, to, step] = numbers.map(Number)
  return key && [from, to, step].every(Number.isFinite) ? { key, from, to, step } : null
}

export function encodeSettings(s: SweepSettings): SweepSearch {
  return {
    circuit: s.circuit,
    x: encodeAxis(s.x),
    ...(s.y ? { y: encodeAxis(s.y) } : {}),
    ...(s.worstCase ? { wc: true } : {}),
  }
}

/** Untrusted (a URL): null unless it names a real circuit and parameters. */
export function decodeSettings(search: SweepSearch): SweepSettings | null {
  const x = decodeAxis(search.x)
  if (!search.circuit || !x) return null
  const y = search.y ? decodeAxis(search.y) : null
  if (search.y && !y) return null
  return { circuit: search.circuit, x, y, worstCase: search.wc === true }
}

// ---- Results ----

export type SweepRow = {
  index: number
  values: SweepValues
  /** Display values on each axis. */
  x: number
  y: number | null
  /** undefined: not computed yet. */
  result: SweepPointResult | undefined
  /** The swept circuit's credited bits (in the verdict's regime, or its best for "mixed"). */
  bits: number | null
  regime: string | null
  zkvmBits: number | null
  size: number | null
  worst: number | null
  error: string | null
}

export function toRows(grid: Grid, results: SweepPointResult[]): SweepRow[] {
  const nx = grid.xs.length
  return grid.points.map((values, index) => {
    const result = results[index]
    const base = { index, values, x: grid.xs[index % nx], y: grid.ys ? grid.ys[Math.floor(index / nx)] : null, result }
    if (!result) return { ...base, bits: null, regime: null, zkvmBits: null, size: null, worst: null, error: null }
    if ('error' in result)
      return { ...base, bits: null, regime: null, zkvmBits: null, size: null, worst: null, error: result.error }
    const credited = creditedSecurity(result.circuit, result.verdict)
    return {
      ...base,
      bits: credited?.bits ?? null,
      regime: credited?.regime ?? null,
      zkvmBits: result.verdict.securityBits,
      size: result.circuit.expectedProofSizeKib,
      worst: result.circuit.worstProofSizeKib,
      error: null,
    }
  })
}

type Measured = SweepRow & { bits: number; size: number }
const measured = (rows: SweepRow[]) => rows.filter((r): r is Measured => r.bits !== null && r.size !== null)

/**
 * The Pareto frontier: points no other point beats on both security and
 * size. Sorted by size; each one has more bits than every smaller point.
 */
export function paretoFrontier(rows: SweepRow[]): Measured[] {
  const sorted = measured(rows).sort((a, b) => a.size - b.size || b.bits - a.bits || a.index - b.index)
  const frontier: Measured[] = []
  for (const row of sorted) if (frontier.length === 0 || row.bits > frontier.at(-1)!.bits) frontier.push(row)
  return frontier
}

/** The smallest proof whose circuit reaches the target (more bits break ties). */
export function cheapestMeeting(rows: SweepRow[], target: number): Measured | null {
  const meeting = measured(rows).filter((r) => r.bits >= target)
  meeting.sort((a, b) => a.size - b.size || b.bits - a.bits || a.index - b.index)
  return meeting[0] ?? null
}
