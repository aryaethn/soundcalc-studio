// Every route in the app, in one place (code-based routing).
// Overview, Compare, Sweep and Learn join here later in v1.

import { createRootRoute, createRoute, createRouter, lazyRouteComponent } from '@tanstack/react-router'
import { WorkbenchPage } from '@/workbench/WorkbenchPage'
import { AppShell } from './AppShell'
import { NotFound } from './NotFound'

const rootRoute = createRootRoute({
  component: AppShell,
  notFoundComponent: NotFound,
})

const workbenchRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/',
  component: WorkbenchPage,
})

// A shared scenario, read-only. The scenario itself is in the URL fragment
// (#v=1&preset=…), which the router passes through untouched.
//
// Code splitting: every route except the first screen is lazy. Its page
// lives in a separate file that loads when the route is first visited.
const shareRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/share',
  component: lazyRouteComponent(() => import('@/share/SharePage'), 'SharePage'),
  pendingComponent: () => <p className="p-4 text-sm text-muted-foreground">Loading…</p>,
})

const routeTree = rootRoute.addChildren([workbenchRoute, shareRoute])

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
