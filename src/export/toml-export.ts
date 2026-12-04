// A scenario as a soundcalc TOML file (decision 28f): the base's text with
// the edits written in place (src/toml/write.ts), so comments and
// formatting survive, plus one comment line saying where it came from.

import { writeScenarioToml } from '@/toml/write'
import type { Overrides } from '@/state/scenario'

const NOTE = '# Exported from soundcalc Studio'

export type ExportedToml = { text: string; preserved: boolean; fileName: string }

export function exportToml(
  baseText: string,
  overrides: Overrides,
  { name, commit }: { name: string; commit: string | null },
): ExportedToml {
  const written = writeScenarioToml(baseText, overrides)
  // A file exported, imported and exported again keeps one note, not two.
  const body = written.text.startsWith(NOTE) ? written.text.slice(written.text.indexOf('\n') + 1) : written.text
  const note = `${NOTE}${commit ? `, computed with soundcalc ${commit.slice(0, 7)}` : ''}.\n`
  return { text: note + body, preserved: written.preserved, fileName: fileNameFor(name) }
}

/** "ZisK – 2 edits" → "zisk-2-edits.toml". */
export function fileNameFor(name: string): string {
  const slug = name
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
  return `${slug || 'scenario'}.toml`
}
