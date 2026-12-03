// A scenario = a preset's TOML + the user's overrides on top of it.
// The overrides are the only thing stored; the edited TOML is rebuilt from
// them whenever it's needed.

import { parse, stringify, type TomlTable, type TomlValue } from 'smol-toml'

/** A parameter value as TOML can hold it (number, string, bool, array, ...). */
export type ParamValue = TomlValue

/** circuit name → parameter key → new value. Only changed fields appear. */
export type Overrides = Record<string, Record<string, ParamValue>>

/**
 * Parse TOML text. Integers too large for a JavaScript number become BigInt
 * so they survive the round trip exactly.
 *
 * Known limit: JavaScript has one number type, so a TOML float written as
 * a whole number (`x = 2.0`) comes back as `2` and is written as an integer.
 * No current preset has one; TOML import (v1) needs to handle it.
 */
export function parseToml(text: string): TomlTable {
  return parse(text, { integersAsBigInt: 'asNeeded' })
}

/** The preset's TOML with the overrides applied, ready for soundcalc. */
export function buildScenarioToml(presetToml: string, overrides: Overrides): string {
  const config = parseToml(presetToml)
  const circuits = (config.circuits ?? []) as TomlTable[]
  for (const [circuitName, fields] of Object.entries(overrides)) {
    const section = circuits.find((c) => c.name === circuitName)
    if (!section) throw new Error(`No circuit named "${circuitName}" in this preset`)
    Object.assign(section, fields)
  }
  return stringify(config)
}

/**
 * For sweeps: the scenario reduced to its [zkevm] header and one circuit,
 * then one TOML text per point with that circuit's values replaced. Parsed
 * once; each point only re-serializes one small section.
 */
export function sweepPointBuilder(
  scenarioToml: string,
  circuitName: string,
): (values: Record<string, ParamValue>) => string {
  const config = parseToml(scenarioToml)
  const section = ((config.circuits ?? []) as TomlTable[]).find((c) => c.name === circuitName)
  if (!section) throw new Error(`No circuit named "${circuitName}" in this scenario`)
  return (values) => stringify({ ...config, circuits: [{ ...section, ...values }] })
}
