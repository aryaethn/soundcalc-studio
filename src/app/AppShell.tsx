// The fixed frame around every screen: header, the current route's page,
// footer. The frame is exactly the window's height (h-dvh); the page in the
// middle row scrolls inside it.

import { Link, Outlet } from '@tanstack/react-router'
import { TourHost } from '@/learn/tour/TourHost'
import type { EngineStatus } from '@/engine/protocol'
import { useEngineStatus, useSizeEngineStatus } from '@/engine/queries'
import { ThemeSwitch } from './ThemeSwitch'

export function AppShell() {
  return (
    <div className="grid h-dvh grid-rows-[auto_1fr_auto]">
      <header className="flex items-center gap-6 border-b border-border px-4 py-2">
        <span className="font-semibold">soundcalc Studio</span>
        <nav aria-label="Main" className="flex gap-4 text-sm">
          {/* exact: "/" would otherwise count as active on every page. */}
          <Link
            to="/"
            activeOptions={{ exact: true }}
            className="text-muted-foreground hover:text-foreground data-[status=active]:text-foreground"
          >
            Overview
          </Link>
          <Link
            to="/workbench"
            className="text-muted-foreground hover:text-foreground data-[status=active]:text-foreground"
          >
            Workbench
          </Link>
          <Link
            to="/scenarios"
            className="text-muted-foreground hover:text-foreground data-[status=active]:text-foreground"
          >
            Scenarios
          </Link>
          <Link
            to="/compare"
            className="text-muted-foreground hover:text-foreground data-[status=active]:text-foreground"
          >
            Compare
          </Link>
          <Link
            to="/sweep"
            className="text-muted-foreground hover:text-foreground data-[status=active]:text-foreground"
          >
            Sweep
          </Link>
          <Link
            to="/learn"
            data-tour="learn-link"
            className="text-muted-foreground hover:text-foreground data-[status=active]:text-foreground"
          >
            Learn
          </Link>
        </nav>
        <div className="ml-auto">
          <ThemeSwitch />
        </div>
      </header>

      {/* min-h-0: a grid row is at least as tall as its content by default,
          which would push the footer off-screen. This lets the row shrink to
          the space left, so the panes inside can scroll instead. Below the lg
          breakpoint, this whole area scrolls as one column. */}
      <main className="min-h-0 overflow-auto lg:overflow-hidden">
        <Outlet />
      </main>
      <TourHost />

      <EngineFooter />
    </div>
  )
}

function EngineFooter() {
  const status = useEngineStatus()
  const sizeStatus = useSizeEngineStatus()

  return (
    <footer className="flex items-center justify-between gap-4 border-t border-border px-4 py-1.5 text-xs text-muted-foreground">
      {/* role="status": screen readers announce changes politely. */}
      <span role="status">
        Engine: {statusLabel(status)}
        {sizeStatus.stage !== 'idle' && ` · worst-case sizes: ${statusLabel(sizeStatus)}`}
      </span>
      {status.stage === 'ready' && (
        <a
          className="font-mono hover:text-foreground"
          href={`https://github.com/${status.source.repo}/commit/${status.source.commit}`}
          target="_blank"
          rel="noreferrer"
        >
          soundcalc {status.source.commit.slice(0, 7)} · {status.source.date}
        </a>
      )}
    </footer>
  )
}

function statusLabel(status: EngineStatus): string {
  // A switch over every stage with a return in each case: if a stage is
  // added to EngineStatus, TypeScript reports this function as incomplete.
  switch (status.stage) {
    case 'idle':
      return 'not started'
    case 'loading-runtime':
      return 'starting Python…'
    case 'loading-soundcalc':
      return 'loading soundcalc…'
    case 'ready':
      return `ready (${(status.bootMs / 1000).toFixed(1)} s)`
    case 'failed':
      return `failed: ${status.error}`
  }
}
