// A sweep's points as an export: every computed point, the swept values
// first, then soundcalc's numbers for it.

import type { TableModel } from '@/export/table'
import type { SweepField, SweepRow } from './model'

export function sweepTable({
  rows,
  xField,
  yField,
  circuit,
  zkvmName,
  commit,
}: {
  rows: SweepRow[]
  xField: SweepField
  yField?: SweepField
  circuit: string
  zkvmName: string
  commit: string | null
}): TableModel {
  const computed = rows.filter((r) => r.result !== undefined)
  return {
    title: `Sweep of ${circuit} (${zkvmName}): ${xField.label}${yField ? ` × ${yField.label}` : ''}`,
    columns: [
      { label: xField.label, numeric: true },
      ...(yField ? [{ label: yField.label, numeric: true }] : []),
      { label: `${circuit} (bits)`, numeric: true },
      { label: 'Regime' },
      { label: 'zkVM (bits)', numeric: true },
      { label: 'Expected size (KiB)', numeric: true },
      { label: 'Worst-case size (KiB)', numeric: true },
      { label: 'Rejected by soundcalc' },
    ],
    rows: computed.map((r) => [r.x, ...(yField ? [r.y] : []), r.bits, r.regime, r.zkvmBits, r.size, r.worst, r.error]),
    notes: [
      `${circuit}'s credited bits and proof size at each point; zkVM bits are the whole zkVM's verdict. ` +
        `Computed with soundcalc${commit ? ` ${commit.slice(0, 7)}` : ''}.`,
    ],
  }
}
