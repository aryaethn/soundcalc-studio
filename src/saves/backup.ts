// Backup files: the autosaved state as a downloadable JSON file, and the
// way back in. Autosave lives in this browser only (clearing site data, a
// private window, or Safari after 7 days without a visit can erase it); a
// backup file is the copy that survives.

import type { TomlTable } from 'smol-toml'
import { engine } from '@/engine/client'
import { coerceOverrides, formatParam, type Result } from '@/share/link'
import { type Overrides, type ParamValue, parseToml } from '@/state/scenario'
import { type CircuitListView, type RoundTableView, useStudio } from '@/state/studio'
import { type Theme, setTheme } from '@/app/theme'

const KIND = 'soundcalc-studio-backup'
const VERSION = 1

export type Backup = {
  kind: typeof KIND
  v: typeof VERSION
  savedAt: string
  /** The soundcalc commit the Studio was running, for reference. */
  soundcalc: string | null
  working: { presetId: string; overrides: Overrides; selectedCircuit: string | null }
  settings: { circuitListView: CircuitListView; roundTableView: RoundTableView; theme: Theme }
}

export type Restorable = Backup['working'] & Partial<Backup['settings']>

export function makeBackup(theme: Theme): Backup {
  const s = useStudio.getState()
  const status = engine.getStatus()
  return {
    kind: KIND,
    v: VERSION,
    savedAt: new Date().toISOString(),
    soundcalc: status.stage === 'ready' ? `${status.source.repo}@${status.source.commit}` : null,
    working: { presetId: s.presetId, overrides: s.overrides, selectedCircuit: s.selectedCircuit },
    settings: { circuitListView: s.circuitListView, roundTableView: s.roundTableView, theme },
  }
}

/**
 * Save a backup as a file. There's no "save file" API for this: we put the
 * JSON in a Blob, give it a temporary object URL, and click an <a download>
 * link pointing at it, the standard way to hand the user a generated file.
 */
export function downloadBackup(backup: Backup) {
  const blob = new Blob([JSON.stringify(backup, null, 2) + '\n'], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `soundcalc-studio-backup-${backup.savedAt.slice(0, 10)}.json`
  a.click()
  // The object URL keeps the Blob in memory until revoked.
  URL.revokeObjectURL(url)
}

/**
 * Read and check a backup file. Everything in it is untrusted: the
 * structure is checked here, and the overrides go through the same
 * validation as share links, against the preset itself.
 */
export async function readBackup(file: File): Promise<Result<Restorable>> {
  let data: unknown
  try {
    data = JSON.parse(await file.text())
  } catch {
    return { ok: false, error: 'This file isn’t valid JSON.' }
  }
  if (!isObject(data) || data.kind !== KIND) return { ok: false, error: 'This isn’t a soundcalc Studio backup file.' }
  if (data.v !== VERSION)
    return { ok: false, error: `This backup uses format v${String(data.v)}, which this Studio doesn’t know.` }

  const working = data.working
  if (!isObject(working) || typeof working.presetId !== 'string' || !isObject(working.overrides)) {
    return { ok: false, error: 'The backup’s working scenario is missing or damaged.' }
  }

  const presets = await engine.request({ type: 'listPresets' })
  const preset = presets.find((p) => p.id === working.presetId)
  if (!preset) return { ok: false, error: `The backup is for a zkVM this Studio doesn’t have (“${working.presetId}”).` }
  if (preset.problem) return { ok: false, error: `soundcalc can’t load ${preset.name}: ${preset.problem}` }

  // To text, then through the share-link validator: one gatekeeper for
  // everything that comes from outside the app.
  const raw: Record<string, Record<string, string>> = {}
  for (const [circuit, fields] of Object.entries(working.overrides)) {
    if (!isObject(fields)) return { ok: false, error: `The edits for “${circuit}” are damaged.` }
    raw[circuit] = Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, formatParam(v as ParamValue)]))
  }
  const config = parseToml(await engine.request({ type: 'presetToml', presetId: preset.id }))
  const overrides = coerceOverrides(raw, config)
  if (!overrides.ok) return overrides

  const circuits = (config.circuits ?? []) as TomlTable[]
  const selectedCircuit =
    typeof working.selectedCircuit === 'string' && circuits.some((c) => c.name === working.selectedCircuit)
      ? working.selectedCircuit
      : null

  const settings = isObject(data.settings) ? data.settings : {}
  return {
    ok: true,
    value: {
      presetId: preset.id,
      overrides: overrides.value,
      selectedCircuit,
      circuitListView: oneOf(settings.circuitListView, ['compact', 'detailed'] as const),
      roundTableView: oneOf(settings.roundTableView, ['numbers', 'strip'] as const),
      theme: oneOf(settings.theme, ['dark', 'light'] as const),
    },
  }
}

/** Apply the restored view settings (the scenario itself goes through useReplaceWorking). */
export function applyRestoredSettings(restored: Restorable) {
  const s = useStudio.getState()
  if (restored.circuitListView) s.setCircuitListView(restored.circuitListView)
  if (restored.roundTableView) s.setRoundTableView(restored.roundTableView)
  if (restored.theme) setTheme(restored.theme)
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function oneOf<T extends string>(value: unknown, allowed: readonly T[]): T | undefined {
  return allowed.includes(value as T) ? (value as T) : undefined
}
