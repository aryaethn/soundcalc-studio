// The document model: the workbench is a draft; it may have been opened
// from a saved scenario, and it may differ from it ("unsaved changes").

import { useStudio } from '@/state/studio'
import { countEdits, editedParams, sameOverrides } from '@/state/overrides'
import { sameValue } from '@/workbench/params'
import { type SavedScenario, useScenarios } from './store'

export type OpenScenario = {
  /** The saved scenario the draft belongs to, or null for an unsaved draft. */
  scenario: SavedScenario | null
  /** Does the draft differ from it? (Always true for an unsaved draft with edits.) */
  dirty: boolean
}

function describe(
  draft: { presetId: string; overrides: Parameters<typeof sameOverrides>[0]; openScenarioId: string | null },
  scenarios: SavedScenario[],
): OpenScenario {
  // A deleted scenario (maybe in another tab) leaves an unsaved draft.
  const scenario = scenarios.find((sc) => sc.id === draft.openScenarioId) ?? null
  if (!scenario) return { scenario: null, dirty: countEdits(draft.overrides) > 0 }
  return {
    scenario,
    dirty: scenario.presetId !== draft.presetId || !sameOverrides(scenario.overrides, draft.overrides),
  }
}

/** For components: re-renders when the draft or the saved scenarios change. */
export function useOpenScenario(): OpenScenario {
  const presetId = useStudio((s) => s.presetId)
  const overrides = useStudio((s) => s.overrides)
  const openScenarioId = useStudio((s) => s.openScenarioId)
  const scenarios = useScenarios((s) => s.scenarios)
  return describe({ presetId, overrides, openScenarioId }, scenarios)
}

/**
 * For event handlers: what replacing the draft right now would lose, as a
 * number of parameters (0 = nothing).
 */
export function unsavedChanges(): { count: number; scenarioName: string | null } {
  const draft = useStudio.getState()
  const { scenario, dirty } = describe(draft, useScenarios.getState().scenarios)
  if (!dirty) return { count: 0, scenarioName: scenario?.name ?? null }
  if (!scenario || scenario.presetId !== draft.presetId)
    return { count: Math.max(countEdits(draft.overrides), 1), scenarioName: scenario?.name ?? null }
  const changed = editedParams(scenario.overrides, draft.overrides).filter(
    ({ circuit, key }) => !sameValue(scenario.overrides[circuit]?.[key], draft.overrides[circuit]?.[key]),
  ).length
  return { count: Math.max(changed, 1), scenarioName: scenario.name }
}
