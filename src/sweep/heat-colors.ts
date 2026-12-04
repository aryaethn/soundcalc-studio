// The heatmap's colors, for either theme. A small pure module: the chart
// uses it to paint cells, and the chart export to draw the legend in the
// theme the user picks, without loading the chart's code.
//
// Security: a DIVERGING scale centered on the target (two hues moving away
// from a neutral middle). Size: a SEQUENTIAL scale (one hue, light to
// dark). Colors are mixed in RGB, as visx's scaleLinear does.

export type HeatTheme = 'light' | 'dark'
export type HeatMetric = 'security' | 'size'

export const PALETTE = {
  light: { below: '#c2410c', mid: '#f5f5f4', above: '#1d4ed8', small: '#ede9fe', large: '#5b21b6', none: '#e7e5e4' },
  dark: { below: '#fb923c', mid: '#292524', above: '#60a5fa', small: '#2e1065', large: '#c4b5fd', none: '#1c1917' },
}

export type HeatScale = {
  color: (value: number | null) => string
  /** The lowest and highest value colored. */
  domain: [number, number]
  /** `n` evenly spaced colors from low to high, for a legend. */
  stops: (n: number) => string[]
}

export function heatScale(
  theme: HeatTheme,
  metric: HeatMetric,
  { target, bits, sizes }: { target: number; bits: number[]; sizes: number[] },
): HeatScale {
  const p = PALETTE[theme]
  let lo: number
  let hi: number
  let at: (v: number) => string
  if (metric === 'security') {
    lo = Math.min(target - 1, ...bits)
    hi = Math.max(target + 1, ...bits)
    at = (v) =>
      v <= target ? mix(p.below, p.mid, (v - lo) / (target - lo)) : mix(p.mid, p.above, (v - target) / (hi - target))
  } else {
    lo = Math.min(...sizes)
    hi = Math.max(...sizes) || 1
    at = (v) => mix(p.small, p.large, hi === lo ? 0 : (v - lo) / (hi - lo))
  }
  return {
    color: (value) => (value === null ? p.none : at(value)),
    domain: [lo, hi],
    stops: (n) => Array.from({ length: n }, (_, i) => at(lo + ((hi - lo) * i) / (n - 1))),
  }
}

function mix(a: string, b: string, t: number): string {
  const channel = (hex: string, i: number) => parseInt(hex.slice(1 + 2 * i, 3 + 2 * i), 16)
  const [r, g, bl] = [0, 1, 2].map((i) => Math.round(channel(a, i) + (channel(b, i) - channel(a, i)) * t))
  return `rgb(${r}, ${g}, ${bl})`
}
