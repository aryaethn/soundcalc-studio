// "Export": a scenario as a soundcalc TOML file, or as soundcalc's own
// report. The button is in the page's bundle; the popover's contents (and
// the TOML writer's work) load on intent, like Share.

import { lazy, Suspense, useState } from 'react'
import { FileDown } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Popover, PopoverTrigger } from '@/components/ui/popover'
import { baseName, useBase } from '@/imports/bases'
import { useOpenScenario } from '@/scenarios/open'
import { countEdits } from '@/state/overrides'
import { useStudio } from '@/state/studio'
import type { ExportScenario } from './ExportTomlPanel'

const loadPanel = () => import('./ExportTomlPanel')
const ExportTomlPanel = lazy(() => loadPanel().then((m) => ({ default: m.ExportTomlPanel })))

/**
 * Without `scenario`, exports the workbench's working scenario. `iconOnly`:
 * a compact icon button (table rows), with `label` as its accessible name.
 */
export function ExportTomlButton({
  scenario,
  label = 'Export',
  iconOnly = false,
}: {
  scenario?: ExportScenario
  label?: string
  iconOnly?: boolean
}) {
  const [open, setOpen] = useState(false)
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        render={<Button size={iconOnly ? 'icon-sm' : 'sm'} variant="ghost" />}
        aria-label={iconOnly ? label : undefined}
        onPointerEnter={() => void loadPanel()}
        onFocus={() => void loadPanel()}
      >
        <FileDown aria-hidden />
        {!iconOnly && label}
      </PopoverTrigger>
      {open && (
        <Suspense fallback={null}>{scenario ? <ExportTomlPanel scenario={scenario} /> : <WorkingExport />}</Suspense>
      )}
    </Popover>
  )
}

/** The working scenario, named after its saved scenario, or its zkVM. */
function WorkingExport() {
  const presetId = useStudio((s) => s.presetId)
  const overrides = useStudio((s) => s.overrides)
  const { scenario } = useOpenScenario()
  const base = baseName(useBase(presetId), presetId).replace(' (imported)', '')
  const edits = countEdits(overrides)
  const name = scenario?.name ?? (edits ? `${base} edited` : base)
  return <ExportTomlPanel scenario={{ presetId, overrides, name }} />
}
