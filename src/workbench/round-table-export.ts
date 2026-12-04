// The per-round table as an export (decision 29a): every round's bits in
// each regime, in soundcalc's order, the total last. Numbers only: the
// screen's slack columns, markers and dot strip are display, not data.

import type { CircuitResult, ZkvmResult } from '@/engine/protocol'
import type { TableModel } from '@/export/table'

export function roundTableModel(circuit: CircuitResult, zkvm: ZkvmResult, commit: string | null): TableModel {
  const levels = circuit.securityLevels
  const regimes = Object.keys(levels)
  const rounds = [...new Set(regimes.flatMap((r) => Object.keys(levels[r])))].filter((r) => r !== 'total')
  const zkvmName = [zkvm.name, zkvm.version].filter(Boolean).join(' ')
  const size = circuit.expectedProofSizeKib === null ? 'TODO' : `${circuit.expectedProofSizeKib} KiB`
  return {
    title: `Bits of security per round: ${circuit.name} (${zkvmName})`,
    columns: [{ label: 'Round' }, ...regimes.map((regime) => ({ label: regime, numeric: true }))],
    rows: [...rounds, 'total'].map((round) => [round, ...regimes.map((regime) => levels[regime][round] ?? null)]),
    ruleBefore: [rounds.length],
    notes: [
      `Bits of security per round of ${circuit.name}, by proximity regime (UDR: unique decoding, JBR: Johnson bound). ` +
        `Expected proof size: ${size}. Computed with soundcalc${commit ? ` ${commit.slice(0, 7)}` : ''}.`,
    ],
    group: { label: 'circuit', value: circuit.name },
  }
}

/** The selected circuit, or every circuit in pipeline order. */
export function roundTables(zkvm: ZkvmResult, selected: string, scope: string, commit: string | null): TableModel[] {
  const circuits = scope === 'all' ? zkvm.circuits : zkvm.circuits.filter((c) => c.name === selected)
  return circuits.map((c) => roundTableModel(c, zkvm, commit))
}
