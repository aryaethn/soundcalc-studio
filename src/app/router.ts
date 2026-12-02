// Every route in the app, in one place (code-based routing).
// Overview, Compare, Sweep, Share and Learn join here in v1.

import { createRootRoute, createRoute, createRouter } from '@tanstack/react-router'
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

const routeTree = rootRoute.addChildren([workbenchRoute])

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
