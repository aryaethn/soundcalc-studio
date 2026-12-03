// The workbench's document controls: which saved scenario the draft
// belongs to, whether it has unsaved changes, and Save / Save as new.
//
// Code splitting: the "Save as" form is a popover whose contents load on
// intent, like Share and Backup.

import { lazy, Suspense, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { ChartSpline, Columns3, Save } from 'lucide-react'
import { Button, buttonVariants } from '@/components/ui/button'
import { Popover, PopoverTrigger } from '@/components/ui/popover'
import { usePresets } from '@/engine/queries'
import { countEdits } from '@/state/overrides'
import { useStudio } from '@/state/studio'
import { useOpenScenario } from './open'
import { useScenarios } from './store'

const loadPanel = () => import('./SaveAsPanel')
const SaveAsPanel = lazy(() => loadPanel().then((m) => ({ default: m.SaveAsPanel })))

export function ScenarioBar() {
  const { scenario, dirty } = useOpenScenario()
  const presetId = useStudio((s) => s.presetId)
  const overrides = useStudio((s) => s.overrides)
  const selectedCircuit = useStudio((s) => s.selectedCircuit)
  const presetName = usePresets().data?.find((p) => p.id === presetId)?.name ?? presetId
  const [saveAsOpen, setSaveAsOpen] = useState(false)
  const [message, setMessage] = useState('')

  function save() {
    if (!scenario) return
    useScenarios.getState().update(scenario.id, { presetId, overrides })
    setMessage(`Saved “${scenario.name}”.`)
  }

  function saveAs(name: string) {
    const saved = useScenarios.getState().add({ name, presetId, overrides })
    useStudio.getState().setOpenScenario(saved.id)
    setSaveAsOpen(false)
    setMessage(`Saved as “${saved.name}”.`)
  }

  const edits = countEdits(overrides)
  const suggestedName = `${presetName}${edits ? ` – ${edits} edit${edits === 1 ? '' : 's'}` : ''}`

  return (
    <div className="flex min-w-0 items-center gap-2 text-sm">
      <span className="min-w-0 truncate" data-testid="scenario-name">
        {scenario ? (
          <>
            <span className="font-medium">{scenario.name}</span>
            <span className="text-muted-foreground"> · {dirty ? 'unsaved changes' : 'saved'}</span>
          </>
        ) : (
          <span className="text-muted-foreground">Unsaved draft</span>
        )}
      </span>
      {scenario && (
        <Button size="sm" variant="outline" disabled={!dirty} onClick={save}>
          <Save aria-hidden />
          Save
        </Button>
      )}
      <Popover
        open={saveAsOpen}
        onOpenChange={(next) => {
          setSaveAsOpen(next)
          if (next) setMessage('')
        }}
      >
        <PopoverTrigger
          render={<Button size="sm" variant={scenario ? 'ghost' : 'outline'} />}
          onPointerEnter={() => void loadPanel()}
          onFocus={() => void loadPanel()}
        >
          {!scenario && <Save aria-hidden />}
          {scenario ? 'Save as new…' : 'Save…'}
        </PopoverTrigger>
        {saveAsOpen && (
          <Suspense fallback={null}>
            <SaveAsPanel suggestedName={suggestedName} onSave={saveAs} />
          </Suspense>
        )}
      </Popover>
      <Link
        to="/compare"
        search={{ c: `p.${presetId},working` }}
        className={buttonVariants({ size: 'sm', variant: 'ghost' })}
      >
        <Columns3 aria-hidden />
        Compare with preset
      </Link>
      <Link
        to="/sweep"
        search={selectedCircuit ? { circuit: selectedCircuit } : {}}
        className={buttonVariants({ size: 'sm', variant: 'ghost' })}
      >
        <ChartSpline aria-hidden />
        Sweep
      </Link>
      {/* Announced politely; also a visible confirmation. */}
      <span role="status" className="text-xs text-muted-foreground">
        {!dirty && message}
      </span>
    </div>
  )
}
