// The user's choices: the single source of truth for "what am I looking at".
// Results are NOT stored here; they are derived from these choices by
// asking the engine (see engine/queries.ts).

import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import type { Overrides, ParamValue } from './scenario'

export type CircuitListView = 'compact' | 'detailed'
export type RoundTableView = 'numbers' | 'strip'

type StudioState = {
  presetId: string
  /** Edits on top of the preset: only the fields the user changed. */
  overrides: Overrides
  selectedCircuit: string | null
  circuitListView: CircuitListView
  roundTableView: RoundTableView
  selectPreset: (presetId: string) => void
  selectCircuit: (name: string) => void
  setParam: (circuit: string, key: string, value: ParamValue) => void
  resetParam: (circuit: string, key: string) => void
  resetCircuit: (circuit: string) => void
  /** Replace the working scenario (open a shared copy, restore a backup). */
  loadScenario: (scenario: { presetId: string; overrides: Overrides; selectedCircuit: string | null }) => void
  setCircuitListView: (view: CircuitListView) => void
  setRoundTableView: (view: RoundTableView) => void
}

/** localStorage key. Prefixed: every *.github.io site of this user shares the storage area. */
export const AUTOSAVE_KEY = 'soundcalc-studio:workbench'

export const useStudio = create<StudioState>()(
  // Autosave: persist() writes the fields picked by `partialize` to
  // localStorage after every change, and reads them back synchronously when
  // the page loads, before the first render.
  persist(
    (set) => ({
      presetId: 'zisk',
      overrides: {},
      selectedCircuit: null,
      circuitListView: 'compact',
      roundTableView: 'numbers',

      // A different zkVM has different circuits, so selection and edits are
      // cleared. (Saving edits as a scenario first comes in v1.)
      selectPreset: (presetId) => set({ presetId, overrides: {}, selectedCircuit: null }),
      selectCircuit: (selectedCircuit) => set({ selectedCircuit }),

      // State is never mutated in place: each update builds new objects, so
      // anything comparing old and new (React, Zustand selectors, TanStack
      // Query keys) can see that something changed.
      setParam: (circuit, key, value) =>
        set((s) => ({
          overrides: { ...s.overrides, [circuit]: { ...s.overrides[circuit], [key]: value } },
        })),
      resetParam: (circuit, key) =>
        set((s) => {
          const { [key]: _removed, ...rest } = s.overrides[circuit] ?? {}
          const overrides = { ...s.overrides, [circuit]: rest }
          if (Object.keys(rest).length === 0) delete overrides[circuit]
          return { overrides }
        }),
      resetCircuit: (circuit) =>
        set((s) => {
          const { [circuit]: _removed, ...overrides } = s.overrides
          return { overrides }
        }),

      loadScenario: ({ presetId, overrides, selectedCircuit }) => set({ presetId, overrides, selectedCircuit }),

      setCircuitListView: (circuitListView) => set({ circuitListView }),
      setRoundTableView: (roundTableView) => set({ roundTableView }),
    }),
    {
      name: AUTOSAVE_KEY,
      storage: createJSONStorage(() => localStorage),
      // Bump when the saved shape changes, and add a `migrate` function so
      // older saves are upgraded instead of discarded.
      version: 1,
      // The scenario and the view switches. Never results: they are always
      // recomputed, so a save can't hold stale numbers.
      partialize: (s) => ({
        presetId: s.presetId,
        overrides: s.overrides,
        selectedCircuit: s.selectedCircuit,
        circuitListView: s.circuitListView,
        roundTableView: s.roundTableView,
      }),
    },
  ),
)
