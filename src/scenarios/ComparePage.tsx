// Two to four scenarios side by side. The first column is the reference:
// every other column shows its numbers as deltas against it, and a "what
// changed the result" breakdown of its parameter edits.
//
// A column can be a saved scenario, the workbench draft, or an unedited
// preset, so comparing an edit against its baseline needs no saving.

import { type ReactNode, useState } from 'react'
import { useQueries } from '@tanstack/react-query'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { X } from 'lucide-react'
import type { TomlTable } from 'smol-toml'
import { Button } from '@/components/ui/button'
import { presetTomlQuery, useEngineStatus, worstCaseQuery, zkvmQuery } from '@/engine/queries'
import { ExportTableButton } from '@/export/ExportTableButton'
import { slug } from '@/lib/slug'
import { baseName, useBases } from '@/imports/bases'
import { editedParams, effectiveValue, type ParamRef } from '@/state/overrides'
import { parseToml } from '@/state/scenario'
import { useStudio } from '@/state/studio'
import { formatValue, sameValue } from '@/workbench/params'
import { creditedSecurity } from '@/workbench/security'
import { type ColumnRef, columnKey, formatColumns, MAX_COLUMNS, parseColumns } from './columns'
import { useScenarios } from './store'
import { type Column, type ColumnData, formatNumber, paramLabel, specOf } from './compare-model'
import { Delta } from './Delta'
import { compareTables } from './compare-export'
import { WhatChanged } from './WhatChanged'

export function ComparePage() {
  const { c } = useSearch({ from: '/compare' })
  const navigate = useNavigate({ from: '/compare' })
  const refs = parseColumns(c)
  const columns = useResolvedColumns(refs)
  const data = useColumnData(columns)

  // Changing the columns changes the URL, so Back undoes it.
  const setRefs = (next: ColumnRef[]) => navigate({ search: next.length ? { c: formatColumns(next) } : {} })
  const reference = data[0]
  const status = useEngineStatus()
  const commit = status.stage === 'ready' ? status.source.commit : null

  return (
    <div className="h-full overflow-auto">
      <div className="flex flex-col gap-6 px-6 py-8">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div className="flex flex-col gap-1">
            <h1 className="text-2xl font-semibold tracking-tight">Compare</h1>
            <p className="text-sm text-muted-foreground">
              Up to {MAX_COLUMNS} scenarios. The first column is the reference; the others show differences from it.
            </p>
          </div>
          <div className="flex items-center gap-2">
            {data.length > 0 && (
              <ExportTableButton
                label="Export the comparison"
                fileName={slug(`compare ${data.map((d) => d.column.title).join(' vs ')}`)}
                tables={() => compareTables(data, commit)}
              />
            )}
            <AddColumn refs={refs} onAdd={(ref) => setRefs([...refs, ref])} />
          </div>
        </header>

        {data.length === 0 ? (
          <p className="rounded-lg border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
            Add a column to start: a saved scenario, your workbench draft, or an unedited zkVM.
          </p>
        ) : (
          <>
            <CompareTable
              data={data}
              onRemove={(key) => setRefs(refs.filter((r) => columnKey(r) !== key))}
              onMakeReference={(key) => {
                const ref = refs.find((r) => columnKey(r) === key)!
                setRefs([ref, ...refs.filter((r) => columnKey(r) !== key)])
              }}
            />
            {data.length > 1 && reference && (
              <section aria-labelledby="what-changed-title" className="flex flex-col gap-3">
                <h2 id="what-changed-title" className="text-sm font-medium">
                  What changed the result
                </h2>
                <p className="max-w-3xl text-xs text-muted-foreground">
                  Each parameter that differs from the reference is applied to the reference on its own, to see what it
                  does by itself. Security is a minimum over rounds and circuits, so an edit can matter only in
                  combination with another: then the separate effects don’t add up to the total.
                </p>
                <div className="grid gap-3 lg:grid-cols-2">
                  {data.slice(1).map((other) => (
                    <WhatChanged key={other.column.key} reference={reference} other={other} />
                  ))}
                </div>
              </section>
            )}
          </>
        )}
      </div>
    </div>
  )
}

/** Turns the URL's column list into zkVMs and edits, with names to show. */
function useResolvedColumns(refs: ColumnRef[]): Column[] {
  const scenarios = useScenarios((s) => s.scenarios)
  const bases = useBases()
  const workingPresetId = useStudio((s) => s.presetId)
  const workingOverrides = useStudio((s) => s.overrides)
  const openScenarioId = useStudio((s) => s.openScenarioId)
  const presetName = (id: string) =>
    baseName(
      bases?.find((b) => b.id === id),
      id,
    )

  return refs.map((ref): Column => {
    const key = columnKey(ref)
    switch (ref.kind) {
      case 'preset':
        return {
          key,
          ref,
          title: presetName(ref.presetId),
          subtitle: ref.presetId.startsWith('import:') ? 'unedited import' : 'unedited preset',
          scenario: { presetId: ref.presetId, overrides: {} },
        }
      case 'working': {
        const open = scenarios.find((sc) => sc.id === openScenarioId)
        return {
          key,
          ref,
          title: 'Workbench',
          subtitle: `${presetName(workingPresetId)} · ${open ? `draft of “${open.name}”` : 'unsaved draft'}`,
          scenario: { presetId: workingPresetId, overrides: workingOverrides },
        }
      }
      case 'saved': {
        const saved = scenarios.find((sc) => sc.id === ref.id)
        return saved
          ? {
              key,
              ref,
              title: saved.name,
              subtitle: `${presetName(saved.presetId)} · saved`,
              scenario: { presetId: saved.presetId, overrides: saved.overrides },
            }
          : { key, ref, title: 'Deleted scenario', subtitle: 'no longer saved in this browser', scenario: null }
      }
    }
  })
}

/** Every column's preset config, result and worst-case sizes, loaded together. */
function useColumnData(columns: Column[]): ColumnData[] {
  const presetIds = [...new Set(columns.flatMap((c) => (c.scenario ? [c.scenario.presetId] : [])))]
  // useQueries: a variable number of queries in one hook call (hooks can't
  // be called in a loop, since their number must not change between renders).
  const tomls = useQueries({ queries: presetIds.map((id) => presetTomlQuery(id)) })
  const tomlById = new Map(presetIds.map((id, i) => [id, tomls[i].data]))

  // A column pointing at nothing (a deleted scenario) runs no queries.
  const scenarioOf = (c: Column) => c.scenario ?? { presetId: '', overrides: {} }
  const ready = (c: Column) => c.scenario !== null && tomlById.get(c.scenario.presetId) !== undefined
  const results = useQueries({
    queries: columns.map((c) => {
      const { presetId, overrides } = scenarioOf(c)
      return { ...zkvmQuery(presetId, overrides, tomlById.get(presetId)), enabled: ready(c) }
    }),
  })
  const worst = useQueries({
    queries: columns.map((c) => {
      const { presetId, overrides } = scenarioOf(c)
      return { ...worstCaseQuery(presetId, overrides, tomlById.get(presetId)), enabled: ready(c) }
    }),
  })

  return columns.map((column, i) => ({
    column,
    config: column.scenario ? parsedConfig(tomlById.get(column.scenario.presetId)) : undefined,
    result: { data: results[i].data, error: results[i].error ?? undefined },
    worstCase: worst[i].data,
  }))
}

function AddColumn({ refs, onAdd }: { refs: ColumnRef[]; onAdd: (ref: ColumnRef) => void }) {
  const scenarios = useScenarios((s) => s.scenarios)
  const bases = useBases() ?? []
  const taken = new Set(refs.map(columnKey))
  const full = refs.length >= MAX_COLUMNS

  return (
    // A native <select> as a menu: keyboard and screen-reader support come
    // with it. Picking an option adds that column and resets the select.
    <label className="flex items-center gap-2 text-sm">
      <span className="text-muted-foreground">Add a column</span>
      <select
        value=""
        disabled={full}
        onChange={(e) => {
          const ref = parseColumns(e.target.value)[0]
          if (ref) onAdd(ref)
        }}
        className="rounded-md border border-input bg-card transition-colors duration-150 hover:border-foreground/30 px-2 py-1 text-sm"
      >
        <option value="" disabled>
          {full ? `${MAX_COLUMNS} columns at most` : 'Choose…'}
        </option>
        {!taken.has('working') && <option value="working">Workbench draft</option>}
        {scenarios.some((sc) => !taken.has(`s.${sc.id}`)) && (
          <optgroup label="Saved scenarios">
            {scenarios
              .filter((sc) => !taken.has(`s.${sc.id}`))
              .map((sc) => (
                <option key={sc.id} value={`s.${sc.id}`}>
                  {sc.name}
                </option>
              ))}
          </optgroup>
        )}
        <optgroup label="Unedited zkVMs">
          {bases
            .filter((b) => !b.problem && !b.imported && !taken.has(`p.${b.id}`))
            .map((b) => (
              <option key={b.id} value={`p.${b.id}`}>
                {b.name}
              </option>
            ))}
        </optgroup>
        {bases.some((b) => b.imported && !taken.has(`p.${b.id}`)) && (
          <optgroup label="Unedited imports">
            {bases
              .filter((b) => b.imported && !taken.has(`p.${b.id}`))
              .map((b) => (
                <option key={b.id} value={`p.${b.id}`}>
                  {b.name} · {b.source}
                </option>
              ))}
          </optgroup>
        )}
      </select>
    </label>
  )
}

function CompareTable({
  data,
  onRemove,
  onMakeReference,
}: {
  data: ColumnData[]
  onRemove: (key: string) => void
  onMakeReference: (key: string) => void
}) {
  const [allCircuits, setAllCircuits] = useState(false)
  const reference = data[0]
  const span = data.length + 1

  // ---- Rows ----
  const finalOf = (d: ColumnData) => d.result.data?.circuits.at(-1)
  const worstFinalOf = (d: ColumnData) => {
    const final = finalOf(d)
    return final ? d.worstCase?.find((c) => c.name === final.name)?.worstProofSizeKib : undefined
  }

  // Changed parameters: every (circuit, parameter) edited in any column,
  // shown with each column's effective value (edit or preset value).
  const params = editedParams(...data.map((d) => d.column.scenario?.overrides ?? {}))
  const paramValue = (d: ColumnData, ref: ParamRef) =>
    d.config && d.column.scenario ? effectiveValue(d.config, d.column.scenario.overrides, ref) : undefined

  // Circuits: the reference's order first, then any others.
  const circuitNames = [...new Set(data.flatMap((d) => d.result.data?.circuits.map((c) => c.name) ?? []))]
  const circuitBits = (d: ColumnData, name: string) => {
    const zkvm = d.result.data
    const circuit = zkvm?.circuits.find((c) => c.name === name)
    return circuit && zkvm ? creditedSecurity(circuit, zkvm.verdict)?.bits : undefined
  }
  const differs = (name: string) => data.some((d) => circuitBits(d, name) !== circuitBits(reference, name))
  const shownCircuits = allCircuits ? circuitNames : circuitNames.filter(differs)

  return (
    <div className="overflow-x-auto border-y border-border">
      <table className="w-full table-fixed text-sm">
        <caption className="sr-only">Comparison of {data.length} scenarios. The first column is the reference.</caption>
        <colgroup>
          <col className="w-56" />
          {data.map((d) => (
            <col key={d.column.key} />
          ))}
        </colgroup>
        <thead className="border-b border-border align-top">
          <tr>
            <td />
            {data.map((d, i) => (
              <th key={d.column.key} scope="col" className="px-3 py-2 text-left font-normal">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate font-medium">{d.column.title}</p>
                    <p className="truncate text-xs text-muted-foreground">{d.column.subtitle}</p>
                  </div>
                  <Button
                    size="icon-xs"
                    variant="ghost"
                    aria-label={`Remove ${d.column.title}`}
                    onClick={() => onRemove(d.column.key)}
                  >
                    <X aria-hidden />
                  </Button>
                </div>
                {i === 0 ? (
                  <p className="mt-1 text-xs font-medium text-muted-foreground">Reference</p>
                ) : (
                  <button
                    type="button"
                    className="mt-1 text-xs text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
                    onClick={() => onMakeReference(d.column.key)}
                    aria-label={`Make ${d.column.title} the reference`}
                  >
                    Make reference
                  </button>
                )}
              </th>
            ))}
          </tr>
        </thead>

        <Section title="Result" span={span}>
          <Row label="Security">
            {data.map((d) => (
              <td key={d.column.key} className="px-3 py-2 tabular-nums">
                {d.result.error ? (
                  <span className="text-destructive">rejected: {lastLine(d.result.error.message)}</span>
                ) : d.result.data ? (
                  <>
                    <span className="font-medium">{d.result.data.verdict.securityBits} bits</span>{' '}
                    <span className="text-xs text-muted-foreground">{d.result.data.verdict.regime}</span>{' '}
                    {d !== reference && (
                      <Delta
                        value={d.result.data.verdict.securityBits}
                        reference={reference.result.data?.verdict.securityBits}
                        unit=" bits"
                        better="higher"
                      />
                    )}
                  </>
                ) : (
                  <Pending missing={!d.column.scenario} />
                )}
              </td>
            ))}
          </Row>
          <Row label="Weakest circuit">
            {data.map((d) => (
              <td key={d.column.key} className="truncate px-3 py-2">
                {d.result.data?.verdict.weakestCircuit ?? '—'}
              </td>
            ))}
          </Row>
          <Row label="Expected final size">
            {data.map((d) => (
              <SizeCell
                key={d.column.key}
                value={finalOf(d)?.expectedProofSizeKib}
                reference={finalOf(reference)?.expectedProofSizeKib}
                isReference={d === reference}
              />
            ))}
          </Row>
          <Row label="Worst-case final size">
            {data.map((d) => (
              <SizeCell
                key={d.column.key}
                value={worstFinalOf(d)}
                reference={worstFinalOf(reference)}
                isReference={d === reference}
              />
            ))}
          </Row>
        </Section>

        <Section title="Changed parameters" span={span}>
          {params.length === 0 ? (
            <tr>
              <td colSpan={span} className="px-3 py-2 text-xs text-muted-foreground">
                No edits in any column: every column uses its preset’s parameters.
              </td>
            </tr>
          ) : (
            params.map((ref) => (
              <Row
                key={`${ref.circuit}.${ref.key}`}
                label={paramLabel(reference.config ?? data.find((d) => d.config)?.config, ref)}
              >
                {data.map((d) => {
                  const value = paramValue(d, ref)
                  const changed = d !== reference && !sameValue(value, paramValue(reference, ref))
                  return (
                    <td
                      key={d.column.key}
                      className={`px-3 py-2 font-mono text-xs ${changed ? 'bg-status-near/10 font-semibold' : ''}`}
                    >
                      {value === undefined ? '—' : formatValue(value, specOf(d.config, ref))}
                      {changed && <span className="sr-only"> (differs from the reference)</span>}
                    </td>
                  )
                })}
              </Row>
            ))
          )}
        </Section>

        <Section
          title="Circuits"
          span={span}
          action={
            <button
              type="button"
              className="text-xs font-normal text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
              onClick={() => setAllCircuits((v) => !v)}
            >
              {allCircuits
                ? `Show only circuits that differ (${circuitNames.filter(differs).length})`
                : `Show all ${circuitNames.length} circuits`}
            </button>
          }
        >
          {shownCircuits.length === 0 && (
            <tr>
              <td colSpan={span} className="px-3 py-2 text-xs text-muted-foreground">
                Every circuit has the same security in every column.
              </td>
            </tr>
          )}
          {shownCircuits.map((name) => (
            <Row key={name} label={name}>
              {data.map((d) => {
                const bits = circuitBits(d, name)
                return (
                  <td key={d.column.key} className="px-3 py-2 tabular-nums">
                    {bits === undefined ? (
                      '—'
                    ) : (
                      <>
                        {formatNumber(bits)} bits{' '}
                        {d !== reference && (
                          <Delta value={bits} reference={circuitBits(reference, name)} unit=" bits" better="higher" />
                        )}
                      </>
                    )}
                  </td>
                )
              })}
            </Row>
          ))}
        </Section>
      </table>
    </div>
  )
}

function Section({
  title,
  span,
  action,
  children,
}: {
  title: string
  span: number
  action?: ReactNode
  children: ReactNode
}) {
  return (
    <tbody className="divide-y divide-border border-t border-border">
      <tr className="bg-muted/30">
        <th colSpan={span} scope="colgroup" className="px-3 py-1.5 text-left text-xs font-medium">
          <div className="flex items-center justify-between gap-4">
            {title}
            {action}
          </div>
        </th>
      </tr>
      {children}
    </tbody>
  )
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <tr>
      <th scope="row" className="truncate px-3 py-2 text-left text-xs font-normal text-muted-foreground">
        {label}
      </th>
      {children}
    </tr>
  )
}

function SizeCell({
  value,
  reference,
  isReference,
}: {
  value: number | null | undefined
  reference: number | null | undefined
  isReference: boolean
}) {
  return (
    <td className="px-3 py-2 tabular-nums">
      {value === undefined ? (
        <span className="text-muted-foreground">…</span>
      ) : value === null ? (
        'TODO'
      ) : (
        <>
          {value} KiB{' '}
          {!isReference && <Delta value={value} reference={reference ?? undefined} unit=" KiB" better="lower" />}
        </>
      )}
    </td>
  )
}

function Pending({ missing }: { missing: boolean }) {
  return <span className="text-muted-foreground">{missing ? '—' : 'Computing…'}</span>
}

// Parsed presets, by TOML text. A preset's text never changes, so each is
// parsed once, not on every render. (At most one entry per preset.)
const parsed = new Map<string, TomlTable>()
function parsedConfig(text: string | undefined): TomlTable | undefined {
  if (text === undefined) return undefined
  let config = parsed.get(text)
  if (!config) parsed.set(text, (config = parseToml(text)))
  return config
}

function lastLine(message: string) {
  return message.trim().split('\n').at(-1) ?? message
}
