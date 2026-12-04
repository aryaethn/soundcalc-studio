// Charts as SVG and PNG files (decisions 29d, 29e). Loaded only on export.
//
// The charts on screen are SVG, but their look comes from the page: Tailwind
// classes, theme variables (--status-meets), the IBM Plex font. A saved SVG
// file has none of that. So the export:
//   1. reads each element's COMPUTED style (what the browser actually
//      uses), under the chosen theme;
//   2. writes it into a copy of the chart as plain SVG styles, with colors
//      as #rrggbb plus an opacity (understood by every SVG tool, unlike the
//      page's oklch() colors);
//   3. adds what sits outside the chart on screen: title, caption, legend,
//      notes;
//   4. embeds the font, so the file looks the same anywhere.
// PNG: that SVG, drawn onto a canvas at twice its size.
//
// The theme: to read the light colors while the page is dark (or the
// reverse), the `dark` class is switched, the styles read, and the class
// switched back, all in one go of JavaScript. The browser paints only
// between tasks, so the page never shows the other theme.

import plexUrl from '@fontsource-variable/ibm-plex-sans/files/ibm-plex-sans-latin-wght-normal.woff2?url'

export type ExportTheme = 'light' | 'dark'

export type Swatch =
  | {
      shape: 'rect' | 'dot' | 'ring' | 'line' | 'dashed'
      /** Any CSS color, theme variables included: 'var(--status-meets)'. */
      color: string
      alpha?: number | Record<ExportTheme, number>
    }
  | { shape: 'gradient'; stops: Record<ExportTheme, string[]>; from: string; to: string }

export type ChartExportSpec = {
  title: string
  /** One line under the title: zkVM, circuit, soundcalc commit. */
  caption: string
  legend?: { label: string; swatch: Swatch }[]
  /** Lines under the chart. */
  notes?: string[]
  /** File name without extension. */
  fileName: string
}

const SVG_NS = 'http://www.w3.org/2000/svg'
const PAD = 16
const FONT = "'IBM Plex Sans Variable', sans-serif"

/** Computed properties that decide how an SVG element looks. */
const STYLE_PROPS = [
  'fill',
  'fill-opacity',
  'stroke',
  'stroke-opacity',
  'stroke-width',
  'stroke-dasharray',
  'stroke-linecap',
  'stroke-linejoin',
  'opacity',
  'font-family',
  'font-size',
  'font-weight',
  'font-variant-numeric',
  'text-anchor',
  'dominant-baseline',
  'paint-order',
  'visibility',
  'display',
  // visx wraps each tick label in a tiny <svg> that must not clip it.
  'overflow',
] as const
const COLOR_PROPS = new Set(['fill', 'stroke'])

export async function chartSvg(
  live: SVGSVGElement,
  spec: ChartExportSpec,
  theme: ExportTheme,
): Promise<{ svg: string; width: number; height: number }> {
  const fontCss = await embeddedFont()
  const width = live.width.baseVal.value
  const height = live.height.baseVal.value
  const liveElements = [live, ...live.querySelectorAll('*')]

  // ---- 1. Styles under the chosen theme (synchronous: no repaint) ----
  const root = document.documentElement
  const wasDark = root.classList.contains('dark')
  root.classList.toggle('dark', theme === 'dark')
  let styles: Map<string, string>[]
  let colors: { background: string; foreground: string; muted: string }
  let legend: { label: string; swatch: Swatch; resolved: string[] }[]
  try {
    styles = liveElements.map((element) => {
      const computed = getComputedStyle(element)
      const own = new Map<string, string>()
      for (const prop of STYLE_PROPS) own.set(prop, computed.getPropertyValue(prop))
      // Colors computed in JavaScript (the heatmap's cells) can't be
      // re-read under another theme; the chart supplies both.
      const themed = element.getAttribute(`data-export-fill-${theme}`)
      if (themed) own.set('fill', themed)
      return own
    })
    colors = {
      background: resolveColor('var(--background)'),
      foreground: resolveColor('var(--foreground)'),
      muted: resolveColor('var(--muted-foreground)'),
    }
    legend = (spec.legend ?? []).map((item) => ({
      ...item,
      resolved: item.swatch.shape === 'gradient' ? item.swatch.stops[theme] : [resolveColor(item.swatch.color)],
    }))
  } finally {
    root.classList.toggle('dark', wasDark)
  }

  // ---- 2. A copy with the styles written in ----
  const copy = live.cloneNode(true) as SVGSVGElement
  const copies = [copy, ...copy.querySelectorAll('*')]
  copies.forEach((element, i) => {
    const declarations: string[] = []
    for (const [prop, value] of styles[i]) {
      if (!value) continue
      if (COLOR_PROPS.has(prop)) {
        // The color's own opacity (Tailwind's fill-x/12) times the element's.
        const { hex, alpha } = toHex(value)
        const opacity = alpha * Number(styles[i].get(`${prop}-opacity`) || 1)
        declarations.push(`${prop}:${hex}`)
        if (hex !== 'none' && opacity < 1) declarations.push(`${prop}-opacity:${round(opacity)}`)
      } else if (prop === 'font-family') {
        declarations.push(`font-family:${FONT}`)
      } else if (!(prop.endsWith('-opacity') && COLOR_PROPS.has(prop.replace('-opacity', '')))) {
        declarations.push(`${prop}:${value}`)
      }
    }
    element.setAttribute('style', declarations.join(';'))
    // The page's machinery means nothing in a file.
    for (const name of element.getAttributeNames()) {
      if (
        name === 'class' ||
        name === 'tabindex' ||
        name === 'role' ||
        name.startsWith('aria-') ||
        name.startsWith('data-')
      )
        element.removeAttribute(name)
    }
  })
  // Elements marked as screen-only (the cursor, focus rings) are dropped.
  liveElements.forEach((element, i) => {
    if (element.closest('[data-export="skip"]')) copies[i].remove()
  })

  // ---- 3. Title, caption, legend above; notes below ----
  const doc = document.implementation.createDocument(SVG_NS, 'svg', null)
  const out = doc.documentElement as unknown as SVGSVGElement
  const measure = textMeasurer()
  const outerWidth = width + 2 * PAD
  let y = PAD

  const text = (content: string, x: number, baseline: number, size: number, color: string, weight = 400) => {
    const t = doc.createElementNS(SVG_NS, 'text')
    t.setAttribute('x', String(x))
    t.setAttribute('y', String(baseline))
    t.setAttribute('style', `font-family:${FONT};font-size:${size}px;font-weight:${weight};fill:${toHex(color).hex}`)
    t.textContent = content
    return t
  }
  const parts: Element[] = []
  parts.push(text(spec.title, PAD, (y += 14), 14, colors.foreground, 600))
  parts.push(text(spec.caption, PAD, (y += 17), 11, colors.muted))
  y += 6

  // Legend items flow left to right and wrap at the chart's width.
  let x = PAD
  if (legend.length) y += 15
  for (const item of legend) {
    const swatchWidth = item.swatch.shape === 'gradient' ? 120 : 12
    const labelWidth = measure(item.label, 11)
    const itemWidth =
      item.swatch.shape === 'gradient'
        ? measure(item.swatch.from, 11) + 4 + swatchWidth + 4 + measure(item.swatch.to, 11) + 6 + labelWidth
        : swatchWidth + 5 + labelWidth
    if (x > PAD && x + itemWidth > PAD + width) {
      x = PAD
      y += 17
    }
    parts.push(...swatchElements(doc, item.swatch, item.resolved, x, y, measure, colors, theme))
    const labelX =
      item.swatch.shape === 'gradient'
        ? x + measure(item.swatch.from, 11) + 4 + swatchWidth + 4 + measure(item.swatch.to, 11) + 6
        : x + swatchWidth + 5
    parts.push(text(item.label, labelX, y, 11, colors.muted))
    x += itemWidth + 16
  }
  y += 10

  copy.setAttribute('x', String(PAD))
  copy.setAttribute('y', String(y))
  copy.removeAttribute('style')
  parts.push(doc.importNode(copy, true))
  y += height

  for (const note of spec.notes ?? []) {
    for (const line of wrap(note, width, 11, measure)) parts.push(text(line, PAD, (y += 15), 11, colors.muted))
  }
  y += PAD

  out.setAttribute('width', String(outerWidth))
  out.setAttribute('height', String(y))
  out.setAttribute('viewBox', `0 0 ${outerWidth} ${y}`)
  const defs = doc.createElementNS(SVG_NS, 'defs')
  const style = doc.createElementNS(SVG_NS, 'style')
  style.textContent = fontCss
  defs.append(style)
  const title = doc.createElementNS(SVG_NS, 'title')
  title.textContent = spec.title
  const background = doc.createElementNS(SVG_NS, 'rect')
  background.setAttribute('width', '100%')
  background.setAttribute('height', '100%')
  background.setAttribute('fill', toHex(colors.background).hex)
  out.append(title, defs, background, ...parts)

  const svg = '<?xml version="1.0" encoding="UTF-8"?>\n' + new XMLSerializer().serializeToString(out) + '\n'
  return { svg, width: outerWidth, height: y }
}

/** The SVG drawn onto a canvas at `scale` times its size, as a PNG. */
export async function svgToPng(svg: string, width: number, height: number, scale = 2): Promise<Blob> {
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }))
  try {
    const image = new Image()
    image.src = url
    // decode() waits until the image (and the font inside it) is ready to draw.
    await image.decode()
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(width * scale)
    canvas.height = Math.round(height * scale)
    canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height)
    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('The PNG could not be made.'))), 'image/png'),
    )
  } finally {
    URL.revokeObjectURL(url)
  }
}

// ---- Helpers ----

function swatchElements(
  doc: Document,
  swatch: Swatch,
  resolved: string[],
  x: number,
  baseline: number,
  measure: (text: string, size: number) => number,
  colors: { muted: string },
  theme: ExportTheme,
): Element[] {
  const el = (name: string, attrs: Record<string, string | number>) => {
    const e = doc.createElementNS(SVG_NS, name)
    for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v))
    return e
  }
  const cy = baseline - 4
  if (swatch.shape === 'gradient') {
    const id = `legend-gradient-${Math.random().toString(36).slice(2, 8)}`
    const gradient = el('linearGradient', { id })
    resolved.forEach((color, i) => {
      const { hex, alpha } = toHex(color)
      gradient.append(
        el('stop', { offset: `${(i / (resolved.length - 1)) * 100}%`, 'stop-color': hex, 'stop-opacity': alpha }),
      )
    })
    const muted = toHex(colors.muted).hex
    const fromWidth = measure(swatch.from, 11)
    const label = (content: string, at: number) => {
      const t = el('text', { x: at, y: baseline, style: `font-family:${FONT};font-size:11px;fill:${muted}` })
      t.textContent = content
      return t
    }
    return [
      gradient,
      label(swatch.from, x),
      el('rect', { x: x + fromWidth + 4, y: cy - 5, width: 120, height: 10, rx: 2, fill: `url(#${id})` }),
      label(swatch.to, x + fromWidth + 4 + 120 + 4),
    ]
  }
  const { hex, alpha: colorAlpha } = toHex(resolved[0])
  const alpha = (typeof swatch.alpha === 'object' ? swatch.alpha[theme] : (swatch.alpha ?? 1)) * colorAlpha
  switch (swatch.shape) {
    case 'rect':
      return [
        el('rect', {
          x,
          y: cy - 6,
          width: 12,
          height: 12,
          rx: 2,
          fill: hex,
          'fill-opacity': round(alpha),
          stroke: toHex(colors.muted).hex,
          'stroke-opacity': 0.4,
        }),
      ]
    case 'dot':
      return [el('circle', { cx: x + 6, cy, r: 4.5, fill: hex, 'fill-opacity': round(alpha) })]
    case 'ring':
      return [el('circle', { cx: x + 6, cy, r: 4.5, fill: 'none', stroke: hex, 'stroke-width': 1.5 })]
    case 'line':
    case 'dashed':
      return [
        el('line', {
          x1: x,
          x2: x + 12,
          y1: cy,
          y2: cy,
          stroke: hex,
          'stroke-width': 2,
          ...(swatch.shape === 'dashed' ? { 'stroke-dasharray': '4 3' } : {}),
        }),
      ]
  }
}

// A 1×1 canvas converts any color the browser understands (oklch(),
// color-mix(), var() already resolved) into plain red, green and blue.
let pixel: CanvasRenderingContext2D | null = null

/** "#rrggbb" and an opacity; "none" for no paint. */
function toHex(color: string): { hex: string; alpha: number } {
  const value = color.trim()
  if (!value || value === 'none' || value === 'transparent' || value === 'rgba(0, 0, 0, 0)')
    return { hex: 'none', alpha: 1 }
  if (value.startsWith('url(')) return { hex: value, alpha: 1 }
  // The opacity is read from the text ("/ 0.12)" or "rgba(…, 0.12)") and
  // the color drawn opaque, so a faint color keeps its exact hue.
  const slash = /\/\s*([\d.]+%?)\s*\)$/.exec(value)
  const rgba = /^rgba\([^,]+,[^,]+,[^,]+,\s*([\d.]+)\s*\)$/.exec(value)
  const alphaText = slash?.[1] ?? rgba?.[1]
  const alpha =
    alphaText === undefined ? 1 : alphaText.endsWith('%') ? parseFloat(alphaText) / 100 : parseFloat(alphaText)
  const opaque = slash
    ? value.replace(/\/\s*[\d.]+%?\s*\)$/, ')')
    : rgba
      ? value.replace(/^rgba\((.*),\s*[\d.]+\s*\)$/, 'rgb($1)')
      : value
  pixel ??= document.createElement('canvas').getContext('2d', { willReadFrequently: true })!
  pixel.clearRect(0, 0, 1, 1)
  pixel.fillStyle = '#000'
  pixel.fillStyle = opaque
  pixel.fillRect(0, 0, 1, 1)
  const [r, g, b] = pixel.getImageData(0, 0, 1, 1).data
  return { hex: `#${[r, g, b].map((n) => n.toString(16).padStart(2, '0')).join('')}`, alpha }
}

/** A CSS color expression (with theme variables) as the browser resolves it now. */
function resolveColor(expression: string): string {
  const probe = document.createElement('span')
  probe.style.color = expression
  document.body.append(probe)
  const color = getComputedStyle(probe).color
  probe.remove()
  return color
}

const round = (n: number) => Math.round(n * 1000) / 1000

function textMeasurer() {
  const context = document.createElement('canvas').getContext('2d')!
  return (text: string, size: number) => {
    context.font = `${size}px ${FONT}`
    return context.measureText(text).width
  }
}

function wrap(text: string, width: number, size: number, measure: (t: string, s: number) => number): string[] {
  const lines: string[] = []
  let line = ''
  for (const word of text.split(' ')) {
    const next = line ? `${line} ${word}` : word
    if (line && measure(next, size) > width) {
      lines.push(line)
      line = word
    } else line = next
  }
  if (line) lines.push(line)
  return lines
}

// The font, embedded as data: an SVG file can't count on IBM Plex being
// installed, and an SVG drawn into a canvas can't load fonts at all.
let fontCss: Promise<string> | null = null
function embeddedFont(): Promise<string> {
  fontCss ??= fetch(plexUrl)
    .then((response) => response.arrayBuffer())
    .then((buffer) => {
      let binary = ''
      const bytes = new Uint8Array(buffer)
      for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
      return `@font-face{font-family:'IBM Plex Sans Variable';font-weight:100 700;src:url(data:font/woff2;base64,${btoa(binary)}) format('woff2')}`
    })
  return fontCss
}
