// "+6 bits", "−12 KiB": a difference from the reference, colored by whether
// it's an improvement. The sign carries the meaning; color only helps.

import { formatNumber } from './compare-model'

export function Delta({
  value,
  reference,
  unit,
  better,
}: {
  value: number | undefined
  reference: number | undefined
  unit: string
  /** More bits is better; a smaller proof is better. */
  better: 'higher' | 'lower'
}) {
  if (value === undefined || reference === undefined) return null
  const d = value - reference
  if (Math.abs(d) < 1e-9) return <span className="text-xs text-muted-foreground">±0</span>
  const improved = better === 'higher' ? d > 0 : d < 0
  return (
    <span className={`text-xs font-medium whitespace-nowrap ${improved ? 'text-status-meets' : 'text-status-misses'}`}>
      {/* U+2212, the real minus sign: as wide as +, and read as "minus". */}
      {d > 0 ? '+' : '−'}
      {formatNumber(Math.abs(d))}
      {unit}
    </span>
  )
}
