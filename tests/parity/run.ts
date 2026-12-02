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
//
// Needs Python 3.11+ with tomli-w (`pip install tomli-w`). Set
// PARITY_PYTHON to use a specific interpreter.

import { readFileSync } from 'node:fs'
import { loadPyodide } from 'pyodide'
import { buildScenarioToml } from '../../src/state/scenario.ts'
import { bridgePath, type Outcome, readEditCases, runNative, zipPath } from './native.ts'

const native = runNative()

// ---- Studio side: Pyodide, as in the worker ----
const pyodide = await loadPyodide()
// A plain Uint8Array: Pyodide rejects Node's Buffer subclass.
pyodide.unpackArchive(new Uint8Array(readFileSync(zipPath)), 'zip')
pyodide.runPython(readFileSync(bridgePath, 'utf8'))
const call = (name: string, ...args: unknown[]) => pyodide.globals.get(name)(...args)

function studioRun(toml: string): Outcome {
  try {
    const result = JSON.parse(call('compute_toml', toml))
    const count = call('prepare_worst_case', toml) as number
    const worstCase = Array.from({ length: count }, (_, i) => JSON.parse(call('worst_case_at', i)))
    return { result, worstCase }
  } catch (error) {
    return { error: String(error).trim().split('\n').at(-1)! }
  }
}

const studio: Record<string, Outcome> = {}
for (const preset of JSON.parse(call('list_presets'))) {
  studio[`preset:${preset.id}`] = studioRun(buildScenarioToml(call('preset_toml', preset.id), {}))
}
for (const [name, [presetId, overrides]] of Object.entries(readEditCases())) {
  studio[`edit:${name}`] = studioRun(buildScenarioToml(call('preset_toml', presetId), overrides))
}

// ---- Compare ----
let failures = 0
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
const missing = Object.keys(studio).filter((k) => !(k in native))
if (missing.length) {
  failures += missing.length
  console.log(`FAIL only computed by the studio: ${missing.join(', ')}`)
}
console.log(
  failures === 0 ? `\nParity: all ${Object.keys(native).length} cases identical.` : `\nParity: ${failures} FAILED.`,
)
process.exit(failures === 0 ? 0 : 1)
