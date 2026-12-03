// Forms for every protocol family: each edit is made through the form, like
// a user, and the result must equal native soundcalc on the same edit
// (tests/parity/edit-cases.json).

import { expect, type Page, test } from '@playwright/test'
import { circuits, expectVerdict, nativeSweep, ok, open, parameters, picker, verdict } from './helpers.ts'

async function openCircuit(page: Page, presetId: string, circuit: string) {
  await open(page)
  await picker(page).selectOption(presetId)
  await circuits(page)
    .getByRole('button', { name: new RegExp(`^${circuit}:`) })
    .click()
}

async function type(scope: ReturnType<Page['locator']>, name: string, value: number) {
  const box = scope.getByRole('textbox', { name, exact: true })
  await box.fill(String(value))
  await box.press('Enter')
}

/** A <details> section of the form, opened. */
async function section(page: Page, summary: RegExp) {
  const details = parameters(page).locator('details', { has: page.locator('summary', { hasText: summary }) })
  if ((await details.getAttribute('open')) === null) await details.locator('summary').click()
  return details
}

async function expectNative(page: Page, key: string) {
  const { result, worstCase } = ok(key)
  await expectVerdict(verdict(page), result, worstCase)
}

test('STIR: rounds are added as a whole, and the result matches native', async ({ page }) => {
  await openCircuit(page, 'dummy_stir', 'main')
  const form = parameters(page)
  await expect(form.getByRole('heading', { name: 'Rounds (4)' })).toBeVisible()
  await type(form, 'Degree (log₂)', 24)
  await form.getByRole('button', { name: 'Add round' }).click()
  // The new round copies the last; the count follows.
  await expect(form.getByRole('heading', { name: 'Rounds (5)' })).toBeVisible()
  await expect(form.getByRole('textbox', { name: 'Query grinding, round 5' })).toHaveValue('19')
  await type(form, 'Queries, round 5', 14)
  await expectNative(page, 'edit:stir-add-round-bigger-degree')
})

test('WHIR: per-step folding grinding', async ({ page }) => {
  await openCircuit(page, 'dummy_whir', 'riscv')
  await type(parameters(page), 'Folding grinding, round 1, step 1', 18)
  await expectNative(page, 'edit:whir-folding-grinding')
})

test('SWIRL: the zkVM-wide [swirl] table, and list decoding’s extra field', async ({ page }) => {
  await openCircuit(page, 'openvm2', 'app')
  const form = parameters(page)
  // explicit_m only means something for list decoding.
  await expect(form.getByRole('textbox', { name: 'List-decoding m' })).toHaveCount(0)
  await type(await section(page, /^All SWIRL circuits/), 'Grinding: LogUp', 20)
  await expectNative(page, 'edit:openvm2-swirl-table')

  // A share link carries the table edit (set.@swirl.logup_pow_bits=20).
  await page.getByRole('button', { name: 'Share this scenario' }).click()
  const link = await page.getByRole('textbox', { name: 'Link' }).inputValue()
  expect(link).toContain('set.%40swirl.logup_pow_bits=20')
  const recipient = await page.context().newPage()
  await recipient.goto(link)
  const { result, worstCase } = ok('edit:openvm2-swirl-table')
  await expectVerdict(verdict(recipient), result, worstCase)
  await recipient.close()

  await page.keyboard.press('Escape')
  await (await section(page, /^All SWIRL circuits/)).getByRole('button', { name: /^Reset/ }).click()
  await form.getByRole('combobox', { name: 'Regime' }).selectOption('list')
  await type(form, 'List-decoding m', 3)
  await expectNative(page, 'edit:openvm2-list-regime')
})

test('Jagged: a lookup’s field; keys soundcalc ignores are read-only', async ({ page }) => {
  await openCircuit(page, 'sp1', 'core')
  const unread = await section(page, /^In the TOML but not read by soundcalc/)
  await expect(unread).toContainText('blowup_factor')
  await expect(parameters(page).getByRole('textbox', { name: 'blowup_factor' })).toHaveCount(0)
  await type(await section(page, /^lookup$/), 'Grinding', 16)
  await expectNative(page, 'edit:sp1-lookup-grinding')
})

test('the whole zkVM’s field (the spec’s BabyBear⁴ → Goldilocks³ example)', async ({ page }) => {
  await openCircuit(page, 'openvm', 'app')
  await (await section(page, /^Whole zkVM/)).getByRole('combobox', { name: 'Field' }).selectOption('Goldilocks^3')
  await expectNative(page, 'edit:openvm-goldilocks')
})

test('a sweep over one round’s queries matches native', async ({ page }) => {
  await open(page)
  await picker(page).selectOption('dummy_stir')
  await page.goto('./sweep?circuit=main&x=num_queries%5B1%5D:20:40:20')
  await expect(page.getByText(/^2 of 2 points/)).toBeVisible({ timeout: 60_000 })
  await page.getByRole('group', { name: /^Sweep chart/ }).focus()
  const expected = nativeSweep('stir-round2-queries')
  for (const [i, point] of expected.entries()) {
    await page.keyboard.press(i === 0 ? 'Home' : 'ArrowRight')
    if ('error' in point) throw new Error(point.error)
    await expect(page.getByTestId('sweep-readout')).toContainText(
      `Queries, round 2 ${[20, 40][i]}: main ${point.circuit.securityLevels[point.verdict.regime].total} bits`,
    )
  }
})
