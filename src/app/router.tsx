// Every route in the app, in one place (code-based routing).
// Learn joins here later in v1.

import { createRootRoute, createRoute, createRouter, lazyRouteComponent } from '@tanstack/react-router'
import { OverviewPage } from '@/overview/OverviewPage'
import type { SweepSearch } from '@/sweep/model'
import { AppShell } from './AppShell'
import { NotFound } from './NotFound'

const rootRoute = createRootRoute({
  component: AppShell,
  notFoundComponent: NotFound,
})

// The home page, in the main bundle: it's the first screen.
const overviewRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/',
  component: OverviewPage,
})

// Code splitting: every route except the first screen is lazy. Its page
// lives in a separate file that loads when the route is first visited.
const loading = () => <p className="p-4 text-sm text-muted-foreground">Loading…</p>

const workbenchRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/workbench',
  component: lazyRouteComponent(() => import('@/workbench/WorkbenchPage'), 'WorkbenchPage'),
  pendingComponent: loading,
})

// A shared scenario, read-only. The scenario itself is in the URL fragment
// (#v=1&preset=…), which the router passes through untouched.
const shareRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/share',
  component: lazyRouteComponent(() => import('@/share/SharePage'), 'SharePage'),
  pendingComponent: loading,
})

// The saved scenarios library.
const scenariosRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/scenarios',
  component: lazyRouteComponent(() => import('@/scenarios/ScenariosPage'), 'ScenariosPage'),
  pendingComponent: loading,
})

// Two to four scenarios side by side. The columns are in the search params
// (?c=...), checked here: the router hands the page a typed object.
const compareRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/compare',
  validateSearch: (search: Record<string, unknown>): { c?: string } =>
    typeof search.c === 'string' ? { c: search.c } : {},
  component: lazyRouteComponent(() => import('@/scenarios/ComparePage'), 'ComparePage'),
  pendingComponent: loading,
})

// Parameter sweeps on the workbench draft. The last run's settings are in
// the search params, checked again by the page against the draft's zkVM.
const sweepRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/sweep',
  validateSearch: (search: Record<string, unknown>): SweepSearch => {
    const text = (key: string) => (typeof search[key] === 'string' ? { [key]: search[key] as string } : {})
    return { ...text('circuit'), ...text('x'), ...text('y'), ...(search.wc === true ? { wc: true } : {}) }
  },
  component: lazyRouteComponent(() => import('@/sweep/SweepPage'), 'SweepPage'),
  pendingComponent: loading,
})

// Learn mode: the tour, the glossary and the papers (decision 30h).
const learnRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/learn',
  component: lazyRouteComponent(() => import('@/learn/LearnPage'), 'LearnPage'),
})

const routeTree = rootRoute.addChildren([
  overviewRoute,
  learnRoute,
  workbenchRoute,
  scenariosRoute,
  compareRoute,
  sweepRoute,
  shareRoute,
])

export const router = createRouter({
  routeTree,
  // The site lives in a subfolder (see vite.config.ts); routes are relative to it.
  basepath: import.meta.env.BASE_URL,
})

// Registers our routes with TanStack Router's types, so <Link to="..."> only
// accepts paths that exist.
declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router
  }
}
