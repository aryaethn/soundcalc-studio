// The guided tour's state (decisions 30e–30g). In the first download: it
// decides on load whether to start the tour, and gives the workbench back
// if a tour was interrupted. The tour itself (steps, popover) loads only
// when it starts.
//
// Borrowing the workbench (30f): the tour shows DummyWHIR in the real
// workbench. Before it starts, the user's draft (zkVM, edits, selected
// circuit, open scenario) is put aside in localStorage, and loaded back
// when the tour ends, is skipped, or (if the tab was closed mid-tour) on
// the next visit. Nothing of theirs is lost, so the tour asks nothing.

import { create } from 'zustand'
import { SCENARIOS_KEY } from '@/scenarios/store'
import { AUTOSAVE_KEY, useStudio } from '@/state/studio'

export const LEARN_KEY = 'soundcalc-studio:learn'
const RETURN_KEY = 'soundcalc-studio:tour-return'

/**
 * A first visit: nothing of this site in the browser yet. Read once, when
 * this module loads, before anything is saved.
 */
export const FIRST_VISIT =
  localStorage.getItem(LEARN_KEY) === null &&
  localStorage.getItem(AUTOSAVE_KEY) === null &&
  localStorage.getItem(SCENARIOS_KEY) === null

type TourState = { active: boolean; step: number; setStep: (step: number) => void }

export const useTour = create<TourState>()((set) => ({
  active: false,
  step: 0,
  setStep: (step) => set({ step }),
}))

export function startTour() {
  localStorage.setItem(LEARN_KEY, JSON.stringify({ tourSeen: true }))
  // Keep the first copy if one is already there (a tour restarted mid-way).
  if (localStorage.getItem(RETURN_KEY) === null) {
    const { presetId, overrides, selectedCircuit, openScenarioId } = useStudio.getState()
    localStorage.setItem(RETURN_KEY, JSON.stringify({ presetId, overrides, selectedCircuit, openScenarioId }))
  }
  useTour.setState({ active: true, step: 0 })
}

/** Skip or finish: the workbench goes back to what it was. */
export function endTour() {
  useTour.setState({ active: false, step: 0 })
  giveBackWorkbench()
}

/** Loads the draft the tour put aside, if there is one. */
export function giveBackWorkbench() {
  const saved = localStorage.getItem(RETURN_KEY)
  if (saved === null) return
  localStorage.removeItem(RETURN_KEY)
  try {
    useStudio.getState().loadScenario(JSON.parse(saved))
  } catch {
    // A damaged copy: keep whatever the workbench has.
  }
}
