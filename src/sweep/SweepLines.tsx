// One-parameter sweep: two stacked panels sharing the x-axis (security
// above, proof size below) instead of one chart with two y-axes, whose
// arbitrary scales would make the lines' crossings look meaningful.

import type { KeyboardEvent, PointerEvent } from 'react'
import { AxisBottom, AxisLeft } from '@visx/axis'
import { Group } from '@visx/group'
import { scaleLinear, scaleLog } from '@visx/scale'
import { useElementWidth } from '@/components/useElementWidth'
import { TARGETS } from '@/overview/targets'
import { axisStyle, type ChartProps } from './chart'
import { doubles, formatAxisValue, type SweepRow } from './model'

const MARGIN = { top: 20, right: 20, bottom: 40, left: 56 }
const SECURITY_H = 200
const GAP = 34
const SIZE_H = 150

/** An SVG path through the points that have a value; gaps where they don't. */
function linePath(points: { x: number; y: number | null }[]): string {
  let d = ''
  let drawing = false
  for (const p of points) {
    if (p.y === null) {
      drawing = false
      continue
    }
    d += `${drawing ? 'L' : 'M'}${p.x.toFixed(1)},${p.y.toFixed(1)}`
    drawing = true
  }
  return d
}

export function SweepLines({
  rows,
  xField,
  target,
  isFinal,
  frontier,
  best,
  cursor,
  setCursor,
  onUse,
  label,
}: ChartProps) {
  const [measure, width] = useElementWidth<HTMLDivElement>()
  const plotW = Math.max(width - MARGIN.left - MARGIN.right, 0)
  const height = MARGIN.top + SECURITY_H + GAP + SIZE_H + MARGIN.bottom

  const xs = rows.map((r) => r.x)
  const [lo, hi] = [Math.min(...xs), Math.max(...xs)]
  // Doubling parameters on a log scale (base 2): every doubling equally wide.
  const x = doubles(xField.spec)
    ? scaleLog({ base: 2, domain: lo === hi ? [lo / 2, hi * 2] : [lo, hi], range: [0, plotW] })
    : scaleLinear({ domain: lo === hi ? [lo - 1, hi + 1] : [lo, hi], range: [0, plotW] })

  const bitValues = rows.flatMap((r) => [r.bits, r.zkvmBits]).filter((v): v is number => v !== null)
  const ySec = scaleLinear({
    domain: [Math.min(TARGETS.may2026.bits, ...bitValues) - 4, Math.max(target, ...bitValues) + 4],
    range: [SECURITY_H, 0],
    nice: true,
  })
  const sizeValues = rows.flatMap((r) => [r.size, r.worst]).filter((v): v is number => v !== null)
  const sizeTargets = isFinal ? [TARGETS.end2026.kib, TARGETS.may2026.kib] : []
  const ySize = scaleLinear({
    domain: [Math.min(...sizeValues, ...sizeTargets) * 0.9 || 0, Math.max(...sizeValues, ...sizeTargets, 1) * 1.05],
    range: [SIZE_H, 0],
    nice: true,
  })

  const at = (r: SweepRow) => x(r.x)
  const cursorRow = cursor === null ? null : rows[cursor]
  const xTicks = doubles(xField.spec) ? xs.filter((_, i) => i % Math.ceil(xs.length / 12) === 0) : undefined

  function onPointerMove(event: PointerEvent<SVGSVGElement>) {
    const px = event.clientX - event.currentTarget.getBoundingClientRect().left - MARGIN.left
    let nearest = 0
    for (const r of rows) if (Math.abs(at(r) - px) < Math.abs(at(rows[nearest]) - px)) nearest = r.index
    setCursor(nearest)
  }

  function onKeyDown(event: KeyboardEvent) {
    const current = cursor ?? -1
    const next =
      event.key === 'ArrowRight'
        ? current + 1
        : event.key === 'ArrowLeft'
          ? current - 1
          : event.key === 'Home'
            ? 0
            : event.key === 'End'
              ? rows.length - 1
              : null
    if (next !== null) {
      event.preventDefault()
      setCursor(Math.min(rows.length - 1, Math.max(0, next)))
    } else if (event.key === 'Enter' && cursorRow) onUse(cursorRow)
  }

  const errors = rows.filter((r) => r.error)

  return (
    // The whole chart is one keyboard stop; arrow keys move between points
    // and the readout above announces each one (a "roving cursor").
    <div
      ref={measure}
      // Reserved before the width is measured, so nothing below jumps.
      style={{ minHeight: height }}
      tabIndex={0}
      role="group"
      aria-label={label}
      onKeyDown={onKeyDown}
      className="w-full rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      {width > 0 && (
        <svg width={width} height={height} onPointerMove={onPointerMove} aria-hidden data-chart="sweep">
          <Group left={MARGIN.left} top={MARGIN.top}>
            {/* ---- Security ---- */}
            <text y={-6} className="fill-muted-foreground text-[11px]">
              Security (bits)
            </text>
            {[TARGETS.may2026.bits, target].map((bits) => (
              <TargetLine key={bits} y={ySec(bits)} width={plotW} label={`${bits} bits`} />
            ))}
            <path
              d={linePath(rows.map((r) => ({ x: at(r), y: r.zkvmBits === null ? null : ySec(r.zkvmBits) })))}
              className="fill-none stroke-muted-foreground"
              strokeWidth={1.5}
              strokeDasharray="4 3"
            />
            <path
              d={linePath(rows.map((r) => ({ x: at(r), y: r.bits === null ? null : ySec(r.bits) })))}
              className="fill-none stroke-foreground"
              strokeWidth={2}
            />
            {rows.map((r) =>
              r.bits !== null && frontier.has(r.index) ? (
                <circle
                  key={r.index}
                  cx={at(r)}
                  cy={ySec(r.bits)}
                  r={r.index === best ? 5 : 3}
                  className={r.index === best ? 'fill-status-meets' : 'fill-background stroke-foreground'}
                  strokeWidth={1.5}
                />
              ) : null,
            )}
            {errors.map((r) => (
              <text
                key={r.index}
                x={at(r)}
                y={SECURITY_H - 4}
                textAnchor="middle"
                className="fill-status-misses text-[11px]"
              >
                ×
              </text>
            ))}
            <AxisLeft scale={ySec} numTicks={5} {...axisStyle} />

            {/* ---- Size ---- */}
            <Group top={SECURITY_H + GAP}>
              <text y={-6} className="fill-muted-foreground text-[11px]">
                {isFinal ? 'Final proof size (KiB)' : 'This circuit’s proof size (KiB)'}
              </text>
              {sizeTargets.map((kib) => (
                <TargetLine key={kib} y={ySize(kib)} width={plotW} label={`${kib} KiB`} />
              ))}
              <path
                d={linePath(rows.map((r) => ({ x: at(r), y: r.worst === null ? null : ySize(r.worst) })))}
                className="fill-none stroke-muted-foreground"
                strokeWidth={1.5}
                strokeDasharray="1 3"
              />
              <path
                d={linePath(rows.map((r) => ({ x: at(r), y: r.size === null ? null : ySize(r.size) })))}
                className="fill-none stroke-foreground"
                strokeWidth={2}
              />
              <AxisLeft scale={ySize} numTicks={4} {...axisStyle} />
              <AxisBottom
                top={SIZE_H}
                scale={x}
                tickValues={xTicks}
                numTicks={8}
                tickFormat={(v) => formatAxisValue(xField, Number(v))}
                label={xField.label}
                {...axisStyle}
                labelProps={{ className: 'fill-muted-foreground text-xs', textAnchor: 'middle' }}
              />
            </Group>

            {/* ---- Cursor, across both panels ---- */}
            {cursorRow && (
              <g className="pointer-events-none" data-export="skip">
                <line
                  x1={at(cursorRow)}
                  x2={at(cursorRow)}
                  y1={0}
                  y2={SECURITY_H + GAP + SIZE_H}
                  className="stroke-ring"
                  strokeWidth={1}
                />
                {cursorRow.bits !== null && (
                  <circle cx={at(cursorRow)} cy={ySec(cursorRow.bits)} r={4} className="fill-ring" />
                )}
                {cursorRow.size !== null && (
                  <circle
                    cx={at(cursorRow)}
                    cy={SECURITY_H + GAP + ySize(cursorRow.size)}
                    r={4}
                    className="fill-ring"
                  />
                )}
              </g>
            )}
          </Group>
        </svg>
      )}
    </div>
  )
}

function TargetLine({ y, width, label }: { y: number; width: number; label: string }) {
  return (
    <g className="pointer-events-none">
      <line x1={0} x2={width} y1={y} y2={y} className="stroke-muted-foreground/50" strokeDasharray="3 3" />
      <text x={width - 4} y={y - 4} textAnchor="end" className="fill-muted-foreground text-[10px]">
        {label}
      </text>
    </g>
  )
}
