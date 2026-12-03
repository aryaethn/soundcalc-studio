// Saved scenarios (the document model, the library) and compare, checked
// against native soundcalc.

import { readFile, writeFile } from 'node:fs/promises'
import { expect, type Page, test } from '@playwright/test'
import { editZiskMain, ok, open } from './helpers.ts'

const mainEdit = { num_queries: 180, grinding_query_phase: 20 }
const scenarioName = (page: Page) => page.getByTestId('scenario-name')
const libraryRow = (page: Page, name: string) =>
  page.getByRole('row').filter({ has: page.getByRole('rowheader').getByText(name, { exact: true }) })

async function saveAs(page: Page, name: string) {
  await page.getByRole('button', { name: /^Save( as new)?…$/ }).click()
  await page.getByRole('textbox', { name: 'Name' }).fill(name)
  await page.getByRole('textbox', { name: 'Name' }).press('Enter')
  await expect(scenarioName(page)).toHaveText(`${name} · saved`)
}

test('save, change, save again, save as new; the library lists them with native numbers', async ({ page }) => {
  await open(page)
  await expect(scenarioName(page)).toHaveText('Unsaved draft')
  await editZiskMain(page, mainEdit)
  await saveAs(page, 'Fewer grinding bits')

  // Any further edit makes the draft differ from its saved scenario.
  const queries = page.getByRole('region', { name: 'Parameters' }).getByRole('textbox', { name: 'FRI queries' })
  await queries.fill('200')
  await queries.press('Enter')
  await expect(scenarioName(page)).toHaveText('Fewer grinding bits · unsaved changes')
  await queries.fill('180')
  await queries.press('Enter')
  // Back to the saved values: nothing unsaved.
  await expect(scenarioName(page)).toHaveText('Fewer grinding bits · saved')

  await saveAs(page, 'Copy for comparison')
  await page.getByRole('link', { name: 'Scenarios' }).click()
  const edited = ok('edit:zisk-queries-grinding').result
  for (const name of ['Fewer grinding bits', 'Copy for comparison']) {
    const row = libraryRow(page, name)
    await expect(row).toContainText(`${edited.verdict.securityBits} bits`)
    await expect(row).toContainText(`${edited.circuits.at(-1)!.expectedProofSizeKib} KiB`)
  }

  // Rename (Escape cancels, Enter saves), duplicate, delete after confirming.
  await page.getByRole('button', { name: 'Rename Copy for comparison' }).click()
  await page.getByRole('textbox', { name: 'New name for Copy for comparison' }).fill('Discarded')
  await page.keyboard.press('Escape')
  await expect(libraryRow(page, 'Copy for comparison')).toBeVisible()
  await page.getByRole('button', { name: 'Rename Copy for comparison' }).click()
  await page.getByRole('textbox', { name: 'New name for Copy for comparison' }).fill('Renamed')
  await page.keyboard.press('Enter')
  await expect(libraryRow(page, 'Renamed')).toBeVisible()
  await page.getByRole('button', { name: 'Duplicate Renamed' }).click()
  await expect(libraryRow(page, 'Renamed (copy)')).toBeVisible()
  await page.getByRole('button', { name: 'Delete Renamed (copy)' }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Delete' }).click()
  await expect(libraryRow(page, 'Renamed (copy)')).toHaveCount(0)
  await expect(page.getByRole('rowheader')).toHaveCount(2)
})

test('opening a saved scenario asks only when there are unsaved changes', async ({ page }) => {
  await open(page)
  await editZiskMain(page, mainEdit)
  await saveAs(page, 'Saved one')
  // Saved and unchanged: replacing the draft loses nothing, so no question.
  await page.getByRole('link', { name: 'Scenarios' }).click()
  await page.getByRole('button', { name: 'Open Saved one in the workbench' }).click()
  await expect(page).toHaveURL(/\/workbench$/)
  await expect(page.getByRole('alertdialog')).toHaveCount(0)

  // Unsaved changes: the dialog names the scenario.
  const queries = page.getByRole('region', { name: 'Parameters' }).getByRole('textbox', { name: 'FRI queries' })
  await page
    .getByRole('region', { name: 'Circuits' })
    .getByRole('button', { name: /^Main:/ })
    .click()
  await queries.fill('150')
  await queries.press('Enter')
  await page.getByRole('link', { name: 'Scenarios' }).click()
  await page.getByRole('button', { name: 'Open Saved one in the workbench' }).click()
  await expect(page.getByRole('alertdialog')).toContainText('“Saved one” has 1 unsaved change.')
  await page.getByRole('alertdialog').getByRole('button', { name: 'Replace' }).click()
  await expect(scenarioName(page)).toHaveText('Saved one · saved')
})

test('compare: deltas and the per-edit breakdown match native soundcalc', async ({ page }) => {
  await open(page)
  await editZiskMain(page, mainEdit)
  await saveAs(page, 'Edited ZisK')
  await page.getByRole('link', { name: 'Compare with preset' }).click()

  const preset = ok('preset:zisk').result
  const edited = ok('edit:zisk-queries-grinding').result
  const queriesOnly = ok('edit:zisk-queries-only').result
  const grindingOnly = ok('edit:zisk-grinding-only').result
  const minus = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '±0')

  const table = page.getByRole('table')
  const row = (label: string) => table.getByRole('row').filter({ has: page.getByRole('rowheader', { name: label }) })
  await expect(table.getByRole('columnheader').nth(0)).toContainText('ZisK')
  await expect(table.getByRole('columnheader').nth(0)).toContainText('Reference')
  await expect(table.getByRole('columnheader').nth(1)).toContainText('draft of “Edited ZisK”')
  const delta = edited.verdict.securityBits - preset.verdict.securityBits
  await expect(row('Security')).toContainText(
    `${edited.verdict.securityBits} bits ${edited.verdict.regime} ${minus(delta)} bits`,
  )
  await expect(row('Main · FRI queries')).toContainText('180')
  await expect(row('Main · Grinding: query phase')).toContainText('20')

  // Each edit alone, against the reference: the native solo cases.
  const breakdown = page.getByRole('group', { name: 'What changed: Workbench' })
  await expect(breakdown.getByRole('listitem').filter({ hasText: 'FRI queries' })).toContainText(
    `${minus(queriesOnly.verdict.securityBits - preset.verdict.securityBits)} bits`,
  )
  await expect(breakdown.getByRole('listitem').filter({ hasText: 'Grinding' })).toContainText(
    `${minus(grindingOnly.verdict.securityBits - preset.verdict.securityBits)} bits`,
  )
  await expect(breakdown).toContainText(`All 2 together${minus(delta)} bits`)

  // Make the draft the reference: the column order (and the URL) changes.
  await page.getByRole('button', { name: 'Make Workbench the reference' }).click()
  await expect(table.getByRole('columnheader').nth(0)).toContainText('Workbench')
  await expect(page).toHaveURL(/c=working%2Cp\.zisk|c=working,p\.zisk/)
})

test('another tab’s save shows up without reloading', async ({ page, context }) => {
  await open(page, './scenarios')
  await expect(page.getByText('No saved scenarios yet.')).toBeVisible()
  const other = await context.newPage()
  await open(other)
  await saveAs(other, 'From the other tab')
  await expect(libraryRow(page, 'From the other tab')).toBeVisible()
})

test('backup v2 carries saved scenarios; a v1 file still restores', async ({ page }, testInfo) => {
  await open(page)
  await editZiskMain(page, mainEdit)
  await saveAs(page, 'Backed up')
  await page.getByRole('button', { name: 'Backup', exact: true }).click()
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Download backup' }).click(),
  ])
  const file = testInfo.outputPath('backup.json')
  await download.saveAs(file)
  const backup = JSON.parse(await readFile(file, 'utf8'))
  expect(backup.v).toBe(2)
  expect(backup.scenarios.map((s: { name: string }) => s.name)).toEqual(['Backed up'])

  // Lose everything, restore: the scenario comes back, linked to the draft.
  await page.evaluate(() => localStorage.clear())
  await page.reload()
  await page.getByRole('button', { name: 'Backup', exact: true }).click()
  await page.getByLabel('Backup file to restore').setInputFiles(file)
  await expect(page.getByText('Restored from backup.json (1 scenario added, 0 updated).')).toBeVisible()
  await expect(scenarioName(page)).toHaveText('Backed up · saved')

  // A v1 file (no scenarios) is still accepted.
  const v1 = testInfo.outputPath('old.json')
  const { scenarios: _scenarios, ...rest } = backup
  await writeFile(v1, JSON.stringify({ ...rest, v: 1, working: { ...backup.working, openScenarioId: undefined } }))
  // The Backup popover is still open; the file input lives outside it.
  await page.getByLabel('Backup file to restore').setInputFiles(v1)
  await expect(page.getByText('Restored from old.json.')).toBeVisible()
})
