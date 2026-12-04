// Sweeps: vary one or two parameters of one circuit of the workbench draft,
// see security and size across the range, and find the frontier.
//
// The settings of the last run live in the URL (like compare), so reload
// and Back work; a finished sweep is cached, so returning shows it at once.

import { lazy, Suspense, useState } from 'react'
import { Link, useNavigate, useSearch } from '@tanstack/react-router'
import type { TomlTable } from 'smol-toml'
import { SegmentedSwitch } from '@/components/SegmentedSwitch'
import { Button } from '@/components/ui/button'
import { useEngineStatus, usePresetToml, useSizeEngineStatus } from '@/engine/queries'
import { baseName, useBase } from '@/imports/bases'
import { useOpenScenario } from '@/scenarios/open'
import { countEdits, presetValue } from '@/state/overrides'
import { parseToml } from '@/state/scenario'
import { useStudio } from '@/state/studio'
import { sameValue } from '@/workbench/params'
import {
  type Axis,
  axisValues,
  buildGrid,
  cheapestMeeting,
  decodeSettings,
  defaultAxis,
  encodeSettings,
  formatAxisValue,
  doubles,
  MAX_POINTS,
  paretoFrontier,
  type SweepField,
  sweepFields,
  type SweepRow,
  type SweepSettings,
  toRows,
} from './model'
import type { ChartExportSpec } from '@/export/chart-export'
import { ExportChartButton } from '@/export/ExportChartButton'
import { ExportTableButton } from '@/export/ExportTableButton'
import { slug } from '@/lib/slug'
import { FrontierPanel } from './FrontierPanel'
import { sweepTable } from './sweep-export'
import { type HeatMetric, heatScale } from './heat-colors'
import { type SweepRun, useCancelSweep, useSweep } from './useSweep'

// Code splitting: the charts (and visx) load with the first result.
const SweepLines = lazy(() => import('./SweepLines').then((m) => ({ default: m.SweepLines })))
const SweepHeatmap = lazy(() => import('./SweepHeatmap').then((m) => ({ default: m.SweepHeatmap })))

type CircuitChoice = { name: string; family: string; fields: SweepField[] }

export function SweepPage() {
  const search = useSearch({ from: '/sweep' })
  const navigate = useNavigate({ from: '/sweep' })
  const presetId = useStudio((s) => s.presetId)
  const overrides = useStudio((s) => s.overrides)
  const { scenario } = useOpenScenario()
  const presetName = baseName(useBase(presetId), presetId)
  const toml = usePresetToml(presetId)
  const status = useEngineStatus()

  if (!toml.data) {
    return <Page>{status.stage === 'failed' ? `Engine failed: ${status.error}` : 'Loading the zkVM…'}</Page>
  }
  const config = parseToml(toml.data)
  const circuits: CircuitChoice[] = ((config.circuits ?? []) as TomlTable[]).map((section) => ({
    name: String(section.name),
    family: String(section.protocol_family),
    fields: sweepFields(config, String(section.name), overrides),
  }))

  // The URL's settings, if they still fit the draft's zkVM.
  const fromUrl = decodeSettings(search)
  const urlCircuit = fromUrl && circuits.find((c) => c.name === fromUrl.circuit && c.fields.length > 0)
  const settings =
    fromUrl && urlCircuit && fieldOf(urlCircuit, fromUrl.x.key) && (!fromUrl.y || fieldOf(urlCircuit, fromUrl.y.key))
      ? fromUrl
      : null

  const base = (
    <p className="text-sm text-muted-foreground">
      On top of the workbench draft: <span className="text-foreground">{presetName}</span>
      {scenario ? ` (“${scenario.name}”)` : ''} with {countEdits(overrides)} edit
      {countEdits(overrides) === 1 ? '' : 's'}.{' '}
      <Link to="/workbench" className="underline underline-offset-4 hover:text-foreground">
        Change it in the workbench
      </Link>
      .
    </p>
  )

  if (!circuits.some((c) => c.fields.length > 0)) {
    return (
      <Page>
        {base}
        <p className="text-sm">
          None of {presetName}’s circuits can be swept: this Studio doesn’t know their protocol family yet.
        </p>
      </Page>
    )
  }

  return (
    <Page>
      {base}
      <SweepForm
        // A new key resets the form's local state when the URL changes from
        // outside (Back, a link), so the form always starts from the URL.
        key={`${presetId}|${JSON.stringify(search)}`}
        circuits={circuits}
        initial={settings}
        onRun={(next) => navigate({ search: encodeSettings(next) })}
      />
      {search.circuit && !settings && (
        <p role="alert" className="text-sm text-muted-foreground">
          This link’s sweep doesn’t fit the draft’s zkVM ({presetName}); pick the settings again.
        </p>
      )}
      {settings && (
        <SweepResults
          // A different run starts with no cursor.
          key={JSON.stringify(settings)}
          config={config}
          circuit={circuits.find((c) => c.name === settings.circuit)!}
          isFinal={circuits.at(-1)?.name === settings.circuit}
          settings={settings}
          presetId={presetId}
          zkvmName={presetName}
          overrides={overrides}
        />
      )}
    </Page>
  )
}

function Page({ children }: { children: React.ReactNode }) {
  return (
    <div className="h-full overflow-auto">
      <div className="flex flex-col gap-6 px-6 py-8">
        <h1 className="text-2xl font-semibold tracking-tight">Sweep</h1>
        {children}
      </div>
    </div>
  )
}

const fieldOf = (circuit: CircuitChoice, key: string) => circuit.fields.find((f) => f.key === key)

// ---------------------------------------------------------------- the form

function SweepForm({
  circuits,
  initial,
  onRun,
}: {
  circuits: CircuitChoice[]
  initial: SweepSettings | null
  onRun: (settings: SweepSettings) => void
}) {
  const selected = useStudio((s) => s.selectedCircuit)
  const firstSweepable =
    circuits.find((c) => c.name === selected && c.fields.length) ?? circuits.find((c) => c.fields.length)!
  const [circuitName, setCircuitName] = useState(initial?.circuit ?? firstSweepable.name)
  const circuit = circuits.find((c) => c.name === circuitName)!
  const isFinal = circuits.at(-1)!.name === circuitName

  const startX = initial?.x ?? defaultAxis(fieldOf(circuit, 'num_queries') ?? circuit.fields[0])
  const [x, setX] = useState<Axis>(startX)
  const [y, setY] = useState<Axis | null>(initial?.y ?? null)
  const [worstCase, setWorstCase] = useState(initial?.worstCase ?? false)

  function pickCircuit(name: string) {
    const next = circuits.find((c) => c.name === name)!
    setCircuitName(name)
    // Keep the same parameters if the new circuit has them.
    const xField = fieldOf(next, x.key) ?? fieldOf(next, 'num_queries') ?? next.fields[0]
    setX(fieldOf(next, x.key) ? x : defaultAxis(xField))
    setY(y && fieldOf(next, y.key) && y.key !== xField.key ? y : null)
  }

  const xField = fieldOf(circuit, x.key)!
  const yField = y ? fieldOf(circuit, y.key) : undefined
  const xValues = axisValues(xField, x)
  const yValues = y && yField ? axisValues(yField, y) : null
  const problem =
    typeof xValues === 'string'
      ? `${xField.label}: ${xValues}`
      : typeof yValues === 'string'
        ? `${yField!.label}: ${yValues}`
        : null
  const count = problem ? 0 : (xValues as number[]).length * (yValues ? (yValues as number[]).length : 1)
  const tooMany = count > MAX_POINTS
  const settings: SweepSettings = { circuit: circuitName, x, y, worstCase: worstCase && isFinal }
  const unchanged = initial !== null && JSON.stringify(initial) === JSON.stringify(settings)

  return (
    <form
      className="flex flex-col gap-3 rounded-lg bg-muted/50 p-4"
      onSubmit={(e) => {
        e.preventDefault()
        if (!problem && !tooMany) onRun(settings)
      }}
    >
      <div className="flex flex-wrap items-end gap-4">
        <label className="flex flex-col gap-1 text-xs text-muted-foreground">
          Circuit
          <select
            value={circuitName}
            onChange={(e) => pickCircuit(e.target.value)}
            className="rounded-md border border-input bg-card transition-colors duration-150 hover:border-foreground/30 px-2 py-1 text-sm text-foreground"
          >
            {circuits.map((c, i) => (
              <option key={c.name} value={c.name} disabled={c.fields.length === 0}>
                {c.name}
                {i === circuits.length - 1 ? ' (final)' : ''}
                {c.fields.length === 0 ? ` (${c.family}: no form yet)` : ''}
              </option>
            ))}
          </select>
        </label>
        <label className="flex items-center gap-2 pb-1.5 text-sm">
          <input
            type="checkbox"
            checked={worstCase && isFinal}
            disabled={!isFinal}
            onChange={(e) => setWorstCase(e.target.checked)}
            className="size-4 accent-primary"
          />
          <span className={isFinal ? '' : 'text-muted-foreground'}>
            Worst-case size too {isFinal ? '(slower)' : '(final circuit only)'}
          </span>
        </label>
      </div>

      <AxisRow name="First parameter" circuit={circuit} axis={x} exclude={y?.key} onChange={setX} />
      {y ? (
        <AxisRow
          name="Second parameter"
          circuit={circuit}
          axis={y}
          exclude={x.key}
          onChange={setY}
          onRemove={() => setY(null)}
        />
      ) : (
        circuit.fields.length > 1 && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="self-start"
            onClick={() => setY(defaultAxis(circuit.fields.find((f) => f.key !== x.key)!))}
          >
            + Second parameter (heatmap)
          </Button>
        )
      )}

      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={!!problem || tooMany || count === 0 || unchanged}>
          Run sweep
        </Button>
        <span role="status" className={`text-sm ${problem || tooMany ? 'text-destructive' : 'text-muted-foreground'}`}>
          {problem ?? (tooMany ? `${count} points: at most ${MAX_POINTS}.` : `${count} point${count === 1 ? '' : 's'}`)}
        </span>
      </div>
    </form>
  )
}

function AxisRow({
  name,
  circuit,
  axis,
  exclude,
  onChange,
  onRemove,
}: {
  name: string
  circuit: CircuitChoice
  axis: Axis
  exclude?: string
  onChange: (axis: Axis) => void
  onRemove?: () => void
}) {
  const field = fieldOf(circuit, axis.key)!
  const number = (key: 'from' | 'to' | 'step', label: string) => (
    <label className="flex flex-col gap-1 text-xs text-muted-foreground">
      {label}
      <input
        type="number"
        value={Number.isNaN(axis[key]) ? '' : axis[key]}
        onChange={(e) => onChange({ ...axis, [key]: e.target.value === '' ? NaN : Number(e.target.value) })}
        className="w-24 rounded-md border border-input bg-card transition-colors duration-150 hover:border-foreground/30 px-2 py-1 text-sm text-foreground tabular-nums"
      />
    </label>
  )
  return (
    <fieldset className="flex flex-wrap items-end gap-3">
      <legend className="sr-only">{name}</legend>
      <label className="flex flex-col gap-1 text-xs text-muted-foreground">
        {name}
        <select
          value={axis.key}
          onChange={(e) => onChange(defaultAxis(fieldOf(circuit, e.target.value)!))}
          className="rounded-md border border-input bg-card transition-colors duration-150 hover:border-foreground/30 px-2 py-1 text-sm text-foreground"
        >
          {circuit.fields
            .filter((f) => f.key !== exclude)
            .map((f) => (
              <option key={f.key} value={f.key}>
                {f.label} (now {formatAxisValue(f, f.current)})
              </option>
            ))}
        </select>
      </label>
      {number('from', field.spec.kind === 'blowup' ? 'From (blowup)' : 'From')}
      {number('to', 'To')}
      {doubles(field.spec) ? (
        <span className="pb-1.5 text-xs text-muted-foreground">doubling</span>
      ) : (
        number('step', 'Step')
      )}
      {onRemove && (
        <Button type="button" variant="ghost" size="sm" onClick={onRemove}>
          Remove
        </Button>
      )}
    </fieldset>
  )
}

// ---------------------------------------------------------------- results

function SweepResults({
  config,
  circuit,
  isFinal,
  settings,
  presetId,
  zkvmName,
  overrides,
}: {
  zkvmName: string
  config: TomlTable
  circuit: CircuitChoice
  isFinal: boolean
  settings: SweepSettings
  presetId: string
  overrides: ReturnType<typeof useStudio.getState>['overrides']
}) {
  const navigate = useNavigate()
  const sizeStatus = useSizeEngineStatus()
  const engineStatus = useEngineStatus()
  const commit = engineStatus.stage === 'ready' ? engineStatus.source.commit : null
  const [cursor, setCursor] = useState<number | null>(null)
  const [target, setTarget] = useState(128)
  const [metric, setMetric] = useState<HeatMetric>('security')

  const xField = fieldOf(circuit, settings.x.key)!
  const yField = settings.y ? fieldOf(circuit, settings.y.key) : undefined
  const grid = buildGrid(
    { field: xField, values: axisValues(xField, settings.x) as number[] },
    yField && settings.y ? { field: yField, values: axisValues(yField, settings.y) as number[] } : null,
  )
  const run: SweepRun = { presetId, overrides, settings, points: grid.points }
  const sweep = useSweep(run)
  const cancel = useCancelSweep()

  const results = sweep.data ?? []
  const rows = toRows(grid, results)
  const total = grid.points.length
  const running = sweep.fetchStatus === 'fetching'
  const frontierRows = paretoFrontier(rows)
  const frontier = new Set(frontierRows.map((r) => r.index))
  const best = cheapestMeeting(rows, target)
  const rejected = rows.filter((r) => r.error)

  function applyValues(row: SweepRow) {
    const studio = useStudio.getState()
    for (const [key, value] of Object.entries(row.values)) {
      // A value equal to the preset's removes the edit, as the form does.
      if (sameValue(value, presetValue(config, { circuit: circuit.name, key }))) studio.resetParam(circuit.name, key)
      else studio.setParam(circuit.name, key, value)
    }
    studio.selectCircuit(circuit.name)
    void navigate({ to: '/workbench' })
  }

  /** What the exported chart carries besides the chart (decision 29d). */
  function chartSpec(): ChartExportSpec {
    const swept = yField ? `${xField.label} × ${yField.label}` : xField.label
    const short = commit ? ` · soundcalc ${commit.slice(0, 7)}` : ''
    const measured = {
      target,
      bits: rows.map((r) => r.bits).filter((v): v is number => v !== null),
      sizes: rows.map((r) => r.size).filter((v): v is number => v !== null),
    }
    const light = heatScale('light', metric, measured)
    return {
      title: `${zkvmName} · ${circuit.name}: ${swept}`,
      caption: `Sweep of ${results.length} points on top of the workbench draft${short}`,
      legend: yField
        ? [
            {
              label: metric === 'security' ? `bits (neutral at the ${target}-bit target)` : 'KiB expected',
              swatch: {
                shape: 'gradient',
                stops: { light: light.stops(11), dark: heatScale('dark', metric, measured).stops(11) },
                from: String(light.domain[0]),
                to: String(light.domain[1]),
              },
            },
            { label: `${target}-bit contour`, swatch: { shape: 'line', color: 'var(--foreground)' } },
          ]
        : [
            { label: `${circuit.name} (its credited regime)`, swatch: { shape: 'line', color: 'var(--foreground)' } },
            { label: 'whole zkVM’s verdict', swatch: { shape: 'dashed', color: 'var(--muted-foreground)' } },
            { label: 'frontier', swatch: { shape: 'ring', color: 'var(--foreground)' } },
            { label: `cheapest reaching ${target} bits`, swatch: { shape: 'dot', color: 'var(--status-meets)' } },
          ],
      notes: [
        yField
          ? 'Dots in a cell: frontier points; green: the cheapest reaching the target. ×: rejected by soundcalc.'
          : 'Size panel: solid is the expected proof size, dotted the worst case. ×: rejected by soundcalc.',
      ],
      fileName: slug(`${zkvmName} ${circuit.name} sweep`),
    }
  }

  const chartProps = {
    rows,
    xField,
    target,
    frontier,
    best: best?.index ?? null,
    cursor,
    setCursor,
    onUse: applyValues,
    label: `Sweep chart, ${total} points. Arrow keys move between points; Enter uses the selected point’s values.`,
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-3 text-sm">
        <progress value={results.length} max={total} className="h-2 w-48 accent-primary" aria-label="Sweep progress" />
        <span className="text-muted-foreground tabular-nums">
          {results.length} of {total} points
          {running && sizeStatus.stage !== 'ready' && ' · starting the background engine…'}
          {!running && results.length < total && ' · stopped'}
        </span>
        {running ? (
          <Button size="sm" variant="outline" onClick={() => void cancel(run)}>
            Cancel
          </Button>
        ) : (
          results.length < total && (
            <Button size="sm" variant="outline" onClick={() => void sweep.refetch()}>
              Run again
            </Button>
          )
        )}
        {results.length > 0 && (
          <ExportTableButton
            label="Export the sweep’s points"
            fileName={slug(`${zkvmName} ${circuit.name} sweep`)}
            tables={() => [sweepTable({ rows, xField, yField, circuit: circuit.name, zkvmName, commit })]}
          />
        )}
        {rejected.length > 0 && (
          <span className="text-xs text-muted-foreground">
            × {rejected.length} rejected by soundcalc, e.g. “{rejected[0].error}”
            {rejected.some((r) => r.error!.includes('FRI_early_stop_degree')) &&
              '. A different blowup or trace length changes how many FRI folding rounds fit: change the early-stop degree or folding factors in the workbench to match.'}
          </span>
        )}
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_24rem]">
        <div className="flex min-w-0 flex-col gap-2">
          <Readout
            row={cursor === null ? null : rows[cursor]}
            xField={xField}
            yField={yField}
            circuit={circuit.name}
            onUse={applyValues}
          />
          <div className="flex flex-wrap items-center justify-between gap-2">
            {yField ? (
              <SegmentedSwitch
                label="Heatmap color"
                value={metric}
                onChange={setMetric}
                options={[
                  { value: 'security', label: 'Security' },
                  { value: 'size', label: 'Proof size' },
                ]}
              />
            ) : (
              <span />
            )}
            {results.length > 0 && (
              <ExportChartButton
                label="Export the chart"
                svg={() => document.querySelector<SVGSVGElement>('svg[data-chart="sweep"]')}
                spec={chartSpec}
              />
            )}
          </div>
          <Suspense fallback={<div className="h-96" />}>
            {yField ? (
              <SweepHeatmap {...chartProps} yField={yField} xs={grid.xs} ys={grid.ys!} metric={metric} />
            ) : (
              <SweepLines {...chartProps} isFinal={isFinal} />
            )}
          </Suspense>
          {!yField && (
            <p className="text-xs text-muted-foreground">
              Solid: {circuit.name} (its credited regime). Dashed: the whole zkVM’s verdict. Dots: frontier; green: the
              cheapest point reaching {target} bits. × : rejected by soundcalc.
            </p>
          )}
        </div>
        <FrontierPanel
          frontier={frontierRows}
          best={best}
          target={target}
          setTarget={setTarget}
          isFinal={isFinal}
          circuit={circuit.name}
          xField={xField}
          yField={yField}
          done={!running && results.length === total}
          onUse={applyValues}
          onShow={setCursor}
        />
      </div>
    </div>
  )
}

/** The selected point in words. role="status": announced as the cursor moves. */
function Readout({
  row,
  xField,
  yField,
  circuit,
  onUse,
}: {
  row: SweepRow | null
  xField: SweepField
  yField?: SweepField
  circuit: string
  onUse: (row: SweepRow) => void
}) {
  return (
    <div className="flex min-h-9 flex-wrap items-center gap-x-3 gap-y-1 rounded-md bg-muted/40 px-3 py-1.5 text-sm">
      <span role="status" data-testid="sweep-readout" className="tabular-nums">
        {row === null ? (
          <span className="text-muted-foreground">Point at the chart, or focus it and use the arrow keys.</span>
        ) : (
          <>
            {xField.label} {formatAxisValue(xField, row.x)}
            {yField && row.y !== null && `, ${yField.label} ${formatAxisValue(yField, row.y)}`}:{' '}
            {row.error
              ? `rejected by soundcalc (${row.error})`
              : row.bits === null
                ? 'not computed yet'
                : `${circuit} ${row.bits} bits (${row.regime}), zkVM ${row.zkvmBits} bits, ${row.size ?? 'TODO'} KiB${row.worst !== null ? ` (worst case ${row.worst} KiB)` : ''}`}
          </>
        )}
      </span>
      {row && row.bits !== null && (
        <Button size="xs" variant="outline" onClick={() => onUse(row)}>
          Use these values
        </Button>
      )}
    </div>
  )
}
