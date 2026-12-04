// After `vite build`: writes dist/sw.js, the service worker
// (src/offline/service-worker.ts) with the list of every file of the site
// and a version, a hash of all their contents. A deploy that changes any
// file changes the version, so browsers install it as a new version.

import { createHash } from 'node:crypto'
import { readdir, readFile, writeFile } from 'node:fs/promises'
import { stripTypeScriptTypes } from 'node:module'
import path from 'node:path'

const root = path.resolve(import.meta.dirname, '..')
const dist = path.join(root, 'dist')
// Not cached: the worker itself, and GitHub Pages' fallback for unknown
// paths (offline, the worker serves index.html for every page instead).
const SKIP = new Set(['sw.js', '404.html'])

const files = (await readdir(dist, { recursive: true, withFileTypes: true }))
  .filter((entry) => entry.isFile())
  .map((entry) => path.relative(dist, path.join(entry.parentPath, entry.name)).split(path.sep).join('/'))
  .filter((file) => !SKIP.has(file))
  .sort()

const hash = createHash('sha256')
for (const file of files) hash.update(file).update(await readFile(path.join(dist, file)))
const version = hash.digest('hex').slice(0, 12)

const source = stripTypeScriptTypes(await readFile(path.join(root, 'src/offline/service-worker.ts'), 'utf8'))
// Relative to the worker's own URL (= the site's base path), so it works
// at /soundcalc-studio/ and at / alike.
const header = `const VERSION = ${JSON.stringify(version)}\nconst FILES = ${JSON.stringify(files)}\n`
await writeFile(path.join(dist, 'sw.js'), header + source)

const bytes = (await Promise.all(files.map((f) => readFile(path.join(dist, f))))).reduce((n, b) => n + b.length, 0)
console.log(`sw: version ${version}, ${files.length} files, ${(bytes / 1e6).toFixed(1)} MB to cache`)
