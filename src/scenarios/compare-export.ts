// The compare table as an export: three tables (result, changed
// parameters, circuits), each with one column per scenario and, after
// every non-reference scenario, its difference from the reference.

import type { TableModel } from '@/export/table'
import { editedParams, effectiveValue } from '@/state/overrides'
import { formatValue } from '@/workbench/params'
import { creditedSecurity } from '@/workbench/security'
import { type ColumnData, paramLabel, specOf } from './compare-model'

export function compareTables(data: ColumnData[], commit: string | null): TableModel[] {
  const reference = data[0]
  // Column labels must be unique (CSV merges tables by label).
  const seen = new Map<string, number>()
  const titles = data.map((d) => {
    const n = (seen.get(d.column.title) ?? 0) + 1
    seen.set(d.column.title, n)
    return n === 1 ? d.column.title : `${d.column.title} (${n})`
  })
  const columns = [
    { label: '' },
    ...titles.flatMap((title, i) => [
      { label: title, numeric: true },
      ...(i === 0 ? [] : [{ label: `${title} Δ`, numeric: true, signed: true }]),
    ]),
  ]
  /** One row: each scenario's value, then (for the others) the difference. */
  const numeric = (label: string, value: (d: ColumnData) => number | null | undefined) => [
    label,
    ...data.flatMap((d, i) => {
      const v = value(d) ?? null
      if (i === 0) return [v]
      const r = value(reference) ?? null
      return [v, v !== null && r !== null ? v - r : null]
    }),
  ]
  const text = (label: string, value: (d: ColumnData) => string | null | undefined) => [
    label,
    ...data.flatMap((d, i) => (i === 0 ? [value(d) ?? null] : [value(d) ?? null, null])),
  ]
  const final = (d: ColumnData) => d.result.data?.circuits.at(-1)
  const worstFinal = (d: ColumnData) => {
    const f = final(d)
    return f ? d.worstCase?.find((c) => c.name === f.name)?.worstProofSizeKib : undefined
  }
  const params = editedParams(...data.map((d) => d.column.scenario?.overrides ?? {}))
  const config = reference.config ?? data.find((d) => d.config)?.config
  const circuits = [...new Set(data.flatMap((d) => d.result.data?.circuits.map((c) => c.name) ?? []))]
  const circuitBits = (d: ColumnData, name: string) => {
    const zkvm = d.result.data
    const circuit = zkvm?.circuits.find((c) => c.name === name)
    return circuit && zkvm ? creditedSecurity(circuit, zkvm.verdict)?.bits : undefined
  }
  const note = `The first scenario is the reference; Δ columns are differences from it. Computed with soundcalc${commit ? ` ${commit.slice(0, 7)}` : ''}.`

  return [
    {
      title: 'Result',
      columns,
      rows: [
        numeric('Security (bits)', (d) => d.result.data?.verdict.securityBits),
        text('Regime', (d) => d.result.data?.verdict.regime ?? (d.result.error ? 'rejected by soundcalc' : null)),
        text('Weakest circuit', (d) => d.result.data?.verdict.weakestCircuit),
        numeric('Expected final size (KiB)', (d) => final(d)?.expectedProofSizeKib),
        numeric('Worst-case final size (KiB)', worstFinal),
      ],
      notes: [note],
      group: { label: 'section', value: 'Result' },
    },
    {
      title: 'Changed parameters',
      columns,
      rows: params.map((ref) =>
        text(paramLabel(config, ref), (d) => {
          const value =
            d.config && d.column.scenario ? effectiveValue(d.config, d.column.scenario.overrides, ref) : undefined
          return value === undefined ? null : formatValue(value, specOf(d.config, ref))
        }),
      ),
      group: { label: 'section', value: 'Changed parameters' },
    },
    {
      title: 'Circuits (credited bits)',
      columns,
      rows: circuits.map((name) => numeric(name, (d) => circuitBits(d, name))),
      group: { label: 'section', value: 'Circuits' },
    },
  ]
}
