// Links into soundcalc at the pinned commit, from the lines resolved at
// build time (scripts/prepare-engine.ts → src/generated/source-lines.json).

import generated from '@/generated/source-lines.json'
import { type SourceKey, SOURCES } from './sources'

const { source, lines } = generated as { source: { repo: string; commit: string }; lines: Record<string, number> }

export function sourceLink(key: SourceKey): { href: string; label: string } {
  const ref = SOURCES[key]
  // GitHub shows markdown rendered, where line anchors don't work: ?plain=1 shows its text.
  const plain = ref.file.endsWith('.md') ? '?plain=1' : ''
  return {
    href: `https://github.com/${source.repo}/blob/${source.commit}/${ref.file}${plain}#L${lines[key]}`,
    label: ref.label,
  }
}

export const soundcalcCommit = source.commit
