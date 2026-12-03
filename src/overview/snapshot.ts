// The Overview's numbers: soundcalc's summary of every preset, computed at
// build time by scripts/prepare-engine.ts (bridge.py's overview()) and
// checked against native soundcalc by the parity test.
//
// Why a snapshot rather than the live engine: the Overview shows presets
// only, never edits, and the soundcalc commit is fixed when the site is
// built. So its numbers are known at build time, and the page can show them
// instantly instead of waiting seconds for Python to start.

import type { SoundcalcSource } from '@/engine/protocol'
// A JSON import: the bundler inlines the data into this file's chunk.
import data from '@/generated/overview.json'

export type OverviewRow = {
  id: string
  name: string
  version: string | null
  problem: null
  /** Best security across regimes (the zkVM's verdict). */
  securityBits: number
  regime: string
  /** The final proof's size in whole KiB, or null when soundcalc marks it TODO. */
  expectedProofSizeKib: number | null
  worstProofSizeKib: number | null
  proofSystem: string
  field: string
  circuitCount: number
  /** soundcalc's own decision: does its summary.md list this zkVM? */
  inSoundcalcSummary: boolean
}

/** A preset soundcalc can't load (e.g. an incomplete config upstream). */
export type BrokenRow = { id: string; name: string; version: string | null; problem: string }

/** soundcalc's rule for which zkVMs its summary.md lists. */
export type SummaryRule = { minSecurityBits: number; maxExpectedProofSizeKib: number; excluded: string[] }

export type OverviewSnapshot = {
  source: SoundcalcSource
  summaryRule: SummaryRule
  zkvms: (OverviewRow | BrokenRow)[]
}

// JSON imports are typed from the file's contents, loosely (e.g. "problem"
// is just string | null). This states the precise shape.
export const snapshot = data as OverviewSnapshot

export const isBroken = (row: OverviewRow | BrokenRow): row is BrokenRow => row.problem !== null
