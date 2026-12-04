// Playwright, with one change: every test's browser is a returning
// visitor, so the first-visit tour (src/learn/tour) doesn't cover the page.
// The tour's own tests import `firstVisit` instead.

import { test as base } from '@playwright/test'

export * from '@playwright/test'

export const test = base.extend({
  // Playwright calls the second argument `use`; renamed, as linters take
  // that name for React's use() hook.
  context: async ({ context }, provide) => {
    await context.addInitScript(() => {
      try {
        if (!localStorage.getItem('soundcalc-studio:learn'))
          localStorage.setItem('soundcalc-studio:learn', '{"tourSeen":true}')
      } catch {
        // about:blank and the like have no localStorage.
      }
    })
    await provide(context)
  },
})

/** A browser that has never seen the site. */
export const firstVisit = base
