// Where an edit lands in a zkVM's TOML. Edits are stored as
// Overrides: section → key → value. Three kinds of target:
//
//   circuit "Main",   key "num_queries"                → the circuit's own key
//   circuit "Main",   key "lookups/keccak/rows_L"      → a field of the lookup
//                                                         named "keccak" inside it
//   circuit "@swirl", key "logup_pow_bits"             → the zkVM-wide [swirl] table
//
// Lookup names are unique within a circuit and contain no "/" or "." (true
// for every preset; links that break this are rejected by the validator),
// so a path names exactly one place. Everything that reads or writes an
// edit (building the TOML, sweeps, compare, share links, backups) goes
// through these functions, so the three kinds behave the same everywhere.

import type { TomlTable } from 'smol-toml'
import type { Overrides, ParamValue } from './scenario.ts'

/** Prefix of a zkVM-wide table's pseudo circuit name: "@swirl" is [swirl]. */
export const TABLE_PREFIX = '@'
export const LOOKUP_PREFIX = 'lookups/'

export const isZkvmTable = (section: string) => section.startsWith(TABLE_PREFIX)

export type LookupKey = { lookup: string; field: string }
/** "lookups/keccak/rows_L" → { lookup: "keccak", field: "rows_L" }, else null. */
export function parseLookupKey(key: string): LookupKey | null {
  if (!key.startsWith(LOOKUP_PREFIX)) return null
  const rest = key.slice(LOOKUP_PREFIX.length)
  const slash = rest.lastIndexOf('/')
  return slash > 0 ? { lookup: rest.slice(0, slash), field: rest.slice(slash + 1) } : null
}
export const lookupKey = (lookup: string, field: string) => `${LOOKUP_PREFIX}${lookup}/${field}`

/** The table an edit writes into, and the key inside it; null if it doesn't exist. */
export function locate(config: TomlTable, section: string, key: string): { table: TomlTable; key: string } | null {
  if (isZkvmTable(section)) {
    const table = config[section.slice(TABLE_PREFIX.length)]
    return isTable(table) ? { table, key } : null
  }
  const circuit = ((config.circuits ?? []) as TomlTable[]).find((c) => c.name === section)
  if (!circuit) return null
  const path = parseLookupKey(key)
  if (!path) return { table: circuit, key }
  const lookup = ((circuit.lookups ?? []) as TomlTable[]).find((l) => l.name === path.lookup)
  return lookup ? { table: lookup, key: path.field } : null
}

/** A value as the TOML has it (undefined when absent). */
export function readEdit(config: TomlTable, section: string, key: string): ParamValue | undefined {
  const target = locate(config, section, key)
  return target ? target.table[target.key] : undefined
}

/**
 * A copy of the config with the overrides applied. The input is untouched
 * (structuredClone copies nested tables, including lookups).
 */
export function applyOverrides(config: TomlTable, overrides: Overrides): TomlTable {
  const copy = structuredClone(config)
  for (const [section, fields] of Object.entries(overrides)) {
    for (const [key, value] of Object.entries(fields)) {
      const target = locate(copy, section, key)
      if (!target) throw new Error(`No place for "${key}" in "${section}" in this preset`)
      target.table[target.key] = value
    }
  }
  return copy
}

function isTable(value: unknown): value is TomlTable {
  return typeof value === 'object' && value !== null && !Array.isArray(value) && !(value instanceof Date)
}
