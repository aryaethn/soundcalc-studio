// "Why this number" (decision 30d): the selected round of the per-round
// table, explained. What the round is and how soundcalc computes it (with
// its sources), then what moves it: each parameter changed one step,
// recomputed by soundcalc in the background worker. Loaded when a round is
// first selected.

import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { X } from 'lucide-react'
import type { TomlTable } from 'smol-toml'
import { Button } from '@/components/ui/button'
import type { CircuitResult } from '@/engine/protocol'
import { usePresetToml } from '@/engine/queries'
import { buildScenarioToml, parseToml } from '@/state/scenario'
import { useScenario } from '@/state/scenario-context'
import { computeNudges, effectsOn, nudgesFor } from './nudges'
import { explainRound } from './rounds'
import { SourceLinks } from './SourceLinks'

export function WhyPanel({ circuit, round, onClose }: { circuit: CircuitResult; round: string; onClose: () => void }) {
  const { presetId, overrides } = useScenario()
  const base = usePresetToml(presetId)
  const config = useMemo(() => (base.data ? parseToml(base.data) : undefined), [base.data])
  const section = ((config?.circuits ?? []) as TomlTable[]).find((c) => c.name === circuit.name)
  const family = String(section?.protocol_family ?? '')
  const lookups = ((section?.lookups ?? []) as TomlTable[]).map((l) => String(l.name))
  const explanation = section ? explainRound(family, round, lookups) : null

  // One computation per circuit and scenario, whichever round is shown:
  // the same nudges answer every round of the circuit.
  const nudges = useMemo(
    () => (config ? nudgesFor(config, circuit.name, overrides) : []),
    [config, circuit.name, overrides],
  )
  const results = useQuery({
    queryKey: ['nudges', presetId, overrides, circuit.name],
    queryFn: ({ signal }) => computeNudges(buildScenarioToml(base.data!, overrides), circuit.name, nudges, signal),
    enabled: base.data !== undefined && nudges.length > 0,
  })
  const effects = results.data ? effectsOn(round, circuit.securityLevels, nudges, results.data) : null
  const regimes = Object.keys(circuit.securityLevels)

  return (
    <section
      id="why-panel"
      aria-labelledby="why-title"
      data-tour="why-panel"
      className="mt-3 flex flex-col gap-3 rounded-r-lg border-l-2 border-primary bg-muted/50 py-3 pr-3 pl-4 text-sm"
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <h3 id="why-title" className="font-medium">
            Why this number: {explanation?.title ?? round}
          </h3>
          <p className="text-xs text-muted-foreground tabular-nums">
            {regimes.map((r) => `${r} ${circuit.securityLevels[r][round] ?? '–'} bits`).join(' · ')}
          </p>
        </div>
        <Button size="icon-xs" variant="ghost" aria-label="Close the explanation" onClick={onClose}>
          <X aria-hidden />
        </Button>
      </div>

      {explanation ? (
        <>
          <p>{explanation.what}</p>
          <p className="text-muted-foreground">{explanation.how}</p>
          <SourceLinks sources={explanation.sources} papers={explanation.papers} />
        </>
      ) : (
        <p className="text-muted-foreground">No explanation for this round yet.</p>
      )}

      {round !== 'total' && (
        <div className="flex flex-col gap-1.5">
          <h4 className="font-medium">What moves it</h4>
          <p className="text-xs text-muted-foreground">
            Each parameter changed one step on its own, and the circuit recomputed by soundcalc. Bits are rounded down,
            so a small effect can show as no change.
          </p>
          {results.isPending && nudges.length > 0 && (
            <p role="status" className="text-xs text-muted-foreground">
              Trying {nudges.length} changes in the background…
            </p>
          )}
          {results.isError && <p className="text-xs text-destructive">{results.error.message}</p>}
          {effects && (
            <>
              {effects.moved.length === 0 ? (
                <p className="text-xs">None of these one-step changes moves this round.</p>
              ) : (
                <table className="text-xs">
                  <caption className="sr-only">Parameters that change this round’s bits</caption>
                  <thead className="text-muted-foreground">
                    <tr>
                      <th scope="col" className="py-1 pr-3 text-left font-medium">
                        Parameter
                      </th>
                      <th scope="col" className="py-1 pr-3 text-left font-medium">
                        Change
                      </th>
                      {regimes.map((r) => (
                        <th key={r} scope="col" className="py-1 pr-1 text-right font-medium">
                          {r}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {effects.moved.map(({ nudge, deltas }) => (
                      <tr key={nudge.field.key} className="border-t border-border/50">
                        <th scope="row" className="py-1 pr-3 text-left font-normal">
                          {nudge.field.label}
                        </th>
                        <td className="py-1 pr-3 font-mono whitespace-nowrap">{nudge.change}</td>
                        {regimes.map((r) => (
                          <td key={r} className="py-1 pr-1 text-right font-mono tabular-nums">
                            {signed(deltas[r])}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
              {effects.unchanged.length > 0 && (
                <details className="text-xs">
                  <summary className="cursor-pointer text-muted-foreground">
                    No change from {effects.unchanged.length} other parameter{effects.unchanged.length === 1 ? '' : 's'}
                  </summary>
                  <p className="mt-1">{effects.unchanged.map((n) => `${n.field.label} (${n.change})`).join(', ')}</p>
                </details>
              )}
              {effects.rejected.length > 0 && (
                <details className="text-xs">
                  <summary className="cursor-pointer text-muted-foreground">
                    {effects.rejected.length} change{effects.rejected.length === 1 ? '' : 's'} soundcalc rejects on its
                    own
                  </summary>
                  <ul className="mt-1 list-disc pl-4">
                    {effects.rejected.map(({ nudge, rejected }) => (
                      <li key={nudge.field.key}>
                        {nudge.field.label} ({nudge.change}): <span className="font-mono">{rejected}</span>
                      </li>
                    ))}
                  </ul>
                </details>
              )}
            </>
          )}
        </div>
      )}
    </section>
  )
}

const signed = (n: number | undefined) => (n === undefined ? '–' : n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0')
