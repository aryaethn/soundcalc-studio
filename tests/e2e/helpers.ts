// Shared by the browser test files: navigation, locators by role and
// name (as a screen reader would find them), and native expectations.

import { expect, type Locator, type Page } from '@playwright/test'
import {
  type NativeOverview,
  type NativeResult,
  type NativeRun,
  type NativeWorstCase,
  type Outcome,
  runNative,
} from '../parity/native.ts'

let nativeCache: NativeRun | undefined

/** Native soundcalc results for every preset and edit case (computed once per file). */
export function native(): Record<string, Outcome> {
  nativeCache ??= runNative()
  return nativeCache.cases
}

/** Native results for one sweep case's points (tests/parity/sweep-cases.json), each a full computation. */
export function nativeSweep(name: string): NativeSweepPoint[] {
  nativeCache ??= runNative()
  return nativeCache.sweeps[name] as NativeSweepPoint[]
}
export type NativeSweepPoint =
  | {
      verdict: NativeResult['verdict']
      circuit: {
        name: string
        securityLevels: Record<string, Record<string, number>>
        expectedProofSizeKib: number | null
        worstProofSizeKib: number | null
      }
    }
  | { error: string }

/** soundcalc's markdown report, natively, for a case key ("preset:zisk", "edit:<name>"). */
export function nativeReport(key: string): string {
  nativeCache ??= runNative()
  const report = nativeCache.reports[key]
  if (report === undefined) throw new Error(`no native report for ${key}`)
  return report
}

/** Native soundcalc's summary row for every preset. */
export function nativeOverview(): NativeOverview {
  nativeCache ??= runNative()
  return nativeCache.overview
}

export function ok(key: string): { result: NativeResult; worstCase: NativeWorstCase[] } {
  const outcome = native()[key]
  if ('error' in outcome) throw new Error(`${key} has no native result: ${outcome.error}`)
  return outcome
}

export const picker = (page: Page) => page.getByRole('combobox', { name: 'zkVM' })
export const verdict = (page: Page) => page.getByRole('group', { name: 'zkVM verdict' })
export const circuits = (page: Page) => page.getByRole('region', { name: 'Circuits' })
export const parameters = (page: Page) => page.getByRole('region', { name: 'Parameters' })

/** Opens a page (the workbench by default) and waits for the engine. */
export async function open(page: Page, path = './workbench') {
  await page.goto(path)
  await expect(page.locator('footer').getByRole('status').filter({ hasText: 'Engine:' })).toContainText(
    'Engine: ready',
    {
      timeout: 60_000,
    },
  )
}

export async function expectVerdict(card: Locator, result: NativeResult, worst: NativeWorstCase[]) {
  const final = result.circuits.at(-1)!
  const finalWorst = worst.find((c) => c.name === final.name)!
  await expect(card).toContainText(`${result.verdict.securityBits} bits · ${result.verdict.regime}`)
  if (result.verdict.weakestCircuit) await expect(card).toContainText(`weakest: ${result.verdict.weakestCircuit}`)
  await expect(card).toContainText(`${final.expectedProofSizeKib} KiB expected`)
  await expect(card).toContainText(`${finalWorst.worstProofSizeKib} KiB worst case`)
}

/** Apply the "zisk-queries-grinding" edit case through the form, like a user. */
export async function editZiskMain(page: Page, fields: { num_queries: number; grinding_query_phase: number }) {
  await circuits(page)
    .getByRole('button', { name: /^Main:/ })
    .click()
  const queries = parameters(page).getByRole('textbox', { name: 'FRI queries' })
  await queries.fill(String(fields.num_queries))
  await queries.press('Enter')
  const grinding = parameters(page).getByRole('slider', { name: 'Grinding: query phase' })
  const start = Number(await grinding.getAttribute('aria-valuenow'))
  for (let i = 0; i < start - fields.grinding_query_phase; i++) await grinding.press('ArrowLeft')
}
