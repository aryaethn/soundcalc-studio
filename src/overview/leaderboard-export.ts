// The leaderboard as an export, in the order it's sorted on screen.

import type { TableModel } from '@/export/table'
import { type BrokenRow, isBroken, type OverviewRow, snapshot } from './snapshot'

export function leaderboardTable(rows: (OverviewRow | BrokenRow)[]): TableModel {
  const working = rows.filter((r): r is OverviewRow => !isBroken(r))
  const broken = rows.filter(isBroken)
  const { source } = snapshot
  return {
    title: 'zkVM leaderboard',
    columns: [
      { label: 'zkVM' },
      { label: 'Version' },
      { label: 'Security (bits)', numeric: true },
      { label: 'Regime' },
      { label: 'Expected size (KiB)', numeric: true },
      { label: 'Worst-case size (KiB)', numeric: true },
      { label: 'Proof system' },
      { label: 'Field' },
      { label: 'Circuits', numeric: true },
      { label: 'In summary.md' },
    ],
    rows: working.map((r) => [
      r.name,
      r.version,
      r.securityBits,
      r.regime,
      r.expectedProofSizeKib,
      r.worstProofSizeKib,
      r.proofSystem,
      r.field,
      r.circuitCount,
      r.inSoundcalcSummary ? 'yes' : 'no',
    ]),
    notes: [
      `Final proof sizes; 1 KiB = 1024 bytes. Computed by soundcalc ${source.commit.slice(0, 7)} (${source.date}).`,
      ...(broken.length
        ? [`Not listed, as soundcalc can't load them: ${broken.map((r) => `${r.name} (${r.problem})`).join('; ')}.`]
        : []),
    ],
  }
}
