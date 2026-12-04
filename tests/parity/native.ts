// Runs soundcalc natively (CPython) on the exact code the app ships, for the
// parity test and the browser test to compare against.

import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { unzipSync } from 'fflate'

export type Overrides = Record<string, Record<string, number>>
export type EditCases = Record<string, [presetId: string, overrides: Overrides]>
export type Outcome = { error: string } | { result: NativeResult; worstCase: NativeWorstCase[] }

export type NativeResult = {
  name: string
  version: string | null
  verdict: { securityBits: number; regime: string; weakestCircuit: string | null }
  circuits: {
    name: string
    securityLevels: Record<string, Record<string, number>>
    expectedProofSizeKib: number | null
  }[]
}
export type NativeWorstCase = { name: string; worstProofSizeKib: number | null }

/** The bridge's overview(): soundcalc's summary row for every preset. */
export type NativeOverview = {
  summaryRule: { minSecurityBits: number; maxExpectedProofSizeKib: number; excluded: string[] }
  zkvms: ({ id: string; name: string; problem: string } | NativeOverviewRow)[]
}
export type NativeOverviewRow = {
  id: string
  name: string
  version: string | null
  problem: null
  securityBits: number
  regime: string
  expectedProofSizeKib: number | null
  worstProofSizeKib: number | null
  proofSystem: string
  field: string
  circuitCount: number
  inSoundcalcSummary: boolean
}
export type SweepCases = Record<
  string,
  [presetId: string, base: Overrides, circuit: string, points: Record<string, number>[]]
>
export type KeyList = { required: string[]; optional: string[] }
/** tests/parity/contract.py: the keys soundcalc's loader reads. */
export type Contract = {
  families: Record<string, KeyList>
  zkvmTables: Record<string, string[]>
  lookups: KeyList
  fields: string[]
}
export type NativeRun = {
  cases: Record<string, Outcome>
  overview: NativeOverview
  sweeps: Record<string, unknown[]>
  /** soundcalc's markdown report for every case soundcalc loads. */
  reports: Record<string, string>
  contract: Contract
}

export const root = path.resolve(import.meta.dirname, '../..')
export const zipPath = path.join(root, 'public/engine/soundcalc.zip')
export const bridgePath = path.join(root, 'src/engine/bridge.py')
export const casesPath = path.join(import.meta.dirname, 'edit-cases.json')
export const sweepsPath = path.join(import.meta.dirname, 'sweep-cases.json')
/** Stand-ins for a team's own TOML files: bases named "file:<name>" in the cases. */
export const importsDir = path.join(import.meta.dirname, 'import-cases')

/** A test base's text: "file:<name>" from import-cases/, else a preset through `presetToml`. */
export function baseText(id: string, presetToml: (id: string) => string): string {
  return id.startsWith('file:') ? readFileSync(path.join(importsDir, `${id.slice(5)}.toml`), 'utf8') : presetToml(id)
}

export function readSweepCases(): SweepCases {
  return JSON.parse(readFileSync(sweepsPath, 'utf8'))
}

export function readEditCases(): EditCases {
  return JSON.parse(readFileSync(casesPath, 'utf8'))
}

/**
 * `cases` keys: "preset:<id>" for every preset, "file:<name>" for every
 * file in import-cases/, "edit:<name>" for every edit case. `overview`: the summary rows the Overview's snapshot must equal.
 * Needs Python 3.11+ with tomli-w; PARITY_PYTHON picks the interpreter.
 */
export function runNative(): NativeRun {
  const extracted = mkdtempSync(path.join(tmpdir(), 'soundcalc-native-'))
  try {
    for (const [name, data] of Object.entries(unzipSync(new Uint8Array(readFileSync(zipPath))))) {
      if (name.endsWith('/')) continue
      mkdirSync(path.dirname(path.join(extracted, name)), { recursive: true })
      writeFileSync(path.join(extracted, name), data)
    }
    const python = process.env.PARITY_PYTHON ?? 'python3'
    const output = execFileSync(
      python,
      [path.join(import.meta.dirname, 'native.py'), extracted, bridgePath, casesPath, sweepsPath, importsDir],
      {
        encoding: 'utf8',
        maxBuffer: 64 * 1024 * 1024,
      },
    )
    return JSON.parse(output)
  } finally {
    rmSync(extracted, { recursive: true, force: true })
  }
}
