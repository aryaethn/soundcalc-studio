// Placeholder circuit list: proves the wiring (store → query → engine).
// Its real design (weakest circuit first, limiting round, sizes) is a
// Phase D decision.

import { useZkvmResult } from '@/engine/queries'
import { useStudio } from '@/state/studio'
import { regimesOf } from './regimes'

export function CircuitList() {
  const presetId = useStudio((s) => s.presetId)
  const selectedCircuit = useStudio((s) => s.selectedCircuit)
  const selectCircuit = useStudio((s) => s.selectCircuit)
  const result = useZkvmResult(presetId)

  if (result.isPending) return <p className="text-sm text-muted-foreground">Computing…</p>
  if (result.isError) return <p className="text-sm text-destructive">{lastLine(result.error.message)}</p>

  const regimes = regimesOf(result.data)

  return (
    <>
      <h2 className="mb-2 text-sm font-medium">
        {result.data.circuits.length} circuits{' '}
        <span className="font-normal text-muted-foreground">(total bits: {regimes.join(' / ')})</span>
      </h2>
      <ul className="text-sm">
        {result.data.circuits.map((c) => (
          <li key={c.name}>
            <button
              type="button"
              aria-current={c.name === selectedCircuit ? 'true' : undefined}
              onClick={() => selectCircuit(c.name)}
              className="flex w-full justify-between gap-2 rounded px-2 py-1 text-left hover:bg-muted aria-[current=true]:bg-accent aria-[current=true]:font-medium"
            >
              {/* Flex items won't shrink below their content's width unless
                  told to: min-w-0 lets the name shrink so truncate can add
                  "…", while shrink-0 + nowrap keep the numbers intact. */}
              <span className="min-w-0 truncate">{c.name}</span>
              <span className="shrink-0 font-mono whitespace-nowrap tabular-nums text-muted-foreground">
                {regimes.map((r) => c.securityLevels[r]?.total ?? '–').join(' / ')}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </>
  )
}

/** Python tracebacks end with the actual error, e.g. "KeyError: 'num_constraints'". */
function lastLine(message: string) {
  return message.trim().split('\n').at(-1)
}
