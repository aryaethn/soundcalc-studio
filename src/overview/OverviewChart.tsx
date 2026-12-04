// Security against expected proof size: one dot per zkVM, with the EF's
// target regions shaded. Up and to the left is better.
//
// Built from visx's low-level pieces: scales (data value → pixel) and axes
// (ticks and labels). React draws everything else as plain SVG, so colors
// come from our theme classes and tooltips from our Hint component.
//
// Code splitting: loaded lazily by OverviewPage, so the table appears first.

import { AxisBottom, AxisLeft } from '@visx/axis'
import { Group } from '@visx/group'
import { scaleLinear, scaleLog } from '@visx/scale'
import { Hint } from '@/components/Hint'
import { useElementWidth } from '@/components/useElementWidth'
import type { TargetStatus } from '@/workbench/security'
import { type Box, placeLabels, textWidth } from './labels'
import { isBroken, type OverviewRow, snapshot } from './snapshot'
import { judgeOverall, TARGETS } from './targets'

const HEIGHT = 380
const MARGIN = { top: 16, right: 24, bottom: 44, left: 56 }
const DOT = 5

// Whole class names, written out: Tailwind only generates classes it finds
// in the source, so they can't be built from pieces like `fill-status-${s}`.
const fill: Record<TargetStatus, string> = {
  meets: 'fill-status-meets',
  near: 'fill-status-near',
  misses: 'fill-status-misses',
}
const stroke: Record<TargetStatus, string> = {
  meets: 'stroke-status-meets',
  near: 'stroke-status-near',
  misses: 'stroke-status-misses',
}

type Plotted = OverviewRow & { expectedProofSizeKib: number }

export function OverviewChart({ onOpen }: { onOpen: (presetId: string) => void }) {
  // The SVG's width follows its container: measured, then redrawn on resize.
  const [measure, width] = useElementWidth<HTMLDivElement>()

  const rows = snapshot.zkvms.filter((row): row is Plotted => !isBroken(row) && row.expectedProofSizeKib !== null)
  const { may2026, end2026 } = TARGETS

  const plotWidth = Math.max(width - MARGIN.left - MARGIN.right, 0)
  const plotHeight = HEIGHT - MARGIN.top - MARGIN.bottom

  // Scales: map a data value to a pixel position. The x scale is
  // logarithmic: each doubling of the size gets the same width, so the
  // 200–600 KiB crowd isn't squeezed by the 7.7 MB outlier.
  const sizes = rows.map((r) => r.expectedProofSizeKib)
  const bits = rows.map((r) => r.securityBits)
  const x = scaleLog({
    domain: [Math.min(100, ...sizes.map((s) => s / 1.3)), Math.max(1000, ...sizes.map((s) => s * 1.5))],
    range: [0, plotWidth],
  })
  const y = scaleLinear({
    domain: [Math.min(may2026.bits, ...bits) - 8, Math.max(end2026.bits, ...bits) + 14],
    range: [plotHeight, 0], // SVG's y grows downward; bits grow upward.
  })
  const [xLeft] = x.domain()
  const [, yTop] = y.domain()
  const xTicks = [100, 200, 300, 600, 1000, 2000, 5000, 10000, 20000].filter(
    (t) => t >= x.domain()[0] && t <= x.domain()[1],
  )

  // The target lines' own labels (drawn below), as text the dots' labels avoid.
  const targetLabel = (t: (typeof TARGETS)[keyof typeof TARGETS]) => ({
    bits: `${t.bits} bits · ${t.label}`,
    kib: `${t.kib} KiB`,
  })
  const obstacles: Box[] = [may2026, end2026].flatMap((t) => {
    const text = targetLabel(t)
    const bitsWidth = textWidth(text.bits, 10)
    return [
      { x: plotWidth - 4 - bitsWidth, y: y(t.bits) - 15, width: bitsWidth, height: 12 },
      { x: x(t.kib) + 4, y: 0, width: textWidth(text.kib, 10), height: 12 },
    ]
  })
  const points = rows.map((r) => ({ id: r.id, x: x(r.expectedProofSizeKib), y: y(r.securityBits), label: r.name }))
  const labels = new Map(
    placeLabels(points, { x: 0, y: 0, width: plotWidth, height: plotHeight }, DOT, obstacles).map((l) => [l.id, l]),
  )

  return (
    // The height is reserved before the width is known: otherwise the page
    // below would jump up for a moment, then back down once it's measured.
    <div ref={measure} className="w-full" style={{ height: HEIGHT }}>
      {width > 0 && (
        <svg
          width={width}
          height={HEIGHT}
          role="group"
          aria-labelledby="chart-title"
          aria-describedby="chart-desc"
          data-chart="overview"
        >
          <Group left={MARGIN.left} top={MARGIN.top}>
            {/* Target regions: May 2026's, then the end of 2026's inside it. */}
            <TargetRegion
              x1={x(xLeft)}
              x2={x(may2026.kib)}
              y1={y(yTop)}
              y2={y(may2026.bits)}
              className="fill-status-near/12 dark:fill-status-near/15"
            />
            <TargetRegion
              x1={x(xLeft)}
              x2={x(end2026.kib)}
              y1={y(yTop)}
              y2={y(end2026.bits)}
              className="fill-status-meets/18 dark:fill-status-meets/25"
            />

            {/* Target lines, labelled at their ends. */}
            {[may2026, end2026].map((t) => (
              <g key={t.label} className="pointer-events-none stroke-muted-foreground/50 text-[10px]" aria-hidden>
                <line x1={0} x2={plotWidth} y1={y(t.bits)} y2={y(t.bits)} strokeDasharray="3 3" />
                <line x1={x(t.kib)} x2={x(t.kib)} y1={0} y2={plotHeight} strokeDasharray="3 3" />
                <text
                  x={plotWidth - 4}
                  y={y(t.bits) - 4}
                  textAnchor="end"
                  className="fill-muted-foreground stroke-none"
                >
                  {targetLabel(t).bits}
                </text>
                <text x={x(t.kib) + 4} y={10} className="fill-muted-foreground stroke-none">
                  {targetLabel(t).kib}
                </text>
              </g>
            ))}

            <AxisBottom
              top={plotHeight}
              scale={x}
              tickValues={xTicks}
              tickFormat={(v) => String(v)}
              label="Expected final proof size (KiB, logarithmic)"
              axisClassName="text-muted-foreground"
              axisLineClassName="stroke-border"
              tickClassName="stroke-border"
              tickLabelProps={{ className: 'fill-muted-foreground stroke-none text-[10px]', textAnchor: 'middle' }}
              labelProps={{ className: 'fill-muted-foreground text-xs', textAnchor: 'middle' }}
            />
            <AxisLeft
              scale={y}
              numTicks={6}
              label="Security (bits)"
              axisLineClassName="stroke-border"
              tickClassName="stroke-border"
              tickLabelProps={{
                className: 'fill-muted-foreground stroke-none text-[10px]',
                textAnchor: 'end',
                dx: -2,
                dy: 3,
              }}
              labelProps={{ className: 'fill-muted-foreground text-xs', textAnchor: 'middle' }}
            />

            {rows.map((row) => {
              const label = labels.get(row.id)!
              const cx = x(row.expectedProofSizeKib)
              const cy = y(row.securityBits)
              const status = judgeOverall(row.securityBits, row.expectedProofSizeKib)
              const summary = `${row.name}: ${row.securityBits} bits (${row.regime}), ${row.expectedProofSizeKib} KiB expected`
              return (
                <Hint
                  key={row.id}
                  text={`${summary}. Click to open it in the workbench.`}
                  describe={false}
                  // Each dot is a button: focusable, and Enter or Space opens it.
                  render={
                    <g
                      role="button"
                      tabIndex={0}
                      aria-label={`${summary}. Open in the workbench`}
                      onClick={() => onOpen(row.id)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault()
                          onOpen(row.id)
                        }
                      }}
                    />
                  }
                  className="group cursor-pointer outline-none"
                >
                  {/* A focus ring, shown for keyboard focus only. */}
                  <circle
                    data-export="skip"
                    cx={cx}
                    cy={cy}
                    r={DOT + 4}
                    className="fill-none stroke-ring opacity-0 group-focus-visible:opacity-100"
                    strokeWidth={2}
                  />
                  {/* Filled if soundcalc's summary lists it, hollow if not. */}
                  <circle
                    cx={cx}
                    cy={cy}
                    r={DOT}
                    strokeWidth={1.5}
                    className={`${row.inSoundcalcSummary ? fill[status] : 'fill-background'} ${stroke[status]} group-hover:stroke-foreground`}
                  />
                  {label.leader && (
                    <line
                      x1={label.leader.x}
                      y1={label.leader.y}
                      x2={label.x + label.width / 2}
                      y2={label.y > cy ? label.y : label.y + label.height}
                      className="stroke-muted-foreground/60"
                    />
                  )}
                  <text
                    x={label.x}
                    y={label.y + label.height - 3}
                    className="fill-foreground text-[11px] group-hover:underline"
                    aria-hidden
                  >
                    {row.name}
                  </text>
                </Hint>
              )
            })}
          </Group>
        </svg>
      )}
    </div>
  )
}

function TargetRegion({
  x1,
  x2,
  y1,
  y2,
  className,
}: {
  x1: number
  x2: number
  y1: number
  y2: number
  className: string
}) {
  return (
    <rect
      x={x1}
      y={y1}
      width={Math.max(x2 - x1, 0)}
      height={Math.max(y2 - y1, 0)}
      className={`pointer-events-none ${className}`}
      aria-hidden
    />
  )
}
