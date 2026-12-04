// The workbench: the user's working scenario, editable. A toolbar (zkVM
// picker, scenario save controls, import/export, backup, share) above the
// three panes. A TOML file dropped anywhere on it is imported.

import { ImportButton, ImportHost } from '@/imports/ImportHost'
import { SavesMenu } from '@/saves/SavesMenu'
import { ScenarioBar } from '@/scenarios/ScenarioBar'
import { ExportTomlButton } from '@/export/ExportTomlButton'
import { ShareButton } from '@/share/ShareButton'
import { WorkingScenarioProvider } from '@/state/ScenarioProviders'
import { PresetPicker } from './PresetPicker'
import { ScenarioPanes } from './ScenarioPanes'

export function WorkbenchPage() {
  return (
    <WorkingScenarioProvider>
      <ImportHost>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-border px-4 py-2">
          <PresetPicker />
          <ScenarioBar />
          <div className="ml-auto flex shrink-0 gap-2" data-tour="toolbar">
            <ImportButton />
            <ExportTomlButton />
            <SavesMenu />
            <ShareButton />
          </div>
        </div>
        <ScenarioPanes />
      </ImportHost>
    </WorkingScenarioProvider>
  )
}
