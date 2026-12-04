// A scenario = a base TOML (a preset's, or an imported file) + the user's
// overrides on top of it.
// The overrides are the only thing stored; the edited TOML is rebuilt from
// them whenever it's needed.

import { parse, stringify, type TomlTable, type TomlValue } from 'smol-toml'
import { writeScenarioToml } from '../toml/write.ts'
import { applyOverrides } from './edits.ts'

/** A parameter value as TOML can hold it (number, string, bool, array, ...). */
export type ParamValue = TomlValue

/**
 * circuit name → parameter key → new value. Only changed fields appear.
 * Keys can also address a lookup or a zkVM-wide table: see edits.ts.
 */
export type Overrides = Record<string, Record<string, ParamValue>>

/**
 * Parse TOML text. Integers too large for a JavaScript number become BigInt
 * so they survive the round trip exactly.
 *
 * JavaScript has one number type, so a TOML float written as a whole
 * number (`x = 2.0`) comes back as `2`. Writing never goes through these
 * values for keys that weren't edited (src/toml/write.ts), so `2.0` stays.
 */
export function parseToml(text: string): TomlTable {
  return parse(text, { integersAsBigInt: 'asNeeded' })
}

/**
 * The base's TOML with the overrides applied, ready for soundcalc: only the
 * edited values are rewritten, so comments and formatting survive (see
 * src/toml/write.ts). The same text is what "Export TOML" downloads.
 */
export function buildScenarioToml(baseToml: string, overrides: Overrides): string {
  return writeScenarioToml(baseToml, overrides).text
}

/**
 * For sweeps: the scenario reduced to its [zkevm] header (and any other
 * zkVM-wide tables) and one circuit, then one TOML text per point with that
 * circuit's values replaced. Parsed once; each point copies and
 * re-serializes only that small config.
 */
export function sweepPointBuilder(
  scenarioToml: string,
  circuitName: string,
): (values: Record<string, ParamValue>) => string {
  const config = parseToml(scenarioToml)
  const section = ((config.circuits ?? []) as TomlTable[]).find((c) => c.name === circuitName)
  if (!section) throw new Error(`No circuit named "${circuitName}" in this scenario`)
  const oneCircuit = { ...config, circuits: [section] }
  return (values) => stringify(applyOverrides(oneCircuit, { [circuitName]: values }))
}
