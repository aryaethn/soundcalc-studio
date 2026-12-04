// The per-round table: every round's bits in each regime, side by side, in
// soundcalc's order (the order the protocol runs). Limiting rounds are
// marked. Two views: numbers with signed slack against the target, or
// numbers with a dot strip showing where each regime sits around it.

import { Fragment } from 'react'
import type { CircuitResult } from '@/engine/protocol'
import { Flash } from '@/components/Flash'
import { RegimeTerm, Term } from '@/learn/Term'
import type { RoundTableView } from '@/state/studio'
import { limitingRounds, TARGET_BITS, targetStatus } from './security'

export function RoundTable({
  circuit,
  view,
  explained = null,
  onExplain,
}: {
  circuit: CircuitResult
  view: RoundTableView
  /** The round the "why this number" panel shows, if any. */
  explained?: string | null
  /** Each round's name becomes a button that opens (or closes) its explanation. */
  onExplain?: (round: string | null) => void
}) {
  const levels = circuit.securityLevels
  const regimes = Object.keys(levels)
  // Every regime has the same rounds (checked across all presets), but take
  // the union anyway so a future circuit with different rounds still shows
  // all of them. A Set keeps first-seen order, i.e. soundcalc's order.
  const rounds = [...new Set(regimes.flatMap((r) => Object.keys(levels[r])))].filter((r) => r !== 'total')
  const limiting = new Map(regimes.map((r) => [r, new Set(limitingRounds(levels[r]))]))

  const row = (round: string) => {
    const isTotal = round === 'total'
    const limitsSomewhere = !isTotal && regimes.some((r) => limiting.get(r)!.has(round))
    return (
      <tr
        key={round}
        data-limiting={limitsSomewhere || undefined}
        className={
          (isTotal ? 'border-t-2 border-border font-medium' : 'border-b border-border/50') +
          (limitsSomewhere ? ' bg-muted' : '') +
          (explained === round ? ' outline-2 -outline-offset-2 outline-ring' : '')
        }
      >
        {/* <th> is bold by default in browsers; set the weight explicitly. */}
        <th scope="row" className={`py-1 pr-2 text-left ${isTotal ? 'font-medium' : 'font-normal'}`}>
          {onExplain ? (
            <button
              type="button"
              aria-pressed={explained === round}
              title="Why this number?"
              onClick={() => onExplain(explained === round ? null : round)}
              className="block max-w-[11rem] truncate rounded-sm text-left underline-offset-2 hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
              {round}
            </button>
          ) : (
            <div className="max-w-[11rem] truncate" title={round}>
              {round}
            </div>
          )}
        </th>
        {regimes.map((regime) => {
          const bits = levels[regime][round] as number | undefined
          const isLimiting = !isTotal && limiting.get(regime)!.has(round)
          return (
            <Fragment key={regime}>
              <td
                className={`py-1 text-right font-mono whitespace-nowrap tabular-nums ${isLimiting ? 'font-semibold' : ''}`}
              >
                <Flash value={bits}>{bits ?? '–'}</Flash>
                {/* Fixed-width slot so numbers stay right-aligned whether or not the marker is there. */}
                <span aria-hidden className="inline-block w-4 text-center text-xs">
                  {isLimiting ? '◀' : ''}
                </span>
                {isLimiting && <span className="sr-only">, limiting round</span>}
              </td>
              {view === 'numbers' && <SlackCell bits={bits} />}
            </Fragment>
          )
        })}
        {view === 'strip' && (
          <td className="py-1 pl-2">
            <DotStrip points={regimes.map((r) => ({ regime: r, bits: levels[r][round] }))} />
          </td>
        )}
      </tr>
    )
  }

  return (
    <table className="mt-3 w-full text-sm">
      <caption className="sr-only">
        Security bits per round for {circuit.name}, by regime. Limiting rounds are marked.
      </caption>
      {/* sticky: the header row stays visible while the pane scrolls. A
          sticky element sticks inside its scroll container's padding, so
          -top-4 cancels the pane's 1rem padding and pins it to the edge. */}
      <thead className="sticky -top-4 bg-background text-xs text-muted-foreground">
        <tr className="border-b border-border">
          <th scope="col" className="py-1 text-left font-medium">
            <Term id="rbr">Round</Term>
          </th>
          {regimes.map((regime) => (
            <Fragment key={regime}>
              <th scope="col" className="py-1 pr-4 text-right font-medium">
                <RegimeTerm regime={regime} />
              </th>
              {view === 'numbers' && (
                <th scope="col" className="py-1 text-right font-medium">
                  <span aria-hidden>vs {TARGET_BITS}</span>
                  <span className="sr-only">
                    {regime} slack against the {TARGET_BITS}-bit target
                  </span>
                </th>
              )}
            </Fragment>
          ))}
          {view === 'strip' && (
            <th scope="col" className="py-1 pl-2 font-medium">
              <span className="sr-only">Position against the {TARGET_BITS}-bit target</span>
              <StripAxis />
            </th>
          )}
        </tr>
      </thead>
      <tbody>{rounds.map(row)}</tbody>
      <tfoot>{row('total')}</tfoot>
    </table>
  )
}

const slackColor = { meets: 'text-muted-foreground', near: 'text-status-near', misses: 'text-status-misses' }

function SlackCell({ bits }: { bits: number | undefined }) {
  if (bits === undefined) return <td />
  const slack = bits - TARGET_BITS
  // The sign carries the meaning; color only reinforces it. "−" is the
  // real minus sign (U+2212), as wide as "+" in tabular figures.
  const text = slack > 0 ? `+${slack}` : slack < 0 ? `−${-slack}` : '0'
  return <td className={`py-1 text-right font-mono text-xs tabular-nums ${slackColor[targetStatus(bits)]}`}>{text}</td>
}

// ---- Dot strip ----
// Position, not length, encodes the value, so the axis can be a window
// around the target instead of starting at zero. Values outside the window
// are pinned to its edge with an arrow; the exact number is in the table.

const STRIP_MIN = TARGET_BITS - 32 // 96
const STRIP_MAX = TARGET_BITS + 64 // 192

/** Horizontal position in percent of the strip's width. */
function stripX(bits: number) {
  const clamped = Math.min(Math.max(bits, STRIP_MIN), STRIP_MAX)
  return ((clamped - STRIP_MIN) / (STRIP_MAX - STRIP_MIN)) * 100
}

/** UDR is a ring, JBR a dot: shape tells them apart, not color. */
const markClass: Record<string, string> = {
  UDR: 'size-2.5 rounded-full border-[1.5px] border-foreground',
  JBR: 'size-1.5 rounded-full bg-foreground',
}
/** Off-scale arrows follow the same rule: hollow for UDR, solid for JBR. */
const arrows: Record<string, { low: string; high: string }> = {
  UDR: { low: '◁', high: '▷' },
  JBR: { low: '◀', high: '▶' },
}

function DotStrip({ points }: { points: { regime: string; bits: number | undefined }[] }) {
  return (
    <div aria-hidden className="relative h-3 min-w-24">
      <div className="absolute inset-x-0 top-1/2 h-px bg-border" />
      {/* Target line. Positions are runtime values, so they go in inline
          styles: Tailwind can only generate classes it sees in the source. */}
      <div className="absolute inset-y-0 w-px bg-muted-foreground" style={{ left: `${stripX(TARGET_BITS)}%` }} />
      {points.map(({ regime, bits }) => {
        if (bits === undefined) return null
        const arrow = arrows[regime] ?? arrows.JBR
        const offscale = bits < STRIP_MIN ? arrow.low : bits > STRIP_MAX ? arrow.high : null
        return offscale ? (
          <span
            key={regime}
            className="absolute top-1/2 -translate-y-1/2 text-[9px] leading-none"
            style={bits < STRIP_MIN ? { left: 0 } : { right: 0 }}
          >
            {offscale}
          </span>
        ) : (
          <span
            key={regime}
            className={`absolute top-1/2 -translate-x-1/2 -translate-y-1/2 ${markClass[regime] ?? markClass.JBR}`}
            style={{ left: `${stripX(bits)}%` }}
          />
        )
      })}
    </div>
  )
}

function StripAxis() {
  return (
    <div className="relative h-3 min-w-24 text-[10px] leading-3">
      <span className="absolute left-0">{STRIP_MIN}</span>
      <span className="absolute -translate-x-1/2" style={{ left: `${stripX(TARGET_BITS)}%` }}>
        {TARGET_BITS}
      </span>
      <span className="absolute right-0">{STRIP_MAX}</span>
    </div>
  )
}
