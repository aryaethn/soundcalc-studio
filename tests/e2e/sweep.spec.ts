// Sweeps: numbers against native soundcalc (each point a full native
// computation), keyboard use of the charts, cancel, and the frontier.

import { expect, type Page, test } from '@playwright/test'
import { nativeSweep, type NativeSweepPoint, open, picker, verdict } from './helpers.ts'

const chart = (page: Page) => page.getByRole('group', { name: /^Sweep chart/ })
const readout = (page: Page) => page.getByTestId('sweep-readout')
const progress = (page: Page) => page.getByText(/^\d+ of \d+ points/)

async function sweepOn(page: Page, presetId: string, query: string) {
  await open(page)
  await picker(page).selectOption(presetId)
  await page.goto(`./sweep?${query}`)
}

/** The swept circuit's credited bits, as the page computes them. */
function credited(point: Extract<NativeSweepPoint, { verdict: unknown }>) {
  const levels = point.circuit.securityLevels
  if (point.verdict.regime in levels) return { regime: point.verdict.regime, bits: levels[point.verdict.regime].total }
  const [regime, rounds] = Object.entries(levels).sort((a, b) => b[1].total - a[1].total)[0]
  return { regime, bits: rounds.total }
}

test('a one-parameter sweep matches native soundcalc; Enter takes a point to the workbench', async ({ page }) => {
  await sweepOn(page, 'airbender', 'circuit=generalized_circuit&x=num_queries:50:161:37&wc=true')
  await expect(progress(page)).toHaveText('4 of 4 points', { timeout: 60_000 })

  const expected = nativeSweep('airbender-queries-1d')
  const queries = [50, 87, 124, 161]
  await chart(page).focus()
  for (const [i, point] of expected.entries()) {
    await page.keyboard.press(i === 0 ? 'Home' : 'ArrowRight')
    if ('error' in point) throw new Error(point.error)
    const { bits, regime } = credited(point)
    await expect(readout(page)).toHaveText(
      `FRI queries ${queries[i]}: generalized_circuit ${bits} bits (${regime}), zkVM ${point.verdict.securityBits} bits, ` +
        `${point.circuit.expectedProofSizeKib} KiB (worst case ${point.circuit.worstProofSizeKib} KiB)`,
    )
  }

  // Enter: the selected point's values go into the draft.
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/\/workbench$/)
  const last = expected[3]
  if ('error' in last) throw new Error(last.error)
  await expect(verdict(page)).toContainText(`${last.verdict.securityBits} bits · ${last.verdict.regime}`)
  await expect(verdict(page)).toContainText(`${last.circuit.expectedProofSizeKib} KiB expected`)
  await expect(page.getByTestId('scenario-name')).toHaveText('Unsaved draft')
})

test('a heatmap moves with the arrow keys and explains rejected cells', async ({ page }) => {
  await sweepOn(page, 'airbender', 'circuit=generalized_circuit&x=num_queries:40:120:40&y=rho:2:8:1')
  await expect(progress(page)).toHaveText(/^9 of 9 points/, { timeout: 60_000 })
  // Blowups other than the preset's break the FRI folding schedule.
  await expect(page.getByText(/rejected by soundcalc.*change the early-stop degree/)).toBeVisible()

  await chart(page).focus()
  await page.keyboard.press('ArrowRight') // first press selects the first cell
  await expect(readout(page)).toContainText('FRI queries 40, Blowup (rate ρ) 2×:')
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('ArrowUp')
  await expect(readout(page)).toContainText('FRI queries 80, Blowup (rate ρ) 4×: rejected by soundcalc')
})

test('cancel keeps the partial results; run again finishes', async ({ page }) => {
  // 2,400 points of ZisK's largest circuit: a few seconds.
  await sweepOn(page, 'zisk', 'circuit=Main&x=num_queries:100:199:1&y=grinding_query_phase:10:33:1')
  await expect(progress(page)).toHaveText(/^[1-9]\d* of 2400 points/, { timeout: 60_000 })
  await page.getByRole('button', { name: 'Cancel' }).click()
  await expect(progress(page)).toContainText('stopped')
  const stoppedAt = Number((await progress(page).textContent())!.split(' ')[0])
  expect(stoppedAt).toBeLessThan(2400)

  await page.getByRole('button', { name: 'Run again' }).click()
  await expect(progress(page)).toHaveText('2400 of 2400 points', { timeout: 60_000 })
})

test('the frontier’s cheapest point reaches the target, and nothing smaller does', async ({ page }) => {
  await sweepOn(page, 'zisk', 'circuit=Main&x=num_queries:160:240:10&y=grinding_query_phase:20:30:2')
  await expect(progress(page)).toHaveText(/^54 of 54 points/, { timeout: 60_000 })
  const panel = page.getByRole('region', { name: 'Frontier' })
  const best = panel.getByRole('status')
  await expect(best).toContainText('Smallest proof reaching 128 bits:')
  const [, bestBits, bestKib] = (await best.textContent())!.match(/→ (\d+) bits, (\d+) KiB/)!.map(Number)
  expect(bestBits).toBeGreaterThanOrEqual(128)

  // Every frontier point: bits rise with size; none smaller than the best reaches 128.
  const rows = await panel.locator('tbody tr').all()
  let previousBits = -Infinity
  for (const row of rows) {
    const cells = await row.locator('td').allTextContents()
    const [bits, kib] = [Number(cells[1]), Number(cells[2])]
    expect(bits).toBeGreaterThan(previousBits)
    previousBits = bits
    if (kib < bestKib) expect(bits).toBeLessThan(128)
  }

  // The 100-bit target picks a smaller proof.
  await panel.getByLabel('Target').selectOption('100')
  await expect(best).toContainText('Smallest proof reaching 100 bits:')
})

test('every family can be swept: SP1 offers FRI fields, lookup fields and per-round entries', async ({ page }) => {
  await open(page)
  await picker(page).selectOption('sp1')
  await page.getByRole('link', { name: 'Sweep', exact: true }).first().click()
  const first = page.getByRole('combobox', { name: 'First parameter' })
  await expect(first.locator('option', { hasText: 'FRI queries (now 124)' })).toHaveCount(1)
  await expect(first.locator('option', { hasText: 'lookup · Grinding (now 12)' })).toHaveCount(1)
  await expect(first.locator('option', { hasText: 'Folding factors, round 1 (now 2)' })).toHaveCount(1)
})
