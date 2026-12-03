// /share#…: a scenario from a link, read-only, with "Open a copy" to edit
// it in the workbench. The recipient's own working scenario is untouched
// unless they choose to open the copy.

import { useMemo } from 'react'
import { Link, useLocation, useNavigate } from '@tanstack/react-router'
import { TriangleAlert } from 'lucide-react'
import type { TomlTable } from 'smol-toml'
import { Button } from '@/components/ui/button'
import { useEngineStatus, usePresets, usePresetToml } from '@/engine/queries'
import { type Overrides, parseToml } from '@/state/scenario'
import { FixedScenarioProvider } from '@/state/ScenarioProviders'
import { useReplaceWorking } from '@/state/useReplaceWorking'
import { ScenarioPanes } from '@/workbench/ScenarioPanes'
import { coerceOverrides, decodeShareFragment, type SharedScenario } from './link'

export function SharePage() {
  const hash = useLocation({ select: (location) => location.hash })
  const decoded = useMemo(() => decodeShareFragment(hash), [hash])
  if (!decoded.ok) return <ShareProblem message={decoded.error} />
  // key: a different link is a different scenario, so start fresh (local
  // selection state included) instead of reusing this component's state.
  return <SharedScenarioView key={hash} shared={decoded.value} />
}

function SharedScenarioView({ shared }: { shared: SharedScenario }) {
  const presets = usePresets()
  const preset = presets.data?.find((p) => p.id === shared.presetId)
  const presetToml = usePresetToml(shared.presetId, { enabled: preset !== undefined && !preset.problem })

  const checked = useMemo(() => {
    if (!presetToml.data) return undefined
    const config = parseToml(presetToml.data)
    const overrides = coerceOverrides(shared.rawOverrides, config)
    // The circuit hint is only a hint: ignore it if the zkVM has no such circuit.
    const circuits = (config.circuits ?? []) as TomlTable[]
    const circuit = circuits.some((c) => c.name === shared.circuit) ? shared.circuit : null
    return { overrides, circuit }
  }, [presetToml.data, shared])

  if (presets.data && !preset)
    return <ShareProblem message={`This link is for a zkVM this Studio doesn’t have (“${shared.presetId}”).`} />
  if (preset?.problem) return <ShareProblem message={`soundcalc can’t load ${preset.name}: ${preset.problem}`} />
  if (!checked) return <p className="p-4 text-sm text-muted-foreground">Loading the shared scenario…</p>
  if (!checked.overrides.ok) return <ShareProblem message={checked.overrides.error} />

  return (
    <FixedScenarioProvider
      presetId={shared.presetId}
      overrides={checked.overrides.value}
      initialCircuit={checked.circuit}
    >
      <div className="flex flex-col lg:h-full">
        <ShareBanner
          shared={shared}
          presetLabel={[preset?.name, preset?.version].filter(Boolean).join(' ')}
          overrides={checked.overrides.value}
          circuit={checked.circuit}
        />
        <ScenarioPanes />
      </div>
    </FixedScenarioProvider>
  )
}

function ShareBanner({
  shared,
  presetLabel,
  overrides,
  circuit,
}: {
  shared: SharedScenario
  presetLabel: string
  overrides: Overrides
  circuit: string | null
}) {
  const status = useEngineStatus()
  const navigate = useNavigate()
  const { replace, dialog } = useReplaceWorking('this shared scenario')
  const editCount = Object.values(overrides).reduce((n, fields) => n + Object.keys(fields).length, 0)
  const sameCommit = status.stage === 'ready' && shared.commit !== '' && status.source.commit.startsWith(shared.commit)

  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-border px-4 py-2 text-sm">
      <span className="font-medium">Shared scenario</span>
      <span className="text-muted-foreground">
        {presetLabel} ·{' '}
        {editCount === 0 ? 'preset values' : `${editCount} edited parameter${editCount === 1 ? '' : 's'}`} · read-only
      </span>
      {status.stage === 'ready' && !sameCommit && (
        <span role="status" className="flex items-center gap-1 text-status-near">
          <TriangleAlert aria-hidden className="size-4" />
          {shared.commit
            ? `Made with soundcalc ${shared.commit.slice(0, 7)}; this Studio runs ${status.source.commit.slice(0, 7)}. Numbers may differ.`
            : 'This link doesn’t say which soundcalc it was made with.'}
        </span>
      )}
      <Button
        size="sm"
        className="ml-auto"
        onClick={() =>
          replace({ presetId: shared.presetId, overrides, selectedCircuit: circuit }, () =>
            navigate({ to: '/workbench' }),
          )
        }
      >
        Open a copy
      </Button>
      {dialog}
    </div>
  )
}

function ShareProblem({ message }: { message: string }) {
  return (
    <div className="max-w-xl p-8">
      <h1 className="text-lg font-semibold">This share link can’t be opened</h1>
      <p role="alert" className="mt-2 text-sm text-muted-foreground">
        {message}
      </p>
      <Link to="/workbench" className="mt-4 inline-block text-sm underline underline-offset-4">
        Go to the workbench
      </Link>
    </div>
  )
}
