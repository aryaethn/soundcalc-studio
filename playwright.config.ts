// Browser tests: drive the built app like a user and check what it shows
// against native soundcalc.
//
//   pnpm test:e2e                       builds, serves, tests
//   E2E_PREBUILT=1 pnpm test:e2e        serves the existing dist/ (CI)
//   E2E_BASE_URL=https://aryaethn.github.io/soundcalc-studio/ pnpm test:e2e
//                                       tests the deployed site
//
// The base URL ends in the site's subfolder; tests navigate relative to it
// ('./'), because '/' would mean the server's root, outside the site.

import { defineConfig } from '@playwright/test'

const baseURL = process.env.E2E_BASE_URL ?? 'http://localhost:4173/soundcalc-studio/'

export default defineConfig({
  testDir: 'tests/e2e',
  // Booting Python in the browser takes a few seconds.
  timeout: 90_000,
  expect: { timeout: 30_000 },
  // Each test boots its own copy of the engine; keep CI's 2 cores calm.
  workers: process.env.CI ? 1 : 2,
  reporter: process.env.CI ? [['github'], ['list']] : 'list',
  use: {
    baseURL,
    // Locally, use the installed Chrome instead of downloading a browser.
    channel: process.env.CI ? undefined : 'chrome',
    trace: 'retain-on-failure',
  },
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : {
        command: `${process.env.E2E_PREBUILT ? '' : 'pnpm build && '}pnpm preview --port 4173 --strictPort`,
        url: baseURL,
        reuseExistingServer: !process.env.CI,
        timeout: 180_000,
      },
})
