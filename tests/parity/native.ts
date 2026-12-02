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

export const root = path.resolve(import.meta.dirname, '../..')
export const zipPath = path.join(root, 'public/engine/soundcalc.zip')
export const bridgePath = path.join(root, 'src/engine/bridge.py')
export const casesPath = path.join(import.meta.dirname, 'edit-cases.json')

export function readEditCases(): EditCases {
  return JSON.parse(readFileSync(casesPath, 'utf8'))
}

/**
 * Keys: "preset:<id>" for every preset, "edit:<name>" for every edit case.
 * Needs Python 3.11+ with tomli-w; PARITY_PYTHON picks the interpreter.
 */
export function runNative(): Record<string, Outcome> {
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
      [path.join(import.meta.dirname, 'native.py'), extracted, bridgePath, casesPath],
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
