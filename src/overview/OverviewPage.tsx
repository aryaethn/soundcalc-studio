// The home page: every zkVM at a glance, from the build-time snapshot, so
// it appears instantly while the engine starts in the background (ready for
// when the visitor opens a zkVM in the workbench).

import { lazy, Suspense, useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { useReplaceWorking } from '@/state/useReplaceWorking'
import { Mark } from '@/workbench/StatusMark'
import { DEFAULT_SORT, Leaderboard, sortedRows } from './Leaderboard'
import { leaderboardTable } from './leaderboard-export'
import type { ChartExportSpec } from '@/export/chart-export'
import { isBroken, type OverviewRow, snapshot } from './snapshot'
import { judgeOverall, TARGETS } from './targets'

// Code splitting: the chart (and visx) arrive after the table, which is the
// part a visitor can read first.
const OverviewChart = lazy(() => import('./OverviewChart').then((m) => ({ default: m.OverviewChart })))
// The export buttons too: their popover code would otherwise be part of
// the first download, for buttons few visitors press. They appear a moment
// after the table, in place (nothing moves).
const ExportTableButton = lazy(() =>
  import('@/export/ExportTableButton').then((m) => ({ default: m.ExportTableButton })),
)
const ExportChartButton = lazy(() =>
  import('@/export/ExportChartButton').then((m) => ({ default: m.ExportChartButton })),
)

export function OverviewPage() {
  const navigate = useNavigate()
  const { replace, dialog } = useReplaceWorking('this zkVM')
  const { source } = snapshot
  const [sort, setSort] = useState(DEFAULT_SORT)
  const counts = targetCounts()

  function open(presetId: string) {
    // Asks first if the workbench has edits that this would discard.
    replace({ presetId, overrides: {}, selectedCircuit: null }, () => navigate({ to: '/workbench' }))
  }

  return (
    // The shell's main area doesn't scroll on wide screens (the workbench
    // panes scroll instead), so this page scrolls itself.
    <div className="h-full overflow-auto">
      <div className="mx-auto flex max-w-7xl flex-col gap-10 px-6 py-8">
        <header className="flex flex-col gap-5">
          <div className="flex flex-col gap-2">
            <h1 className="text-xs font-semibold tracking-[0.14em] text-primary uppercase">zkVM overview</h1>
            {/* The page's headline: what the numbers below say, in one line. */}
            <p className="max-w-3xl text-3xl font-semibold tracking-tight text-balance">
              {counts.meets} of {counts.judged} zkVMs meet the {TARGETS.end2026.label} target.
            </p>
          </div>
          <TargetCounts counts={counts} />
          <p className="max-w-3xl text-sm text-muted-foreground">
            soundcalc’s security and proof-size estimates for every zkVM it models, against the EF’s targets:{' '}
            {TARGETS.may2026.bits} bits and at most {TARGETS.may2026.kib} KiB by {TARGETS.may2026.label}, then{' '}
            {TARGETS.end2026.bits} bits and at most {TARGETS.end2026.kib} KiB by the {TARGETS.end2026.label}. Open a
            zkVM to see where its security comes from and to try other parameters.
          </p>
          <p className="text-xs text-muted-foreground">
            Computed by soundcalc{' '}
            <a
              className="font-mono underline-offset-4 hover:text-foreground hover:underline"
              href={`https://github.com/${source.repo}/commit/${source.commit}`}
              target="_blank"
              rel="noreferrer"
            >
              {source.commit.slice(0, 7)}
            </a>{' '}
            ({source.date}) when this site was built.
          </p>
        </header>

        <section aria-labelledby="chart-title" data-tour="overview" className="flex flex-col gap-2">
          <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
            <div className="flex items-center gap-2">
              <h2 id="chart-title" className="text-base font-semibold tracking-tight">
                Security against proof size
              </h2>
              <Suspense fallback={null}>
                <ExportChartButton
                  label="Export the chart"
                  svg={() => document.querySelector<SVGSVGElement>('svg[data-chart="overview"]')}
                  spec={overviewChartSpec}
                />
              </Suspense>
            </div>
            <ChartLegend />
          </div>
          <p id="chart-desc" className="sr-only">
            One dot per zkVM; higher and further left is better. The leaderboard below lists the same numbers.
          </p>
          {/* A fixed height while loading, so the table below doesn't jump. */}
          <Suspense fallback={<div className="h-[380px]" />}>
            <OverviewChart onOpen={open} />
          </Suspense>
        </section>

        <section aria-labelledby="leaderboard-title" className="flex flex-col gap-2">
          <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
            {/* The button sits beside the heading, not in it: inside, its
                label would become part of the heading's (and the section's) name. */}
            <div className="flex items-center gap-2">
              <h2 id="leaderboard-title" className="text-base font-semibold tracking-tight">
                Leaderboard
              </h2>
              <Suspense fallback={null}>
                <ExportTableButton
                  label="Export the leaderboard"
                  fileName={`soundcalc-leaderboard-${source.commit.slice(0, 7)}`}
                  tables={() => [leaderboardTable(sortedRows(sort))]}
                />
              </Suspense>
            </div>
            <Legend />
          </div>
          <Leaderboard onOpen={open} sort={sort} setSort={setSort} />
        </section>
      </div>
      {dialog}
    </div>
  )
}

/** What the exported chart carries besides the chart: on screen, these sit around it. */
function overviewChartSpec(): ChartExportSpec {
  const { may2026, end2026 } = TARGETS
  const { source } = snapshot
  return {
    title: 'Security against proof size',
    caption: `Every zkVM soundcalc models · soundcalc ${source.commit.slice(0, 7)} (${source.date})`,
    legend: [
      {
        label: `End of 2026 target: ≥ ${end2026.bits} bits, ≤ ${end2026.kib} KiB`,
        swatch: { shape: 'rect', color: 'var(--status-meets)', alpha: { light: 0.18, dark: 0.25 } },
      },
      {
        label: `${may2026.label} target: ≥ ${may2026.bits} bits, ≤ ${may2026.kib} KiB`,
        swatch: { shape: 'rect', color: 'var(--status-near)', alpha: { light: 0.12, dark: 0.15 } },
      },
      { label: `meets the ${end2026.label} target`, swatch: { shape: 'dot', color: 'var(--status-meets)' } },
      { label: `meets ${may2026.label}’s only`, swatch: { shape: 'dot', color: 'var(--status-near)' } },
      { label: 'meets neither', swatch: { shape: 'dot', color: 'var(--status-misses)' } },
      { label: 'hollow: not in soundcalc’s summary', swatch: { shape: 'ring', color: 'var(--muted-foreground)' } },
    ],
    notes: ['Expected final proof size on a logarithmic axis (1 KiB = 1024 bytes); security is the weakest circuit’s.'],
    fileName: `soundcalc-overview-${source.commit.slice(0, 7)}`,
  }
}

/** How many zkVMs meet which target (those with a size to judge). */
function targetCounts() {
  const judged = snapshot.zkvms.filter((row): row is OverviewRow => !isBroken(row) && row.expectedProofSizeKib !== null)
  const status = judged.map((row) => judgeOverall(row.securityBits, row.expectedProofSizeKib!))
  return {
    judged: judged.length,
    meets: status.filter((s) => s === 'meets').length,
    near: status.filter((s) => s === 'near').length,
    misses: status.filter((s) => s === 'misses').length,
  }
}

/** The headline's three numbers, as a strip of figures separated by hairlines. */
function TargetCounts({ counts }: { counts: ReturnType<typeof targetCounts> }) {
  const { may2026, end2026 } = TARGETS
  const items = [
    { status: 'meets', value: counts.meets, label: `meet the ${end2026.label} target` },
    { status: 'near', value: counts.near, label: `meet only ${may2026.label}’s` },
    { status: 'misses', value: counts.misses, label: 'meet neither' },
  ] as const
  return (
    <dl className="grid max-w-2xl grid-cols-3 divide-x divide-border border-y border-border">
      {items.map(({ status, value, label }) => (
        <div key={status} className="flex flex-col gap-1 px-4 py-3 first:pl-0">
          <dt className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <Mark status={status} text="" />
            {label}
          </dt>
          <dd className="font-mono text-2xl font-medium tabular-nums">{value}</dd>
        </div>
      ))}
    </dl>
  )
}

/** Always visible, so the marks don't depend on hovering (touch, keyboard). */
function Legend() {
  const { may2026, end2026 } = TARGETS
  const items = [
    { status: 'meets', text: `meets the target for the ${end2026.label}` },
    { status: 'near', text: `meets only ${may2026.label}’s` },
    { status: 'misses', text: 'meets neither' },
  ] as const
  return (
    <ul aria-label="Legend" className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
      {items.map(({ status, text }) => (
        <li key={status} className="flex items-center gap-1.5">
          {/* The text is already visible here, so the mark adds nothing to read aloud. */}
          <Mark status={status} text="" />
          {text}
        </li>
      ))}
    </ul>
  )
}

function ChartLegend() {
  const { may2026, end2026 } = TARGETS
  const swatch = 'inline-block size-3 rounded-sm border border-border'
  return (
    <ul aria-label="Chart legend" className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
      <li className="flex items-center gap-1.5">
        <span aria-hidden className={`${swatch} bg-status-meets/18 dark:bg-status-meets/25`} />
        meets the target for the {end2026.label}
      </li>
      <li className="flex items-center gap-1.5">
        <span aria-hidden className={`${swatch} bg-status-near/12 dark:bg-status-near/15`} />
        meets {may2026.label}’s
      </li>
      <li className="flex items-center gap-1.5">
        <svg aria-hidden className="size-3" viewBox="0 0 12 12">
          <circle cx="6" cy="6" r="4.5" className="fill-muted-foreground" />
        </svg>
        listed in soundcalc’s summary
      </li>
      <li className="flex items-center gap-1.5">
        <svg aria-hidden className="size-3" viewBox="0 0 12 12">
          <circle cx="6" cy="6" r="4.5" className="fill-none stroke-muted-foreground" strokeWidth={1.5} />
        </svg>
        not listed
      </li>
    </ul>
  )
}
