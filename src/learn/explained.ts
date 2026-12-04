// Which round the "why this number" panel explains. A small store rather
// than component state: the tour opens the panel on the limiting round.

import { create } from 'zustand'

type Explained = {
  circuit: string | null
  round: string | null
  explain: (circuit: string, round: string | null) => void
}

export const useExplained = create<Explained>()((set) => ({
  circuit: null,
  round: null,
  explain: (circuit, round) => set({ circuit, round }),
}))
