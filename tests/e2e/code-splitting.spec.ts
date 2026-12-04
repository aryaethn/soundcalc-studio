// Code splitting is a standing rule for this app: anything the first screen
// doesn't need loads on demand. These tests watch network requests so a
// future static import can't quietly pull deferred code back into the first
// load. They run against the production build (file names are hashed, so
// they match on the readable part).

import { expect, type Page, test } from './fixtures.ts'
import { editZiskMain, open } from './helpers.ts'

const DEFERRED = [
  /WorkbenchPage-/,
  // The parameter forms' metadata (every family): workbench-only.
  /params-/,
  /ScenariosPage-/,
  /ComparePage-/,
  /SweepPage-/,
  /SweepLines-/,
  /SweepHeatmap-/,
  /SharePage-/,
  /SaveAsPanel-/,
  /ConfirmDialogContent-/,
  /popover-content-/,
  /tooltip-content-/,
  /SharePanel-/,
  /SavesPanel-/,
  /ReplaceDialog-/,
  // TOML import and export: the dialog (with its checks), the export panel,
  // and the TOML writer (the Overview never builds a scenario's TOML).
  /ImportDialog-/,
  /ExportTomlPanel-/,
  /write-/,
  // Table and chart exports: the menus, the writers and the chart exporter.
  /ExportTablePanel-/,
  /ExportChartPanel-/,
  // Learn mode: the page, the panel, the tour and the glossary popups.
  /LearnPage-/,
  /WhyPanel-/,
  /Tour-/,
  /TermPanel-/,
]

function recordScripts(page: Page): string[] {
  const loaded: string[] = []
  page.on('request', (request) => {
    if (request.resourceType() === 'script') loaded.push(new URL(request.url()).pathname)
  })
  return loaded
}

const loadedMatching = (loaded: string[], pattern: RegExp) => loaded.some((path) => pattern.test(path))

test('deferred code is not loaded by the first screen', async ({ page }) => {
  test.skip(!!process.env.E2E_DEV, 'file names differ in the dev server')
  const loaded = recordScripts(page)
  // The first screen is the overview.
  await open(page, './')
  for (const pattern of DEFERRED) expect(loadedMatching(loaded, pattern), `${pattern} loaded at startup`).toBe(false)
})

test('popover code loads on intent; the dialog only when needed', async ({ page }) => {
  const loaded = recordScripts(page)
  await open(page)

  // Hovering is enough to start loading the panel (it's ready by the click).
  await page.getByRole('button', { name: 'Backup', exact: true }).hover()
  await expect.poll(() => loadedMatching(loaded, /popover-content-/)).toBe(true)
  await page.getByRole('button', { name: 'Backup', exact: true }).click()
  await expect(page.getByText('Autosaved in this browser')).toBeVisible()
  await page.keyboard.press('Escape')
  expect(loadedMatching(loaded, /ReplaceDialog-/)).toBe(false)

  // The confirm dialog's code arrives only when there are edits to replace.
  await editZiskMain(page, { num_queries: 180, grinding_query_phase: 20 })
  await page.goto('./share#v=1&preset=zisk')
  await page.getByRole('button', { name: 'Open a copy' }).click()
  await expect(page.getByRole('alertdialog')).toBeVisible()
  expect(loadedMatching(loaded, /ReplaceDialog-/)).toBe(true)
  expect(loadedMatching(loaded, /SharePage-/)).toBe(true)
})
