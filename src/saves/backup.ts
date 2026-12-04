// Backup files: the autosaved state as a downloadable JSON file, and the
// way back in. Autosave lives in this browser only (clearing site data, a
// private window, or Safari after 7 days without a visit can erase it); a
// backup file is the copy that survives.

import type { TomlTable } from 'smol-toml'
import { engine } from '@/engine/client'
import { findImport, type ImportedToml, importIdOf, isImportId, normalizeToml, useImports } from '@/imports/store'
import { validateToml } from '@/imports/validate'
import { downloadFile } from '@/lib/download'
import { coerceOverrides, formatParam, type Result } from '@/share/link'
import { type Overrides, type ParamValue, parseToml } from '@/state/scenario'
import { type CircuitListView, type RoundTableView, useStudio } from '@/state/studio'
import { type Theme, setTheme } from '@/app/theme'
import { type SavedScenario, useScenarios } from '@/scenarios/store'

const KIND = 'soundcalc-studio-backup'
/**
 * Format history:
 *   v1  the working scenario and view settings
 *   v2  adds the saved scenarios, and which one the draft belongs to
 *   v3  adds the imported TOML files scenarios can start from
 * Old versions stay readable: a file a user downloaded last month must
 * still restore. Missing parts simply come back empty.
 */
const VERSION = 3
const READABLE = [1, 2, 3]

export type Backup = {
  kind: typeof KIND
  v: typeof VERSION
  savedAt: string
  /** The soundcalc commit the Studio was running, for reference. */
  soundcalc: string | null
  working: { presetId: string; overrides: Overrides; selectedCircuit: string | null; openScenarioId: string | null }
  settings: { circuitListView: CircuitListView; roundTableView: RoundTableView; theme: Theme }
  scenarios: SavedScenario[]
  imports: ImportedToml[]
}

export type Restorable = Backup['working'] &
  Partial<Backup['settings']> & {
    scenarios: SavedScenario[]
    /** Imported files the scenarios need: add them to the store before the rest. */
    imports: ImportedToml[]
    /** Saved scenarios in the file that failed validation, and why. */
    skipped: string[]
  }

export function makeBackup(theme: Theme): Backup {
  const s = useStudio.getState()
  const status = engine.getStatus()
  return {
    kind: KIND,
    v: VERSION,
    savedAt: new Date().toISOString(),
    soundcalc: status.stage === 'ready' ? `${status.source.repo}@${status.source.commit}` : null,
    working: {
      presetId: s.presetId,
      overrides: s.overrides,
      selectedCircuit: s.selectedCircuit,
      openScenarioId: s.openScenarioId,
    },
    settings: { circuitListView: s.circuitListView, roundTableView: s.roundTableView, theme },
    scenarios: useScenarios.getState().scenarios,
    imports: Object.values(useImports.getState().imports),
  }
}

/** Save a backup as a file. */
export function downloadBackup(backup: Backup) {
  downloadFile(
    JSON.stringify(backup, null, 2) + '\n',
    `soundcalc-studio-backup-${backup.savedAt.slice(0, 10)}.json`,
    'application/json',
  )
}

/**
 * Read and check a backup file. Everything in it is untrusted: the
 * structure is checked here, and every set of edits goes through the same
 * validation as share links, against its preset.
 */
export async function readBackup(file: File): Promise<Result<Restorable>> {
  let data: unknown
  try {
    data = JSON.parse(await file.text())
  } catch {
    return { ok: false, error: 'This file isn’t valid JSON.' }
  }
  if (!isObject(data) || data.kind !== KIND) return { ok: false, error: 'This isn’t a soundcalc Studio backup file.' }
  if (!READABLE.includes(data.v as number))
    return { ok: false, error: `This backup uses format v${String(data.v)}, which this Studio doesn’t know.` }

  // v3: imported files. Each is checked like a fresh import, and its id is
  // recomputed from its text rather than trusted: an id always names its
  // content. Scenarios pointing at a file that fails are skipped below.
  const imports = new Map<string, ImportedToml>()
  const skipped: string[] = []
  for (const item of Array.isArray(data.imports) ? data.imports : []) {
    if (!isObject(item) || typeof item.text !== 'string') continue
    const text = normalizeToml(item.text)
    const { problems, config } = validateToml(text)
    if (!config || problems.some((p) => p.severity === 'error')) {
      skipped.push(`imported file “${typeof item.source === 'string' ? item.source : 'unnamed'}”: not valid`)
      continue
    }
    const zkevm = config.zkevm as TomlTable
    const id = await importIdOf(text)
    imports.set(id, {
      id,
      text,
      name: String(zkevm.name),
      version: typeof zkevm.version === 'string' ? zkevm.version : null,
      source: typeof item.source === 'string' ? item.source.slice(0, 200) : 'backup',
      importedAt: typeof item.importedAt === 'string' ? item.importedAt : new Date().toISOString(),
    })
  }
  const checkScenario = (presetId: unknown, overrides: unknown) => checkAgainst(presetId, overrides, imports)

  const working = data.working
  if (!isObject(working)) return { ok: false, error: 'The backup’s working scenario is missing or damaged.' }
  const checked = await checkScenario(working.presetId, working.overrides)
  if (!checked.ok) return checked
  const { presetId, overrides, config } = checked.value

  const circuits = (config.circuits ?? []) as TomlTable[]
  const selectedCircuit =
    typeof working.selectedCircuit === 'string' && circuits.some((c) => c.name === working.selectedCircuit)
      ? working.selectedCircuit
      : null

  // v2: saved scenarios. Each is checked on its own; a damaged one is
  // skipped (and reported) instead of failing the whole restore.
  const scenarios: SavedScenario[] = []
  for (const item of Array.isArray(data.scenarios) ? data.scenarios : []) {
    const name = isObject(item) && typeof item.name === 'string' ? item.name : 'unnamed'
    if (
      !isObject(item) ||
      typeof item.id !== 'string' ||
      typeof item.name !== 'string' ||
      typeof item.createdAt !== 'string' ||
      typeof item.updatedAt !== 'string'
    ) {
      skipped.push(`“${name}”: damaged`)
      continue
    }
    const scenario = await checkScenario(item.presetId, item.overrides)
    if (!scenario.ok) {
      skipped.push(`“${name}”: ${scenario.error}`)
      continue
    }
    scenarios.push({
      id: item.id,
      name: item.name.slice(0, 120),
      presetId: scenario.value.presetId,
      overrides: scenario.value.overrides,
      soundcalc: typeof item.soundcalc === 'string' ? item.soundcalc : null,
      createdAt: item.createdAt,
      updatedAt: item.updatedAt,
    })
  }

  const settings = isObject(data.settings) ? data.settings : {}
  return {
    ok: true,
    value: {
      presetId,
      overrides,
      selectedCircuit,
      openScenarioId: typeof working.openScenarioId === 'string' ? working.openScenarioId : null,
      circuitListView: oneOf(settings.circuitListView, ['compact', 'detailed'] as const),
      roundTableView: oneOf(settings.roundTableView, ['numbers', 'strip'] as const),
      theme: oneOf(settings.theme, ['dark', 'light'] as const),
      scenarios,
      imports: [...imports.values()],
      skipped,
    },
  }
}

/**
 * A zkVM id and its edits from a file: the zkVM (a preset, or an imported
 * file in the backup or already in this browser) must exist and load, and
 * the edits must validate.
 */
async function checkAgainst(
  presetId: unknown,
  rawOverrides: unknown,
  imports: Map<string, ImportedToml>,
): Promise<Result<{ presetId: string; overrides: Overrides; config: TomlTable }>> {
  if (typeof presetId !== 'string' || !isObject(rawOverrides)) return { ok: false, error: 'the scenario is damaged' }
  if (isImportId(presetId)) {
    const text = imports.get(presetId)?.text ?? findImport(presetId)?.text
    if (text === undefined) return { ok: false, error: 'the imported file it starts from isn’t in the backup' }
    return withOverrides(presetId, parseToml(text), rawOverrides)
  }
  const presets = await engine.request({ type: 'listPresets' })
  const preset = presets.find((p) => p.id === presetId)
  if (!preset) return { ok: false, error: `The backup is for a zkVM this Studio doesn’t have (“${presetId}”).` }
  if (preset.problem) return { ok: false, error: `soundcalc can’t load ${preset.name}: ${preset.problem}` }

  return withOverrides(
    preset.id,
    parseToml(await engine.request({ type: 'presetToml', presetId: preset.id })),
    rawOverrides,
  )
}

async function withOverrides(
  presetId: string,
  config: TomlTable,
  rawOverrides: Record<string, unknown>,
): Promise<Result<{ presetId: string; overrides: Overrides; config: TomlTable }>> {
  // To text, then through the share-link validator: one gatekeeper for
  // everything that comes from outside the app.
  const raw: Record<string, Record<string, string>> = {}
  for (const [circuit, fields] of Object.entries(rawOverrides)) {
    if (!isObject(fields)) return { ok: false, error: `The edits for “${circuit}” are damaged.` }
    raw[circuit] = Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, formatParam(v as ParamValue)]))
  }
  const overrides = coerceOverrides(raw, config)
  if (!overrides.ok) return overrides
  return { ok: true, value: { presetId, overrides: overrides.value, config } }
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
