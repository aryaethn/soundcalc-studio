// Checks an imported TOML file before soundcalc sees it (decision 28b),
// reporting every problem at once with its line, instead of soundcalc's
// first error with no line.
//
//   1. Syntax: the TOML parser's error, with line and column.
//   2. Structure, against the same metadata the forms use
//      (src/workbench/families.ts, kept in sync with soundcalc's loader by
//      the contract test): known protocol family, required keys present,
//      values of the right type. Keys soundcalc doesn't read are warnings.
//   3. soundcalc's own run comes after, in check.ts.
//
// Line numbers come from src/toml/layout.ts. If the file uses a TOML shape
// that scanner doesn't handle, the checks still run, without lines.

import { parse, TomlError, type TomlTable, type TomlValue } from 'smol-toml'
import { type Block, scanLayout, type SoundcalcBlocks, soundcalcBlocks } from '../toml/layout.ts'
import { isFloatLiteral } from '../toml/write.ts'
import { FAMILIES, type FieldSpec, LOOKUP_FIELDS, LOOKUP_REQUIRED, STRUCTURAL, TABLES } from '../workbench/families.ts'

export type Problem = {
  severity: 'error' | 'warning'
  /** 1-based, as editors show it; null when unknown. */
  line: number | null
  column?: number
  message: string
}

export type Validated = {
  problems: Problem[]
  /** The parsed file, when it parsed. */
  config?: TomlTable
}

export const hasErrors = (problems: Problem[]) => problems.some((p) => p.severity === 'error')

export function validateToml(text: string): Validated {
  let config: TomlTable
  try {
    config = parse(text, { integersAsBigInt: 'asNeeded' })
  } catch (error) {
    if (error instanceof TomlError) {
      return {
        problems: [
          { severity: 'error', line: error.line, column: error.column, message: error.message.split('\n')[0] },
        ],
      }
    }
    throw error
  }

  const problems: Problem[] = []
  const error = (line: number | null, message: string) => problems.push({ severity: 'error', line, message })
  const warn = (line: number | null, message: string) => problems.push({ severity: 'warning', line, message })
  // Keys soundcalc doesn't read repeat in every circuit (ZisK: hundreds),
  // so they're reported once per key: where it first appears, and how often.
  const unread = new Map<string, { line: number | null; where: string; count: number }>()

  const circuits = Array.isArray(config.circuits) ? config.circuits : []
  const tables = circuits.filter(isTable)
  const layout = scanLayout(text)
  const blocks: SoundcalcBlocks | null = layout
    ? soundcalcBlocks(
        layout,
        tables.length,
        tables.map((c) => (Array.isArray(c.lookups) ? c.lookups.length : 0)),
      )
    : null
  const headerLine = (block: Block | undefined) => (block && block.line >= 0 ? block.line + 1 : null)
  const keyLine = (block: Block | undefined, key: string) => {
    const span = block?.keys.find((k) => k.key === key)
    return span ? span.line + 1 : headerLine(block)
  }
  const raw = (block: Block | undefined, key: string) => block?.keys.find((k) => k.key === key)?.raw

  // ---- [zkevm] ----
  const zkevm = config.zkevm
  const zkevmBlock = blocks?.tables.get('zkevm')
  if (!isTable(zkevm)) {
    error(null, 'No [zkevm] table: soundcalc needs one, with name, field and hash_size_bits.')
  } else {
    if (typeof zkevm.name !== 'string' || zkevm.name === '')
      error(keyLine(zkevmBlock, 'name'), '[zkevm] needs a name (a string).')
    checkSection(zkevm, TABLES.zkevm.fields, Object.keys(TABLES.zkevm.fields), TABLES.zkevm.extra ?? [], {
      block: zkevmBlock,
      where: '[zkevm]',
    })
  }

  // ---- [[circuits]] ----
  if (!Array.isArray(config.circuits) || config.circuits.length === 0) {
    error(null, 'No [[circuits]]: soundcalc needs at least one circuit.')
  } else if (tables.length !== circuits.length) {
    error(null, '`circuits` must be a list of tables ([[circuits]] sections).')
  }
  const seen = new Map<string, number>()
  let needsSwirl = false
  tables.forEach((circuit, i) => {
    const block = blocks?.circuits[i].block
    const name = typeof circuit.name === 'string' ? circuit.name : null
    const where = name ? `Circuit “${name}”` : `Circuit ${i + 1}`
    if (!name) error(headerLine(block), `${where} has no name.`)
    else if (seen.has(name))
      error(
        headerLine(block),
        `Two circuits are named “${name}” (also circuit ${seen.get(name)! + 1}): the Studio tells circuits apart by name.`,
      )
    else seen.set(name, i)

    const family = circuit.protocol_family
    const spec = typeof family === 'string' ? FAMILIES[family] : undefined
    if (!spec) {
      error(
        keyLine(block, 'protocol_family'),
        family === undefined
          ? `${where} has no protocol_family.`
          : `${where}: unknown protocol_family “${String(family)}” (soundcalc knows ${Object.keys(FAMILIES).join(', ')}).`,
      )
      return
    }
    if (family === 'SWIRL') needsSwirl = true
    checkSection(circuit, spec.fields, spec.required, [...STRUCTURAL], { block, where })

    // Lookups
    if (circuit.lookups === undefined) return
    const lookups = Array.isArray(circuit.lookups) ? circuit.lookups : []
    if (!Array.isArray(circuit.lookups) || !lookups.every(isTable)) {
      error(keyLine(block, 'lookups'), `${where}: lookups must be [[circuits.lookups]] sections.`)
      return
    }
    const names = new Set<string>()
    lookups.forEach((lookup, j) => {
      const lookupBlock = blocks?.circuits[i].lookups[j]
      const lookupName = typeof lookup.name === 'string' ? lookup.name : null
      const lookupWhere = `${where}, lookup ${lookupName ? `“${lookupName}”` : j + 1}`
      if (!lookupName) error(headerLine(lookupBlock), `${lookupWhere} has no name.`)
      else if (names.has(lookupName)) error(headerLine(lookupBlock), `${lookupWhere}: two lookups have this name.`)
      else if (/[/.]/.test(lookupName))
        error(headerLine(lookupBlock), `${lookupWhere}: the Studio needs lookup names without “/” or “.”.`)
      if (lookupName) names.add(lookupName)
      checkSection(lookup, LOOKUP_FIELDS, LOOKUP_REQUIRED, ['name'], { block: lookupBlock, where: lookupWhere })
    })
  })

  // ---- [swirl] ----
  const swirlBlock = blocks?.tables.get('swirl')
  if (isTable(config.swirl)) {
    checkSection(config.swirl, TABLES.swirl.fields, Object.keys(TABLES.swirl.fields), [], {
      block: swirlBlock,
      where: '[swirl]',
    })
  } else if (needsSwirl) {
    error(null, 'SWIRL circuits need a [swirl] table (logup_max_interaction_count, …).')
  }

  // ---- Anything else ----
  for (const key of Object.keys(config)) {
    if (key === 'zkevm' || key === 'circuits' || key === 'swirl') continue
    const block = blocks?.tables.get(key)
    warn(block ? headerLine(block) : keyLine(layout?.blocks[0], key), `“${key}” is not read by soundcalc.`)
  }

  for (const [key, { line, where, count }] of unread) {
    warn(
      line,
      count === 1
        ? `${where}: ${key} is not read by soundcalc (ignored).`
        : `${key} is not read by soundcalc (ignored), in ${count} sections; first in ${where}.`,
    )
  }

  problems.sort((a, b) => (a.line ?? 0) - (b.line ?? 0))
  return { problems, config }

  /** One table's keys: required ones present, known ones well-typed, unknown ones flagged. */
  function checkSection(
    table: TomlTable,
    fields: Record<string, FieldSpec>,
    required: string[],
    alsoKnown: string[],
    { block, where }: { block: Block | undefined; where: string },
  ) {
    for (const key of required) {
      if (!(key in table)) error(headerLine(block), `${where} is missing ${key} (required by soundcalc).`)
    }
    for (const [key, value] of Object.entries(table)) {
      const spec = fields[key]
      if (!spec) {
        if (alsoKnown.includes(key)) continue
        const seenKey = unread.get(key)
        if (seenKey) seenKey.count++
        else unread.set(key, { line: keyLine(block, key), where, count: 1 })
        continue
      }
      const problem = typeProblem(spec, value, raw(block, key))
      if (problem) error(keyLine(block, key), `${where}: ${key} ${problem}`)
    }
  }
}

const isInt = (v: unknown): v is number | bigint => typeof v === 'bigint' || Number.isInteger(v)
const isPow2 = (v: unknown) => isInt(v) && Number(v) > 0 && (Number(v) & (Number(v) - 1)) === 0
/** `2.0` parses to the number 2, but Python reads it as a float: an integer key must be written without a point. */
const looksFloat = (raw: string | undefined) => raw !== undefined && /\d\.\d|\d[eE]/.test(raw)

/** Why a value doesn't fit its field, or null. */
function typeProblem(spec: FieldSpec, value: TomlValue, raw: string | undefined): string | null {
  switch (spec.kind) {
    case 'int':
    case 'log2':
      if (!isInt(value)) return 'must be a whole number.'
      if (raw && isFloatLiteral(raw)) return `is written as a float (${raw.trim()}); soundcalc needs a whole number.`
      return null
    case 'float':
      return typeof value === 'number' || typeof value === 'bigint' ? null : 'must be a number.'
    case 'blowup':
      return typeof value === 'number' && value > 0 && value <= 1 ? null : 'must be a rate between 0 and 1 (1/blowup).'
    case 'pow2':
      return isPow2(value) ? null : 'must be a power of two.'
    case 'bool':
      return typeof value === 'boolean' ? null : 'must be true or false.'
    case 'select':
      return spec.options.some((o) => o.value === value)
        ? null
        : `must be one of ${spec.options.map((o) => `“${o.value}”`).join(', ')}.`
    case 'intList':
      if (!Array.isArray(value) || !value.every(isInt)) return 'must be a list of whole numbers.'
      return looksFloat(raw) ? 'has floats in it; soundcalc needs whole numbers.' : null
    case 'pow2List':
      return Array.isArray(value) && value.every(isPow2) ? null : 'must be a list of powers of two.'
    case 'intMatrix':
      if (!Array.isArray(value) || !value.every((row) => Array.isArray(row) && row.every(isInt)))
        return 'must be a list of lists of whole numbers.'
      return looksFloat(raw) ? 'has floats in it; soundcalc needs whole numbers.' : null
    case 'readonly':
      return null
  }
}

function isTable(value: unknown): value is TomlTable {
  return typeof value === 'object' && value !== null && !Array.isArray(value) && !(value instanceof Date)
}
