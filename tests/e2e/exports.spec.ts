// Table, chart and report exports (decision 29), like a user: open the
// menu, download, read the file. Numbers must be native soundcalc's.

import { readFile } from 'node:fs/promises'
import { expect, type Page, test, type TestInfo } from '@playwright/test'
import {
  circuits,
  editZiskMain,
  nativeOverview,
  nativeReport,
  nativeSweep,
  type NativeSweepPoint,
  ok,
  open,
  picker,
} from './helpers.ts'

/** Click a button that triggers a download; returns the file's name and contents. */
async function download(page: Page, testInfo: TestInfo, button: ReturnType<Page['getByRole']>) {
  const [file] = await Promise.all([page.waitForEvent('download'), button.click()])
  const path = testInfo.outputPath(file.suggestedFilename())
  await file.saveAs(path)
  return { name: file.suggestedFilename(), bytes: await readFile(path) }
}
const text = async (...args: Parameters<typeof download>) => (await download(...args)).bytes.toString('utf8')

test('per-round table: Markdown, LaTeX, and every circuit as CSV, with native numbers', async ({ page }, testInfo) => {
  await open(page)
  await picker(page).selectOption('dummy_stir')
  const { result } = ok('preset:dummy_stir')
  const levels = result.circuits[0].securityLevels
  const regimes = Object.keys(levels)
  const rounds = Object.keys(levels[regimes[0]])

  await page.getByRole('button', { name: 'Export the per-round table' }).click()
  const markdown = await text(page, testInfo, page.getByRole('button', { name: 'Download as Markdown' }))
  expect(markdown).toContain(`| Round | ${regimes.join(' | ')} |`)
  for (const round of rounds) {
    expect(markdown).toContain(`| ${round} | ${regimes.map((r) => levels[r][round]).join(' | ')} |`)
  }
  const latex = await text(page, testInfo, page.getByRole('button', { name: 'Download as LaTeX' }))
  expect(latex).toContain('\\usepackage{booktabs}')
  expect(latex).toContain(`    total & ${regimes.map((r) => levels[r].total).join(' & ')} \\\\`)
  expect(latex).toContain('\\bottomrule')
  await page.keyboard.press('Escape')

  // ZisK: every circuit in one CSV, a row per round.
  await picker(page).selectOption('zisk')
  await circuits(page).getByRole('button').first().click()
  const zisk = ok('preset:zisk').result
  await page.getByRole('button', { name: 'Export the per-round table' }).click()
  await page.getByRole('radio', { name: `All ${zisk.circuits.length} circuits` }).check()
  const csv = (await text(page, testInfo, page.getByRole('button', { name: 'Download as CSV' }))).trim().split('\n')
  const ziskRegimes = Object.keys(zisk.circuits[0].securityLevels)
  expect(csv[0]).toBe(['circuit', 'Round', ...ziskRegimes].join(','))
  // A round named "Range Check_gsum_[104, 105]" has a comma: CSV quotes it.
  const field = (value: string | number) => (String(value).includes(',') ? `"${value}"` : String(value))
  const expected = zisk.circuits.flatMap((c) =>
    Object.keys(c.securityLevels[ziskRegimes[0]]).map((round) =>
      [c.name, round, ...ziskRegimes.map((r) => c.securityLevels[r][round])].map(field).join(','),
    ),
  )
  expect(csv.slice(1)).toEqual(expected)
})

test('compare: the table with differences from the reference', async ({ page }, testInfo) => {
  await open(page)
  await editZiskMain(page, { num_queries: 180, grinding_query_phase: 20 })
  await page.goto('./compare?c=p.zisk,working')
  const preset = ok('preset:zisk').result.verdict.securityBits
  const edited = ok('edit:zisk-queries-grinding').result.verdict.securityBits
  await expect(page.getByText(`${edited} bits`).first()).toBeVisible({ timeout: 60_000 })
  await page.getByRole('button', { name: 'Export the comparison' }).click()
  const csv = (await text(page, testInfo, page.getByRole('button', { name: 'Download as CSV' }))).split('\n')
  expect(csv[0]).toBe('section,,ZisK,Workbench,Workbench Δ')
  expect(csv).toContain(`Result,Security (bits),${preset},${edited},${edited - preset}`)
  expect(csv.some((line) => line.startsWith('Changed parameters,'))).toBe(true)
})

test('leaderboard: exported in the order it is sorted on screen', async ({ page }, testInfo) => {
  await page.goto('./')
  const rows = nativeOverview().zkvms.filter((z) => z.problem === null)
  await page.getByRole('button', { name: /^Security/ }).click() // most bits first
  await page.getByRole('button', { name: 'Export the leaderboard' }).click()
  const markdown = await text(page, testInfo, page.getByRole('button', { name: 'Download as Markdown' }))
  const lines = markdown
    .split('\n')
    .filter((l) => l.startsWith('| ') && !l.startsWith('| zkVM') && !l.startsWith('| ---'))
  expect(lines).toHaveLength(rows.length)
  const bits = lines.map((l) => Number(l.split(' | ')[2]))
  expect(bits).toEqual([...bits].sort((a, b) => b - a))
  for (const row of rows) {
    if (!('securityBits' in row)) continue
    expect(
      lines.some((l) => l.startsWith(`| ${row.name} |`) && l.includes(` | ${row.securityBits} | ${row.regime} |`)),
    ).toBe(true)
  }
})

test('sweep: every point as CSV, equal to native runs', async ({ page }, testInfo) => {
  await open(page)
  await picker(page).selectOption('dummy_stir')
  await page.goto('./sweep?circuit=main&x=num_queries%5B1%5D:20:40:20')
  await expect(page.getByText(/^2 of 2 points/)).toBeVisible({ timeout: 60_000 })
  await page.getByRole('button', { name: 'Export the sweep’s points' }).click()
  const csv = (await text(page, testInfo, page.getByRole('button', { name: 'Download as CSV' }))).trim().split('\n')
  const expected = nativeSweep('stir-round2-queries') as Exclude<NativeSweepPoint, { error: string }>[]
  expect(csv).toHaveLength(3)
  expected.forEach((point, i) => {
    const regime = point.verdict.regime
    expect(csv[i + 1]).toBe(
      [
        [20, 40][i],
        point.circuit.securityLevels[regime].total,
        regime,
        point.verdict.securityBits,
        point.circuit.expectedProofSizeKib,
        '', // worst case: off by default in sweeps (decision 26g)
        '',
      ].join(','),
    )
  })
})

test('charts: a self-contained SVG in either theme, and a PNG at twice the size', async ({ page }, testInfo) => {
  await page.goto('./')
  await expect(page.locator('svg[data-chart="overview"]')).toBeVisible()
  // Runs in the page; the tests' TypeScript has no DOM types, hence the cast.
  const pageTheme = () =>
    page.evaluate(
      () =>
        (globalThis as unknown as { document: { documentElement: { className: string } } }).document.documentElement
          .className,
    )
  const themeBefore = await pageTheme()
  const plotted = nativeOverview().zkvms.filter((z) => 'expectedProofSizeKib' in z && z.expectedProofSizeKib !== null)
  await page.getByRole('button', { name: 'Export the chart' }).click()
  const light = await text(page, testInfo, page.getByRole('button', { name: 'SVG' }))
  expect(light).toContain('<title>Security against proof size</title>')
  expect(light).toContain('@font-face')
  expect(light).not.toMatch(/class="|oklch|var\(--/)
  expect(light).toMatch(/<rect width="100%" height="100%" fill="#ffffff"/)
  for (const zkvm of plotted) expect(light).toContain(`>${zkvm.name}</text>`)
  // visx wraps each tick label in its own <svg>; without overflow:visible
  // every label is clipped away (a bug this export once had).
  const labelSvgs = [...light.matchAll(/<svg x="[^"]*" y="[^"]*" font-size[^>]*>/g)].map((m) => m[0])
  expect(labelSvgs.length).toBeGreaterThan(10)
  for (const tag of labelSvgs) expect(tag).toContain('overflow:visible')

  // The other theme, while the page keeps its own (switched only while reading styles).
  await page.getByRole('checkbox', { name: 'Dark background' }).check()
  const dark = await text(page, testInfo, page.getByRole('button', { name: 'SVG' }))
  expect(dark).not.toMatch(/<rect width="100%" height="100%" fill="#ffffff"/)
  expect(await pageTheme()).toBe(themeBefore)

  const png = (await download(page, testInfo, page.getByRole('button', { name: 'PNG' }))).bytes
  expect(png.subarray(1, 4).toString()).toBe('PNG')
  const width = Number(/<svg[^>]* width="([\d.]+)"/.exec(dark)![1])
  expect(png.readUInt32BE(16)).toBe(Math.round(width * 2)) // the IHDR chunk's width
})

test('heatmap: the exported cells use the chosen theme’s palette', async ({ page }, testInfo) => {
  await open(page)
  await picker(page).selectOption('dummy_stir')
  await page.goto('./sweep?circuit=main&x=num_queries%5B0%5D:40:70:10&y=num_queries%5B1%5D:20:40:10')
  await expect(page.getByText(/^12 of 12 points/)).toBeVisible({ timeout: 60_000 })
  await page.getByRole('button', { name: 'Export the chart' }).click()
  const fills = (svg: string) => new Set([...svg.matchAll(/<rect [^>]*style="fill:(#[0-9a-f]{6})/g)].map((m) => m[1]))
  const light = fills(await text(page, testInfo, page.getByRole('button', { name: 'SVG' })))
  await page.getByRole('checkbox', { name: 'Dark background' }).check()
  const dark = fills(await text(page, testInfo, page.getByRole('button', { name: 'SVG' })))
  expect(light.size).toBeGreaterThan(1)
  expect([...light].some((color) => dark.has(color))).toBe(false)
})

test('the report is soundcalc’s own, for a preset and for an edit', async ({ page }, testInfo) => {
  await open(page)
  await picker(page).selectOption('dummy_stir')
  await page.getByRole('button', { name: 'Export', exact: true }).click()
  const stir = await download(page, testInfo, page.getByRole('button', { name: /^Download .*\.md$/ }))
  expect(stir.name).toBe('dummystir.md')
  expect(stir.bytes.toString('utf8')).toBe(nativeReport('preset:dummy_stir'))
  await page.keyboard.press('Escape')

  await picker(page).selectOption('zisk')
  await editZiskMain(page, { num_queries: 180, grinding_query_phase: 20 })
  await page.getByRole('button', { name: 'Export', exact: true }).click()
  const zisk = await download(page, testInfo, page.getByRole('button', { name: /^Download .*\.md$/ }))
  expect(zisk.name).toBe('zisk-edited.md')
  expect(zisk.bytes.toString('utf8')).toBe(nativeReport('edit:zisk-queries-grinding'))
})
