// The EF's zkEVM targets, which soundcalc's numbers are judged against
// (https://blog.ethereum.org/2025/12/18/zkevm-security-foundations):
// 100 bits and a final proof of at most 600 KiB by May 2026, then 128 bits
// and at most 300 KiB by the end of 2026.

import type { TargetStatus } from '@/workbench/security'
import type { OverviewRow, SummaryRule } from './snapshot'

export const TARGETS = {
  may2026: { label: 'May 2026', bits: 100, kib: 600 },
  end2026: { label: 'end of 2026', bits: 128, kib: 300 },
} as const

const { may2026, end2026 } = TARGETS

export type Judged = { status: TargetStatus; text: string }

/** ✓ meets the end-of-2026 target, ! meets only May 2026's, ✗ meets neither. */
export function judgeSecurity(bits: number): Judged {
  if (bits >= end2026.bits)
    return { status: 'meets', text: `Meets the target for the ${end2026.label}: at least ${end2026.bits} bits.` }
  if (bits >= may2026.bits)
    return {
      status: 'near',
      text: `Meets the target for ${may2026.label} (at least ${may2026.bits} bits), not yet the one for the ${end2026.label} (${end2026.bits} bits).`,
    }
  return { status: 'misses', text: `Below the target for ${may2026.label}: at least ${may2026.bits} bits.` }
}

/** Judged on the expected final proof size, as soundcalc's summary does. */
export function judgeSize(kib: number): Judged {
  if (kib <= end2026.kib)
    return { status: 'meets', text: `Meets the target for the ${end2026.label}: at most ${end2026.kib} KiB.` }
  if (kib <= may2026.kib)
    return {
      status: 'near',
      text: `Meets the target for ${may2026.label} (at most ${may2026.kib} KiB), not yet the one for the ${end2026.label} (${end2026.kib} KiB).`,
    }
  return { status: 'misses', text: `Over the target for ${may2026.label}: at most ${may2026.kib} KiB.` }
}

const rank = { meets: 0, near: 1, misses: 2 } as const

/** A zkVM meets a target only if both its security and its size do. */
export function judgeOverall(bits: number, kib: number): TargetStatus {
  const a = judgeSecurity(bits).status
  const b = judgeSize(kib).status
  return rank[a] >= rank[b] ? a : b
}

/**
 * Why soundcalc's summary.md does or doesn't list a zkVM. The yes/no comes
 * from soundcalc itself (row.inSoundcalcSummary); this only puts its rule,
 * also read from soundcalc, into words.
 */
export function summaryReason(row: OverviewRow, rule: SummaryRule): string {
  if (row.inSoundcalcSummary)
    return `soundcalc lists it in its summary (summary.md): at least ${rule.minSecurityBits} bits and an expected proof below ${rule.maxExpectedProofSizeKib} KiB.`
  const reasons: string[] = []
  if (rule.excluded.includes(row.name)) reasons.push('it is an example configuration, not a real zkVM')
  if (row.securityBits < rule.minSecurityBits)
    reasons.push(`${row.securityBits} bits is below its ${rule.minSecurityBits}-bit minimum`)
  if (row.expectedProofSizeKib !== null && row.expectedProofSizeKib >= rule.maxExpectedProofSizeKib)
    reasons.push(`${row.expectedProofSizeKib} KiB is not below its ${rule.maxExpectedProofSizeKib} KiB limit`)
  return `soundcalc leaves it out of its summary (summary.md): ${reasons.join('; ')}.`
}
