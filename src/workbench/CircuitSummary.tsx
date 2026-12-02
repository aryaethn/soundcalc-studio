// Placeholder results pane: the selected circuit's totals and size.
// The live per-round table replaces it in Phase D.

import { useZkvmResult } from '@/engine/queries'
import { useStudio } from '@/state/studio'

export function CircuitSummary() {
  const presetId = useStudio((s) => s.presetId)
  const selectedCircuit = useStudio((s) => s.selectedCircuit)
  // Same query key as CircuitList, so this reads the same cached result:
  // no second request, and no props passed between the panes.
  const result = useZkvmResult(presetId)

  const circuit = result.data?.circuits.find((c) => c.name === selectedCircuit)
  if (!circuit) return <p className="text-sm text-muted-foreground">Select a circuit.</p>

  return (
    <>
      <h2 className="font-medium">{circuit.name}</h2>
      <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-6 gap-y-1 text-sm">
        {Object.entries(circuit.securityLevels).map(([regime, rounds]) => (
          <div key={regime} className="contents">
            <dt className="text-muted-foreground">{regime} total</dt>
            <dd className="text-right font-mono tabular-nums">{rounds.total} bits</dd>
          </div>
        ))}
        <dt className="text-muted-foreground">Expected size</dt>
        <dd className="text-right font-mono tabular-nums">
          {circuit.expectedProofSizeKib === null ? 'TODO' : `${circuit.expectedProofSizeKib} KiB`}
        </dd>
      </dl>
      <p className="mt-6 text-sm text-muted-foreground">The per-round table arrives in Phase D.</p>
    </>
  )
}
