// "What moves it" (decision 30d): each of a circuit's parameters changed by
// one step, alone, and the circuit recomputed by soundcalc. Comparing each
// result with the current one shows which parameters move a round, by how
// much, and which changes soundcalc rejects. Nothing is claimed by hand: it
// is whatever the running soundcalc computes.
//
// It reuses the sweep machinery (one sweep whose points are the nudges):
// only the circuit is rebuilt, in the background worker, 1–3 ms a point.

import type { TomlTable } from 'smol-toml'
import { sizeEngine } from '@/engine/client'
import type { SweepPointResult, SweepValues } from '@/engine/protocol'
import type { Overrides } from '@/state/scenario'
import { assign, type SweepField, sweepFields } from '@/sweep/model'

export type Nudge = {
  field: SweepField
  /** The change, as read: "55 → 110", "blowup 4× → 8×". */
  change: string
  values: SweepValues
}

const isBits = (key: string) => /grinding|pow_bits/.test(key)

/**
 * One step per kind: grinding gets one more bit (its effect is exactly one
 * bit where it applies); powers of two and the blowup double; log₂ values
 * go up by one (also a doubling); other counts double, or go up by one
 * when they are small. Doubling makes an effect visible above soundcalc's
 * rounding down to whole bits.
 */
function step(field: SweepField): { display: number; change: string } | null {
  const c = field.current
  switch (field.spec.kind) {
    case 'blowup':
      return { display: c * 2, change: `blowup ${c}× → ${c * 2}×` }
    case 'pow2':
      return { display: c * 2, change: `${c} → ${c * 2}` }
    case 'log2':
      return { display: c + 1, change: `${c} → ${c + 1}` }
    case 'int':
      if (isBits(field.key)) return { display: c + 1, change: `${c} → ${c + 1} bits` }
      return c < 4 ? { display: c + 1, change: `${c} → ${c + 1}` } : { display: c * 2, change: `${c} → ${c * 2}` }
    case 'float':
      return null
  }
}

export function nudgesFor(config: TomlTable, circuit: string, overrides: Overrides): Nudge[] {
  return sweepFields(config, circuit, overrides).flatMap((field) => {
    const next = step(field)
    if (!next) return []
    const values: SweepValues = {}
    assign(values, field, next.display)
    return [{ field, change: next.change, values }]
  })
}

/** Every nudge computed, in order. */
export async function computeNudges(
  toml: string,
  circuit: string,
  nudges: Nudge[],
  signal?: AbortSignal,
): Promise<SweepPointResult[]> {
  const results: SweepPointResult[] = []
  await sizeEngine.request(
    { type: 'sweep', toml, circuit, points: nudges.map((n) => n.values), worstCase: false },
    {
      signal,
      onProgress: (chunk) => chunk.results.forEach((result, i) => (results[chunk.start + i] = result)),
    },
  )
  return results
}

export type Effect = { nudge: Nudge; deltas: Record<string, number> } | { nudge: Nudge; rejected: string }

/** How each nudge changes one round's bits, per regime. */
export function effectsOn(
  round: string,
  base: Record<string, Record<string, number>>,
  nudges: Nudge[],
  results: SweepPointResult[],
): {
  moved: Extract<Effect, { deltas: unknown }>[]
  unchanged: Nudge[]
  rejected: Extract<Effect, { rejected: string }>[]
} {
  const moved: Extract<Effect, { deltas: unknown }>[] = []
  const unchanged: Nudge[] = []
  const rejected: Extract<Effect, { rejected: string }>[] = []
  nudges.forEach((nudge, i) => {
    const result = results[i]
    if (!result) return
    if ('error' in result) {
      rejected.push({ nudge, rejected: result.error })
      return
    }
    const deltas: Record<string, number> = {}
    for (const [regime, rounds] of Object.entries(base)) {
      const after = result.circuit.securityLevels[regime]?.[round]
      if (after !== undefined && rounds[round] !== undefined) deltas[regime] = after - rounds[round]
    }
    if (Object.values(deltas).some((d) => d !== 0)) moved.push({ nudge, deltas })
    else unchanged.push(nudge)
  })
  const size = (e: { deltas: Record<string, number> }) => Math.max(...Object.values(e.deltas).map(Math.abs))
  moved.sort((a, b) => size(b) - size(a))
  return { moved, unchanged, rejected }
}
