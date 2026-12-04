// Share links: a scenario written into the URL fragment, readable by eye.
//
//   …/share#v=1&preset=zisk&sc=40b7afbb4024&c=Main&set.Main.num_queries=180
//
//   v       format version. A future compressed format would be v=2; the
//           decoder keeps reading v=1, so old links never break.
//   preset  the preset id the scenario starts from, or instead:
//   toml    an imported file's whole text, compressed (src/share/compress.ts),
//           when the scenario starts from an import: the recipient doesn't
//           have that file, so the link carries it
//   sc      the soundcalc commit (first 12 characters) it was made with
//   c       optional view hint: the circuit to open
//   set.<circuit>.<parameter>=<value>   one per override; arrays as "32,16,8",
//           lists of lists as JSON ("[[16,14],[12,10]]"). <circuit> can be
//           a zkVM-wide table ("@zkevm", "@swirl") and <parameter> a lookup's
//           field ("lookups/keccak/rows_L"): see src/state/edits.ts. The
//           decoder splits at the last dot, and neither holds a dot.
//
// The fragment (after #) never leaves the browser: GitHub's servers don't
// see the scenario. URLSearchParams handles the escaping of any character.

import type { TomlTable } from 'smol-toml'
import { type FieldSpec, fieldsFor, parseFieldNumber } from '@/workbench/params'
import type { Overrides, ParamValue } from '@/state/scenario'

export const SHARE_VERSION = '1'
const COMMIT_CHARS = 12
const SET_PREFIX = 'set.'

export type SharedScenario = {
  /** A preset id, or the compressed TOML of an imported base. */
  base: { kind: 'preset'; presetId: string } | { kind: 'toml'; compressed: string }
  /** Commit prefix the link was made with. */
  commit: string
  circuit: string | null
  /** Values still as text: typing them needs the preset (see coerceOverrides). */
  rawOverrides: Record<string, Record<string, string>>
}

export type Result<T> = { ok: true; value: T } | { ok: false; error: string }

export function encodeShareFragment(scenario: {
  presetId: string
  /** For an imported base: its text, compressed. */
  compressedToml?: string
  commit: string
  circuit: string | null
  overrides: Overrides
}): string {
  const params = new URLSearchParams()
  params.set('v', SHARE_VERSION)
  if (scenario.compressedToml) params.set('toml', scenario.compressedToml)
  else params.set('preset', scenario.presetId)
  params.set('sc', scenario.commit.slice(0, COMMIT_CHARS))
  if (scenario.circuit) params.set('c', scenario.circuit)
  for (const [circuit, fields] of Object.entries(scenario.overrides)) {
    for (const [key, value] of Object.entries(fields)) {
      params.set(`${SET_PREFIX}${circuit}.${key}`, formatParam(value))
    }
  }
  return params.toString()
}

export function formatParam(value: ParamValue): string {
  if (Array.isArray(value)) return value.some(Array.isArray) ? JSON.stringify(value) : value.join(',')
  return String(value)
}

/** Parse a fragment (with or without the leading #). Checks structure only. */
export function decodeShareFragment(fragment: string): Result<SharedScenario> {
  const params = new URLSearchParams(fragment.replace(/^#/, ''))
  const version = params.get('v')
  if (version !== SHARE_VERSION) {
    return {
      ok: false,
      error: version
        ? `This link uses format v=${version}, which this version of the Studio doesn’t know.`
        : 'This link has no scenario in it.',
    }
  }
  const presetId = params.get('preset')
  const toml = params.get('toml')
  if (!presetId && !toml) return { ok: false, error: 'This link doesn’t say which zkVM it is for.' }
  const base: SharedScenario['base'] = toml
    ? { kind: 'toml', compressed: toml }
    : { kind: 'preset', presetId: presetId! }

  const rawOverrides: SharedScenario['rawOverrides'] = {}
  for (const [name, value] of params) {
    if (!name.startsWith(SET_PREFIX)) continue
    const rest = name.slice(SET_PREFIX.length)
    // Split on the last dot: parameter keys never contain one.
    const dot = rest.lastIndexOf('.')
    if (dot <= 0 || dot === rest.length - 1) return { ok: false, error: `Malformed parameter “${name}”.` }
    const circuit = rest.slice(0, dot)
    ;(rawOverrides[circuit] ??= {})[rest.slice(dot + 1)] = value
  }
  return {
    ok: true,
    value: { base, commit: params.get('sc') ?? '', circuit: params.get('c'), rawOverrides },
  }
}

/**
 * Turn text values into typed overrides using the preset itself: each
 * value must belong to a real circuit and an editable parameter, and is
 * parsed by that parameter's type with the form's own checks. Text from a
 * URL or a file is untrusted; nothing unchecked reaches soundcalc.
 */
export function coerceOverrides(
  raw: Record<string, Record<string, string>>,
  presetConfig: TomlTable,
): Result<Overrides> {
  const overrides: Overrides = {}
  for (const [section, fields] of Object.entries(raw)) {
    const available = fieldsFor(presetConfig, section)
    if (!available)
      return {
        ok: false,
        error: section.startsWith('@')
          ? `This zkVM has no [${section.slice(1)}] table to edit.`
          : `This zkVM has no circuit named “${section}”.`,
      }
    for (const [key, text] of Object.entries(fields)) {
      const field = available.find((f) => f.key === key)
      if (!field) return { ok: false, error: `“${key}” is not an editable parameter of ${section}.` }
      const value = coerceValue(text, field.spec, field.original)
      if (!value.ok) return { ok: false, error: `${section} · ${key}: ${value.error}` }
      ;(overrides[section] ??= {})[key] = value.value
    }
  }
  return { ok: true, value: overrides }
}

function coerceValue(text: string, spec: FieldSpec, original: ParamValue | undefined): Result<ParamValue> {
  switch (spec.kind) {
    case 'bool':
      if (text === 'true' || text === 'false') return { ok: true, value: text === 'true' }
      return { ok: false, error: 'must be true or false' }
    case 'select':
      return spec.options.some((o) => o.value === text)
        ? { ok: true, value: text }
        : { ok: false, error: `must be one of ${spec.options.map((o) => o.value).join(', ')}` }
    case 'intList':
    case 'pow2List': {
      const items = text.split(',').map((item) => parseFieldNumber(item, { ...spec, kind: 'intList', min: 0 }))
      const bad = items.find((item) => typeof item === 'string')
      return bad === undefined ? { ok: true, value: items as number[] } : { ok: false, error: String(bad) }
    }
    case 'intMatrix': {
      let parsed: unknown
      try {
        parsed = JSON.parse(text)
      } catch {
        return { ok: false, error: 'must be a list of lists, like [[16,14],[12,10]]' }
      }
      const ok =
        Array.isArray(parsed) &&
        parsed.every((row) => Array.isArray(row) && row.every((n) => Number.isInteger(n) && n >= spec.min))
      return ok
        ? { ok: true, value: parsed as number[][] }
        : { ok: false, error: 'must be a list of lists of whole numbers' }
    }
    case 'int':
    case 'float':
    case 'log2':
    case 'blowup':
    case 'pow2': {
      const n = parseFieldNumber(text, spec)
      if (typeof n === 'string') return { ok: false, error: n }
      if (spec.kind === 'pow2' && !Number.isInteger(Math.log2(n))) return { ok: false, error: 'must be a power of two' }
      if (spec.kind === 'blowup' && !(n > 0 && n < 1)) return { ok: false, error: 'rate must be between 0 and 1' }
      return { ok: true, value: n }
    }
    case 'readonly':
      // Not editable in the form, so not settable through a link either.
      return { ok: false, error: `cannot be edited (preset value: ${String(original)})` }
  }
}

/** Full link to the share page for this fragment. */
export function shareUrl(fragment: string): string {
  return `${window.location.origin}${import.meta.env.BASE_URL}share#${fragment}`
}
