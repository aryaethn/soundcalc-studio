// Offline use (decision 32): after one visit the whole Studio works without
// a network: every page, the engine, soundcalc's numbers. A new deploy is
// announced, and taken only on "Reload". Production build only: there's no
// service worker in development.

import { readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { expect, type Page, test } from './fixtures.ts'
import { expectVerdict, ok, open, verdict } from './helpers.ts'

test.skip(!!process.env.E2E_DEV, 'no service worker in development')

const footer = (page: Page) => page.locator('footer')
const SW_FILE = path.join(import.meta.dirname, '../../dist/sw.js')
/** The page's globals this file uses (the tests' TypeScript has no DOM types). */
type Browser = {
  caches: { keys(): Promise<string[]> }
  navigator: { serviceWorker: { getRegistration(): Promise<{ update(): Promise<unknown> } | undefined> } }
}

test('after one visit, every page and the engine work offline', async ({ page, context }) => {
  await page.goto('./')
  await expect(footer(page)).toContainText('Works offline', { timeout: 120_000 })

  await context.setOffline(true)
  // The engine boots from the saved copy, and computes native soundcalc's numbers.
  await open(page)
  const { result, worstCase } = ok('preset:zisk')
  await expectVerdict(verdict(page), result, worstCase)
  await expect(footer(page)).toContainText('Offline: using the saved copy')
  // Every page, including the ones never opened online (their code is saved too).
  for (const [path, heading] of [
    ['./sweep', 'Sweep'],
    ['./learn', 'Learn'],
    ['./scenarios', 'Scenarios'],
    ['./compare', 'Compare'],
  ] as const) {
    await page.goto(path)
    await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible()
  }
})

test('a new version is announced, and taken on "Reload"; other tabs are told', async ({ page, context }) => {
  // A new deploy is simulated by changing the worker file the local server
  // serves (as a deploy would): only possible against a local build.
  test.skip(!!process.env.E2E_BASE_URL, 'needs the local build')
  await page.goto('./')
  await expect(footer(page)).toContainText('Works offline', { timeout: 120_000 })
  const cacheNames = () => page.evaluate(() => (globalThis as unknown as Browser).caches.keys())
  const before = await cacheNames()
  // A second tab of the Studio, open during the update.
  const other = await context.newPage()
  await other.goto('./learn')
  await expect(footer(other)).toContainText('Works offline')

  const original = await readFile(SW_FILE, 'utf8')
  try {
    await writeFile(SW_FILE, original.replace(/^const VERSION = "(\w+)"/, 'const VERSION = "$1-next"'))
    await page.evaluate(async () => {
      const registration = await (globalThis as unknown as Browser).navigator.serviceWorker.getRegistration()
      await registration!.update()
    })
    await expect(footer(page)).toContainText('A new version of the Studio is ready.', { timeout: 120_000 })
  } finally {
    await writeFile(SW_FILE, original)
  }
  // Nothing changes until the user agrees: the old version's files are still in use.
  expect(await cacheNames()).toEqual(expect.arrayContaining(before))

  await expect(footer(other)).toContainText('A new version of the Studio is ready.')
  await footer(page).getByRole('button', { name: 'Reload' }).click()
  // The other tab still runs the old version, whose files are now gone: it says so.
  await expect(footer(other)).toContainText('The Studio was updated in another tab.', { timeout: 60_000 })
  await expect(footer(page)).toContainText('Works offline', { timeout: 60_000 })
  const after = await cacheNames()
  expect(after).toHaveLength(1)
  expect(after[0]).toMatch(/-next$/)
})

test('installable: the manifest and its icons are served', async ({ page, request }) => {
  await page.goto('./')
  const href = await page.locator('link[rel="manifest"]').getAttribute('href')
  const manifestUrl = new URL(href!, page.url())
  const manifest = await (await request.get(manifestUrl.href)).json()
  expect(manifest.name).toBe('soundcalc Studio')
  expect(manifest.display).toBe('standalone')
  for (const icon of manifest.icons) {
    const response = await request.get(new URL(icon.src, manifestUrl).href)
    expect(response.headers()['content-type']).toBe('image/png')
  }
})
