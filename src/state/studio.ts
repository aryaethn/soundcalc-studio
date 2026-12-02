// The user's choices: the single source of truth for "what am I looking at".
// Results are NOT stored here; they are derived from these choices by
// asking the engine (see engine/queries.ts).

import { create } from 'zustand'

export type CircuitListView = 'compact' | 'detailed'
export type RoundTableView = 'numbers' | 'strip'

type StudioState = {
  presetId: string
  selectedCircuit: string | null
  circuitListView: CircuitListView
  roundTableView: RoundTableView
  selectPreset: (presetId: string) => void
  selectCircuit: (name: string) => void
  setCircuitListView: (view: CircuitListView) => void
  setRoundTableView: (view: RoundTableView) => void
}

export const useStudio = create<StudioState>()((set) => ({
  presetId: 'zisk',
  selectedCircuit: null,
  circuitListView: 'compact',
  roundTableView: 'numbers',
  // A different zkVM has different circuits, so the selection is cleared.
  selectPreset: (presetId) => set({ presetId, selectedCircuit: null }),
  selectCircuit: (selectedCircuit) => set({ selectedCircuit }),
  setCircuitListView: (circuitListView) => set({ circuitListView }),
  setRoundTableView: (roundTableView) => set({ roundTableView }),
}))
