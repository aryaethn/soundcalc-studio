// The chart export menu's contents. Loaded on demand (ExportChartButton).

import { useState } from 'react'
import { Download } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { PopoverContent, PopoverDescription, PopoverTitle } from '@/components/ui/popover-content'
import { downloadFile } from '@/lib/download'
import { chartSvg, svgToPng } from './chart-export'
import type { ChartExport } from './ExportChartButton'

export function ExportChartPanel({ label, svg, spec }: ChartExport) {
  // Light by default: papers and posts are white (decision 29e).
  const [dark, setDark] = useState(false)
  const [status, setStatus] = useState('')

  async function save(format: 'svg' | 'png') {
    const element = svg()
    if (!element) return setStatus('The chart isn’t on the page yet.')
    setStatus('Preparing…')
    try {
      const chart = spec()
      const made = await chartSvg(element, chart, dark ? 'dark' : 'light')
      if (format === 'svg') downloadFile(made.svg, `${chart.fileName}.svg`, 'image/svg+xml')
      else downloadFile(await svgToPng(made.svg, made.width, made.height), `${chart.fileName}.png`, 'image/png')
      setStatus('')
    } catch (error) {
      setStatus(`Couldn’t export: ${error instanceof Error ? error.message : String(error)}`)
    }
  }

  return (
    <PopoverContent align="end" className="w-72">
      <PopoverTitle>{label}</PopoverTitle>
      <PopoverDescription>
        With its title, legend and the soundcalc commit. SVG for papers (scales without blurring), PNG for posts and
        slides (twice the screen’s resolution).
      </PopoverDescription>
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={dark}
          onChange={(e) => setDark(e.target.checked)}
          className="size-4 accent-primary"
        />
        Dark background
      </label>
      <div className="flex gap-2">
        <Button size="sm" variant="outline" onClick={() => void save('svg')}>
          <Download aria-hidden />
          SVG
        </Button>
        <Button size="sm" variant="outline" onClick={() => void save('png')}>
          <Download aria-hidden />
          PNG
        </Button>
      </div>
      <p role="status" className="text-xs">
        {status}
      </p>
    </PopoverContent>
  )
}
