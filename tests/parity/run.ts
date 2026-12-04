// Parity test: the Studio's numbers must equal native soundcalc's, exactly.
//
//   pnpm test:parity          (after `pnpm prepare-engine`)
//
// Both sides run the same soundcalc code, from the zip the app ships:
//   - native: CPython (native.py), edits applied with tomli_w;
//   - studio: Pyodide under Node, with the app's own bridge.py and the
//     app's own TypeScript TOML builder (src/state/scenario.ts).
// Every preset and every case in edit-cases.json is compared: security
// levels per round, verdict, expected and worst-case sizes, and errors.
// Also the Overview's build-time snapshot (src/generated/overview.json):
// its rows must equal native soundcalc's summary. And sweeps: every point
// in sweep-cases.json, computed the app's way (only the swept circuit
// rebuilt, see bridge.py) must equal a full native computation. And the
// forms' contract: the keys described in src/workbench/families.ts must be
// exactly the keys soundcalc's loader reads (found by contract.py).
//
// Needs Python 3.11+ with tomli-w (`pip install tomli-w`). Set
// PARITY_PYTHON to use a specific interpreter.

import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { loadPyodide } from 'pyodide'
import { buildScenarioToml, parseToml, sweepPointBuilder } from '../../src/state/scenario.ts'
import { validateToml } from '../../src/imports/validate.ts'
import { explainRound } from '../../src/learn/rounds.ts'
import type { TomlTable } from 'smol-toml'
import { writeScenarioToml } from '../../src/toml/write.ts'
import { FAMILIES, FIELDS, LOOKUP_FIELDS, LOOKUP_REQUIRED, TABLES } from '../../src/workbench/families.ts'
import {
  baseText,
  bridgePath,
  importsDir,
  type Outcome,
  readEditCases,
  readSweepCases,
  root,
  runNative,
  zipPath,
} from './native.ts'

const { cases: native, overview: nativeOverview, sweeps: nativeSweeps, reports: nativeReports, contract } = runNative()

// ---- Studio side: Pyodide, as in the worker ----
const pyodide = await loadPyodide()
// A plain Uint8Array: Pyodide rejects Node's Buffer subclass.
pyodide.unpackArchive(new Uint8Array(readFileSync(zipPath)), 'zip')
pyodide.runPython(readFileSync(bridgePath, 'utf8'))
const call = (name: string, ...args: unknown[]) => pyodide.globals.get(name)(...args)
const presetToml = (id: string): string => call('preset_toml', id)

// soundcalc's markdown report, as the "Report" export builds it (bridge.py).
const studioReports: Record<string, string> = {}

function studioRun(toml: string, key?: string): Outcome {
  try {
    const result = JSON.parse(call('compute_toml', toml))
    const count = call('prepare_worst_case', toml) as number
    const worstCase = Array.from({ length: count }, (_, i) => JSON.parse(call('worst_case_at', i)))
    if (key) studioReports[key] = call('report_markdown', toml)
    return { result, worstCase }
  } catch (error) {
    return { error: String(error).trim().split('\n').at(-1)! }
  }
}

const studio: Record<string, Outcome> = {}
for (const preset of JSON.parse(call('list_presets'))) {
  studio[`preset:${preset.id}`] = studioRun(
    buildScenarioToml(call('preset_toml', preset.id), {}),
    `preset:${preset.id}`,
  )
}
// Team-style files, imported as they are.
for (const file of readdirSync(importsDir).filter((f) => f.endsWith('.toml'))) {
  studio[`file:${file.slice(0, -5)}`] = studioRun(
    buildScenarioToml(baseText(`file:${file.slice(0, -5)}`, presetToml), {}),
    `file:${file.slice(0, -5)}`,
  )
}
const writerProblems: string[] = []
for (const [name, [presetId, overrides]] of Object.entries(readEditCases())) {
  const base = baseText(presetId, presetToml)
  studio[`edit:${name}`] = studioRun(buildScenarioToml(base, overrides), `edit:${name}`)
  // The writer (src/toml/write.ts) must edit in place: every comment kept,
  // and no line changed except the edited values' (and added keys).
  const written = writeScenarioToml(base, overrides)
  const comments = (text: string) => text.split('\n').filter((l) => l.trim().startsWith('#'))
  const edits = Object.values(overrides).reduce((n, f) => n + Object.keys(f).length, 0)
  const before = new Set(base.split('\n'))
  const changed = written.text.split('\n').filter((l) => !before.has(l)).length
  if (!written.preserved) writerProblems.push(`${name}: reprinted instead of edited in place`)
  else if (comments(written.text).join('\n') !== comments(base).join('\n'))
    writerProblems.push(`${name}: comments changed`)
  else if (changed > edits) writerProblems.push(`${name}: ${changed} lines changed for ${edits} edits`)
}

// Sweeps, as the worker runs them: prepare once, then one-circuit TOML
// texts from the same builder the worker uses.
const studioSweeps: Record<string, unknown[]> = {}
for (const [name, [presetId, base, circuit, points]] of Object.entries(readSweepCases())) {
  const toml = buildScenarioToml(baseText(presetId, presetToml), base)
  call('prepare_sweep', toml, circuit)
  const pointToml = sweepPointBuilder(toml, circuit)
  studioSweeps[name] = JSON.parse(call('sweep_batch', JSON.stringify(points.map(pointToml)), true))
}

// ---- Compare ----
let failures = 0
for (const name of Object.keys(nativeSweeps)) {
  nativeSweeps[name].forEach((expected, i) => {
    const a = JSON.stringify(expected)
    const b = JSON.stringify(studioSweeps[name]?.[i])
    if (a !== b) failures++
    const what = 'error' in (expected as object) ? `same error (${(expected as { error: string }).error})` : 'identical'
    console.log(
      `${a === b ? 'ok  ' : 'FAIL'} sweep:${name}[${i}]: ${a === b ? what : `\n  native: ${a.slice(0, 300)}\n  studio: ${b?.slice(0, 300)}`}`,
    )
  })
}
for (const key of Object.keys(native)) {
  const a = JSON.stringify(native[key])
  const b = JSON.stringify(studio[key])
  const same = a === b
  if (!same) failures++
  const outcome = native[key]
  const what = 'error' in outcome ? `same error (${outcome.error})` : 'identical'
  console.log(
    `${same ? 'ok  ' : 'FAIL'} ${key}: ${same ? what : `\n  native: ${a.slice(0, 300)}\n  studio: ${b?.slice(0, 300)}`}`,
  )
}
{
  const snapshot = JSON.parse(readFileSync(path.join(root, 'src/generated/overview.json'), 'utf8'))
  const a = JSON.stringify(nativeOverview)
  const b = JSON.stringify({ summaryRule: snapshot.summaryRule, zkvms: snapshot.zkvms })
  if (a === b) {
    console.log(`ok   overview snapshot: identical (${nativeOverview.zkvms.length} presets)`)
  } else {
    failures++
    // Print only what differs: the rule, or the rows that don't match.
    const rows = (o: { zkvms: { id: string }[] }) => new Map(o.zkvms.map((z) => [z.id, JSON.stringify(z)]))
    const [n, s] = [rows(nativeOverview), rows(snapshot)]
    const diffs = [...new Set([...n.keys(), ...s.keys()])].filter((id) => n.get(id) !== s.get(id))
    if (JSON.stringify(nativeOverview.summaryRule) !== JSON.stringify(snapshot.summaryRule))
      diffs.unshift('summaryRule')
    console.log(`FAIL overview snapshot (stale? delete src/generated/ and run pnpm prepare-engine):`)
    for (const id of diffs) console.log(`  ${id}\n    native:   ${n.get(id)}\n    snapshot: ${s.get(id)}`)
  }
}
// ---- Contract: the forms describe exactly what soundcalc reads ----
function compareKeys(what: string, read: string[], described: string[]) {
  const missing = read.filter((k) => !described.includes(k))
  const extra = described.filter((k) => !read.includes(k))
  if (missing.length || extra.length) failures++
  console.log(
    missing.length || extra.length
      ? `FAIL contract ${what}:` +
          (missing.length ? `\n  read by soundcalc, missing from the form: ${missing.join(', ')}` : '') +
          (extra.length ? `\n  in the form, not read by soundcalc: ${extra.join(', ')}` : '')
      : `ok   contract ${what}: ${read.length} keys`,
  )
}
const keysOf = (list: { required: string[]; optional: string[] }) =>
  [...list.required, ...list.optional].filter((k) => k !== 'name')
for (const [family, keys] of Object.entries(contract.families)) {
  compareKeys(family, keysOf(keys), Object.keys(FAMILIES[family]?.fields ?? {}))
  // Required keys: imported TOML is validated with these.
  compareKeys(
    `${family} required`,
    keys.required.filter((k) => k !== 'name'),
    FAMILIES[family]?.required ?? [],
  )
}
for (const family of Object.keys(FAMILIES)) {
  if (!(family in contract.families)) compareKeys(family, [], Object.keys(FAMILIES[family].fields))
}
for (const [table, keys] of Object.entries(contract.zkvmTables)) {
  compareKeys(`[${table}]`, keys, Object.keys(TABLES[table]?.fields ?? {}))
}
compareKeys('lookups', keysOf(contract.lookups), Object.keys(LOOKUP_FIELDS))
compareKeys(
  'lookups required',
  contract.lookups.required.filter((k) => k !== 'name'),
  LOOKUP_REQUIRED,
)
compareKeys(
  'field names',
  contract.fields,
  FIELDS.map((f) => f.value),
)

// The import validator (src/imports/validate.ts) must agree with soundcalc
// on every preset and test file: errors exactly for those soundcalc can't load.
const validated = [
  ...JSON.parse(call('list_presets')).map((p: { id: string }) => `preset:${p.id}`),
  ...Object.keys(native).filter((k) => k.startsWith('file:')),
]
for (const key of validated) {
  const id = key.slice(key.indexOf(':') + 1)
  const text = key.startsWith('file:') ? baseText(key, presetToml) : presetToml(id)
  const errors = validateToml(text).problems.filter((p) => p.severity === 'error')
  const loads = !('error' in native[key])
  if (loads === (errors.length === 0)) continue
  writerProblems.push(
    loads
      ? `validator rejects ${key}, which soundcalc loads: ${errors.map((e) => `line ${e.line}: ${e.message}`).join('; ')}`
      : `validator accepts ${key}, which soundcalc rejects (${(native[key] as { error: string }).error})`,
  )
}

// Reports: the export's text must equal the report soundcalc writes natively.
const reportDiffs = Object.keys(nativeReports).filter((key) => nativeReports[key] !== studioReports[key])
if (reportDiffs.length) {
  failures += reportDiffs.length
  console.log(`FAIL reports differ from native soundcalc: ${reportDiffs.join(', ')}`)
} else {
  console.log(`ok   reports: ${Object.keys(nativeReports).length} identical to soundcalc's own`)
}

// Learn mode: every round any preset or edit case produces has an
// explanation (src/learn/rounds.ts), so a round soundcalc adds can't go
// unexplained.
const unexplained = new Set<string>()
for (const [key, outcome] of Object.entries(native)) {
  if ('error' in outcome || key.startsWith('edit:')) continue
  const text = key.startsWith('file:') ? baseText(key, presetToml) : presetToml(key.slice('preset:'.length))
  const sections = (parseToml(text).circuits ?? []) as TomlTable[]
  for (const circuit of outcome.result.circuits) {
    const section = sections.find((c) => c.name === circuit.name)!
    const lookups = ((section.lookups ?? []) as TomlTable[]).map((l) => String(l.name))
    for (const rounds of Object.values(circuit.securityLevels)) {
      for (const label of Object.keys(rounds)) {
        if (!explainRound(String(section.protocol_family), label, lookups))
          unexplained.add(`${section.protocol_family} "${label}"`)
      }
    }
  }
}
if (unexplained.size) {
  failures += unexplained.size
  console.log(`FAIL rounds without an explanation: ${[...unexplained].join(', ')}`)
} else {
  console.log('ok   learn mode: every round of every preset has an explanation')
}

if (writerProblems.length) {
  failures += writerProblems.length
  console.log(`FAIL TOML writer / import validator:\n  ${writerProblems.join('\n  ')}`)
} else {
  console.log(`ok   TOML writer: every edit case written in place, comments kept`)
  console.log(`ok   import validator: agrees with soundcalc on ${validated.length} files`)
}

const missing = Object.keys(studio).filter((k) => !(k in native))
if (missing.length) {
  failures += missing.length
  console.log(`FAIL only computed by the studio: ${missing.join(', ')}`)
}
console.log(
  failures === 0
    ? `\nParity: all ${Object.keys(native).length} cases, ${Object.values(nativeSweeps).flat().length} sweep points and the overview snapshot identical.`
    : `\nParity: ${failures} FAILED.`,
)
process.exit(failures === 0 ? 0 : 1)
