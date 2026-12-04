// "Export" on a chart (decision 29g): SVG or PNG, light or dark. The button
// is in the page's bundle; the menu and the exporter (with its font) load
// on intent.

import { lazy, Suspense, useState } from 'react'
import { Download } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Popover, PopoverTrigger } from '@/components/ui/popover'
import type { ChartExportSpec } from './chart-export'

const loadPanel = () => import('./ExportChartPanel')
const ExportChartPanel = lazy(() => loadPanel().then((m) => ({ default: m.ExportChartPanel })))

export type ChartExport = {
  /** Accessible name and the menu's title, e.g. "Export the chart". */
  label: string
  /** The chart's <svg> on the page, found when exporting. */
  svg: () => SVGSVGElement | null
  /** Built when exporting, from the data the page holds then. */
  spec: () => ChartExportSpec
}

export function ExportChartButton(props: ChartExport) {
  const [open, setOpen] = useState(false)
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        render={<Button size="xs" variant="ghost" />}
        aria-label={props.label}
        onPointerEnter={() => void loadPanel()}
        onFocus={() => void loadPanel()}
      >
        <Download aria-hidden />
        Export
      </PopoverTrigger>
      {open && (
        <Suspense fallback={null}>
          <ExportChartPanel {...props} />
        </Suspense>
      )}
    </Popover>
  )
}
