// The Studio's mark (decision 33d): five bars like a circuit's round-by-round
// profile, the shortest (the limiting round, the one that sets its security)
// in the accent color. Drawn in currentColor, so it follows the text.

export function Logo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className={className}>
      {BARS.map(([x, top], i) => (
        <rect
          key={x}
          x={x}
          y={top}
          width={3}
          height={21 - top}
          rx={1}
          className={i === LIMITING ? 'fill-primary' : 'fill-current'}
        />
      ))}
    </svg>
  )
}

/** [x, top] of each bar; all stand on y = 21. */
export const BARS = [
  [1.5, 8],
  [6, 3],
  [10.5, 10],
  [15, 15],
  [19.5, 6],
] as const
export const LIMITING = 3
