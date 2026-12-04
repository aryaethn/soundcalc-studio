// The "Export" popover's contents: the scenario as a soundcalc TOML file
// (download or copy), and soundcalc's own markdown report for it. Loaded
// on demand (see ExportTomlButton).

import { useMemo, useState } from 'react'
import { Copy, Download } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { PopoverContent, PopoverDescription, PopoverTitle } from '@/components/ui/popover-content'
import { sizeEngine } from '@/engine/client'
import { useEngineStatus, usePresetToml } from '@/engine/queries'
import { downloadFile } from '@/lib/download'
import type { Overrides } from '@/state/scenario'
import { exportToml } from './toml-export'

export type ExportScenario = { presetId: string; overrides: Overrides; name: string }

export function ExportTomlPanel({ scenario }: { scenario: ExportScenario }) {
  const base = usePresetToml(scenario.presetId)
  const status = useEngineStatus()
  const commit = status.stage === 'ready' ? status.source.commit : null
  const [copied, setCopied] = useState<'idle' | 'copied' | 'failed'>('idle')

  const exported = useMemo(() => {
    if (base.data === undefined) return null
    try {
      return exportToml(base.data, scenario.overrides, { name: scenario.name, commit })
    } catch (error) {
      return error instanceof Error ? error : new Error(String(error))
    }
  }, [base.data, scenario, commit])

  async function copy(text: string) {
    try {
      await navigator.clipboard.writeText(text)
      setCopied('copied')
    } catch {
      setCopied('failed')
    }
  }

  return (
    <PopoverContent align="end" className="w-80">
      <PopoverTitle>soundcalc TOML</PopoverTitle>
      <PopoverDescription>
        The file soundcalc computed these numbers from, ready to run with soundcalc or commit upstream.
      </PopoverDescription>
      {base.error && <p className="text-sm text-destructive">{base.error.message}</p>}
      {exported instanceof Error && <p className="text-sm text-destructive">{exported.message}</p>}
      {exported && !(exported instanceof Error) && (
        <>
          <p className="text-xs text-muted-foreground">
            {exported.preserved
              ? 'Only the edited values are rewritten: comments and formatting are kept.'
              : 'Rewritten from the parsed values: this file’s layout couldn’t be edited in place, so comments were dropped.'}
          </p>
          <div className="flex gap-2">
            <Button size="sm" onClick={() => downloadFile(exported.text, exported.fileName, 'application/toml')}>
              <Download aria-hidden />
              Download {exported.fileName}
            </Button>
            <Button size="sm" variant="outline" onClick={() => void copy(exported.text)}>
              <Copy aria-hidden />
              Copy
            </Button>
          </div>
        </>
      )}
      <p role="status" className="text-xs">
        {copied === 'copied' && 'Copied to the clipboard.'}
        {copied === 'failed' && 'Couldn’t copy automatically; use Download instead.'}
      </p>
      {exported && !(exported instanceof Error) && (
        <Report toml={exported.text} fileName={exported.fileName.replace(/\.toml$/, '.md')} />
      )}
    </PopoverContent>
  )
}

/**
 * soundcalc's own report for this scenario (decision 29f): the markdown its
 * main.py writes to reports/<zkvm>.md, made by the same function. Run by the
 * background worker: it includes worst-case sizes, the slow part.
 */
function Report({ toml, fileName }: { toml: string; fileName: string }) {
  const [state, setState] = useState<{ stage: 'idle' | 'working' } | { stage: 'failed'; error: string }>({
    stage: 'idle',
  })

  async function download() {
    setState({ stage: 'working' })
    try {
      const markdown = await sizeEngine.request({ type: 'report', toml })
      downloadFile(markdown, fileName, 'text/markdown')
      setState({ stage: 'idle' })
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      setState({ stage: 'failed', error: message.trim().split('\n').at(-1) ?? message })
    }
  }

  return (
    <div className="flex flex-col gap-2 border-t border-border pt-2.5">
      <p className="font-medium">soundcalc report</p>
      <p className="text-xs text-muted-foreground">
        The markdown report soundcalc itself writes: parameters, proof sizes and every round’s bits, per circuit.
      </p>
      <Button size="sm" variant="outline" disabled={state.stage === 'working'} onClick={() => void download()}>
        <Download aria-hidden />
        {state.stage === 'working' ? 'Preparing the report…' : `Download ${fileName}`}
      </Button>
      {state.stage === 'failed' && (
        <p role="alert" className="text-xs text-destructive">
          {state.error}
        </p>
      )}
    </div>
  )
}
