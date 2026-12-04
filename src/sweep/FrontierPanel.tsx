// The frontier: the cheapest point that reaches the target, and every
// Pareto-optimal point (none other has both more bits and a smaller proof).

import { Button } from '@/components/ui/button'
import { TARGETS } from '@/overview/targets'
import { formatAxisValue, type SweepField, type SweepRow } from './model'

type Measured = SweepRow & { bits: number; size: number }

export function FrontierPanel({
  frontier,
  best,
  target,
  setTarget,
  isFinal,
  circuit,
  xField,
  yField,
  done,
  onUse,
  onShow,
}: {
  frontier: Measured[]
  best: Measured | null
  target: number
  setTarget: (bits: number) => void
  isFinal: boolean
  circuit: string
  xField: SweepField
  yField?: SweepField
  done: boolean
  onUse: (row: SweepRow) => void
  onShow: (index: number) => void
}) {
  // Bare values in the table (its header names the parameters); named in sentences.
  const values = (r: SweepRow) =>
    [formatAxisValue(xField, r.x), yField && r.y !== null ? formatAxisValue(yField, r.y) : null]
      .filter(Boolean)
      .join(' · ')
  const named = (r: SweepRow) =>
    [
      `${xField.label} ${formatAxisValue(xField, r.x)}`,
      yField && r.y !== null ? `${yField.label} ${formatAxisValue(yField, r.y)}` : null,
    ]
      .filter(Boolean)
      .join(', ')
  const bestOverall = frontier.at(-1)

  return (
    <section aria-labelledby="frontier-title" className="flex flex-col gap-3 rounded-lg bg-muted/50 p-3">
      <div className="flex items-center justify-between gap-2">
        <h2 id="frontier-title" className="text-sm font-medium">
          Frontier
        </h2>
        <label className="flex items-center gap-2 text-xs text-muted-foreground">
          Target
          <select
            value={target}
            onChange={(e) => setTarget(Number(e.target.value))}
            className="rounded-md border border-input bg-card transition-colors duration-150 hover:border-foreground/30 px-1.5 py-0.5 text-xs text-foreground"
          >
            <option value={TARGETS.end2026.bits}>{TARGETS.end2026.bits} bits</option>
            <option value={TARGETS.may2026.bits}>{TARGETS.may2026.bits} bits</option>
          </select>
        </label>
      </div>
      <p className="text-xs text-muted-foreground">
        Security is {circuit}’s own.{' '}
        {isFinal
          ? 'Size is the final proof’s expected size.'
          : `Size is ${circuit}’s own proof, which is verified inside the next circuit: it affects proving cost, not the final proof.`}
      </p>

      <div className="rounded-md bg-muted/40 p-2 text-sm" role="status">
        {best ? (
          <>
            <p>
              Smallest proof reaching {target} bits{done ? '' : ' so far'}:
            </p>
            <p className="mt-1 font-medium tabular-nums">
              {named(best)} → {best.bits} bits, {best.size} KiB
            </p>
            {best.zkvmBits !== null && best.zkvmBits < target && (
              <p className="mt-1 text-xs text-muted-foreground">
                The zkVM stays at {best.zkvmBits} bits: another circuit is weaker.
              </p>
            )}
            <Button size="xs" className="mt-2" onClick={() => onUse(best)}>
              Use these values
            </Button>
          </>
        ) : bestOverall ? (
          <p>
            No point reaches {target} bits{done ? '' : ' yet'}. The most: {bestOverall.bits} bits, at{' '}
            {named(bestOverall)}.
          </p>
        ) : (
          <p className="text-muted-foreground">{done ? 'No point could be computed.' : 'Waiting for results…'}</p>
        )}
      </div>

      {frontier.length > 0 && (
        <div className="max-h-80 overflow-auto">
          <table className="w-full text-xs">
            <caption className="sr-only">Pareto frontier, smallest proof first</caption>
            <thead className="sticky top-0 bg-background text-left text-muted-foreground">
              <tr>
                <th scope="col" className="py-1 font-medium">
                  {[xField.label, yField?.label].filter(Boolean).join(' · ')}
                </th>
                <th scope="col" className="py-1 text-right font-medium">
                  Bits
                </th>
                <th scope="col" className="py-1 text-right font-medium">
                  KiB
                </th>
                <th scope="col">
                  <span className="sr-only">Use</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {frontier.map((r) => (
                <tr
                  key={r.index}
                  onPointerEnter={() => onShow(r.index)}
                  className={r.index === best?.index ? 'bg-status-meets/10' : ''}
                >
                  <td className="py-1 tabular-nums">{values(r)}</td>
                  <td className="py-1 text-right tabular-nums">{r.bits}</td>
                  <td className="py-1 text-right tabular-nums">{r.size}</td>
                  <td className="py-1 text-right">
                    <Button
                      size="xs"
                      variant="ghost"
                      onFocus={() => onShow(r.index)}
                      onClick={() => onUse(r)}
                      aria-label={`Use ${values(r)}`}
                    >
                      Use
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
