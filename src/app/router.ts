// Every route in the app, in one place (code-based routing).
// Overview, Compare, Sweep and Learn join here later in v1.

import { createRootRoute, createRoute, createRouter } from '@tanstack/react-router'
import { SharePage } from '@/share/SharePage'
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
const shareRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/share',
  component: SharePage,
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
