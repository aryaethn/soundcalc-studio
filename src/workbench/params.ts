// The parameter form's model: which fields a circuit (or a zkVM-wide
// table) has, built from the preset's TOML plus the metadata in
// families.ts. Keys soundcalc doesn't read are listed separately,
// read-only: editing them would change nothing.

import type { TomlTable, TomlValue } from 'smol-toml'
import { isZkvmTable, lookupKey, TABLE_PREFIX } from '@/state/edits'
import { FAMILIES, type FieldSpec, LOOKUP_FIELDS, type RoundsSpec, STRUCTURAL, TABLES } from './families'

export type { FieldSpec } from './families'

export type FormField = {
  /** The key in the section; lookups use "lookups/<name>/<field>" (see edits.ts). */
  key: string
  spec: FieldSpec
  /** The preset's value; the documented default for an absent optional key; undefined if it inherits. */
  original: TomlValue | undefined
  /** True when we have no metadata and inferred the control from the value (shown read-only). */
  inferred: boolean
}

export type FormModel = {
  family: string
  hasMetadata: boolean
  /** Single fields, in the file's order, then documented optional ones. */
  fields: FormField[]
  rounds: { spec: RoundsSpec; fields: FormField[] } | null
  lookups: { name: string; fields: FormField[] }[]
  /** zkVM-wide tables shown with this circuit, e.g. "@zkevm" and "@swirl". */
  tables: { section: string; title: string; fields: FormField[] }[]
  /** In the file, but soundcalc doesn't read them. */
  unread: { key: string; value: TomlValue }[]
}

const circuitsOf = (config: TomlTable) => (config.circuits ?? []) as TomlTable[]

/** Fields of one table: the keys present, then optional keys with a default or an inherited value. */
function tableFields(table: TomlTable, specs: Record<string, FieldSpec>, prefix = ''): FormField[] {
  const fields: FormField[] = []
  for (const [key, spec] of Object.entries(specs)) {
    if (key in table) fields.push({ key: prefix + key, spec, original: table[key], inferred: false })
  }
  // Keep the file's order for present keys (Object.entries above follows the spec's).
  fields.sort(
    (a, b) =>
      Object.keys(table).indexOf(a.key.slice(prefix.length)) - Object.keys(table).indexOf(b.key.slice(prefix.length)),
  )
  for (const [key, spec] of Object.entries(specs)) {
    if (key in table) continue
    const fallback = 'default' in spec && spec.default !== undefined
    // Absent keys worth showing: a default, an inherited value, an optional
    // choice, or a field that matters only under a condition (shown empty).
    if (fallback || spec.inherits || spec.showIf || (spec.kind === 'select' && spec.optional))
      fields.push({
        key: prefix + key,
        spec,
        original: fallback ? (spec as { default: TomlValue }).default : undefined,
        inferred: false,
      })
  }
  return fields
}

/** The form for one circuit, with the zkVM-wide tables it reads. */
export function buildFormModel(config: TomlTable, circuitName: string): FormModel | null {
  const section = circuitsOf(config).find((c) => c.name === circuitName)
  if (!section) return null
  const family = String(section.protocol_family ?? 'unknown')
  const familySpec = FAMILIES[family]
  const unread: FormModel['unread'] = []

  if (!familySpec) {
    // A family soundcalc added after this Studio was built: show what's
    // there, read-only (the contract test fails before this ships).
    const fields = Object.entries(section)
      .filter(([key]) => !STRUCTURAL.has(key))
      .map(([key, value]) => ({
        key,
        spec: { kind: 'readonly', label: key } as FieldSpec,
        original: value,
        inferred: true,
      }))
    return { family, hasMetadata: false, fields, rounds: null, lookups: [], tables: [], unread }
  }

  for (const [key, value] of Object.entries(section)) {
    if (!STRUCTURAL.has(key) && !(key in familySpec.fields)) unread.push({ key, value })
  }
  const all = tableFields(section, familySpec.fields)
  const roundKeys = new Set(
    familySpec.rounds
      ? [
          familySpec.rounds.count,
          ...familySpec.rounds.each,
          ...familySpec.rounds.between,
          familySpec.rounds.perStep?.key,
        ]
      : [],
  )
  const lookups = ((section.lookups ?? []) as TomlTable[]).map((lookup) => {
    const name = String(lookup.name)
    for (const [key, value] of Object.entries(lookup)) {
      if (key !== 'name' && !(key in LOOKUP_FIELDS)) unread.push({ key: lookupKey(name, key), value })
    }
    return { name, fields: tableFields(lookup, LOOKUP_FIELDS, lookupKey(name, '')) }
  })
  const tables = ['zkevm', ...(familySpec.tables ?? [])].flatMap((name) => {
    const table = config[name]
    if (typeof table !== 'object' || table === null || Array.isArray(table)) return []
    return [
      {
        section: TABLE_PREFIX + name,
        title: TABLES[name].title,
        fields: tableFields(table as TomlTable, TABLES[name].fields),
      },
    ]
  })

  return {
    family,
    hasMetadata: true,
    fields: all.filter((f) => !roundKeys.has(f.key)),
    rounds: familySpec.rounds ? { spec: familySpec.rounds, fields: all.filter((f) => roundKeys.has(f.key)) } : null,
    lookups,
    tables,
    unread,
  }
}

/**
 * Every editable field of a section ("Main" or "@swirl"): its own, its
 * rounds' lists and its lookups' fields. null if the section doesn't exist.
 * Used to validate links and backups, to label edits, and to offer sweeps.
 */
export function fieldsFor(config: TomlTable, section: string): FormField[] | null {
  if (isZkvmTable(section)) {
    const name = section.slice(TABLE_PREFIX.length)
    const table = config[name]
    if (!TABLES[name] || typeof table !== 'object' || table === null || Array.isArray(table)) return null
    return tableFields(table as TomlTable, TABLES[name].fields)
  }
  const model = buildFormModel(config, section)
  if (!model) return null
  return [...model.fields, ...(model.rounds?.fields ?? []), ...model.lookups.flatMap((l) => l.fields)].filter(
    (f) => !f.inferred,
  )
}

/** A field's label with where it lives: "Main · FRI queries", "Main · keccak · Grinding", "Whole zkVM · Field". */
export function fieldLabel(config: TomlTable | undefined, section: string, key: string): string {
  const field = config ? fieldsFor(config, section)?.find((f) => f.key === key) : undefined
  const where = isZkvmTable(section) ? (TABLES[section.slice(1)]?.title ?? section) : section
  const lookup = key.startsWith('lookups/') ? key.split('/')[1] : null
  return [where, lookup, field?.spec.label ?? key].filter(Boolean).join(' · ')
}

// ---- Light checks (19d): type and range only. soundcalc judges combinations. ----

/** Parse a typed number; returns the number or an error message. */
export function parseFieldNumber(text: string, spec: FieldSpec): number | string {
  const trimmed = text.trim()
  if (trimmed === '') return 'Enter a number.'
  const n = Number(trimmed)
  if (!Number.isFinite(n)) return 'Not a number.'
  if (spec.kind === 'int' || spec.kind === 'intList' || spec.kind === 'intMatrix') {
    if (!Number.isInteger(n)) return 'Must be a whole number.'
    if (n < spec.min) return `Must be at least ${spec.min}.`
  }
  if (spec.kind === 'log2') {
    if (!Number.isInteger(n)) return 'Must be a whole number.'
    if (n < spec.min || n > spec.max) return `Must be between ${spec.min} and ${spec.max}.`
  }
  if (spec.kind === 'float') {
    if (n < spec.min || n > spec.max) return `Must be between ${spec.min} and ${spec.max}.`
  }
  return n
}

export { sameValue } from '@/state/values'

/** A value as text for read-only display and "Preset: …" hints. */
export function formatValue(value: TomlValue | undefined, spec?: FieldSpec): string {
  if (value === undefined) return '–'
  if (spec?.kind === 'blowup' && typeof value === 'number') return `blowup ${Math.round(1 / value)} (ρ = ${value})`
  if (spec?.kind === 'log2' && typeof value === 'number')
    return `${value} (2^${value} = ${(2 ** value).toLocaleString('en-US')})`
  if (spec?.kind === 'select') return spec.options.find((o) => o.value === value)?.label ?? String(value)
  if (Array.isArray(value)) return `[${value.map((v) => formatValue(v)).join(', ')}]`
  if (typeof value === 'object' && !(typeof value === 'bigint')) return JSON.stringify(value)
  return String(value)
}
