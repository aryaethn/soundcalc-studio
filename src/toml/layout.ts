// Where things are in a TOML text: each table header's line and, for every
// `key = value`, the exact span of the value (which can run over several
// lines, like a multi-line array).
//
// A TOML parser gives values but forgets where they were written. The
// Studio needs positions twice:
//   - to edit a scenario's TOML by rewriting only the changed values,
//     keeping comments and formatting (src/toml/write.ts);
//   - to point at a line when imported TOML is invalid (src/imports/validate.ts).
//
// This is not a full TOML parser, and doesn't need to be: it recognizes
// the plain shapes soundcalc's files use ([table], [[array.of.tables]],
// bare `key = value`) and returns null for anything else (dotted or quoted
// keys, ...). Callers then fall back to the parsed values alone. The parser
// (smol-toml) stays the judge of what the text means.

export type ValueSpan = {
  key: string
  /** Line (0-based) and column where the value starts. */
  line: number
  startCol: number
  /** Line and column just past the value's last character (comments excluded). */
  endLine: number
  endCol: number
  /** The value as written. */
  raw: string
}

export type Block = {
  /** The header's dotted name ("zkevm", "circuits", "circuits.lookups"), "" before any header. */
  path: string
  /** [[...]]: one element of an array of tables. */
  array: boolean
  /** The header's line, -1 for the part before any header. */
  line: number
  keys: ValueSpan[]
}

export type Layout = { lines: string[]; blocks: Block[] }

const BARE = '[A-Za-z0-9_-]+'
const ARRAY_HEADER = new RegExp(`^\\[\\[\\s*(${BARE}(?:\\s*\\.\\s*${BARE})*)\\s*\\]\\]\\s*(?:#.*)?$`)
const TABLE_HEADER = new RegExp(`^\\[\\s*(${BARE}(?:\\s*\\.\\s*${BARE})*)\\s*\\]\\s*(?:#.*)?$`)
const KEY = new RegExp(`^(${BARE})\\s*=\\s*`)

export function scanLayout(text: string): Layout | null {
  const lines = text.split('\n')
  const blocks: Block[] = [{ path: '', array: false, line: -1, keys: [] }]
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    const trimmed = line.trim()
    if (trimmed === '' || trimmed.startsWith('#')) continue
    const header = ARRAY_HEADER.exec(trimmed) ?? TABLE_HEADER.exec(trimmed)
    if (trimmed.startsWith('[')) {
      if (!header) return null
      blocks.push({ path: header[1].replace(/\s+/g, ''), array: trimmed.startsWith('[['), line: i, keys: [] })
      continue
    }
    const indent = line.length - line.trimStart().length
    const key = KEY.exec(line.slice(indent))
    if (!key) return null // dotted or quoted key, or not TOML at all
    const startCol = indent + key[0].length
    const end = valueEnd(lines, i, startCol)
    if (!end) return null
    blocks.at(-1)!.keys.push({
      key: key[1],
      line: i,
      startCol,
      endLine: end.line,
      endCol: end.col,
      raw: slice(lines, i, startCol, end.line, end.col),
    })
    i = end.line
  }
  return { lines, blocks }
}

/**
 * Where a value ends: after its last character outside comments, once
 * every bracket opened inside it is closed. Strings are skipped as a
 * whole, so a "#" or "]" inside quotes doesn't count.
 */
function valueEnd(lines: string[], line: number, col: number): { line: number; col: number } | null {
  let depth = 0
  let last: { line: number; col: number } | null = null
  for (let i = line; i < lines.length; i++) {
    const text = lines[i]
    let j = i === line ? col : 0
    while (j < text.length) {
      const c = text[j]
      if (c === '#') break
      if (c === '"' || c === "'") {
        const close = stringEnd(text, j)
        if (close < 0) return null // unclosed, or a multi-line string: not supported
        j = close
        last = { line: i, col: j }
        continue
      }
      if (c === '[' || c === '{') depth++
      if (c === ']' || c === '}') depth--
      if (c !== ' ' && c !== '\t' && c !== '\r') last = { line: i, col: j + 1 }
      j++
    }
    if (depth === 0) return last
    if (depth < 0) return null
  }
  return null
}

/** Index just past the string starting at `start`, or -1. */
function stringEnd(text: string, start: number): number {
  const quote = text[start]
  if (text.startsWith(quote.repeat(3), start)) return -1
  for (let j = start + 1; j < text.length; j++) {
    if (quote === '"' && text[j] === '\\') j++
    else if (text[j] === quote) return j + 1
  }
  return -1
}

function slice(lines: string[], line: number, col: number, endLine: number, endCol: number): string {
  if (line === endLine) return lines[line].slice(col, endCol)
  return [lines[line].slice(col), ...lines.slice(line + 1, endLine), lines[endLine].slice(0, endCol)].join('\n')
}

/**
 * The blocks of soundcalc's structure, matched with the parsed config by
 * position: the i-th [[circuits]] header is config.circuits[i], and the
 * [[circuits.lookups]] headers after it (before the next circuit) are its
 * lookups, in order. Null when the counts don't match (circuits written as
 * inline tables, say).
 */
export type SoundcalcBlocks = {
  tables: Map<string, Block>
  circuits: { block: Block; lookups: Block[] }[]
}

export function soundcalcBlocks(layout: Layout, circuitCount: number, lookupCounts: number[]): SoundcalcBlocks | null {
  const tables = new Map<string, Block>()
  const circuits: SoundcalcBlocks['circuits'] = []
  for (const block of layout.blocks) {
    if (block.path === 'circuits' && block.array) circuits.push({ block, lookups: [] })
    else if (block.path === 'circuits.lookups' && block.array) {
      const parent = circuits.at(-1)
      if (!parent) return null
      parent.lookups.push(block)
    } else if (!block.array && block.path !== '') tables.set(block.path, block)
  }
  if (circuits.length !== circuitCount) return null
  if (circuits.some((c, i) => c.lookups.length !== lookupCounts[i])) return null
  return { tables, circuits }
}
