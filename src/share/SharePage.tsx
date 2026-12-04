// /share#…: a scenario from a link, read-only, with "Open a copy" to edit
// it in the workbench, and "Export TOML". The recipient's own working
// scenario is untouched unless they choose to open the copy.

import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link, useLocation, useNavigate } from '@tanstack/react-router'
import { TriangleAlert } from 'lucide-react'
import type { TomlTable } from 'smol-toml'
import { Button } from '@/components/ui/button'
import { useEngineStatus, usePresets, usePresetToml } from '@/engine/queries'
import { ExportTomlButton } from '@/export/ExportTomlButton'
import { type ImportedToml, importIdOf, normalizeToml, rememberForSession, useImports } from '@/imports/store'
import { validateToml } from '@/imports/validate'
import { type Overrides, parseToml } from '@/state/scenario'
import { FixedScenarioProvider } from '@/state/ScenarioProviders'
import { useReplaceWorking } from '@/state/useReplaceWorking'
import { ScenarioPanes } from '@/workbench/ScenarioPanes'
import { decompressText } from './compress'
import { coerceOverrides, decodeShareFragment, type SharedScenario } from './link'

export function SharePage() {
  const hash = useLocation({ select: (location) => location.hash })
  const decoded = useMemo(() => decodeShareFragment(hash), [hash])
  if (!decoded.ok) return <ShareProblem message={decoded.error} />
  // key: a different link is a different scenario, so start fresh (local
  // selection state included) instead of reusing this component's state.
  return <SharedScenarioView key={hash} shared={decoded.value} />
}

/** The base a link names: a preset, or a file carried in the link. */
type SharedBase =
  | { state: 'loading' }
  | { state: 'problem'; message: string }
  | { state: 'ready'; presetId: string; label: string; imported?: ImportedToml }

function useSharedBase(shared: SharedScenario): SharedBase {
  const presets = usePresets()
  // A file in the link: decompress, check like any import, and make it
  // available for this visit only (nothing is stored unless the recipient
  // opens a copy). The query caches it per link.
  const file = useQuery({
    queryKey: ['sharedToml', shared.base.kind === 'toml' ? shared.base.compressed : null],
    enabled: shared.base.kind === 'toml',
    queryFn: async (): Promise<ImportedToml> => {
      if (shared.base.kind !== 'toml') throw new Error('not a file link')
      let text: string
      try {
        text = normalizeToml(await decompressText(shared.base.compressed))
      } catch {
        throw new Error('The TOML in this link is damaged (was the link cut short?).')
      }
      const { problems, config } = validateToml(text)
      const errors = problems.filter((p) => p.severity === 'error')
      if (errors.length || !config)
        throw new Error(
          `The TOML in this link isn’t valid: ${errors
            .slice(0, 3)
            .map((e) => (e.line ? `line ${e.line}: ${e.message}` : e.message))
            .join('; ')}`,
        )
      const zkevm = config.zkevm as TomlTable
      const entry: ImportedToml = {
        id: await importIdOf(text),
        text,
        name: String(zkevm.name),
        version: typeof zkevm.version === 'string' ? zkevm.version : null,
        source: 'shared link',
        importedAt: new Date().toISOString(),
      }
      rememberForSession(entry)
      return entry
    },
  })

  if (shared.base.kind === 'toml') {
    if (file.error) return { state: 'problem', message: file.error.message }
    if (!file.data) return { state: 'loading' }
    const label = `${[file.data.name, file.data.version].filter(Boolean).join(' ')} (imported file)`
    return { state: 'ready', presetId: file.data.id, label, imported: file.data }
  }
  const presetId = shared.base.presetId
  const preset = presets.data?.find((p) => p.id === presetId)
  if (!presets.data) return { state: 'loading' }
  if (!preset) return { state: 'problem', message: `This link is for a zkVM this Studio doesn’t have (“${presetId}”).` }
  if (preset.problem) return { state: 'problem', message: `soundcalc can’t load ${preset.name}: ${preset.problem}` }
  return { state: 'ready', presetId, label: [preset.name, preset.version].filter(Boolean).join(' ') }
}

function SharedScenarioView({ shared }: { shared: SharedScenario }) {
  const base = useSharedBase(shared)
  const presetToml = usePresetToml(base.state === 'ready' ? base.presetId : '', { enabled: base.state === 'ready' })

  const checked = useMemo(() => {
    if (!presetToml.data) return undefined
    const config = parseToml(presetToml.data)
    const overrides = coerceOverrides(shared.rawOverrides, config)
    // The circuit hint is only a hint: ignore it if the zkVM has no such circuit.
    const circuits = (config.circuits ?? []) as TomlTable[]
    const circuit = circuits.some((c) => c.name === shared.circuit) ? shared.circuit : null
    return { overrides, circuit }
  }, [presetToml.data, shared])

  if (base.state === 'problem') return <ShareProblem message={base.message} />
  if (base.state === 'loading' || !checked)
    return <p className="p-4 text-sm text-muted-foreground">Loading the shared scenario…</p>
  if (!checked.overrides.ok) return <ShareProblem message={checked.overrides.error} />

  return (
    <FixedScenarioProvider
      presetId={base.presetId}
      overrides={checked.overrides.value}
      initialCircuit={checked.circuit}
    >
      <div className="flex flex-col lg:h-full">
        <ShareBanner shared={shared} base={base} overrides={checked.overrides.value} circuit={checked.circuit} />
        <ScenarioPanes />
      </div>
    </FixedScenarioProvider>
  )
}

function ShareBanner({
  shared,
  base,
  overrides,
  circuit,
}: {
  shared: SharedScenario
  base: Extract<SharedBase, { state: 'ready' }>
  overrides: Overrides
  circuit: string | null
}) {
  const status = useEngineStatus()
  const navigate = useNavigate()
  const { replace, dialog } = useReplaceWorking('this shared scenario')
  const [storageFull, setStorageFull] = useState(false)
  const editCount = Object.values(overrides).reduce((n, fields) => n + Object.keys(fields).length, 0)
  const sameCommit = status.stage === 'ready' && shared.commit !== '' && status.source.commit.startsWith(shared.commit)

  function openCopy() {
    // A file from the link is stored only now, when the recipient keeps it.
    if (base.imported && !useImports.getState().add({ ...base.imported, importedAt: new Date().toISOString() })) {
      setStorageFull(true)
      return
    }
    replace({ presetId: base.presetId, overrides, selectedCircuit: circuit }, () => navigate({ to: '/workbench' }))
  }

  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-border px-4 py-2 text-sm">
      <span className="font-medium">Shared scenario</span>
      <span className="text-muted-foreground">
        {base.label} · {editCount === 0 ? 'unedited' : `${editCount} edited parameter${editCount === 1 ? '' : 's'}`} ·
        read-only
      </span>
      {status.stage === 'ready' && !sameCommit && (
        <span role="status" className="flex items-center gap-1 text-status-near">
          <TriangleAlert aria-hidden className="size-4" />
          {shared.commit
            ? `Made with soundcalc ${shared.commit.slice(0, 7)}; this Studio runs ${status.source.commit.slice(0, 7)}. Numbers may differ.`
            : 'This link doesn’t say which soundcalc it was made with.'}
        </span>
      )}
      {storageFull && (
        <span role="alert" className="text-destructive">
          This browser’s storage for the Studio is full: delete an import or a scenario first.
        </span>
      )}
      <div className="ml-auto flex gap-2">
        <ExportTomlButton
          scenario={{
            presetId: base.presetId,
            overrides,
            name: `${base.label.replace(/ \(imported file\)$/, '')} shared`,
          }}
        />
        <Button size="sm" onClick={openCopy}>
          Open a copy
        </Button>
      </div>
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
