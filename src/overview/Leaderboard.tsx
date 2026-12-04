// The leaderboard: one row per preset, soundcalc's summary columns, each
// judged against the EF's targets. Click a zkVM's name to open it in the
// workbench. Column headers sort; every mark explains itself on hover.

import type { Dispatch, SetStateAction } from 'react'
import { ArrowDown, ArrowUp } from 'lucide-react'
import { Hint } from '@/components/Hint'
import { Mark } from '@/workbench/StatusMark'
import { type BrokenRow, isBroken, type OverviewRow, snapshot } from './snapshot'
import { judgeSecurity, judgeSize, summaryReason } from './targets'

type SortKey =
  | 'name'
  | 'version'
  | 'securityBits'
  | 'expectedProofSizeKib'
  | 'worstProofSizeKib'
  | 'proofSystem'
  | 'field'
  | 'circuitCount'
  | 'inSoundcalcSummary'
export type Sort = { key: SortKey; direction: 'ascending' | 'descending' }

/** soundcalc's own order (by name) to start with. */
export const DEFAULT_SORT: Sort = { key: 'name', direction: 'ascending' }

/** The rows as the table shows them: sorted, broken presets last. */
export function sortedRows(sort: Sort): (OverviewRow | BrokenRow)[] {
  return [
    ...snapshot.zkvms.filter((row): row is OverviewRow => !isBroken(row)).sort((a, b) => compare(a, b, sort)),
    ...snapshot.zkvms.filter(isBroken),
  ]
}

const COLUMNS: { key: SortKey; label: string; hint: string; numeric?: boolean }[] = [
  { key: 'name', label: 'zkVM', hint: 'Click a name to open that zkVM in the workbench.' },
  { key: 'version', label: 'Version', hint: 'The zkVM version the preset describes.' },
  {
    key: 'securityBits',
    label: 'Security',
    hint: 'Bits of security of the weakest circuit, in the regime that gives the best result (as in soundcalc’s reports). JBR and UDR are the two proximity regimes; “mixed” means circuits use different ones.',
    numeric: true,
  },
  {
    key: 'expectedProofSizeKib',
    label: 'Expected size',
    hint: 'Expected size of the final proof, in KiB (1 KiB = 1024 bytes). The targets are judged on this one.',
    numeric: true,
  },
  {
    key: 'worstProofSizeKib',
    label: 'Worst-case size',
    hint: 'Final proof size if no Merkle authentication paths are shared, in KiB.',
    numeric: true,
  },
  { key: 'proofSystem', label: 'Proof system', hint: 'The proof system and polynomial commitment scheme.' },
  { key: 'field', label: 'Field', hint: 'The field the proof works over; the exponent is the extension degree.' },
  { key: 'circuitCount', label: 'Circuits', hint: 'Circuits in the proving pipeline.', numeric: true },
  {
    key: 'inSoundcalcSummary',
    label: 'In summary.md',
    hint: `Whether soundcalc’s own summary report lists this zkVM. It leaves out examples, zkVMs below ${snapshot.summaryRule.minSecurityBits} bits and those with an expected proof of ${snapshot.summaryRule.maxExpectedProofSizeKib} KiB or more. Hover a cell for the reason.`,
  },
]

/** Missing values (null) sort last in both directions, like broken presets. */
function compare(a: OverviewRow, b: OverviewRow, { key, direction }: Sort): number {
  const x = a[key]
  const y = b[key]
  if (x === y) return a.name.localeCompare(b.name)
  if (x === null) return 1
  if (y === null) return -1
  const order = typeof x === 'string' ? x.localeCompare(y as string) : Number(x) - Number(y)
  return direction === 'ascending' ? order : -order
}

/**
 * The sort is held by the page, not here ("lifting state up"): the page's
 * Export button needs the same order the table shows.
 */
export function Leaderboard({
  onOpen,
  sort,
  setSort,
}: {
  onOpen: (presetId: string) => void
  sort: Sort
  setSort: Dispatch<SetStateAction<Sort>>
}) {
  const all = sortedRows(sort)
  const rows = all.filter((row): row is OverviewRow => !isBroken(row))
  const broken = all.filter(isBroken)

  function sortBy(key: SortKey) {
    setSort((current) =>
      current.key === key
        ? { key, direction: current.direction === 'ascending' ? 'descending' : 'ascending' }
        : // Numbers start from the best: most bits, smallest proof.
          { key, direction: key === 'securityBits' ? 'descending' : 'ascending' },
    )
  }

  return (
    // The table scrolls sideways on its own when the window is narrow.
    // Rules between rows, none around the table: the data is the shape.
    <div className="overflow-x-auto border-y border-border">
      <table className="w-full text-sm">
        <caption className="sr-only">zkVM leaderboard. Column headers sort the table.</caption>
        <thead className="border-b border-border text-xs text-muted-foreground">
          <tr>
            {COLUMNS.map((column) => {
              const active = sort.key === column.key
              const Arrow = sort.direction === 'ascending' ? ArrowUp : ArrowDown
              return (
                <th
                  key={column.key}
                  scope="col"
                  // aria-sort tells screen readers which column sorts the
                  // table and which way. Only the active column has it.
                  aria-sort={active ? sort.direction : undefined}
                  className={`px-3 py-2 font-medium whitespace-nowrap ${column.numeric ? 'text-right' : 'text-left'}`}
                >
                  <Hint
                    text={column.hint}
                    render={<button type="button" onClick={() => sortBy(column.key)} />}
                    className="inline-flex items-center gap-1 rounded-sm hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                  >
                    {column.label}
                    <Arrow aria-hidden className={`size-3 ${active ? '' : 'invisible'}`} />
                  </Hint>
                </th>
              )
            })}
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {rows.map((row) => (
            <ZkvmRow key={row.id} row={row} onOpen={onOpen} />
          ))}
          {broken.map((row) => (
            <BrokenZkvmRow key={row.id} row={row} />
          ))}
        </tbody>
      </table>
    </div>
  )
}

function ZkvmRow({ row, onOpen }: { row: OverviewRow; onOpen: (presetId: string) => void }) {
  const security = judgeSecurity(row.securityBits)
  const size = row.expectedProofSizeKib === null ? null : judgeSize(row.expectedProofSizeKib)
  return (
    <tr className="transition-colors duration-150 hover:bg-muted/60">
      <th scope="row" className="px-3 py-2 text-left font-medium whitespace-nowrap">
        <button
          type="button"
          onClick={() => onOpen(row.id)}
          aria-label={`Open ${row.name} in the workbench`}
          className="rounded-sm underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          {row.name}
        </button>
      </th>
      <td className="px-3 py-2 font-mono text-xs text-muted-foreground">{row.version ?? '—'}</td>
      <td className="px-3 py-2 text-right whitespace-nowrap tabular-nums">
        <Hint text={security.text} className="inline-flex items-center gap-1.5">
          <span className="font-mono">{row.securityBits}</span> bits{' '}
          <span className="text-xs text-muted-foreground">{row.regime}</span>
          <Mark status={security.status} text={security.text} />
        </Hint>
      </td>
      <td className="px-3 py-2 text-right whitespace-nowrap tabular-nums">
        {size === null ? (
          'TODO'
        ) : (
          <Hint text={size.text} className="inline-flex items-center gap-1.5">
            <span className="font-mono">{row.expectedProofSizeKib}</span> KiB
            <Mark status={size.status} text={size.text} />
          </Hint>
        )}
      </td>
      <td className="px-3 py-2 text-right whitespace-nowrap text-muted-foreground tabular-nums">
        {row.worstProofSizeKib === null ? 'TODO' : `${row.worstProofSizeKib} KiB`}
      </td>
      <td className="px-3 py-2 text-xs">{row.proofSystem}</td>
      <td className="px-3 py-2 text-xs whitespace-nowrap">{row.field}</td>
      <td className="px-3 py-2 text-right tabular-nums">{row.circuitCount}</td>
      <td className="px-3 py-2 text-xs">
        <Hint
          text={summaryReason(row, snapshot.summaryRule)}
          className={row.inSoundcalcSummary ? '' : 'text-muted-foreground'}
        >
          {row.inSoundcalcSummary ? 'Listed' : 'Not listed'}
        </Hint>
      </td>
    </tr>
  )
}

function BrokenZkvmRow({ row }: { row: BrokenRow }) {
  return (
    <tr className="text-muted-foreground">
      <th scope="row" className="px-3 py-2 text-left font-medium whitespace-nowrap">
        {row.name}
      </th>
      <td className="px-3 py-2 font-mono text-xs">{row.version ?? '—'}</td>
      <td colSpan={COLUMNS.length - 2} className="px-3 py-2 text-xs">
        soundcalc can’t load this preset: <code className="font-mono">{row.problem}</code>
      </td>
    </tr>
  )
}
