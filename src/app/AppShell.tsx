// The fixed frame around every screen: header, the current route's page,
// footer. The frame is exactly the window's height (h-dvh); the page in the
// middle row scrolls inside it.

import { Link, Outlet } from '@tanstack/react-router'
import { useEngineStatus } from '@/engine/queries'

export function AppShell() {
  return (
    <div className="grid h-dvh grid-rows-[auto_1fr_auto]">
      <header className="flex items-center gap-6 border-b border-border px-4 py-2">
        <span className="font-semibold">soundcalc Studio</span>
        <nav aria-label="Main" className="flex gap-4 text-sm">
          <Link to="/" className="text-muted-foreground hover:text-foreground data-[status=active]:text-foreground">
            Workbench
          </Link>
        </nav>
      </header>

      {/* min-h-0: a grid row is at least as tall as its content by default,
          which would push the footer off-screen. This lets the row shrink to
          the space left, so the panes inside can scroll instead. Below the lg
          breakpoint, this whole area scrolls as one column. */}
      <main className="min-h-0 overflow-auto lg:overflow-hidden">
        <Outlet />
      </main>

      <EngineFooter />
    </div>
  )
}

function EngineFooter() {
  const status = useEngineStatus()

  let label: string
  switch (status.stage) {
    case 'loading-runtime':
      label = 'Starting Python…'
      break
    case 'loading-soundcalc':
      label = 'Loading soundcalc…'
      break
    case 'ready':
      label = `Engine ready (${(status.bootMs / 1000).toFixed(1)} s)`
      break
    case 'failed':
      label = `Engine failed: ${status.error}`
      break
  }

  return (
    <footer className="flex items-center justify-between gap-4 border-t border-border px-4 py-1.5 text-xs text-muted-foreground">
      {/* role="status": screen readers announce changes politely. */}
      <span role="status">{label}</span>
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
