// The "TOML" popover's contents: download the scenario as a soundcalc TOML
// file, or copy it. Loaded on demand (see ExportTomlButton).

import { useMemo, useState } from 'react'
import { Copy, Download } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { PopoverContent, PopoverDescription, PopoverTitle } from '@/components/ui/popover-content'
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
      <PopoverTitle>Export as soundcalc TOML</PopoverTitle>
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
    </PopoverContent>
  )
}
