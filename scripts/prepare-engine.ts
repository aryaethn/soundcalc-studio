// Prepares the files the engine worker loads at runtime, under public/:
//
//   public/pyodide/   Pyodide runtime, copied from node_modules (self-hosted)
//   public/engine/    soundcalc.zip (soundcalc's .py and .toml files at the
//                     pinned commit) and soundcalc.json (where it came from)
//   src/generated/overview.json
//                     the Overview's snapshot: soundcalc's summary of every
//                     preset, computed here once so the page can show it
//                     before the in-browser engine has started
//   src/generated/source-lines.json
//                     the line of every place learn mode links to in
//                     soundcalc's code, math companion and README
//                     (src/learn/sources.ts), at the pinned commit
//
// Runs before `pnpm dev` and `pnpm build`. All of these are generated, so
// they are git-ignored. Each step is skipped when its inputs haven't changed.

import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { unzipSync, zipSync } from 'fflate'
import { loadPyodide } from 'pyodide'

type Pin = { repo: string; commit: string; date: string }

const root = path.resolve(import.meta.dirname, '..')
const pin: Pin = JSON.parse(await readFile(path.join(root, 'soundcalc.pin.json'), 'utf8'))

/**
 * The timestamp written into the zips, so the same commit gives the same
 * bytes. Zip files store local time; built from local parts, this is
 * 2000-01-01 00:00 in every time zone (a UTC instant would be 02:00 on a
 * machine at UTC+2, and the bytes would differ from CI's).
 * (Defined before the code below runs: a const can't be used before its line.)
 */
const FIXED_TIME = new Date(2000, 0, 1)

await copyPyodide()
const soundcalcZip = await fetchSoundcalc()
await buildOverviewSnapshot(soundcalcZip)
await buildSourceLines(soundcalcZip)

async function copyPyodide() {
  // pyodide.mjs (the loader) is bundled with the worker by Vite; these are
  // the runtime files it fetches from indexURL.
  const files = ['pyodide.asm.mjs', 'pyodide.asm.wasm', 'python_stdlib.zip', 'pyodide-lock.json']
  const from = path.join(root, 'node_modules/pyodide')
  const to = path.join(root, 'public/pyodide')
  await mkdir(to, { recursive: true })
  for (const file of files) await copyFile(path.join(from, file), path.join(to, file))
  console.log(`engine: copied Pyodide runtime to public/pyodide/`)
}

/** Returns the path of soundcalc.zip. */
async function fetchSoundcalc(): Promise<string> {
  const outDir = path.join(root, 'public/engine')
  const metaPath = path.join(outDir, 'soundcalc.json')
  const zipPath = path.join(outDir, 'soundcalc.zip')

  if (existsSync(metaPath) && existsSync(docsPath())) {
    const current: Pin = JSON.parse(await readFile(metaPath, 'utf8'))
    if (current.repo === pin.repo && current.commit === pin.commit) {
      console.log(`engine: soundcalc ${pin.commit.slice(0, 7)} already prepared`)
      return zipPath
    }
  }

  const url = `https://codeload.github.com/${pin.repo}/zip/${pin.commit}`
  const response = await fetch(url)
  if (!response.ok) throw new Error(`engine: downloading ${url} failed: HTTP ${response.status}`)
  const archive = unzipSync(new Uint8Array(await response.arrayBuffer()))

  // GitHub wraps everything in a "<repo>-<commit>/" folder; strip it and keep
  // only the Python package itself.
  const files: Record<string, Uint8Array> = {}
  // Documentation, kept for the build only (never shipped): learn mode links
  // to lines in it, found by buildSourceLines.
  const docs: Record<string, Uint8Array> = {}
  for (const [name, data] of Object.entries(archive)) {
    const relative = name.slice(name.indexOf('/') + 1)
    if (relative.startsWith('soundcalc/') && /\.(py|toml)$/.test(relative)) files[relative] = data
    if (relative === 'README.md' || /^math_companion\/[^/]+\.tex$/.test(relative)) docs[relative] = data
  }
  await mkdir(path.dirname(docsPath()), { recursive: true })
  await writeFile(docsPath(), zipSync(docs, { level: 9, mtime: FIXED_TIME }))
  if (!files['soundcalc/__init__.py']) throw new Error('engine: soundcalc/__init__.py missing from download')

  // A fixed timestamp makes the zip byte-identical for the same commit.
  const zip = zipSync(files, { level: 9, mtime: FIXED_TIME })

  await mkdir(outDir, { recursive: true })
  await writeFile(zipPath, zip)
  await writeFile(metaPath, JSON.stringify({ repo: pin.repo, commit: pin.commit, date: pin.date }, null, 2) + '\n')
  console.log(
    `engine: soundcalc ${pin.commit.slice(0, 7)}: ${Object.keys(files).length} files, ${(zip.length / 1024).toFixed(0)} KiB zipped`,
  )
  return zipPath
}

/**
 * Runs the bridge's overview() in Pyodide under Node: the same runtime, the
 * same zip and the same bridge.py as the browser, so the snapshot holds
 * exactly the numbers the live engine would compute (the parity test also
 * checks it against native soundcalc). Pyodide rather than system Python,
 * so building the site needs nothing but Node.
 */
async function buildOverviewSnapshot(zipPath: string) {
  const bridgePath = path.join(root, 'src/engine/bridge.py')
  const outPath = path.join(root, 'src/generated/overview.json')
  const bridge = await readFile(bridgePath, 'utf8')
  // Rebuild only when soundcalc or the bridge changed.
  const inputs = createHash('sha256').update(pin.repo).update(pin.commit).update(bridge).digest('hex').slice(0, 16)

  if (existsSync(outPath)) {
    const current = JSON.parse(await readFile(outPath, 'utf8'))
    if (current.inputs === inputs) {
      console.log('engine: overview snapshot up to date')
      return
    }
  }

  const started = performance.now()
  const pyodide = await loadPyodide()
  // A plain Uint8Array: Pyodide rejects Node's Buffer subclass.
  pyodide.unpackArchive(new Uint8Array(await readFile(zipPath)), 'zip')
  pyodide.runPython(bridge)
  const { summaryRule, zkvms } = JSON.parse(pyodide.globals.get('overview')())

  const source = { repo: pin.repo, commit: pin.commit, date: pin.date }
  await mkdir(path.dirname(outPath), { recursive: true })
  await writeFile(outPath, JSON.stringify({ inputs, source, summaryRule, zkvms }, null, 2) + '\n')
  console.log(
    `engine: overview snapshot of ${zkvms.length} presets in ${((performance.now() - started) / 1000).toFixed(1)} s`,
  )
}

/** The build-only copy of soundcalc's README and math companion, per commit. */
function docsPath() {
  return path.join(root, 'node_modules/.cache/soundcalc-studio', `docs-${pin.commit}.zip`)
}

/**
 * Resolves every place learn mode links to (src/learn/sources.ts) to a line
 * at the pinned commit. Fails the build when one can't be found: soundcalc
 * renamed or moved something, and the link would point at the wrong place.
 */
async function buildSourceLines(zipPath: string) {
  const { SOURCES } = await import('../src/learn/sources.ts')
  const files = {
    ...unzipSync(new Uint8Array(await readFile(zipPath))),
    ...unzipSync(new Uint8Array(await readFile(docsPath()))),
  }
  const decoder = new TextDecoder()
  const lines: Record<string, number> = {}
  const missing: string[] = []
  for (const [key, ref] of Object.entries(SOURCES)) {
    const data = files[ref.file]
    const index = data
      ? decoder
          .decode(data)
          .split('\n')
          .findIndex((line) => line.includes(ref.find))
      : -1
    if (index < 0) missing.push(`${key}: "${ref.find}" not found in ${ref.file}`)
    else lines[key] = index + 1
  }
  if (missing.length) throw new Error(`engine: learn-mode links that no longer resolve:\n  ${missing.join('\n  ')}`)
  const outPath = path.join(root, 'src/generated/source-lines.json')
  const source = { repo: pin.repo, commit: pin.commit }
  await mkdir(path.dirname(outPath), { recursive: true })
  await writeFile(outPath, JSON.stringify({ source, lines }, null, 2) + '\n')
  console.log(`engine: ${Object.keys(lines).length} learn-mode links resolved`)
}
