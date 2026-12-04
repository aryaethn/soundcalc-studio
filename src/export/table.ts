// Tables for export (decision 29b): what a table contains, separate from
// how it's written. Each exportable table has a small builder that turns
// results into TableModels; the writers below turn any TableModel into
// Markdown, LaTeX or CSV. Three formats cost three writers, not three
// copies of every table, and nothing from the screen (markers, colors,
// screen-reader text) can leak into a paper.

export type Cell = string | number | null

export type TableModel = {
  /** Heading above the table (Markdown), its \caption (LaTeX). */
  title: string
  /** `signed`: differences, written +3 / −2 (CSV keeps plain numbers). */
  columns: { label: string; numeric?: boolean; signed?: boolean }[]
  rows: Cell[][]
  /** Row indexes that start a new block (a rule before them): e.g. the total. */
  ruleBefore?: number[]
  /** Lines after the table: units, source, soundcalc commit. */
  notes?: string[]
  /**
   * When several tables go into one CSV file, a leading column tells their
   * rows apart: { label: 'circuit', value: 'Main' }.
   */
  group?: { label: string; value: string }
}

export type TableFormat = 'markdown' | 'latex' | 'csv'

export const EXTENSIONS: Record<TableFormat, string> = { markdown: 'md', latex: 'tex', csv: 'csv' }

/**
 * Numbers as soundcalc's own reports write them: whole numbers as they are,
 * others with one decimal. CSV keeps full precision, for analysis.
 */
function formatCell(cell: Cell, format: TableFormat, signed = false): string {
  if (cell === null) return format === 'csv' ? '' : format === 'latex' ? '--' : '—'
  if (typeof cell !== 'number') return cell
  if (format === 'csv') return String(cell)
  const text = Number.isInteger(cell) ? String(Math.abs(cell)) : Math.abs(cell).toFixed(1)
  const sign = cell < 0 ? '−' : signed && cell > 0 ? '+' : ''
  // LaTeX: a minus sign is math, not a hyphen.
  if (format === 'latex') return sign ? `$${sign === '−' ? '-' : '+'}${text}$` : text
  return sign + text
}

export function writeTables(tables: TableModel[], format: TableFormat): string {
  switch (format) {
    case 'markdown':
      return tables.map(markdown).join('\n')
    case 'latex':
      return '% Exported from soundcalc Studio. Needs \\usepackage{booktabs}.\n\n' + tables.map(latex).join('\n')
    case 'csv':
      return csv(tables)
  }
}

// ---- Markdown (GitHub-flavored, as on ethresear.ch and in soundcalc's reports) ----

function markdown(table: TableModel): string {
  const escape = (text: string) => text.replace(/\|/g, '\\|')
  const line = (cells: string[]) => `| ${cells.join(' | ')} |`
  return [
    `### ${table.title}`,
    '',
    line(table.columns.map((c) => escape(c.label))),
    // "---:" right-aligns a column: numbers line up on their last digit.
    line(table.columns.map((c) => (c.numeric ? '---:' : '---'))),
    ...table.rows.map((row) =>
      line(row.map((cell, i) => escape(formatCell(cell, 'markdown', table.columns[i]?.signed)))),
    ),
    ...(table.notes?.length ? ['', ...table.notes] : []),
    '',
  ].join('\n')
}

// ---- LaTeX (booktabs) ----

/** LaTeX's special characters, each replaced by a command that prints it. */
const LATEX_SPECIAL: Record<string, string> = {
  '\\': '\\textbackslash{}',
  '&': '\\&',
  '%': '\\%',
  $: '\\$',
  '#': '\\#',
  _: '\\_',
  '{': '\\{',
  '}': '\\}',
  '~': '\\textasciitilde{}',
  '^': '\\textasciicircum{}',
}
/**
 * Characters the Studio's labels use that pdfLaTeX can't print as they are
 * (field names like Goldilocks³, log₂, Δ, typographic quotes).
 */
const LATEX_UNICODE: Record<string, string> = {
  '²': '\\textsuperscript{2}',
  '³': '\\textsuperscript{3}',
  '⁴': '\\textsuperscript{4}',
  '⁵': '\\textsuperscript{5}',
  '⁶': '\\textsuperscript{6}',
  '₂': '\\textsubscript{2}',
  Δ: '$\\Delta$',
  '−': '$-$',
  '–': '--',
  '—': '---',
  '×': '$\\times$',
  '≤': '$\\le$',
  '’': "'",
  '‘': '`',
  '“': '``',
  '”': "''",
  ρ: '$\\rho$',
}
export const escapeLatex = (text: string) =>
  text.replace(/[\\&%$#_{}~^]/g, (c) => LATEX_SPECIAL[c]).replace(/[²³⁴⁵⁶₂Δ−–—×≤’‘“”ρ]/g, (c) => LATEX_UNICODE[c])

function latex(table: TableModel): string {
  const row = (cells: string[]) => `    ${cells.join(' & ')} \\\\`
  const rules = new Set(table.ruleBefore ?? [])
  return [
    '\\begin{table}',
    '  \\centering',
    `  \\caption{${escapeLatex(table.title)}}`,
    `  \\begin{tabular}{${table.columns.map((c) => (c.numeric ? 'r' : 'l')).join('')}}`,
    '    \\toprule',
    row(table.columns.map((c) => escapeLatex(c.label))),
    '    \\midrule',
    ...table.rows.flatMap((cells, i) => [
      ...(rules.has(i) ? ['    \\midrule'] : []),
      row(
        cells.map((cell, j) => {
          const text = formatCell(cell, 'latex', table.columns[j]?.signed)
          // Numbers came out of formatCell ready for LaTeX ($−2$); text is escaped.
          return typeof cell === 'number' ? text : escapeLatex(text)
        }),
      ),
    ]),
    '    \\bottomrule',
    '  \\end{tabular}',
    ...(table.notes ?? []).map((note) => `  % ${note}`),
    '\\end{table}',
    '',
  ].join('\n')
}

// ---- CSV (RFC 4180) ----

/** A field is quoted when it holds a comma, a quote or a line break; quotes inside are doubled. */
const csvField = (text: string) => (/[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text)

/**
 * One CSV file. Several tables are merged into one: their columns are
 * united by label, and the group column (e.g. "circuit") says which table
 * each row came from. A cell a table doesn't have stays empty.
 */
function csv(tables: TableModel[]): string {
  const labels = [...new Set(tables.flatMap((t) => t.columns.map((c) => c.label)))]
  const groupLabel = tables.length > 1 ? (tables[0].group?.label ?? 'table') : null
  const lines = [[...(groupLabel ? [groupLabel] : []), ...labels].map(csvField).join(',')]
  for (const table of tables) {
    const index = new Map(table.columns.map((c, i) => [c.label, i]))
    for (const row of table.rows) {
      const cells = labels.map((label) => {
        const i = index.get(label)
        return i === undefined ? '' : formatCell(row[i], 'csv')
      })
      if (groupLabel) cells.unshift(table.group?.value ?? table.title)
      lines.push(cells.map(csvField).join(','))
    }
  }
  return lines.join('\n') + '\n'
}
