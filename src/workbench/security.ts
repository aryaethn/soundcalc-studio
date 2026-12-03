// Small helpers for reading soundcalc's results. None of these compute
// security: they only look values up in what soundcalc returned.

import type { CircuitResult, Verdict } from '@/engine/protocol'

/** The EF's end-of-2026 target. Switchable targets come later. */
export const TARGET_BITS = 128
/** "Near" = within this many bits below the target (spec). */
export const NEAR_BITS = 4

export type TargetStatus = 'meets' | 'near' | 'misses'

export function targetStatus(bits: number, target = TARGET_BITS): TargetStatus {
  if (bits >= target) return 'meets'
  if (bits >= target - NEAR_BITS) return 'near'
  return 'misses'
}

/**
 * The bits a circuit contributes to the verdict. In a single regime that is
 * the circuit's total in that regime. For a "mixed" verdict soundcalc
 * credits each circuit with its best regime, so we show that one.
 */
export function creditedSecurity(circuit: Pick<CircuitResult, 'securityLevels'>, verdict: Pick<Verdict, 'regime'>) {
  const levels = circuit.securityLevels
  if (verdict.regime in levels) {
    return { regime: verdict.regime, bits: levels[verdict.regime].total }
  }
  let best: { regime: string; bits: number } | null = null
  for (const [regime, rounds] of Object.entries(levels)) {
    if (best === null || rounds.total > best.bits) best = { regime, bits: rounds.total }
  }
  return best
}

/**
 * The round(s) that set a regime's total. soundcalc's total is always the
 * smallest round, and several rounds can tie for it.
 */
export function limitingRounds(rounds: Record<string, number>): string[] {
  return Object.keys(rounds).filter((round) => round !== 'total' && rounds[round] === rounds.total)
}
