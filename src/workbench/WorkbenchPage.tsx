// The workbench: the user's working scenario, editable. A toolbar (preset
// picker, saves, share) above the three scenario panes.

import { SavesMenu } from '@/saves/SavesMenu'
import { ShareButton } from '@/share/ShareButton'
import { WorkingScenarioProvider } from '@/state/ScenarioProviders'
import { PresetPicker } from './PresetPicker'
import { ScenarioPanes } from './ScenarioPanes'

export function WorkbenchPage() {
  return (
    <WorkingScenarioProvider>
      <div className="flex flex-col lg:h-full">
        <div className="flex items-center gap-4 border-b border-border px-4 py-2">
          <PresetPicker />
          <div className="ml-auto flex gap-2">
            <SavesMenu />
            <ShareButton />
          </div>
        </div>
        <ScenarioPanes />
      </div>
    </WorkingScenarioProvider>
  )
}
