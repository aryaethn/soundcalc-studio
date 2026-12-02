// The workbench, driven like a user, checked against native soundcalc.
// The parity test proves the engine's numbers; these tests prove the page
// shows them correctly and that editing works end to end.

import { expect, type Locator, type Page, test } from '@playwright/test'
import { type NativeResult, type NativeWorstCase, type Outcome, readEditCases, runNative } from '../parity/native.ts'

let native: Record<string, Outcome>

test.beforeAll(() => {
  native = runNative()
})

function ok(key: string): { result: NativeResult; worstCase: NativeWorstCase[] } {
  const outcome = native[key]
  if ('error' in outcome) throw new Error(`${key} has no native result: ${outcome.error}`)
  return outcome
}

const picker = (page: Page) => page.getByRole('combobox', { name: 'zkVM' })
const verdict = (page: Page) => page.getByRole('group', { name: 'zkVM verdict' })
const circuits = (page: Page) => page.getByRole('region', { name: 'Circuits' })
const parameters = (page: Page) => page.getByRole('region', { name: 'Parameters' })

async function open(page: Page) {
  await page.goto('./')
  await expect(page.getByRole('status')).toContainText('Engine: ready', { timeout: 60_000 })
}

async function expectVerdict(card: Locator, result: NativeResult, worst: NativeWorstCase[]) {
  const final = result.circuits.at(-1)!
  const finalWorst = worst.find((c) => c.name === final.name)!
  await expect(card).toContainText(`${result.verdict.securityBits} bits · ${result.verdict.regime}`)
  if (result.verdict.weakestCircuit) await expect(card).toContainText(`weakest: ${result.verdict.weakestCircuit}`)
  await expect(card).toContainText(`${final.expectedProofSizeKib} KiB expected`)
  await expect(card).toContainText(`${finalWorst.worstProofSizeKib} KiB worst case`)
}

test('every preset: verdict and final proof sizes match native soundcalc', async ({ page }) => {
  await open(page)
  // The picker stays disabled (showing "Loading…") until the preset list
  // arrives, which can be after the engine reports ready. Wait for the
  // thing this test needs, not for a signal that usually comes first.
  await expect(picker(page)).toBeEnabled()
  // Read options through Playwright's locators (runs in Node; no DOM types needed).
  const optionLocators = await picker(page).locator('option').all()
  const options = await Promise.all(
    optionLocators.map(async (option) => ({
      id: (await option.getAttribute('value'))!,
      disabled: await option.isDisabled(),
    })),
  )
  expect(options.map((o) => `preset:${o.id}`).sort()).toEqual(
    Object.keys(native)
      .filter((k) => k.startsWith('preset:'))
      .sort(),
  )
  for (const { id, disabled } of options) {
    const outcome = native[`preset:${id}`]
    if ('error' in outcome) {
      // soundcalc can't load it: listed, but not selectable.
      expect(disabled, `${id} should be disabled`).toBe(true)
      continue
    }
    expect(disabled, `${id} should be enabled`).toBe(false)
    await picker(page).selectOption(id)
    await expectVerdict(verdict(page), outcome.result, outcome.worstCase)
  }
})

test('opening a zkVM selects its weakest circuit and shows its rounds', async ({ page }) => {
  await open(page)
  const { result } = ok('preset:zisk')
  const weakest = result.circuits.find((c) => c.name === result.verdict.weakestCircuit)!
  const selected = circuits(page).locator('[aria-current="true"]')
  await expect(selected).toHaveAttribute('aria-label', new RegExp(`^${weakest.name}:`))

  const table = page.getByRole('table')
  for (const rounds of Object.values(weakest.securityLevels)) {
    // The total, and every limiting round marked as such (soundcalc's total
    // is the smallest round; several rounds can tie for it).
    await expect(table.locator('tfoot')).toContainText(String(rounds.total))
    const limiting = Object.keys(rounds).filter((r) => r !== 'total' && rounds[r] === rounds.total)
    for (const round of limiting) {
      const row = table.locator('tbody tr').filter({ has: page.getByRole('rowheader', { name: round, exact: true }) })
      await expect(row).toContainText('limiting round')
    }
  }
})

test('editing in the form gives native soundcalc’s numbers; reset restores them', async ({ page }) => {
  await open(page)
  const [presetId, overrides] = readEditCases()['zisk-queries-grinding']
  expect(presetId).toBe('zisk')
  const fields = overrides.Main
  const edited = ok('edit:zisk-queries-grinding')
  const before = ok('preset:zisk')

  await circuits(page)
    .getByRole('button', { name: /^Main:/ })
    .click()
  // Typed value, committed with Enter.
  const queries = parameters(page).getByRole('textbox', { name: 'FRI queries' })
  await queries.fill(String(fields.num_queries))
  await queries.press('Enter')
  await expect(queries).toBeFocused()
  // Slider, by keyboard: each arrow press commits one step.
  const grinding = parameters(page).getByRole('slider', { name: 'Grinding: query phase' })
  const start = Number(await grinding.getAttribute('aria-valuenow'))
  for (let i = 0; i < start - fields.grinding_query_phase; i++) await grinding.press('ArrowLeft')

  await expectVerdict(verdict(page), edited.result, edited.worstCase)
  await expect(circuits(page).getByRole('button', { name: /^Main:.*edited$/ })).toBeVisible()

  await parameters(page).getByRole('button', { name: 'Reset circuit' }).click()
  await expectVerdict(verdict(page), before.result, before.worstCase)
})

test('a combination soundcalc rejects shows its error and keeps the last result', async ({ page }) => {
  await open(page)
  const rejected = native['edit:zisk-rate']
  if (!('error' in rejected)) throw new Error('expected soundcalc to reject zisk-rate')

  await circuits(page).getByRole('button', { name: /^Rom:/ }).click()
  await parameters(page)
    .getByRole('combobox', { name: /^Blowup/ })
    .selectOption('4')

  await expect(parameters(page).getByRole('alert')).toContainText(rejected.error)
  await expect(circuits(page)).toContainText('Out of date')
  await expect(verdict(page)).toContainText(`${ok('preset:zisk').result.verdict.securityBits} bits`)

  await parameters(page)
    .getByRole('button', { name: /^Reset Blowup/ })
    .click()
  await expect(parameters(page).getByRole('alert')).toHaveCount(0)
})

test('a deep link inside the site loads the app', async ({ page }) => {
  // On GitHub Pages this path is served by 404.html (a copy of index.html).
  await page.goto('./no-such-page')
  await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible()
  await page.getByRole('link', { name: 'Back to the workbench' }).click()
  await expect(page.getByRole('combobox', { name: 'zkVM' })).toBeVisible()
  await expect(page).toHaveURL(/\/soundcalc-studio\/$/)
})

test('dark theme by default; the switch changes it and the choice is remembered', async ({ page }) => {
  await page.goto('./')
  const html = page.locator('html')
  const toggle = page.getByRole('switch', { name: 'Dark theme' })
  await expect(html).toHaveClass(/\bdark\b/)
  await expect(toggle).toBeChecked()
  await toggle.click()
  await expect(html).not.toHaveClass(/\bdark\b/)
  await page.reload()
  // Applied before React loads (inline script), then reflected by the switch.
  await expect(html).not.toHaveClass(/\bdark\b/)
  await expect(page.getByRole('switch', { name: 'Dark theme' })).not.toBeChecked()
})

test('invalid input is flagged inline and never sent', async ({ page }) => {
  await open(page)
  await circuits(page)
    .getByRole('button', { name: /^Main:/ })
    .click()
  const batch = parameters(page).getByRole('textbox', { name: 'Batch size' })
  const original = await batch.inputValue()
  await batch.fill('abc')
  await batch.press('Enter')
  await expect(batch).toHaveAttribute('aria-invalid', 'true')
  await expect(parameters(page)).toContainText('Not a number.')
  await expect(circuits(page).getByRole('button', { name: /^Main:.*edited$/ })).toHaveCount(0)
  await batch.press('Escape')
  await expect(batch).toHaveValue(original)
})
