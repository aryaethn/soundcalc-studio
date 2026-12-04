// The user's choices: the single source of truth for "what am I looking at".
// Results are NOT stored here; they are derived from these choices by
// asking the engine (see engine/queries.ts).

import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import type { Overrides, ParamValue } from './scenario'

export type CircuitListView = 'compact' | 'detailed'
export type RoundTableView = 'numbers' | 'strip'

type StudioState = {
  /** The base: a preset's id ("zisk") or an imported file's ("import:3f9a…"). */
  presetId: string
  /** Edits on top of the preset: only the fields the user changed. */
  overrides: Overrides
  selectedCircuit: string | null
  /**
   * The saved scenario this draft was opened from (or last saved as), or
   * null for an unsaved draft. "Save" writes back to it.
   */
  openScenarioId: string | null
  circuitListView: CircuitListView
  roundTableView: RoundTableView
  selectPreset: (presetId: string) => void
  selectCircuit: (name: string) => void
  setParam: (circuit: string, key: string, value: ParamValue) => void
  resetParam: (circuit: string, key: string) => void
  /**
   * Several keys of one section at once (a round added to every per-round
   * list): one update, so nothing ever sees the lists half changed.
   * undefined removes that key's edit.
   */
  setParams: (circuit: string, values: Record<string, ParamValue | undefined>) => void
  resetCircuit: (circuit: string) => void
  /** Replace the working scenario (open a saved one or a shared copy, restore a backup). */
  loadScenario: (scenario: {
    presetId: string
    overrides: Overrides
    selectedCircuit: string | null
    openScenarioId?: string | null
  }) => void
  /** Link the draft to a saved scenario (after "Save as new"). */
  setOpenScenario: (id: string | null) => void
  setCircuitListView: (view: CircuitListView) => void
  setRoundTableView: (view: RoundTableView) => void
}

/** The zkVM a first visit (or a deleted import) starts with. */
export const DEFAULT_PRESET = 'zisk'

/** localStorage key. Prefixed: every *.github.io site of this user shares the storage area. */
export const AUTOSAVE_KEY = 'soundcalc-studio:workbench'

export const useStudio = create<StudioState>()(
  // Autosave: persist() writes the fields picked by `partialize` to
  // localStorage after every change, and reads them back synchronously when
  // the page loads, before the first render.
  persist(
    (set) => ({
      presetId: DEFAULT_PRESET,
      overrides: {},
      selectedCircuit: null,
      openScenarioId: null,
      circuitListView: 'compact',
      roundTableView: 'numbers',

      // A different zkVM has different circuits, so selection and edits are
      // cleared, and the draft is a new, unsaved one.
      selectPreset: (presetId) => set({ presetId, overrides: {}, selectedCircuit: null, openScenarioId: null }),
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
      setParams: (circuit, values) =>
        set((s) => {
          const fields = { ...s.overrides[circuit] }
          for (const [key, value] of Object.entries(values)) {
            if (value === undefined) delete fields[key]
            else fields[key] = value
          }
          const overrides = { ...s.overrides, [circuit]: fields }
          if (Object.keys(fields).length === 0) delete overrides[circuit]
          return { overrides }
        }),
      resetCircuit: (circuit) =>
        set((s) => {
          const { [circuit]: _removed, ...overrides } = s.overrides
          return { overrides }
        }),

      loadScenario: ({ presetId, overrides, selectedCircuit, openScenarioId = null }) =>
        set({ presetId, overrides, selectedCircuit, openScenarioId }),
      setOpenScenario: (openScenarioId) => set({ openScenarioId }),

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
        openScenarioId: s.openScenarioId,
        circuitListView: s.circuitListView,
        roundTableView: s.roundTableView,
      }),
    },
  ),
)
