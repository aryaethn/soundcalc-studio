// Two-parameter sweep: a heatmap, one cell per point.
//
// Color: security uses a DIVERGING scale centered on the target (two hues
// for above and below, neutral at the target), so the boundary stands out.
// Size uses a SEQUENTIAL scale (one hue, light to dark). The target contour
// is a staircase along cell edges: the honest boundary on a grid of
// computed points, with no invented values between them.

import type { KeyboardEvent } from 'react'
import { AxisBottom, AxisLeft } from '@visx/axis'
import { Group } from '@visx/group'
import { scaleBand, scaleLinear } from '@visx/scale'
import { useTheme } from '@/app/theme'
import { useElementWidth } from '@/components/useElementWidth'
import { formatAxisValue, type SweepField, type SweepRow } from './model'
import { axisStyle, type ChartProps } from './chart'

export type HeatMetric = 'security' | 'size'

const MARGIN = { top: 8, right: 16, bottom: 44, left: 64 }

const PALETTE = {
  light: { below: '#c2410c', mid: '#f5f5f4', above: '#1d4ed8', small: '#ede9fe', large: '#5b21b6', none: '#e7e5e4' },
  dark: { below: '#fb923c', mid: '#292524', above: '#60a5fa', small: '#2e1065', large: '#c4b5fd', none: '#1c1917' },
}

export function SweepHeatmap({
  rows,
  xField,
  yField,
  xs,
  ys,
  metric,
  target,
  frontier,
  best,
  cursor,
  setCursor,
  onUse,
  label,
}: Omit<ChartProps, 'isFinal'> & { yField: SweepField; xs: number[]; ys: number[]; metric: HeatMetric }) {
  const [measure, width] = useElementWidth<HTMLDivElement>()
  const colors = PALETTE[useTheme()]
  const nx = xs.length
  const plotW = Math.max(width - MARGIN.left - MARGIN.right, 0)
  const plotH = Math.min(440, Math.max(180, ys.length * 26))

  // Band scales: every value gets an equal-width band, whatever its number.
  const x = scaleBand({ domain: xs, range: [0, plotW], padding: 0.04 })
  const y = scaleBand({ domain: ys, range: [plotH, 0], padding: 0.04 })
  const cellW = x.bandwidth()
  const cellH = y.bandwidth()

  const bits = rows.map((r) => r.bits).filter((v): v is number => v !== null)
  const sizes = rows.map((r) => r.size).filter((v): v is number => v !== null)
  const security = scaleLinear({
    domain: [Math.min(target - 1, ...bits), target, Math.max(target + 1, ...bits)],
    range: [colors.below, colors.mid, colors.above],
  })
  const size = scaleLinear({
    domain: [Math.min(...sizes), Math.max(...sizes) || 1],
    range: [colors.small, colors.large],
  })
  const fill = (r: SweepRow) => {
    if (metric === 'security') return r.bits === null ? colors.none : security(r.bits)
    return r.size === null ? colors.none : size(r.size)
  }
  const valueText = (r: SweepRow) => (metric === 'security' ? r.bits : r.size)

  // ---- Target contour: edges between a cell that meets and one that doesn't ----
  const meets = (i: number) => (rows[i]?.bits == null ? null : rows[i].bits! >= target)
  const edges: { x1: number; y1: number; x2: number; y2: number }[] = []
  rows.forEach((r, i) => {
    const xi = i % nx
    const left = x(xs[xi])!
    const top = y(r.y!)!
    const here = meets(i)
    if (here === null) return
    // Right neighbor, then the one above (larger y is drawn higher).
    if (xi + 1 < nx && meets(i + 1) !== null && meets(i + 1) !== here) {
      const edgeX = left + cellW + (x.step() - cellW) / 2
      edges.push({ x1: edgeX, y1: top, x2: edgeX, y2: top + cellH })
    }
    if (i + nx < rows.length && meets(i + nx) !== null && meets(i + nx) !== here) {
      const edgeY = top - (y.step() - cellH) / 2
      edges.push({ x1: left, y1: edgeY, x2: left + cellW, y2: edgeY })
    }
  })

  function onKeyDown(event: KeyboardEvent) {
    const current = cursor ?? 0
    const [xi, yi] = [current % nx, Math.floor(current / nx)]
    const moves: Record<string, [number, number]> = {
      ArrowRight: [1, 0],
      ArrowLeft: [-1, 0],
      ArrowUp: [0, 1],
      ArrowDown: [0, -1],
    }
    const move = moves[event.key]
    if (move) {
      event.preventDefault()
      const nxi = Math.min(nx - 1, Math.max(0, xi + move[0]))
      const nyi = Math.min(ys.length - 1, Math.max(0, yi + move[1]))
      setCursor(cursor === null ? 0 : nyi * nx + nxi)
    } else if (event.key === 'Enter' && cursor !== null) onUse(rows[cursor])
  }

  const showText = cellW >= 34 && cellH >= 16
  const cursorRow = cursor === null ? null : rows[cursor]
  const thin = (values: number[]) => values.filter((_, i) => i % Math.ceil(values.length / 12) === 0)

  return (
    <div
      ref={measure}
      // Reserved before the width is measured, so nothing below jumps.
      style={{ minHeight: plotH + MARGIN.top + MARGIN.bottom }}
      tabIndex={0}
      role="group"
      aria-label={label}
      onKeyDown={onKeyDown}
      className="w-full rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      {width > 0 && (
        <svg width={width} height={plotH + MARGIN.top + MARGIN.bottom} aria-hidden>
          <Group left={MARGIN.left} top={MARGIN.top}>
            {rows.map((r) => (
              <g key={r.index} onPointerEnter={() => setCursor(r.index)} onClick={() => setCursor(r.index)}>
                <rect x={x(r.x)} y={y(r.y!)} width={cellW} height={cellH} fill={fill(r)} />
                {r.error && (
                  <text
                    x={x(r.x)! + cellW / 2}
                    y={y(r.y!)! + cellH / 2 + 4}
                    textAnchor="middle"
                    className="fill-muted-foreground text-[11px]"
                  >
                    ×
                  </text>
                )}
                {showText && valueText(r) !== null && (
                  // paint-order stroke: a halo in the page's background color
                  // keeps the number readable on any cell color.
                  <text
                    x={x(r.x)! + cellW / 2}
                    y={y(r.y!)! + cellH / 2 + 3.5}
                    textAnchor="middle"
                    className="fill-foreground stroke-background text-[10px] tabular-nums"
                    strokeWidth={3}
                    paintOrder="stroke"
                  >
                    {valueText(r)}
                  </text>
                )}
                {frontier.has(r.index) && (
                  <circle
                    cx={x(r.x)! + cellW - 5}
                    cy={y(r.y!)! + 5}
                    r={r.index === best ? 3.5 : 2.5}
                    className={
                      r.index === best ? 'fill-status-meets stroke-background' : 'fill-foreground stroke-background'
                    }
                  />
                )}
              </g>
            ))}
            {edges.map((e, i) => (
              <line
                key={i}
                {...e}
                className="pointer-events-none stroke-foreground"
                strokeWidth={2.5}
                strokeLinecap="square"
              />
            ))}
            {cursorRow && (
              <rect
                x={x(cursorRow.x)! - 1.5}
                y={y(cursorRow.y!)! - 1.5}
                width={cellW + 3}
                height={cellH + 3}
                className="pointer-events-none fill-none stroke-foreground"
                strokeWidth={2}
                // Dashed: told apart from the solid target contour.
                strokeDasharray="4 2"
              />
            )}
            <AxisBottom
              top={plotH}
              scale={x}
              tickValues={thin(xs)}
              tickFormat={(v) => formatAxisValue(xField, Number(v))}
              label={xField.label}
              {...axisStyle}
              tickLabelProps={{ ...axisStyle.tickLabelProps, textAnchor: 'middle' }}
              labelProps={{ className: 'fill-muted-foreground text-xs', textAnchor: 'middle' }}
            />
            <AxisLeft
              scale={y}
              tickValues={thin(ys)}
              tickFormat={(v) => formatAxisValue(yField, Number(v))}
              label={yField.label}
              {...axisStyle}
              tickLabelProps={{ ...axisStyle.tickLabelProps, textAnchor: 'end', dx: -4, dy: 3 }}
              labelProps={{ className: 'fill-muted-foreground text-xs', textAnchor: 'middle' }}
            />
          </Group>
        </svg>
      )}
      <ColorLegend metric={metric} target={target} security={security} size={size} />
    </div>
  )
}

function ColorLegend({
  metric,
  target,
  security,
  size,
}: {
  metric: HeatMetric
  target: number
  security: ReturnType<typeof scaleLinear<string>>
  size: ReturnType<typeof scaleLinear<string>>
}) {
  const scale = metric === 'security' ? security : size
  const [lo, hi] = [scale.domain()[0], scale.domain().at(-1)!]
  const stops = Array.from({ length: 11 }, (_, i) => scale(lo + ((hi - lo) * i) / 10))
  return (
    <div className="mt-1 flex items-center gap-2 pl-16 text-[10px] text-muted-foreground" aria-hidden>
      <span className="tabular-nums">{lo}</span>
      <span
        className="h-2.5 w-48 rounded-sm"
        style={{ background: `linear-gradient(to right, ${stops.join(', ')})` }}
      />
      <span className="tabular-nums">{hi}</span>
      <span>
        {metric === 'security'
          ? `bits (neutral at the ${target}-bit target; the dark line marks it)`
          : 'KiB (the dark line marks the bit target)'}
      </span>
    </div>
  )
}
