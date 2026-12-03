// The two scenario providers (see scenario-context.ts for the why).

import { type ReactNode, useMemo, useState } from 'react'
import type { Overrides } from './scenario'
import { ScenarioContext, type ScenarioView } from './scenario-context'
import { useStudio } from './studio'

/** The user's working scenario: read from and written to the store. */
export function WorkingScenarioProvider({ children }: { children: ReactNode }) {
  const presetId = useStudio((s) => s.presetId)
  const overrides = useStudio((s) => s.overrides)
  const selectedCircuit = useStudio((s) => s.selectedCircuit)
  const selectCircuit = useStudio((s) => s.selectCircuit)
  const setParam = useStudio((s) => s.setParam)
  const resetParam = useStudio((s) => s.resetParam)
  const setParams = useStudio((s) => s.setParams)
  const resetCircuit = useStudio((s) => s.resetCircuit)

  // Context compares its value by identity: a new object on every render
  // would re-render every consumer every time. useMemo keeps the same
  // object until one of its parts actually changes.
  const value = useMemo<ScenarioView>(
    () => ({
      presetId,
      overrides,
      selectedCircuit,
      selectCircuit,
      edit: { setParam, resetParam, setParams, resetCircuit },
    }),
    [presetId, overrides, selectedCircuit, selectCircuit, setParam, resetParam, setParams, resetCircuit],
  )
  return <ScenarioContext.Provider value={value}>{children}</ScenarioContext.Provider>
}

/**
 * A fixed scenario (e.g. from a share link): read-only. Only the selected
 * circuit can change, and that stays local to this view.
 */
export function FixedScenarioProvider({
  presetId,
  overrides,
  initialCircuit,
  children,
}: {
  presetId: string
  overrides: Overrides
  initialCircuit: string | null
  children: ReactNode
}) {
  const [selectedCircuit, setSelectedCircuit] = useState(initialCircuit)
  const value = useMemo<ScenarioView>(
    () => ({ presetId, overrides, selectedCircuit, selectCircuit: setSelectedCircuit, edit: null }),
    [presetId, overrides, selectedCircuit],
  )
  return <ScenarioContext.Provider value={value}>{children}</ScenarioContext.Provider>
}
