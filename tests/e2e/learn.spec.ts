// Learn mode (decision 30): the first-visit tour, which borrows the
// workbench and gives it back; the "why this number" panel, whose "what
// moves it" must equal native soundcalc; glossary popups; the Learn page,
// whose links must point at real lines of soundcalc at the pinned commit.

import { readFileSync } from 'node:fs'
import path from 'node:path'
import { expect, firstVisit, type Page, test } from './fixtures.ts'
import { circuits, editZiskMain, expectVerdict, ok, open, parameters, picker, verdict } from './helpers.ts'

const generated = JSON.parse(
  readFileSync(path.join(import.meta.dirname, '../../src/generated/source-lines.json'), 'utf8'),
)
const TITLES = [
  'Welcome to soundcalc Studio',
  'Pick a zkVM',
  'The verdict',
  'Circuits',
  'Round by round',
  'Why this number',
  'Your turn, after the tour',
  'Keep and share',
  'Learn more',
]

/** The tour's popover: a dialog named by its step's title, with "n of 9" in it. */
const tour = (page: Page) => page.getByRole('dialog').filter({ hasText: new RegExp(`\\d of ${TITLES.length}`) })

firstVisit('a first visit starts the tour; Next walks it, Finish ends it for good', async ({ page }) => {
  await page.goto('./')
  for (const [i, title] of TITLES.entries()) {
    await expect(tour(page)).toHaveAccessibleName(title, { timeout: 60_000 })
    await expect(tour(page)).toContainText(`${i + 1} of ${TITLES.length}`)
    if (title === 'Pick a zkVM') await expect(picker(page)).toHaveValue('dummy_whir')
    if (title === 'Why this number') await expect(page.getByRole('region', { name: /^Why this number/ })).toBeVisible()
    if (title === 'Your turn, after the tour') {
      // Once the hole has settled over the form (its glide is over)…
      await expect
        .poll(() =>
          page
            .getByTestId('tour-curtain')
            .evaluate((e) => (e as unknown as { style: { transition: string } }).style.transition),
        )
        .toBe('')
      // …a real click on it still does nothing: the page is paused…
      const constraints = parameters(page).getByRole('textbox', { name: 'Constraints', exact: true })
      const box = (await constraints.boundingBox())!
      await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
      await page.keyboard.type('9')
      await expect(constraints).toHaveValue('500')
      await expect(constraints).not.toBeFocused()
      // …nor on the dimmed page…
      const link = (await page.getByRole('link', { name: 'Overview' }).boundingBox())!
      await page.mouse.click(link.x + link.width / 2, link.y + link.height / 2)
      await expect(page).toHaveURL(/\/workbench$/)
      // …and Tab can't leave the tour for the page.
      await page.getByRole('button', { name: 'Next' }).focus()
      for (let i = 0; i < 6; i++) await page.keyboard.press('Tab')
      expect(
        await page.evaluate(() =>
          (
            globalThis as unknown as { document: { activeElement: { closest(s: string): unknown } } }
          ).document.activeElement.closest('#root'),
        ),
      ).toBeNull()
      await page.getByRole('button', { name: 'Next' }).focus()
    }
    // The keyboard follows: focus is on Next (Finish at the end).
    await expect(page.getByRole('button', { name: i === TITLES.length - 1 ? 'Finish' : 'Next' })).toBeFocused()
    await page.keyboard.press('Enter')
  }
  await expect(tour(page)).toHaveCount(0)
  await expect(page.getByTestId('tour-curtain')).toHaveCount(0)
  // The workbench is back as it was (a first visit: the default zkVM).
  await expect(picker(page)).toHaveValue('zisk')
  await page.reload()
  await expect(picker(page)).toBeVisible()
  await expect(tour(page)).toHaveCount(0)
})

test('the tour gives the workbench back: on Skip, and after a reload mid-tour', async ({ page }) => {
  await open(page)
  await editZiskMain(page, { num_queries: 180, grinding_query_phase: 20 })
  const { result, worstCase } = ok('edit:zisk-queries-grinding')
  await expectVerdict(verdict(page), result, worstCase)

  await page.goto('./learn')
  await page.getByRole('button', { name: /^Take the tour/ }).click()
  await page.getByRole('button', { name: 'Next' }).click()
  await expect(picker(page)).toHaveValue('dummy_whir')
  await page.getByRole('button', { name: 'Skip' }).click()
  await expect(picker(page)).toHaveValue('zisk')
  await expectVerdict(verdict(page), result, worstCase)

  // Closed mid-tour: the next visit puts the draft back.
  await page.goto('./learn')
  await page.getByRole('button', { name: /^Take the tour/ }).click()
  await page.getByRole('button', { name: 'Next' }).click()
  await expect(picker(page)).toHaveValue('dummy_whir')
  await page.reload()
  await expect(picker(page)).toHaveValue('zisk')
  await expectVerdict(verdict(page), result, worstCase)
  // Escape skips too.
  await page.goto('./learn')
  await page.getByRole('button', { name: /^Take the tour/ }).click()
  await expect(tour(page)).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(tour(page)).toHaveCount(0)
})

test('why this number: the explanation, its sources, and what moves it (native)', async ({ page }) => {
  await open(page)
  await picker(page).selectOption('dummy_stir')
  await circuits(page)
    .getByRole('button', { name: /^main:/ })
    .click()
  await page.getByRole('button', { name: 'fin', exact: true }).click()
  const panel = page.getByRole('region', { name: /^Why this number/ })
  await expect(panel).toContainText('STIR final round')

  // The code link points at the line soundcalc computes it on, at the pinned commit.
  const { repo, commit } = generated.source
  await expect(panel.getByRole('link', { name: /stir\.py · _epsilon_final/ })).toHaveAttribute(
    'href',
    `https://github.com/${repo}/blob/${commit}/soundcalc/pcs/stir.py#L${generated.lines['code.stir.final']}`,
  )

  // Doubling round 4's queries: the change must equal native soundcalc's.
  const before = ok('preset:dummy_stir').result.circuits[0].securityLevels
  const after = ok('edit:stir-double-final-queries').result.circuits[0].securityLevels
  const row = panel.getByRole('row', { name: /^Queries, round 4/ })
  await expect(row).toContainText('17 → 34', { timeout: 30_000 })
  for (const regime of Object.keys(before)) {
    const delta = after[regime].fin - before[regime].fin
    await expect(row).toContainText(delta > 0 ? `+${delta}` : String(delta))
  }
  // A parameter that doesn't touch this round isn't listed as moving it.
  await expect(panel.getByRole('row', { name: /^OOD samples/ })).toHaveCount(0)
})

test('glossary: a term opens its definition, which links to the Learn page', async ({ page }) => {
  await open(page)
  await verdict(page).getByRole('button', { name: 'bits', exact: true }).click()
  await expect(page.getByText('k bits means a cheating prover succeeds with probability at most 2⁻ᵏ.')).toBeVisible()
  await page.getByRole('link', { name: 'More in the glossary' }).click()
  await expect(page).toHaveURL(/\/learn#term-bits$/)
  await expect(page.locator('#term-bits')).toBeInViewport()
})

test('the Learn page: every link to soundcalc points at a resolved line', async ({ page }) => {
  await page.goto('./learn')
  // The page loads lazily: wait for it before counting its links.
  await expect(page.getByRole('heading', { name: 'Papers' })).toBeVisible()
  const links = page.locator(`a[href^="https://github.com/${generated.source.repo}/blob/${generated.source.commit}/"]`)
  expect(await links.count()).toBeGreaterThan(20)
  for (const href of await links.evaluateAll((as) => as.map((a) => a.getAttribute('href')!))) {
    expect(href).toMatch(/(#L\d+|\.pdf|README\.md)$/)
  }
  await expect(page.getByRole('region', { name: 'Papers' }).getByRole('link', { name: /^BCHKS25/ })).toHaveAttribute(
    'href',
    'https://eprint.iacr.org/2025/2055',
  )
})
