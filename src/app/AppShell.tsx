// The fixed frame around every screen: header, the current route's page,
// footer. The frame is exactly the window's height (h-dvh); the page in the
// middle row scrolls inside it.

import { Link, Outlet } from '@tanstack/react-router'
import { TourHost } from '@/learn/tour/TourHost'
import { Logo } from './Logo'
import { applyUpdate, useOffline } from '@/offline/offline'
import type { EngineStatus } from '@/engine/protocol'
import { useEngineStatus, useSizeEngineStatus } from '@/engine/queries'
import { ThemeSwitch } from './ThemeSwitch'

type NavItem = {
  to: '/' | '/workbench' | '/scenarios' | '/compare' | '/sweep' | '/learn'
  label: string
  exact?: boolean
  /** The tour points at this link (data-tour). */
  tour?: string
}

const NAV: NavItem[] = [
  { to: '/', label: 'Overview', exact: true },
  { to: '/workbench', label: 'Workbench' },
  { to: '/scenarios', label: 'Scenarios' },
  { to: '/compare', label: 'Compare' },
  { to: '/sweep', label: 'Sweep' },
  { to: '/learn', label: 'Learn', tour: 'learn-link' },
]

export function AppShell() {
  return (
    <div className="grid h-dvh grid-rows-[auto_1fr_auto]">
      <header className="flex h-12 items-stretch gap-8 border-b border-border px-4">
        <Link
          to="/"
          aria-label="soundcalc Studio, home"
          className="flex items-center gap-2 rounded-sm text-[15px] font-semibold tracking-tight focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          <Logo className="size-5" />
          <span>
            soundcalc <span className="font-normal text-muted-foreground">Studio</span>
          </span>
        </Link>
        <nav aria-label="Main" className="flex gap-6 text-sm">
          {NAV.map(({ to, label, exact, tour }) => (
            <Link
              key={to}
              to={to}
              data-tour={tour}
              // exact: "/" would otherwise count as active on every page.
              activeOptions={exact ? { exact: true } : undefined}
              // The current page: full-strength text and a cobalt rule along
              // the header's bottom edge (aria-current says it to screen readers).
              className="relative flex items-center text-muted-foreground transition-colors duration-150 hover:text-foreground focus-visible:text-foreground focus-visible:outline-none data-[status=active]:text-foreground data-[status=active]:after:absolute data-[status=active]:after:inset-x-0 data-[status=active]:after:-bottom-px data-[status=active]:after:h-0.5 data-[status=active]:after:rounded-full data-[status=active]:after:bg-primary"
            >
              {label}
            </Link>
          ))}
        </nav>
        <div className="ml-auto flex items-center">
          <ThemeSwitch />
        </div>
      </header>

      {/* min-h-0: a grid row is at least as tall as its content by default,
          which would push the footer off-screen. This lets the row shrink to
          the space left, so the panes inside can scroll instead. Below the lg
          breakpoint, this whole area scrolls as one column. */}
      {/* relative: absolutely positioned descendants (screen-reader-only
          text is) are placed inside <main> and clipped by its scrolling.
          Without it they'd be placed against the whole document, which then
          grows taller than the window and scrolls header and footer away. */}
      <main className="relative min-h-0 overflow-auto lg:overflow-hidden">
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
    <footer className="flex h-8 items-center justify-between gap-4 border-t border-border px-4 text-xs text-muted-foreground">
      {/* role="status": screen readers announce changes politely. */}
      <span role="status" className="flex items-center gap-1.5">
        {/* Green when ready, amber (pulsing) while starting, red if it failed. */}
        <span
          aria-hidden
          className={`size-1.5 rounded-full ${
            status.stage === 'ready'
              ? 'bg-status-meets'
              : status.stage === 'failed'
                ? 'bg-status-misses'
                : 'animate-pulse bg-status-near'
          }`}
        />
        Engine: {statusLabel(status)}
        {sizeStatus.stage !== 'idle' && ` · worst-case sizes: ${statusLabel(sizeStatus)}`}
      </span>
      <OfflineStatus />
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

/**
 * Whether the site works offline (decision 32e), and the notice when a new
 * version is ready (32c). Nothing in development, where there's no service
 * worker.
 */
function OfflineStatus() {
  const { supported, ready, saving, online, update } = useOffline()
  if (!supported) return null
  if (update)
    return (
      <span role="status" className="ml-auto flex items-center gap-2 text-foreground">
        {update.kind === 'waiting' ? 'A new version of the Studio is ready.' : 'The Studio was updated in another tab.'}
        {/* A plain button: the shared Button component (and its styling
            library) would add to the first download of every page. */}
        <button
          type="button"
          onClick={applyUpdate}
          className="rounded-md bg-primary px-2 py-0.5 text-xs font-medium text-primary-foreground hover:bg-primary/90 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          Reload
        </button>
      </span>
    )
  return (
    <span role="status" className="ml-auto">
      {!online
        ? ready
          ? 'Offline: using the saved copy'
          : 'Offline'
        : ready
          ? 'Works offline'
          : saving
            ? 'Saving for offline use…'
            : ''}
    </span>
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
