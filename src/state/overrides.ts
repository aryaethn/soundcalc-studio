// Comparing edits: "is the draft still equal to what was saved?", "which
// parameters differ between two scenarios?". Pure functions over Overrides.

import type { TomlTable } from 'smol-toml'
import { sameValue } from '@/workbench/params'
import type { Overrides, ParamValue } from './scenario'

/** Number of edited parameters. */
export function countEdits(overrides: Overrides): number {
  return Object.values(overrides).reduce((n, fields) => n + Object.keys(fields).length, 0)
}

/** A (circuit, parameter) pair, the unit of an edit. */
export type ParamRef = { circuit: string; key: string }

/** Every (circuit, parameter) edited in at least one of these. */
export function editedParams(...all: Overrides[]): ParamRef[] {
  const seen = new Set<string>()
  const refs: ParamRef[] = []
  for (const overrides of all) {
    for (const [circuit, fields] of Object.entries(overrides)) {
      for (const key of Object.keys(fields)) {
        const id = `${circuit}\u0000${key}`
        if (!seen.has(id)) {
          seen.add(id)
          refs.push({ circuit, key })
        }
      }
    }
  }
  return refs
}

/** The preset's own value of a parameter (undefined if the circuit or key is absent). */
export function presetValue(config: TomlTable, { circuit, key }: ParamRef): ParamValue | undefined {
  const section = ((config.circuits ?? []) as TomlTable[]).find((c) => c.name === circuit)
  return section?.[key]
}

/** What soundcalc will use: the edit if there is one, else the preset's value. */
export function effectiveValue(config: TomlTable, overrides: Overrides, ref: ParamRef): ParamValue | undefined {
  return overrides[ref.circuit]?.[ref.key] ?? presetValue(config, ref)
}

/** The parameters whose effective values differ between two scenarios of the same preset. */
export function differingParams(config: TomlTable, a: Overrides, b: Overrides): ParamRef[] {
  return editedParams(a, b).filter((ref) => !sameValue(effectiveValue(config, a, ref), effectiveValue(config, b, ref)))
}

/** Same edits? Compared by effective value, so editing a field back to the preset's value doesn't count. */
export function sameEdits(config: TomlTable, a: Overrides, b: Overrides): boolean {
  return differingParams(config, a, b).length === 0
}

/** `overrides` with one parameter set (a new object; the input is untouched). */
export function withParam(overrides: Overrides, { circuit, key }: ParamRef, value: ParamValue): Overrides {
  return { ...overrides, [circuit]: { ...overrides[circuit], [key]: value } }
}

/**
 * Same overrides, structurally. Enough to tell whether the draft differs
 * from its saved scenario: the form never stores an edit equal to the
 * preset's value, so equal scenarios have equal overrides.
 */
export function sameOverrides(a: Overrides, b: Overrides): boolean {
  const refs = editedParams(a, b)
  return refs.every((ref) => sameValue(a[ref.circuit]?.[ref.key], b[ref.circuit]?.[ref.key]))
}
