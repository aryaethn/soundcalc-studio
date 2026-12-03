// "What changed the result": for each parameter where a column differs from
// the reference, apply just that one change to the reference and compute.
// The method is honest about its limit: security is a minimum over rounds
// and circuits, so effects don't simply add up. When the separate effects
// don't sum to the total, it says the edits interact.

import { useQueries, useQuery } from '@tanstack/react-query'
import type { ZkvmResult } from '@/engine/protocol'
import { presetTomlQuery, zkvmQuery } from '@/engine/queries'
import { differingParams, effectiveValue, withParam } from '@/state/overrides'
import { formatValue } from '@/workbench/params'
import { type ColumnData, formatNumber, paramLabel } from './compare-model'
import { Delta } from './Delta'

const bitsOf = (r: ZkvmResult | undefined) => r?.verdict.securityBits
const kibOf = (r: ZkvmResult | undefined) => r?.circuits.at(-1)?.expectedProofSizeKib ?? undefined

export function WhatChanged({ reference, other }: { reference: ColumnData; other: ColumnData }) {
  const a = reference.column.scenario
  const b = other.column.scenario
  const config = reference.config
  const samePreset = a !== null && b !== null && a.presetId === b.presetId
  const diffs = samePreset && config ? differingParams(config, a.overrides, b.overrides) : []

  // One variant per differing parameter: the reference plus that change only.
  const variants = diffs.flatMap((ref) => {
    const value = config && b ? effectiveValue(config, b.overrides, ref) : undefined
    return value === undefined || !a ? [] : [{ ref, value, overrides: withParam(a.overrides, ref, value) }]
  })
  const presetId = a?.presetId ?? ''
  const toml = useQuery({ ...presetTomlQuery(presetId), enabled: samePreset })
  const solo = useQueries({
    queries: variants.map((v) => ({
      ...zkvmQuery(presetId, v.overrides, toml.data),
      enabled: samePreset && toml.data !== undefined,
    })),
  })

  const refResult = reference.result.data
  const total = other.result.data

  let body
  if (!a || !b) body = <Note>One of these scenarios no longer exists.</Note>
  else if (!samePreset) body = <Note>Different zkVMs: there are no shared parameters to break down.</Note>
  else if (diffs.length === 0) body = <Note>Same parameters as the reference.</Note>
  else if (!refResult) body = <Note>Waiting for the reference’s result…</Note>
  else {
    const rows = variants
      .map((v, i) => ({ ...v, query: solo[i] }))
      // Biggest effect on security first.
      .sort(
        (x, y) =>
          Math.abs(delta(bitsOf(y.query.data), bitsOf(refResult))) -
          Math.abs(delta(bitsOf(x.query.data), bitsOf(refResult))),
      )
    const allDone = rows.every((r) => r.query.data)
    const sum = (pick: (r: ZkvmResult | undefined) => number | undefined) =>
      rows.reduce((s, r) => s + delta(pick(r.query.data), pick(refResult)), 0)
    const interacts =
      allDone &&
      total !== undefined &&
      (Math.abs(sum(bitsOf) - delta(bitsOf(total), bitsOf(refResult))) > 1e-9 ||
        Math.abs(sum(kibOf) - delta(kibOf(total), kibOf(refResult))) > 1e-9)

    body = (
      <>
        <ul className="divide-y divide-border text-sm">
          {rows.map((r) => (
            <li
              key={`${r.ref.circuit}.${r.ref.key}`}
              className="flex flex-wrap items-baseline justify-between gap-x-4 py-1.5"
            >
              <span>
                {paramLabel(config, r.ref)}:{' '}
                <span className="font-mono text-xs">
                  {formatValue(effectiveValue(config!, a.overrides, r.ref))} → {formatValue(r.value)}
                </span>
              </span>
              <span className="text-xs">
                {r.query.error ? (
                  <span className="text-destructive">rejected by soundcalc on its own</span>
                ) : r.query.data ? (
                  <Effect result={r.query.data} reference={refResult} />
                ) : (
                  <span className="text-muted-foreground">…</span>
                )}
              </span>
            </li>
          ))}
        </ul>
        <p className="flex flex-wrap items-baseline justify-between gap-x-4 border-t border-border pt-1.5 text-sm font-medium">
          <span>All {rows.length} together</span>
          <span className="text-xs">
            {total ? (
              <Effect result={total} reference={refResult} />
            ) : other.result.error ? (
              <span className="text-destructive">rejected by soundcalc</span>
            ) : (
              '…'
            )}
          </span>
        </p>
        {interacts && (
          <p className="mt-1 text-xs text-muted-foreground">
            The separate effects add up to {signed(sum(bitsOf))} bits and {signed(sum(kibOf))} KiB, not the total: these
            edits interact.
          </p>
        )}
      </>
    )
  }

  return (
    <div
      role="group"
      aria-label={`What changed: ${other.column.title}`}
      className="rounded-lg border border-border p-3"
    >
      <h3 className="mb-1 text-sm font-medium">
        {other.column.title} <span className="font-normal text-muted-foreground">vs {reference.column.title}</span>
      </h3>
      {body}
    </div>
  )
}

function Effect({ result, reference }: { result: ZkvmResult; reference: ZkvmResult }) {
  return (
    <span className="inline-flex gap-2">
      <Delta value={bitsOf(result)} reference={bitsOf(reference)} unit=" bits" better="higher" />{' '}
      <Delta value={kibOf(result)} reference={kibOf(reference)} unit=" KiB" better="lower" />
    </span>
  )
}

function Note({ children }: { children: string }) {
  return <p className="text-xs text-muted-foreground">{children}</p>
}

/** Difference, treating a missing side as no difference. */
function delta(value: number | undefined, reference: number | undefined) {
  return value === undefined || reference === undefined ? 0 : value - reference
}

const signed = (n: number) => (n > 0 ? '+' : n < 0 ? '−' : '±') + formatNumber(Math.abs(n))
