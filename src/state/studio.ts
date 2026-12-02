// The user's choices: the single source of truth for "what am I looking at".
// Results are NOT stored here; they are derived from these choices by
// asking the engine (see engine/queries.ts).

import { create } from 'zustand'

type StudioState = {
  presetId: string
  selectedCircuit: string | null
  selectPreset: (presetId: string) => void
  selectCircuit: (name: string) => void
}

export const useStudio = create<StudioState>()((set) => ({
  presetId: 'zisk',
  selectedCircuit: null,
  // A different zkVM has different circuits, so the selection is cleared.
  selectPreset: (presetId) => set({ presetId, selectedCircuit: null }),
  selectCircuit: (selectedCircuit) => set({ selectedCircuit }),
}))
