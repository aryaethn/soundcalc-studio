// The home page: every zkVM at a glance, from the build-time snapshot, so
// it appears instantly while the engine starts in the background (ready for
// when the visitor opens a zkVM in the workbench).

import { lazy, Suspense } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { useReplaceWorking } from '@/state/useReplaceWorking'
import { Mark } from '@/workbench/StatusMark'
import { Leaderboard } from './Leaderboard'
import { snapshot } from './snapshot'
import { TARGETS } from './targets'

// Code splitting: the chart (and visx) arrive after the table, which is the
// part a visitor can read first.
const OverviewChart = lazy(() => import('./OverviewChart').then((m) => ({ default: m.OverviewChart })))

export function OverviewPage() {
  const navigate = useNavigate()
  const { replace, dialog } = useReplaceWorking('this zkVM')
  const { source } = snapshot

  function open(presetId: string) {
    // Asks first if the workbench has edits that this would discard.
    replace({ presetId, overrides: {}, selectedCircuit: null }, () => navigate({ to: '/workbench' }))
  }

  return (
    // The shell's main area doesn't scroll on wide screens (the workbench
    // panes scroll instead), so this page scrolls itself.
    <div className="h-full overflow-auto">
      <div className="mx-auto flex max-w-7xl flex-col gap-6 p-6">
        <header className="flex flex-col gap-1.5">
          <h1 className="text-xl font-semibold">zkVM overview</h1>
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

        <section aria-labelledby="chart-title" className="flex flex-col gap-2">
          <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
            <h2 id="chart-title" className="text-sm font-medium">
              Security against proof size
            </h2>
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
            <h2 id="leaderboard-title" className="text-sm font-medium">
              Leaderboard
            </h2>
            <Legend />
          </div>
          <Leaderboard onOpen={open} />
        </section>
      </div>
      {dialog}
    </div>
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
