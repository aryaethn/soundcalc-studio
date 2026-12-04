// The overview: its numbers come from the build-time snapshot, so they must
// equal native soundcalc's summary, and must appear without the engine.

import { expect, type Page, test } from './fixtures.ts'
import type { NativeOverviewRow } from '../parity/native.ts'
import { editZiskMain, expectVerdict, nativeOverview, ok, open, picker, verdict } from './helpers.ts'

const table = (page: Page) => page.getByRole('table')
/** A body row, found by the zkVM name in its row header. */
const row = (page: Page, name: string) =>
  table(page)
    .locator('tbody tr')
    .filter({ has: page.getByRole('rowheader').getByText(name, { exact: true }) })
const header = (page: Page, label: string) => table(page).getByRole('columnheader', { name: label })
/** The element in a cell that shows a hover explanation. */
const hintIn = (cell: ReturnType<Page['locator']>) => cell.locator('[data-slot=tooltip-trigger]')
const firstRowName = (page: Page) => table(page).locator('tbody tr').first().getByRole('rowheader')

const isRow = (z: { problem: string | null }): z is NativeOverviewRow => z.problem === null

test('shows native soundcalc’s summary for every preset, without waiting for the engine', async ({ page }) => {
  // Block the in-browser Python entirely: the overview must not need it.
  await page.route('**/pyodide/**', (route) => route.abort())
  await page.goto('./')

  const { zkvms } = nativeOverview()
  await expect(table(page).locator('tbody tr')).toHaveCount(zkvms.length)
  for (const z of zkvms) {
    const r = row(page, z.name)
    if (!isRow(z)) {
      await expect(r).toContainText(`soundcalc can’t load this preset: ${z.problem}`)
      continue
    }
    const kib = (value: number | null) => (value === null ? 'TODO' : `${value} KiB`)
    await expect(r.locator('td').nth(0)).toHaveText(z.version ?? '—')
    await expect(r.locator('td').nth(1)).toContainText(`${z.securityBits} bits ${z.regime}`)
    await expect(r.locator('td').nth(2)).toContainText(kib(z.expectedProofSizeKib))
    await expect(r.locator('td').nth(3)).toHaveText(kib(z.worstProofSizeKib))
    await expect(r.locator('td').nth(4)).toHaveText(z.proofSystem)
    await expect(r.locator('td').nth(5)).toHaveText(z.field)
    await expect(r.locator('td').nth(6)).toHaveText(String(z.circuitCount))
    await expect(r.locator('td').nth(7)).toContainText(z.inSoundcalcSummary ? 'Listed' : 'Not listed')
  }
})

test('headers sort the table and say so to screen readers', async ({ page }) => {
  await page.goto('./')
  const rows = nativeOverview().zkvms.filter(isRow)
  const by = (pick: (z: NativeOverviewRow) => number) =>
    [...rows].sort((a, b) => pick(a) - pick(b) || a.name.localeCompare(b.name))

  // Starts in soundcalc's order, by name.
  await expect(header(page, 'zkVM')).toHaveAttribute('aria-sort', 'ascending')

  // Security: most bits first, then the other way.
  await header(page, 'Security').getByRole('button').click()
  await expect(header(page, 'Security')).toHaveAttribute('aria-sort', 'descending')
  await expect(header(page, 'zkVM')).not.toHaveAttribute('aria-sort')
  await expect(firstRowName(page)).toHaveText(by((z) => -z.securityBits)[0].name)
  await header(page, 'Security').getByRole('button').click()
  await expect(header(page, 'Security')).toHaveAttribute('aria-sort', 'ascending')
  await expect(firstRowName(page)).toHaveText(by((z) => z.securityBits)[0].name)

  // Expected size: smallest first.
  await header(page, 'Expected size').getByRole('button').click()
  await expect(firstRowName(page)).toHaveText(by((z) => z.expectedProofSizeKib ?? Infinity)[0].name)

  // Presets soundcalc can't load stay at the bottom.
  const broken = nativeOverview().zkvms.filter((z) => !isRow(z))
  await expect(table(page).locator('tbody tr').last().getByRole('rowheader')).toHaveText(broken.at(-1)!.name)
})

test('marks and headers explain themselves on hover', async ({ page }) => {
  await page.goto('./')
  await hintIn(row(page, 'Airbender').locator('td').nth(1)).hover()
  await expect(page.getByRole('tooltip')).toHaveText('Below the target for May 2026: at least 100 bits.')
  await hintIn(row(page, 'Airbender').locator('td').nth(7)).hover()
  await expect(page.getByRole('tooltip')).toContainText('67 bits is below its 100-bit minimum')
  // Keyboard focus shows a header's explanation too.
  await header(page, 'Worst-case size').getByRole('button').focus()
  await expect(page.getByRole('tooltip')).toContainText('no Merkle authentication paths are shared')
})

test('a zkVM opens in the workbench, asking first if that would discard edits', async ({ page }) => {
  await page.goto('./')
  await page.getByRole('button', { name: 'Open ZisK in the workbench' }).click()
  await expect(page).toHaveURL(/\/workbench$/)
  await expect(picker(page)).toHaveValue('zisk')
  await expect(page.locator('footer').getByRole('status').filter({ hasText: 'Engine:' })).toContainText(
    'Engine: ready',
    { timeout: 60_000 },
  )
  await editZiskMain(page, { num_queries: 180, grinding_query_phase: 20 })

  await page.getByRole('link', { name: 'Overview' }).click()
  await page.getByRole('button', { name: 'Open SP1 in the workbench' }).click()
  const dialog = page.getByRole('alertdialog')
  await dialog.getByRole('button', { name: 'Keep my edits' }).click()
  await expect(page.getByRole('heading', { name: 'zkVM overview' })).toBeVisible()

  await page.getByRole('button', { name: 'Open SP1 in the workbench' }).click()
  await dialog.getByRole('button', { name: 'Replace' }).click()
  await expect(picker(page)).toHaveValue('sp1')
  const sp1 = ok('preset:sp1')
  await expectVerdict(verdict(page), sp1.result, sp1.worstCase)
})

test('the workbench still opens directly', async ({ page }) => {
  await open(page)
  await expect(picker(page)).toBeVisible()
})

test('the chart has a dot for every zkVM; a dot opens it from the keyboard', async ({ page }) => {
  const scripts: string[] = []
  page.on('request', (r) => r.resourceType() === 'script' && scripts.push(new URL(r.url()).pathname))
  await page.goto('./')
  const chart = page.getByRole('group', { name: 'Security against proof size' })
  const rows = nativeOverview().zkvms.filter(isRow)
  await expect(chart.getByRole('button')).toHaveCount(rows.length)
  for (const z of rows) {
    const name = `${z.name}: ${z.securityBits} bits (${z.regime}), ${z.expectedProofSizeKib} KiB expected. Open in the workbench`
    await expect(chart.getByRole('button', { name, exact: true })).toBeVisible()
  }
  // Code splitting: the chart (with visx) is its own file, loaded after the table.
  if (!process.env.E2E_DEV) expect(scripts.some((s) => /OverviewChart-/.test(s))).toBe(true)

  const venus = chart.getByRole('button', { name: /^Venus:/ })
  await venus.focus()
  await expect(page.getByRole('tooltip')).toContainText('Click to open it in the workbench')
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/\/workbench$/)
  await expect(picker(page)).toHaveValue('venus')
})

test('the page itself never scrolls: only its own areas do, under a fixed header and footer', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  for (const path of ['./', './workbench', './learn', './scenarios', './compare', './sweep']) {
    await page.goto(path)
    await expect(page.getByRole('heading', { level: 1 }).or(page.getByRole('combobox', { name: 'zkVM' }))).toBeVisible()
    const height = await page.evaluate(
      () =>
        (globalThis as unknown as { document: { scrollingElement: { scrollHeight: number } } }).document
          .scrollingElement.scrollHeight,
    )
    expect(height, path).toBe(900)
  }
})
