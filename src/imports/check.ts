// The whole import check: the Studio's own checks (validate.ts), then
// soundcalc's run, which is the final judge. A file passes only if
// soundcalc computes it; then it gets its id and can be stored.

import { stringify, type TomlTable } from 'smol-toml'
import { engine } from '@/engine/client'
import { scanLayout, soundcalcBlocks } from '@/toml/layout'
import { type ImportedToml, importIdOf, normalizeToml } from './store'
import { hasErrors, type Problem, validateToml } from './validate'

export type ImportCheck =
  | { ok: false; problems: Problem[] }
  /** Problems here are warnings only. */
  | { ok: true; problems: Problem[]; entry: ImportedToml }

/** Files larger than this are refused: localStorage holds about 5 MB for the whole site. */
export const MAX_IMPORT_BYTES = 1_000_000

export async function checkImport(rawText: string, source: string): Promise<ImportCheck> {
  const text = normalizeToml(rawText)
  if (text.trim() === '') return fail('The file is empty.')
  if (text.length > MAX_IMPORT_BYTES)
    return fail(`The file is ${(text.length / 1e6).toFixed(1)} MB; the Studio keeps files up to 1 MB.`)

  const { problems, config } = validateToml(text)
  if (hasErrors(problems) || !config) return { ok: false, problems }

  try {
    await engine.request({ type: 'computeToml', toml: text })
  } catch (error) {
    const culprit = await failingCircuit(text, config)
    const message = lastLine(error instanceof Error ? error.message : String(error))
    problems.push({
      severity: 'error',
      line: culprit?.line ?? null,
      message: culprit ? `soundcalc rejects circuit “${culprit.name}”: ${message}` : `soundcalc rejects it: ${message}`,
    })
    problems.sort((a, b) => (a.line ?? 0) - (b.line ?? 0))
    return { ok: false, problems }
  }

  const zkevm = config.zkevm as TomlTable
  return {
    ok: true,
    problems,
    entry: {
      id: await importIdOf(text),
      text,
      name: String(zkevm.name),
      version: typeof zkevm.version === 'string' ? zkevm.version : null,
      source,
      importedAt: new Date().toISOString(),
    },
  }
}

/**
 * soundcalc stops at its first error and doesn't say where. To point at a
 * line, run each circuit on its own (with the zkVM-wide tables): the
 * first that fails alone is the one to look at. Null when every circuit
 * passes alone (the problem is between circuits) or the lines are unknown.
 */
async function failingCircuit(text: string, config: TomlTable): Promise<{ name: string; line: number | null } | null> {
  const circuits = config.circuits as TomlTable[]
  const layout = scanLayout(text)
  const blocks = layout
    ? soundcalcBlocks(
        layout,
        circuits.length,
        circuits.map((c) => (Array.isArray(c.lookups) ? c.lookups.length : 0)),
      )
    : null
  for (const [i, circuit] of circuits.entries()) {
    try {
      await engine.request({ type: 'computeToml', toml: stringify({ ...config, circuits: [circuit] }) })
    } catch {
      return { name: String(circuit.name), line: blocks ? blocks.circuits[i].block.line + 1 : null }
    }
  }
  return null
}

const fail = (message: string): ImportCheck => ({ ok: false, problems: [{ severity: 'error', line: null, message }] })

/** Python tracebacks end with the actual error, e.g. "KeyError: 'num_constraints'". */
const lastLine = (message: string) => message.trim().split('\n').at(-1) ?? message
