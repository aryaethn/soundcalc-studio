// Share links (read-only view, "Open a copy"), autosave, and backup files.

import { readFile } from 'node:fs/promises'
import { expect, type Page, test } from '@playwright/test'
import { readEditCases } from '../parity/native.ts'
import { circuits, editZiskMain, expectVerdict, ok, open, parameters, verdict } from './helpers.ts'

const [, ziskOverrides] = readEditCases()['zisk-queries-grinding']
const mainEdit = ziskOverrides.Main as { num_queries: number; grinding_query_phase: number }

async function makeEditedLink(page: Page): Promise<string> {
  await open(page)
  await editZiskMain(page, mainEdit)
  await expectVerdict(
    verdict(page),
    ok('edit:zisk-queries-grinding').result,
    ok('edit:zisk-queries-grinding').worstCase,
  )
  await page.getByRole('button', { name: 'Share this scenario' }).click()
  const link = page.getByRole('textbox', { name: 'Link' })
  await expect(link).toHaveValue(/\/share#v=1&/)
  return link.inputValue()
}

test('a share link opens read-only elsewhere, and "Open a copy" makes it editable', async ({ page, browser }) => {
  const url = await makeEditedLink(page)
  expect(url).toContain(`set.Main.num_queries=${mainEdit.num_queries}`)

  // The recipient: a separate browser profile with nothing saved.
  const recipient = await (await browser.newContext()).newPage()
  await recipient.goto(url)
  await expect(recipient.getByText('Shared scenario')).toBeVisible({ timeout: 60_000 })
  const edited = ok('edit:zisk-queries-grinding')
  await expectVerdict(verdict(recipient), edited.result, edited.worstCase)
  // The circuit hint: Main is selected; its values are shown, not editable.
  await expect(circuits(recipient).locator('[aria-current="true"]')).toHaveAttribute('aria-label', /^Main:/)
  await expect(parameters(recipient).getByRole('textbox')).toHaveCount(0)
  await expect(parameters(recipient)).toContainText('read-only')
  await expect(
    parameters(recipient)
      .locator('output')
      .filter({ hasText: String(mainEdit.num_queries) }),
  ).toHaveCount(1)

  // Nothing to lose in the recipient's workbench, so no confirmation.
  await recipient.getByRole('button', { name: 'Open a copy' }).click()
  await expect(recipient).toHaveURL(/\/workbench$/)
  await expectVerdict(verdict(recipient), edited.result, edited.worstCase)
  await expect(parameters(recipient).getByRole('textbox', { name: 'FRI queries' })).toHaveValue(
    String(mainEdit.num_queries),
  )
})

test('"Open a copy" asks before replacing existing edits', async ({ page }) => {
  const url = await makeEditedLink(page)
  // Same browser: the working scenario now has edits to lose.
  await page.goto(url)
  await page.getByRole('button', { name: 'Open a copy' }).click()
  const dialog = page.getByRole('alertdialog')
  await expect(dialog).toContainText('Replace your current edits?')
  await dialog.getByRole('button', { name: 'Keep my edits' }).click()
  await expect(dialog).toHaveCount(0)
  await expect(page).toHaveURL(/\/share#/)
  await page.getByRole('button', { name: 'Open a copy' }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Replace' }).click()
  await expect(page).toHaveURL(/\/workbench$/)
})

test('broken or hand-edited links explain what is wrong', async ({ page }) => {
  const cases: [string, RegExp][] = [
    ['share#v=9&preset=zisk', /format v=9/],
    ['share', /no scenario/],
    ['share#v=1&preset=nope', /doesn’t have/],
    ['share#v=1&preset=zisk&set.Main.num_queries=banana', /num_queries: Not a number/],
    ['share#v=1&preset=zisk&set.Nope.num_queries=10', /no circuit named “Nope”/],
    ['share#v=1&preset=zisk&set.Main.proof_size=1', /not an editable parameter/],
  ]
  for (const [path, message] of cases) {
    await page.goto(`./${path}`)
    await expect(page.getByRole('alert')).toContainText(message, { timeout: 60_000 })
  }
})

test('a link made with another soundcalc commit says so', async ({ page }) => {
  await page.goto('./share#v=1&preset=zisk&sc=deadbeef0000')
  await expect(page.getByText(/Made with soundcalc deadbee; this Studio runs/)).toBeVisible({ timeout: 60_000 })
})

test('autosave: edits survive a reload', async ({ page }) => {
  await open(page)
  await editZiskMain(page, mainEdit)
  const edited = ok('edit:zisk-queries-grinding')
  await expectVerdict(verdict(page), edited.result, edited.worstCase)
  await page.reload()
  await expectVerdict(verdict(page), edited.result, edited.worstCase)
  await expect(circuits(page).getByRole('button', { name: /^Main:.*edited$/ })).toBeVisible()
})

test('backup: download, lose everything, restore from the file', async ({ page }, testInfo) => {
  await open(page)
  await editZiskMain(page, mainEdit)
  await page.getByRole('button', { name: 'Backup', exact: true }).click()
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Download backup' }).click(),
  ])
  const file = testInfo.outputPath('backup.json')
  await download.saveAs(file)
  const backup = JSON.parse(await readFile(file, 'utf8'))
  expect(backup.kind).toBe('soundcalc-studio-backup')
  expect(backup.working.overrides.Main).toEqual(mainEdit)

  // Simulate lost autosave: clear this site's storage and reload.
  await page.evaluate(() => localStorage.clear())
  await open(page)
  await expectVerdict(verdict(page), ok('preset:zisk').result, ok('preset:zisk').worstCase)

  await page.getByRole('button', { name: 'Backup', exact: true }).click()
  await page.getByLabel('Backup file to restore').setInputFiles(file)
  await expect(page.getByText('Restored from backup.json.')).toBeVisible()
  const edited = ok('edit:zisk-queries-grinding')
  await expectVerdict(verdict(page), edited.result, edited.worstCase)
})

test('a file that isn’t a backup is refused', async ({ page }) => {
  await open(page)
  await page.getByRole('button', { name: 'Backup', exact: true }).click()
  await page.getByLabel('Backup file to restore').setInputFiles({
    name: 'notes.json',
    mimeType: 'application/json',
    buffer: Buffer.from('{"hello": "world"}'),
  })
  await expect(page.getByText('This isn’t a soundcalc Studio backup file.')).toBeVisible()
})
