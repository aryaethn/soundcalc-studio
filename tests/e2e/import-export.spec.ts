// TOML import and export (decision 28), like a user: paste or drop a file,
// read the problems, open it, edit it, export it, share it, back it up.
// Numbers must equal native soundcalc on the same file
// (tests/parity/import-cases/team-vm.toml, and the "team-vm-edits" case).

import { readFileSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { expect, type Page, test } from '@playwright/test'
import { circuits, expectVerdict, ok, open, parameters, picker, verdict } from './helpers.ts'

const TEAM = readFileSync(path.join(import.meta.dirname, '../parity/import-cases/team-vm.toml'), 'utf8')

const lineOf = (text: string, line: string, from = 0) =>
  text.split('\n').findIndex((l, i) => i >= from && l === line) + 1

async function expectNative(page: Page, key: string) {
  const { result, worstCase } = ok(key)
  await expectVerdict(verdict(page), result, worstCase)
}

/** Paste text into the Import dialog and check it. */
async function paste(page: Page, text: string) {
  if (!(await page.getByRole('dialog').isVisible())) await page.getByRole('button', { name: 'Import TOML…' }).click()
  await page.getByRole('textbox', { name: 'TOML' }).fill(text)
  await page.getByRole('button', { name: 'Check and import' }).click()
}

/** Drop a file on the workbench, as a user dragging it from their desktop. */
async function drop(page: Page, name: string, text: string) {
  const dataTransfer = await page.evaluateHandle(
    ([name, text]) => {
      // Runs in the page. The tests' TypeScript has no DOM types, hence the cast.
      const DataTransfer = (globalThis as unknown as { DataTransfer: new () => { items: { add(file: File): void } } })
        .DataTransfer
      const transfer = new DataTransfer()
      transfer.items.add(new File([text], name, { type: 'text/plain' }))
      return transfer
    },
    [name, text],
  )
  const target = circuits(page)
  await target.dispatchEvent('dragenter', { dataTransfer })
  await expect(page.getByText('Drop a soundcalc TOML file to import it')).toBeVisible()
  await target.dispatchEvent('drop', { dataTransfer })
}

async function editRound(page: Page, name: string, value: number) {
  const box = parameters(page).getByRole('textbox', { name, exact: true })
  await box.fill(String(value))
  await box.press('Enter')
}

/** The "team-vm-edits" case, through the form. */
async function makeTeamEdits(page: Page) {
  await circuits(page)
    .getByRole('button', { name: /^final:/ })
    .click()
  await editRound(page, 'Queries, round 1', 60)
  await editRound(page, 'Blowup (log₂)', 5)
  await circuits(page)
    .getByRole('button', { name: /^recursion:/ })
    .click()
  const lookup = parameters(page).locator('details', { has: page.locator('summary', { hasText: /^range$/ }) })
  await lookup.locator('summary').click()
  await editRound(page, 'Grinding', 8)
}

test('every problem is listed with its line; soundcalc’s rejection points at the circuit', async ({ page }) => {
  await open(page)
  const broken = TEAM.replace('log_degree = 18', 'log_degree = 18.0')
    .replace('num_constraints = 300\n', '')
    .replace('protocol_family = "STIR"\nname = "final"', 'protocol_family = "STIRR"\nname = "final"')
    .replace('hash_size_bits = 256', 'hash_size_bits = 256\ncolour = "red"')
  await paste(page, broken)
  const problems = page.getByRole('list', { name: 'Problems' })
  await expect(page.getByRole('status').filter({ hasText: 'problems to fix' })).toHaveText(
    '3 problems to fix before importing',
  )
  // A circuit's problems point at its [[circuits]] header, two lines above its name.
  const recursion = lineOf(broken, 'name = "recursion"') - 2
  await expect(problems).toContainText(
    `Line ${lineOf(broken, 'log_degree = 18.0')}Circuit “recursion”: log_degree is written as a float (18.0)`,
  )
  await expect(problems).toContainText(
    `Line ${recursion}Circuit “recursion” is missing num_constraints (required by soundcalc).`,
  )
  await expect(problems).toContainText(
    `Line ${lineOf(broken, 'protocol_family = "STIRR"')}Circuit “final”: unknown protocol_family “STIRR”`,
  )
  await expect(problems).toContainText(
    `Line ${lineOf(broken, 'colour = "red"')}[zkevm]: colour is not read by soundcalc`,
  )
  // A line number is a button that puts the cursor on that line.
  await problems.getByRole('button', { name: `Line ${recursion}` }).click()
  await expect(page.getByRole('textbox', { name: 'TOML' })).toBeFocused()

  // Syntax errors come with a column too.
  await paste(page, '[zkevm]\nname = "Unclosed\n')
  await expect(problems).toContainText('Line 2:')

  // Valid shape, but soundcalc refuses: an extra STIR round needs a larger
  // degree. Each circuit is tried alone to find which one.
  const extraRound = TEAM.replace(
    /name = "final"\n([\s\S]*)$/,
    (_, rest: string) =>
      `name = "final"\n` +
      rest
        .replace('num_iterations = 4', 'num_iterations = 5')
        .replace('folding_factors = [4, 4, 4, 4]', 'folding_factors = [4, 4, 4, 4, 4]')
        .replace('num_queries = [55, 31, 22, 17]', 'num_queries = [55, 31, 22, 17, 14]')
        .replace('num_ood_samples = [1, 1, 1]', 'num_ood_samples = [1, 1, 1, 1]')
        .replace('grinding_bits_queries = [22, 22, 20, 19]', 'grinding_bits_queries = [22, 22, 20, 19, 19]')
        .replace('grinding_bits_ood = [0, 0, 0]', 'grinding_bits_ood = [0, 0, 0, 0]'),
  )
  await paste(page, extraRound)
  await expect(problems).toContainText(
    `Line ${lineOf(extraRound, 'name = "final"') - 2}soundcalc rejects circuit “final”:`,
    { timeout: 30_000 },
  )
})

test('a dropped file opens with native numbers; the export keeps its comments and 0.0', async ({ page }, testInfo) => {
  await open(page)
  await drop(page, 'team-vm.toml', TEAM)
  // No problems: it opens straight away.
  await expect(picker(page)).toHaveValue(/^import:[0-9a-f]{16}$/)
  await expect(picker(page).locator('option:checked')).toHaveText('TeamVM 0.1 · team-vm.toml')
  await expectNative(page, 'file:team-vm')

  await makeTeamEdits(page)
  await expectNative(page, 'edit:team-vm-edits')

  await page.getByRole('button', { name: 'Export', exact: true }).click()
  await expect(page.getByText('Only the edited values are rewritten')).toBeVisible()
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: /^Download teamvm-edited\.toml/ }).click(),
  ])
  const file = testInfo.outputPath('exported.toml')
  await download.saveAs(file)
  const exported = (await readFile(file, 'utf8')).split('\n')
  expect(exported[0]).toMatch(/^# Exported from soundcalc Studio, computed with soundcalc [0-9a-f]{7}\.$/)
  // Everything else is the original file, except the three edited values.
  const original = TEAM.split('\n')
  const body = exported.slice(1)
  expect(body).toHaveLength(original.length)
  const changed = body.flatMap((line, i) => (line === original[i] ? [] : [[original[i], line]]))
  expect(changed).toEqual([
    ['grinding_bits_lookup = 4', 'grinding_bits_lookup = 8'],
    ['log_inv_rate = 4  # rate 1/16', 'log_inv_rate = 5  # rate 1/16'],
    ['num_queries = [55, 31, 22, 17]', 'num_queries = [60, 31, 22, 17]'],
  ])
  expect(body).toContain('reduction_error = 0.0')
})

test('an imported scenario travels in a share link; a backup carries the file', async ({ page, browser }, testInfo) => {
  await open(page)
  await paste(page, TEAM)
  await expect(picker(page)).toHaveValue(/^import:/)
  const id = await picker(page).inputValue()

  // A recipient who has never seen the file: a fresh browser profile.
  await page.getByRole('button', { name: 'Share this scenario' }).click()
  const link = await page.getByRole('textbox', { name: 'Link' }).inputValue()
  expect(link).toContain('#v=1&toml=')
  await page.keyboard.press('Escape')
  const recipient = await (await browser.newContext()).newPage()
  await recipient.goto(link)
  await expect(recipient.getByText('TeamVM 0.1 (imported file)')).toBeVisible({ timeout: 60_000 })
  const { result, worstCase } = ok('file:team-vm')
  await expectVerdict(verdict(recipient), result, worstCase)
  // Nothing is stored until the recipient opens a copy.
  expect(await recipient.evaluate(() => localStorage.getItem('soundcalc-studio:imports'))).toBeNull()
  await recipient.getByRole('button', { name: 'Open a copy' }).click()
  await expect(picker(recipient)).toHaveValue(id)
  await recipient.context().close()

  // Backup: save a scenario on the import, lose everything, restore.
  await page.getByRole('button', { name: 'Save…' }).click()
  await page.getByRole('textbox', { name: 'Name' }).fill('On TeamVM')
  await page.getByRole('textbox', { name: 'Name' }).press('Enter')
  await page.getByRole('button', { name: 'Backup', exact: true }).click()
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Download backup' }).click(),
  ])
  const file = testInfo.outputPath('backup.json')
  await download.saveAs(file)
  const backup = JSON.parse(await readFile(file, 'utf8'))
  expect(backup.v).toBe(3)
  expect(backup.imports).toHaveLength(1)
  expect(backup.imports[0].text).toBe(TEAM)

  await page.evaluate(() => localStorage.clear())
  await page.reload()
  await expect(picker(page)).toHaveValue('zisk')
  await page.getByRole('button', { name: 'Backup', exact: true }).click()
  await page.getByLabel('Backup file to restore').setInputFiles(file)
  await expect(page.getByText('Restored from backup.json (1 scenario added, 0 updated).')).toBeVisible()
  await expect(picker(page)).toHaveValue(id)
  await expectNative(page, 'file:team-vm')
})

test('deleting an import asks first, and takes its saved scenarios with it', async ({ page }) => {
  await open(page)
  await paste(page, TEAM)
  await expect(picker(page)).toHaveValue(/^import:/)
  await page.getByRole('button', { name: 'Save…' }).click()
  await page.getByRole('textbox', { name: 'Name' }).fill('On TeamVM')
  await page.getByRole('textbox', { name: 'Name' }).press('Enter')

  await page.getByRole('button', { name: 'Delete this import' }).click()
  await expect(page.getByRole('alertdialog')).toContainText('with the 1 saved scenario built on it (“On TeamVM”)')
  await page.getByRole('button', { name: 'Delete', exact: true }).click()
  await expect(picker(page)).toHaveValue('zisk')
  await expect(picker(page).locator('optgroup[label="Imported"]')).toHaveCount(0)
  await page.getByRole('link', { name: 'Scenarios' }).click()
  await expect(page.getByText('On TeamVM')).toHaveCount(0)
})
