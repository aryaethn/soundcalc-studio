// Temporary engine demo. Replaced by the real layout in Phase C.

import { useEffect, useState, useSyncExternalStore } from 'react'
import { engine } from '@/engine/client'
import type { PresetInfo, ZkvmResult } from '@/engine/protocol'

function App() {
  const status = useSyncExternalStore(engine.subscribe, engine.getStatus)
  const [presets, setPresets] = useState<PresetInfo[]>([])
  const [presetId, setPresetId] = useState('zisk')
  const [result, setResult] = useState<{ zkvm: ZkvmResult; ms: number } | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    engine.request({ type: 'listPresets' }).then(setPresets, (e: Error) => setError(e.message))
  }, [])

  useEffect(() => {
    let cancelled = false
    const started = performance.now()
    engine.request({ type: 'compute', presetId }).then(
      (zkvm) => {
        if (!cancelled) setResult({ zkvm, ms: performance.now() - started })
      },
      (e: Error) => {
        if (!cancelled) setError(e.message)
      },
    )
    return () => {
      cancelled = true
    }
  }, [presetId])

  const regimes = result ? [...new Set(result.zkvm.circuits.flatMap((c) => Object.keys(c.securityLevels)))] : []

  return (
    <main className="mx-auto max-w-4xl p-8">
      <h1 className="text-2xl font-semibold">soundcalc Studio</h1>
      <p className="mt-2 text-sm text-muted-foreground" role="status">
        Engine: {status.stage}
        {status.stage === 'ready' && ` in ${status.bootMs} ms`}
        {status.stage === 'failed' && `: ${status.error}`}
      </p>

      <label className="mt-6 flex items-center gap-2 text-sm">
        zkVM
        <select
          className="rounded border border-border bg-background px-2 py-1"
          value={presetId}
          onChange={(e) => setPresetId(e.target.value)}
        >
          {presets.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name} {p.version}
            </option>
          ))}
        </select>
      </label>

      {error && <p className="mt-4 text-destructive">{error}</p>}

      {result && (
        <section className="mt-6">
          <h2 className="font-medium">
            {result.zkvm.name} {result.zkvm.version}{' '}
            <span className="text-sm font-normal text-muted-foreground">
              computed in {result.ms.toFixed(1)} ms (round trip)
            </span>
          </h2>
          <table className="mt-2 w-full text-sm tabular-nums">
            <thead>
              <tr className="border-b border-border text-left">
                <th className="py-1 font-medium">Circuit</th>
                {regimes.map((r) => (
                  <th key={r} className="py-1 text-right font-medium">
                    {r} bits
                  </th>
                ))}
                <th className="py-1 text-right font-medium">Expected size</th>
              </tr>
            </thead>
            <tbody>
              {result.zkvm.circuits.map((c) => (
                <tr key={c.name} className="border-b border-border/50">
                  <td className="py-1">{c.name}</td>
                  {regimes.map((r) => (
                    <td key={r} className="py-1 text-right font-mono">
                      {c.securityLevels[r]?.total ?? '–'}
                    </td>
                  ))}
                  <td className="py-1 text-right font-mono">
                    {c.expectedProofSizeKib === null ? 'TODO' : `${c.expectedProofSizeKib} KiB`}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      {status.stage === 'ready' && (
        <footer className="mt-8 text-xs text-muted-foreground">
          soundcalc {status.source.repo}@{status.source.commit.slice(0, 7)} ({status.source.date})
        </footer>
      )}
    </main>
  )
}

export default App
