// Imported TOML files, kept in this browser (decision 28a).
//
// An import is a base like a preset: scenarios point at it by id, and its
// edits are stored on top of it, never inside it. The id is made from the
// text itself (its SHA-256 hash), "content addressing":
//   - importing the same file twice stores it once;
//   - an id always means the same text, so anything cached under it (the
//     parsed TOML, soundcalc's results) can never go stale;
//   - a file that arrives in a share link or a backup gets the same id it
//     had for the sender, so their scenarios point at it correctly.
//
// Ids look like "import:3f9a0c…", next to preset ids like "zisk", in the
// same `presetId` fields: everything that takes a preset takes an import.

import { create } from 'zustand'
import { createJSONStorage, persist, type StateStorage } from 'zustand/middleware'

export const IMPORT_PREFIX = 'import:'
export const isImportId = (id: string) => id.startsWith(IMPORT_PREFIX)

export type ImportedToml = {
  id: string
  /** The TOML text, normalized (see normalizeToml). */
  text: string
  /** [zkevm] name and version, for labels. */
  name: string
  version: string | null
  /** Where it came from: a file name, or "pasted". */
  source: string
  importedAt: string
}

type ImportsState = {
  imports: Record<string, ImportedToml>
  /** False when the browser's storage is full (the import then isn't kept). */
  add: (entry: ImportedToml) => boolean
  remove: (id: string) => void
}

export const IMPORTS_KEY = 'soundcalc-studio:imports'

/** Line endings and a byte-order mark differ between editors; the content doesn't. */
export const normalizeToml = (text: string) => text.replace(/^﻿/, '').replace(/\r\n?/g, '\n')

/** "import:" + the first 64 bits of the text's SHA-256, in hex. */
export async function importIdOf(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  const hex = [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('')
  return IMPORT_PREFIX + hex.slice(0, 16)
}

// localStorage holds about 5 MB per site and throws when it's full. The
// default storage would let that error escape; this one records it, so
// add() can report it instead of pretending the import was kept.
let writeFailed = false
const guardedStorage: StateStorage = {
  getItem: (name) => localStorage.getItem(name),
  setItem: (name, value) => {
    try {
      localStorage.setItem(name, value)
      writeFailed = false
    } catch {
      writeFailed = true
    }
  },
  removeItem: (name) => localStorage.removeItem(name),
}

export const useImports = create<ImportsState>()(
  persist(
    (set, get) => ({
      imports: {},
      add: (entry) => {
        if (get().imports[entry.id]) return true // same text: already here
        const before = get().imports
        set({ imports: { ...before, [entry.id]: entry } })
        if (writeFailed) {
          set({ imports: before })
          return false
        }
        return true
      },
      remove: (id) =>
        set((s) => {
          const { [id]: _removed, ...rest } = s.imports
          return { imports: rest }
        }),
    }),
    {
      name: IMPORTS_KEY,
      storage: createJSONStorage(() => guardedStorage),
      version: 1,
    },
  ),
)

// Another tab imported or deleted a file: read the list again (see
// scenarios/store.ts for why).
window.addEventListener('storage', (event) => {
  if (event.key === IMPORTS_KEY || event.key === null) void useImports.persist.rehydrate()
})

// Imports seen only for this visit: a shared link's TOML, shown read-only.
// Nothing is written to the recipient's browser unless they open a copy.
const sessionImports = new Map<string, ImportedToml>()
export const rememberForSession = (entry: ImportedToml) => sessionImports.set(entry.id, entry)

export function findImport(id: string): ImportedToml | undefined {
  return useImports.getState().imports[id] ?? sessionImports.get(id)
}

/** The text of an imported base, for the engine queries. */
export function importedText(id: string): string {
  const entry = findImport(id)
  if (!entry) throw new Error('This imported TOML isn’t in this browser (it was deleted, or saved elsewhere).')
  return entry.text
}
