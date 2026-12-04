// A scenario's TOML: the base text with the edits applied, written by
// changing only the edited values (decision 28c).
//
// The simple way, parse → change → print, loses everything a parser
// throws away: comments (Pico's file opens with 34 lines on where its
// numbers come from), blank lines, key order, and whether a number was
// written `2.0` or `2` (JavaScript has one number type). That's a bad file
// to commit upstream. So instead, each edited value's span in the text is
// replaced (src/toml/layout.ts finds it), and a key the base doesn't have
// is added after the last key of its section.
//
// Safety net: the result is parsed again and must equal what the simple
// way produces. If it doesn't (a TOML shape the scanner doesn't handle),
// the simple way's output is used instead, and `preserved` says so.
//
// This same text is what soundcalc computes from, so an exported file is
// exactly what produced the numbers on screen.

import { parse, stringify, type TomlTable, type TomlValue } from 'smol-toml'
import { applyOverrides, isZkvmTable, parseLookupKey, TABLE_PREFIX } from '../state/edits.ts'
import type { Overrides } from '../state/scenario.ts'
import { type Block, scanLayout, soundcalcBlocks } from './layout.ts'

export type Written = {
  text: string
  /** True when comments and formatting were kept; false when the text was reprinted. */
  preserved: boolean
}

const parseToml = (text: string) => parse(text, { integersAsBigInt: 'asNeeded' })

export function writeScenarioToml(baseText: string, overrides: Overrides): Written {
  // No edits: the base text itself, untouched (and nothing to parse).
  if (!Object.values(overrides).some((fields) => Object.keys(fields).length > 0)) {
    return { text: baseText, preserved: true }
  }
  const config = parseToml(baseText)
  const expected = applyOverrides(config, overrides)
  const edited = editInPlace(baseText, config, overrides)
  if (edited !== null && sameToml(parseToml(edited), expected)) return { text: edited, preserved: true }
  return { text: stringify(expected), preserved: false }
}

type Replace = { line: number; col: number; endLine: number; endCol: number; text: string }

function editInPlace(baseText: string, config: TomlTable, overrides: Overrides): string | null {
  const layout = scanLayout(baseText)
  if (!layout) return null
  const circuits = ((config.circuits ?? []) as TomlTable[]).filter(isTable)
  const blocks = soundcalcBlocks(
    layout,
    circuits.length,
    circuits.map((c) => (Array.isArray(c.lookups) ? c.lookups.length : 0)),
  )
  if (!blocks) return null

  const replaces: Replace[] = []
  const inserts = new Map<Block, string[]>()
  for (const [section, fields] of Object.entries(overrides)) {
    for (const [key, value] of Object.entries(fields)) {
      const target = findBlock(section, key, circuits, blocks)
      if (!target) return null
      const span = target.block.keys.find((k) => k.key === target.key)
      if (span) {
        replaces.push({ ...span, col: span.startCol, text: formatValue(value, span.raw) })
      } else {
        const list = inserts.get(target.block) ?? []
        list.push(`${target.key} = ${formatValue(value)}`)
        inserts.set(target.block, list)
      }
    }
  }

  const lines = [...layout.lines]
  // Bottom-up, so earlier positions stay valid while later ones change.
  type Op = { at: number; col: number; apply: () => void }
  const ops: Op[] = replaces.map((r) => ({
    at: r.line,
    col: r.col,
    apply: () => {
      const joined = lines[r.line].slice(0, r.col) + r.text + lines[r.endLine].slice(r.endCol)
      lines.splice(r.line, r.endLine - r.line + 1, joined)
    },
  }))
  for (const [block, added] of inserts) {
    const last = block.keys.at(-1)
    const after = last ? last.endLine : block.line
    const indent = last ? /^\s*/.exec(lines[last.line])![0] : ''
    ops.push({
      at: after,
      col: Infinity,
      apply: () => lines.splice(after + 1, 0, ...added.map((l) => indent + l)),
    })
  }
  ops.sort((a, b) => b.at - a.at || b.col - a.col)
  for (const op of ops) op.apply()
  return lines.join('\n')
}

function findBlock(
  section: string,
  key: string,
  circuits: TomlTable[],
  blocks: NonNullable<ReturnType<typeof soundcalcBlocks>>,
): { block: Block; key: string } | null {
  if (isZkvmTable(section)) {
    const block = blocks.tables.get(section.slice(TABLE_PREFIX.length))
    return block ? { block, key } : null
  }
  const index = circuits.findIndex((c) => c.name === section)
  if (index < 0) return null
  const lookup = parseLookupKey(key)
  if (!lookup) return { block: blocks.circuits[index].block, key }
  const lookups = (circuits[index].lookups ?? []) as TomlTable[]
  const j = lookups.findIndex((l) => l.name === lookup.lookup)
  return j < 0 ? null : { block: blocks.circuits[index].lookups[j], key: lookup.field }
}

/**
 * A value as TOML text, in soundcalc's own style, so an edited line looks
 * like its neighbours in a diff: lists as `[60, 31, 22, 17]` (the printer's
 * default is `[ 60, 31, 22, 17 ]`). A number replacing one written as a
 * float stays a float: `2.0`, not `2`, so an edit doesn't turn a float key
 * into an integer one.
 */
export function formatValue(value: TomlValue, previousRaw?: string): string {
  if (Array.isArray(value)) return `[${value.map((item) => formatValue(item)).join(', ')}]`
  if (typeof value === 'number' && Number.isInteger(value) && previousRaw && isFloatLiteral(previousRaw)) {
    return `${value}.0`
  }
  return stringify({ v: value }).replace(/^v = /, '').trimEnd()
}

export const isFloatLiteral = (raw: string) => /^[+-]?[\d_]*(\.[\d_]+([eE][+-]?\d+)?|[eE][+-]?\d+)$/.test(raw.trim())

/** Equal as data, ignoring key order (a key added in place sits elsewhere than one added by the parser's object). */
function sameToml(a: unknown, b: unknown): boolean {
  if (typeof a !== typeof b) return false
  if (Array.isArray(a)) return Array.isArray(b) && a.length === b.length && a.every((x, i) => sameToml(x, b[i]))
  if (a instanceof Date || b instanceof Date) return String(a) === String(b)
  if (typeof a === 'object' && a !== null && b !== null) {
    const ka = Object.keys(a)
    const kb = Object.keys(b as object)
    return (
      ka.length === kb.length &&
      ka.every((k) => sameToml((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]))
    )
  }
  return a === b
}

function isTable(value: unknown): value is TomlTable {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}
