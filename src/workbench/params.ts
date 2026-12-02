// What the parameter form knows about each field (the "hybrid" form):
// fields are inferred from the circuit's TOML values, then enriched with
// metadata for keys we know. Help texts follow soundcalc's own comments
// (soundcalc/pcs/fri.py, soundcalc/circuits/deep_ali.py).

import type { TomlTable, TomlValue } from 'smol-toml'

export type FieldSpec = { label: string; help?: string } & (
  | { kind: 'int'; min: number; slider?: { min: number; max: number }; default?: number }
  | { kind: 'float'; min: number; max: number }
  | { kind: 'blowup' } // rho, picked as 1/blowup
  | { kind: 'pow2'; minExp: number; maxExp: number }
  | { kind: 'bool'; default?: boolean }
  | { kind: 'intList'; min: number }
  | { kind: 'pow2List'; minExp: number; maxExp: number }
  | { kind: 'readonly' }
)

type FamilySpec = {
  fields: Record<string, FieldSpec>
  /** Keys present in presets that this family's soundcalc builder never reads. */
  ignored: string[]
}

const grinding = (label: string, help: string): FieldSpec => ({
  kind: 'int',
  label,
  help,
  min: 0,
  slider: { min: 0, max: 40 },
  default: 0,
})

// Keys soundcalc's FRI-STARK builder reads (zkvm.py, _build_fri_circuit_from_section).
const FRI_STARK: FamilySpec = {
  fields: {
    trace_length: {
      kind: 'pow2',
      label: 'Trace length',
      help: 'Domain size before low-degree extension.',
      minExp: 10,
      maxExp: 28,
    },
    rho: { kind: 'blowup', label: 'Blowup (rate ρ)', help: 'The code rate ρ = 1 / blowup.' },
    num_queries: {
      kind: 'int',
      label: 'FRI queries',
      help: 'Number of FRI queries.',
      min: 1,
      slider: { min: 1, max: 300 },
    },
    fri_folding_factors: {
      kind: 'pow2List',
      label: 'Folding factors',
      help: 'One factor per FRI round.',
      minExp: 1,
      maxExp: 6,
    },
    fri_early_stop_degree: {
      kind: 'pow2',
      label: 'Early-stop degree',
      help: 'FRI stops folding at this degree; it sets the number of folding rounds.',
      minExp: 0,
      maxExp: 12,
    },
    grinding_query_phase: grinding('Grinding: query phase', 'Proof-of-work bits during the FRI query phase.'),
    grinding_commit_phase: grinding('Grinding: commit phase', 'Proof-of-work bits at every folding round.'),
    grinding_batching_phase: grinding('Grinding: batching', 'Proof-of-work bits for the batching step.'),
    grinding_deep: grinding('Grinding: DEEP', 'Proof-of-work bits during DEEP.'),
    batch_size: {
      kind: 'int',
      label: 'Batch size',
      help: 'Number of functions in the batched FRI (can exceed the column count).',
      min: 1,
    },
    power_batching: {
      kind: 'bool',
      label: 'Power batching',
      help: 'On: coefficients are powers γⁱ of one challenge. Off: affine batching with independent challenges.',
    },
    gap_to_radius: {
      kind: 'float',
      label: 'Gap to radius',
      help: 'Pins the bound gap instead of letting soundcalc choose it.',
      min: 0,
      max: 1,
    },
    num_constraints: { kind: 'int', label: 'Constraints', help: 'Number of AIR constraints.', min: 1 },
    air_max_degree: { kind: 'int', label: 'Max constraint degree', help: 'Highest AIR constraint degree.', min: 1 },
    opening_points: {
      kind: 'int',
      label: 'Opening points',
      help: 'Most entries of one column referenced in a single constraint (soundcalc’s max_combo).',
      min: 1,
    },
    num_evals: {
      kind: 'int',
      label: 'Out-of-domain evaluations',
      help: 'Extension-field elements sent in the proof.',
      min: 0,
      default: 0,
    },
    initial_tree_widths: {
      kind: 'intList',
      label: 'Initial tree widths',
      help: 'Base-field columns in each Merkle tree committed before FRI.',
      min: 0,
    },
  },
  ignored: ['group', 'num_columns', 'num_columns_fixed', 'num_columns_witness', 'max_combo', 'proof_size'],
}

const FAMILIES: Record<string, FamilySpec> = { FRI_STARK }

/** Keys that identify the circuit rather than parameterize it. */
const STRUCTURAL = new Set(['name', 'protocol_family', 'lookups'])

export type FormField = {
  key: string
  spec: FieldSpec
  /** The preset's value, or the documented default for an optional key. */
  original: TomlValue | undefined
  /** True when we have no metadata and inferred the control from the value. */
  inferred: boolean
}

export type FormModel = {
  family: string
  hasMetadata: boolean
  fields: FormField[]
  ignored: { key: string; value: TomlValue }[]
  lookupCount: number
}

export function buildFormModel(section: TomlTable): FormModel {
  const family = String(section.protocol_family ?? 'unknown')
  const familySpec = FAMILIES[family]
  const fields: FormField[] = []
  const ignored: FormModel['ignored'] = []

  // 1. Keys in the TOML, in the file's order.
  for (const [key, value] of Object.entries(section)) {
    if (STRUCTURAL.has(key)) continue
    if (familySpec?.ignored.includes(key)) {
      ignored.push({ key, value })
      continue
    }
    const known = familySpec?.fields[key]
    fields.push({ key, spec: known ?? inferSpec(key, value), original: value, inferred: !known })
  }

  // 2. Optional keys soundcalc reads with a default, not written in this TOML.
  if (familySpec) {
    for (const [key, spec] of Object.entries(familySpec.fields)) {
      if (key in section || !('default' in spec) || spec.default === undefined) continue
      fields.push({ key, spec, original: spec.default, inferred: false })
    }
  }

  const lookups = section.lookups
  return {
    family,
    hasMetadata: familySpec !== undefined,
    fields,
    ignored,
    lookupCount: Array.isArray(lookups) ? lookups.length : 0,
  }
}

/** A control for a key we have no metadata for, chosen from its value's type. */
function inferSpec(key: string, value: TomlValue): FieldSpec {
  const label = key
  if (typeof value === 'boolean') return { kind: 'bool', label }
  if (typeof value === 'number')
    return Number.isInteger(value)
      ? { kind: 'int', label, min: 0 }
      : { kind: 'float', label, min: -Infinity, max: Infinity }
  if (Array.isArray(value) && value.every((v) => typeof v === 'number' && Number.isInteger(v)))
    return { kind: 'intList', label, min: 0 }
  return { kind: 'readonly', label }
}

// ---- Light checks (19d): type and range only. soundcalc judges combinations. ----

/** Parse a typed number; returns the number or an error message. */
export function parseFieldNumber(text: string, spec: FieldSpec): number | string {
  const trimmed = text.trim()
  if (trimmed === '') return 'Enter a number.'
  const n = Number(trimmed)
  if (!Number.isFinite(n)) return 'Not a number.'
  if (spec.kind === 'int' || spec.kind === 'intList') {
    if (!Number.isInteger(n)) return 'Must be a whole number.'
    if (n < spec.min) return `Must be at least ${spec.min}.`
  }
  if (spec.kind === 'float') {
    if (n < spec.min || n > spec.max) return `Must be between ${spec.min} and ${spec.max}.`
  }
  return n
}

/** Equality for TOML values, including arrays (used to drop no-op overrides). */
export function sameValue(a: TomlValue | undefined, b: TomlValue | undefined): boolean {
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((v, i) => sameValue(v, b[i]))
  return a === b
}

/** A value as text for read-only display and "Preset: …" hints. */
export function formatValue(value: TomlValue | undefined, spec?: FieldSpec): string {
  if (value === undefined) return '–'
  if (spec?.kind === 'blowup' && typeof value === 'number') return `blowup ${Math.round(1 / value)} (ρ = ${value})`
  if (Array.isArray(value)) return `[${value.map((v) => formatValue(v)).join(', ')}]`
  if (typeof value === 'object' && !(typeof value === 'bigint')) return JSON.stringify(value)
  return String(value)
}
