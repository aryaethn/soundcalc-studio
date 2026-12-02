// Prepares the files the engine worker loads at runtime, under public/:
//
//   public/pyodide/   Pyodide runtime, copied from node_modules (self-hosted)
//   public/engine/    soundcalc.zip (soundcalc's .py and .toml files at the
//                     pinned commit) and soundcalc.json (where it came from)
//
// Runs before `pnpm dev` and `pnpm build`. Both folders are generated, so
// they are git-ignored. The soundcalc download is skipped when the pinned
// commit is already there.

import { existsSync } from 'node:fs'
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { unzipSync, zipSync } from 'fflate'

type Pin = { repo: string; commit: string; date: string }

const root = path.resolve(import.meta.dirname, '..')
const pin: Pin = JSON.parse(await readFile(path.join(root, 'soundcalc.pin.json'), 'utf8'))

await copyPyodide()
await fetchSoundcalc()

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

async function fetchSoundcalc() {
  const outDir = path.join(root, 'public/engine')
  const metaPath = path.join(outDir, 'soundcalc.json')

  if (existsSync(metaPath)) {
    const current: Pin = JSON.parse(await readFile(metaPath, 'utf8'))
    if (current.repo === pin.repo && current.commit === pin.commit) {
      console.log(`engine: soundcalc ${pin.commit.slice(0, 7)} already prepared`)
      return
    }
  }

  const url = `https://codeload.github.com/${pin.repo}/zip/${pin.commit}`
  const response = await fetch(url)
  if (!response.ok) throw new Error(`engine: downloading ${url} failed: HTTP ${response.status}`)
  const archive = unzipSync(new Uint8Array(await response.arrayBuffer()))

  // GitHub wraps everything in a "<repo>-<commit>/" folder; strip it and keep
  // only the Python package itself.
  const files: Record<string, Uint8Array> = {}
  for (const [name, data] of Object.entries(archive)) {
    const relative = name.slice(name.indexOf('/') + 1)
    if (relative.startsWith('soundcalc/') && /\.(py|toml)$/.test(relative)) files[relative] = data
  }
  if (!files['soundcalc/__init__.py']) throw new Error('engine: soundcalc/__init__.py missing from download')

  // A fixed timestamp makes the zip byte-identical for the same commit.
  const zip = zipSync(files, { level: 9, mtime: new Date('2000-01-01T00:00:00Z') })

  await mkdir(outDir, { recursive: true })
  await writeFile(path.join(outDir, 'soundcalc.zip'), zip)
  await writeFile(metaPath, JSON.stringify({ repo: pin.repo, commit: pin.commit, date: pin.date }, null, 2) + '\n')
  console.log(
    `engine: soundcalc ${pin.commit.slice(0, 7)}: ${Object.keys(files).length} files, ${(zip.length / 1024).toFixed(0)} KiB zipped`,
  )
}
