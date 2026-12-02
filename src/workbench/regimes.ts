import type { ZkvmResult } from '@/engine/protocol'

/** Every regime any circuit reports, in first-seen order (e.g. ["UDR", "JBR"]). */
export function regimesOf(zkvm: ZkvmResult): string[] {
  return [...new Set(zkvm.circuits.flatMap((c) => Object.keys(c.securityLevels)))]
}
