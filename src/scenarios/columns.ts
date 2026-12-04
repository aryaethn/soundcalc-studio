// Which scenarios the compare page shows, as text for the URL:
//   ?c=p.zisk,working,s.<id>
// p.<preset> = an unedited preset (or imported file: p.import:3f9a…), working = the workbench draft,
// s.<id> = a saved scenario. In the URL (not in memory), so a reload, the
// back button and a bookmark all bring back the same comparison.

export type ColumnRef = { kind: 'preset'; presetId: string } | { kind: 'working' } | { kind: 'saved'; id: string }

export const MAX_COLUMNS = 4

export function columnKey(ref: ColumnRef): string {
  switch (ref.kind) {
    case 'preset':
      return `p.${ref.presetId}`
    case 'working':
      return 'working'
    case 'saved':
      return `s.${ref.id}`
  }
}

/** Untrusted text (anyone can edit a URL): unknown parts and duplicates are dropped. */
export function parseColumns(text: string | undefined): ColumnRef[] {
  const refs: ColumnRef[] = []
  for (const part of (text ?? '').split(',')) {
    let ref: ColumnRef | null = null
    if (part === 'working') ref = { kind: 'working' }
    else if (/^p\.([\w-]+|import:[0-9a-f]+)$/.test(part)) ref = { kind: 'preset', presetId: part.slice(2) }
    else if (/^s\.[\w-]+$/.test(part)) ref = { kind: 'saved', id: part.slice(2) }
    if (ref && !refs.some((r) => columnKey(r) === columnKey(ref))) refs.push(ref)
  }
  return refs.slice(0, MAX_COLUMNS)
}

export const formatColumns = (refs: ColumnRef[]) => refs.map(columnKey).join(',')
