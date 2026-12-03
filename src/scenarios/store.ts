// Saved scenarios: named copies of a zkVM plus edits, kept in this browser.
//
// A separate store and localStorage key from the workbench's autosave, with
// its own format version, so either can change shape without touching the
// other. Only inputs are saved (zkVM, edits, name, soundcalc commit); the
// numbers are always recomputed.

import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import { engine } from '@/engine/client'
import type { Overrides } from '@/state/scenario'

export type SavedScenario = {
  /** Random and permanent; names can repeat and change. */
  id: string
  name: string
  presetId: string
  overrides: Overrides
  /** "repo@commit" of the soundcalc running when it was last saved, if known. */
  soundcalc: string | null
  createdAt: string
  updatedAt: string
}

type ScenarioInput = Pick<SavedScenario, 'name' | 'presetId' | 'overrides'>

type ScenariosState = {
  scenarios: SavedScenario[]
  add: (input: ScenarioInput) => SavedScenario
  update: (id: string, patch: Partial<ScenarioInput>) => void
  duplicate: (id: string) => SavedScenario | null
  remove: (id: string) => void
  /** Add scenarios from a backup: unknown ones are added, and for one already here the newer save wins. */
  merge: (incoming: SavedScenario[]) => { added: number; updated: number }
}

export const SCENARIOS_KEY = 'soundcalc-studio:scenarios'

function currentSoundcalc(): string | null {
  const status = engine.getStatus()
  return status.stage === 'ready' ? `${status.source.repo}@${status.source.commit}` : null
}

export const useScenarios = create<ScenariosState>()(
  persist(
    (set, get) => ({
      scenarios: [],

      add: (input) => {
        const now = new Date().toISOString()
        // crypto.randomUUID: built into browsers (on https and localhost).
        const scenario = {
          ...input,
          id: crypto.randomUUID(),
          soundcalc: currentSoundcalc(),
          createdAt: now,
          updatedAt: now,
        }
        set((s) => ({ scenarios: [...s.scenarios, scenario] }))
        return scenario
      },

      update: (id, patch) =>
        set((s) => ({
          scenarios: s.scenarios.map((sc) =>
            sc.id !== id
              ? sc
              : {
                  ...sc,
                  ...patch,
                  // A rename keeps the commit; new edits record the running one.
                  soundcalc: patch.overrides || patch.presetId ? currentSoundcalc() : sc.soundcalc,
                  updatedAt: new Date().toISOString(),
                },
          ),
        })),

      duplicate: (id) => {
        const original = get().scenarios.find((sc) => sc.id === id)
        if (!original) return null
        return get().add({
          name: `${original.name} (copy)`,
          presetId: original.presetId,
          overrides: original.overrides,
        })
      },

      remove: (id) => set((s) => ({ scenarios: s.scenarios.filter((sc) => sc.id !== id) })),

      merge: (incoming) => {
        let added = 0
        let updated = 0
        const byId = new Map(get().scenarios.map((sc) => [sc.id, sc]))
        for (const scenario of incoming) {
          const existing = byId.get(scenario.id)
          if (!existing) added++
          else if (scenario.updatedAt > existing.updatedAt) updated++
          else continue
          byId.set(scenario.id, scenario)
        }
        set({ scenarios: [...byId.values()] })
        return { added, updated }
      },
    }),
    {
      name: SCENARIOS_KEY,
      storage: createJSONStorage(() => localStorage),
      version: 1,
      partialize: (s) => ({ scenarios: s.scenarios }),
    },
  ),
)

// Several tabs: each holds the list in memory and writes the whole list
// back on every change. Without this, a tab with an old list would erase a
// scenario another tab just saved. The browser fires "storage" in every
// OTHER tab of this site when localStorage changes; those tabs re-read it.
// (key is null when all of the site's storage was cleared.)
window.addEventListener('storage', (event) => {
  if (event.key === SCENARIOS_KEY || event.key === null) void useScenarios.persist.rehydrate()
})
