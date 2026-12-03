// Shared by the two sweep charts.

import type { SweepField, SweepRow } from './model'

export type ChartProps = {
  rows: SweepRow[]
  xField: SweepField
  target: number
  isFinal: boolean
  frontier: Set<number>
  best: number | null
  cursor: number | null
  setCursor: (index: number) => void
  onUse: (row: SweepRow) => void
  label: string
}

export const axisStyle = {
  axisLineClassName: 'stroke-border',
  tickClassName: 'stroke-border',
  tickLabelProps: { className: 'fill-muted-foreground stroke-none text-[10px]' },
}
