// "Which scenario is this part of the page showing?"
//
// The workbench shows the user's working scenario (from the Zustand store,
// editable). The share page shows a scenario from a link (read-only). The
// panes underneath are the same components: they ask useScenario() and
// don't know which one they got. Passing a value down to a whole subtree
// like this, without threading props through every level, is what React
// Context is for. The providers live in ScenarioProviders.tsx.

import { createContext, useContext } from 'react'
import { useDisplayedResult, useDisplayedWorstCase } from '@/engine/queries'
import type { Overrides, ParamValue } from './scenario'

export type ScenarioView = {
  presetId: string
  overrides: Overrides
  selectedCircuit: string | null
  selectCircuit: (name: string) => void
  /** Edit actions, or null when the scenario is read-only. */
  edit: {
    setParam: (circuit: string, key: string, value: ParamValue) => void
    resetParam: (circuit: string, key: string) => void
    setParams: (circuit: string, values: Record<string, ParamValue | undefined>) => void
    resetCircuit: (circuit: string) => void
  } | null
}

export const ScenarioContext = createContext<ScenarioView | null>(null)

export function useScenario(): ScenarioView {
  const scenario = useContext(ScenarioContext)
  if (!scenario) throw new Error('useScenario() must be used inside a scenario provider')
  return scenario
}

/** soundcalc's results for the scenario in context. */
export function useScenarioResult() {
  const { presetId, overrides, edit } = useScenario()
  return useDisplayedResult(presetId, overrides, { keepLastAccepted: edit !== null })
}

/** Worst-case sizes for the scenario in context. */
export function useScenarioWorstCase() {
  const { presetId, overrides, edit } = useScenario()
  return useDisplayedWorstCase(presetId, overrides, { keepLastAccepted: edit !== null })
}
