// The controls inside the parameter form. Recompute happens only on
// commit (decision 19c): Enter or leaving a text field, releasing a slider,
// or picking from a dropdown / checkbox.

import { useId, useState } from 'react'
import type { TomlValue } from 'smol-toml'
import { RotateCcw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Slider } from '@/components/ui/slider'
import { type FieldSpec, type FormField, formatValue, parseFieldNumber, sameValue } from './params'

type CommitFn = (value: TomlValue) => void

export function FieldRow({
  field,
  value,
  edited,
  inherited,
  onCommit,
  onReset,
}: {
  field: FormField
  value: TomlValue | undefined
  edited: boolean
  /** Not set here: the value comes from another key until it is. */
  inherited?: { from: string; value: TomlValue | undefined }
  /** Omitted for a read-only scenario: the value is shown as text. */
  onCommit?: CommitFn
  onReset?: () => void
}) {
  const id = useId()
  const helpId = `${id}-help`
  const { spec } = field
  const help = [
    spec.help,
    edited && field.original !== undefined && `Preset: ${formatValue(field.original, spec)}.`,
    edited && field.original === undefined && inherited && `Reset to inherit ${inherited.from} again.`,
    !edited && inherited && `Inherits ${inherited.from} (${formatValue(inherited.value, spec)}) until you set it.`,
  ]
    .filter(Boolean)
    .join(' ')

  return (
    <div className="grid grid-cols-[minmax(0,10rem)_minmax(0,1fr)_1.5rem] items-start gap-x-3 py-2.5">
      <div>
        <label htmlFor={id} className="text-sm font-medium">
          {spec.label}
          {edited && (
            <>
              <span aria-hidden className="ml-1 text-xs text-primary">
                ●
              </span>
              <span className="sr-only"> (edited)</span>
            </>
          )}
        </label>
        {!field.inferred && <div className="font-mono text-[11px] break-all text-muted-foreground">{field.key}</div>}
      </div>
      <div className="min-w-0">
        {onCommit ? (
          <Control id={id} spec={spec} value={value} onCommit={onCommit} describedBy={help ? helpId : undefined} />
        ) : (
          // <output> is the HTML element for a displayed value; a <label>
          // can point at it, so it keeps the field's name for screen readers.
          <output id={id} aria-describedby={help ? helpId : undefined} className="font-mono text-sm">
            {formatValue(value, spec)}
          </output>
        )}
        {help && (
          <p id={helpId} className="mt-1 text-xs text-muted-foreground">
            {help}
          </p>
        )}
      </div>
      <div>
        {edited && onReset && (
          <Button
            variant="ghost"
            size="icon-xs"
            aria-label={`Reset ${spec.label} to the preset value`}
            onClick={onReset}
          >
            <RotateCcw />
          </Button>
        )}
      </div>
    </div>
  )
}

type ControlProps = {
  id: string
  spec: FieldSpec
  value: TomlValue | undefined
  onCommit: CommitFn
  describedBy?: string
}

function Control({ id, spec, value, onCommit, describedBy }: ControlProps) {
  const common = { id, 'aria-describedby': describedBy }
  switch (spec.kind) {
    case 'int':
    case 'float':
      // undefined: an absent key with nothing to inherit; the field starts empty.
      if (typeof value !== 'number' && value !== undefined) break
      return <NumberControl {...common} spec={spec} value={value} onCommit={onCommit} label={spec.label} />
    case 'select': {
      const current = typeof value === 'string' ? value : ''
      return (
        <select {...common} className={selectClass} value={current} onChange={(e) => onCommit(e.target.value)}>
          {/* An absent key means soundcalc's default; choosing it removes the edit. */}
          {(spec.optional || current === '') && <option value="">{spec.optional ?? '—'}</option>}
          {spec.options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      )
    }
    case 'log2':
      if (typeof value !== 'number') break
      return (
        <div className="flex items-center gap-3">
          <NumberControl {...common} spec={spec} value={value} onCommit={onCommit} label={spec.label} />
          <span className="font-mono text-xs text-muted-foreground">
            2^{value} = {(2 ** value).toLocaleString('en-US')}
          </span>
        </div>
      )
    case 'bool':
      return (
        <input
          {...common}
          type="checkbox"
          className="size-4 accent-primary"
          checked={value === true}
          onChange={(e) => onCommit(e.target.checked)}
        />
      )
    case 'blowup': {
      if (typeof value !== 'number') break
      const current = Math.round(1 / value)
      const options = [...new Set([2, 4, 8, 16, 32, 64, current])].sort((a, b) => a - b)
      return (
        <select
          {...common}
          className={selectClass}
          value={current}
          onChange={(e) => onCommit(1 / Number(e.target.value))}
        >
          {options.map((b) => (
            <option key={b} value={b}>
              {b} (ρ = 1/{b})
            </option>
          ))}
        </select>
      )
    }
    case 'pow2':
      if (typeof value !== 'number') break
      return <Pow2Select {...common} spec={spec} value={value} onCommit={onCommit} />
    case 'pow2List':
    case 'intList': {
      if (!Array.isArray(value) || !value.every((v) => typeof v === 'number')) break
      const list = value as number[]
      const commitAt = (index: number, next: TomlValue) =>
        onCommit(list.map((v, i) => (i === index ? (next as number) : v)))
      return (
        <div className="flex flex-wrap gap-1.5" role="group" aria-label={spec.label}>
          {list.map((item, index) =>
            spec.kind === 'pow2List' ? (
              <Pow2Select
                key={index}
                id={index === 0 ? id : `${id}-${index}`}
                aria-label={`${spec.label}, round ${index + 1}`}
                aria-describedby={describedBy}
                spec={spec}
                value={item}
                onCommit={(next) => commitAt(index, next)}
                compact
              />
            ) : (
              <NumberControl
                key={index}
                id={index === 0 ? id : `${id}-${index}`}
                aria-describedby={describedBy}
                label={`${spec.label}, entry ${index + 1}`}
                spec={spec}
                value={item}
                onCommit={(next) => commitAt(index, next)}
                narrow
              />
            ),
          )}
        </div>
      )
    }
    case 'readonly':
      break
  }
  return (
    <output id={id} className="font-mono text-sm">
      {formatValue(value, spec)}
    </output>
  )
}

const selectClass =
  'rounded-md border border-input bg-card transition-colors duration-150 hover:border-foreground/30 px-2 py-1 font-mono text-sm tabular-nums'
const inputClass =
  'rounded-md border border-input bg-card transition-colors duration-150 hover:border-foreground/30 px-2 py-1 text-right font-mono text-sm tabular-nums aria-invalid:border-destructive'

export function NumberControl({
  id,
  spec,
  value,
  onCommit,
  label,
  narrow = false,
  'aria-describedby': describedBy,
}: {
  id: string
  spec: FieldSpec
  value: number | undefined
  onCommit: CommitFn
  label: string
  narrow?: boolean
  'aria-describedby'?: string
}) {
  const [draft, setDraft] = useState(value === undefined ? '' : String(value))
  const [error, setError] = useState<string | null>(null)

  // When the committed value changes from outside (a reset, another
  // control), bring the draft in line. Adjusting state during render is
  // React's documented pattern for this; remounting with a `key` would
  // also work but would steal keyboard focus after every commit.
  const [lastValue, setLastValue] = useState(value)
  if (!sameValue(value, lastValue)) {
    setLastValue(value)
    setDraft(value === undefined ? '' : String(value))
    setError(null)
  }

  function commit(text: string) {
    // Leaving a field that started empty without typing anything is fine.
    if (value === undefined && text.trim() === '') {
      setError(null)
      return
    }
    const parsed = parseFieldNumber(text, spec)
    if (typeof parsed === 'string') {
      setError(parsed)
      return
    }
    setError(null)
    if (parsed !== value) onCommit(parsed)
  }

  const errorId = `${id}-error`
  const slider = spec.kind === 'int' ? spec.slider : undefined
  const draftNumber = Number(draft)
  const sliderValue = slider
    ? Math.min(Math.max(Number.isFinite(draftNumber) ? draftNumber : (value ?? slider.min), slider.min), slider.max)
    : 0

  return (
    <div>
      <div className="flex items-center gap-3">
        {/* type="text" + inputMode, not type="number": number inputs change
            on mouse-wheel scroll, accept "1e3", and report "" for anything
            they can't parse, which hides what the user actually typed. */}
        <input
          id={id}
          type="text"
          inputMode={spec.kind === 'float' ? 'decimal' : 'numeric'}
          aria-label={narrow ? label : undefined}
          aria-invalid={error ? true : undefined}
          aria-describedby={[error ? errorId : undefined, describedBy].filter(Boolean).join(' ') || undefined}
          className={`${inputClass} ${narrow ? 'w-16' : 'w-28'}`}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={() => commit(draft)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') commit(draft)
            if (e.key === 'Escape') {
              setDraft(value === undefined ? '' : String(value))
              setError(null)
            }
          }}
        />
        {slider && (
          <Slider
            className="flex-1"
            min={slider.min}
            max={slider.max}
            step={1}
            // Always an array: a plain number makes the shadcn wrapper
            // render a two-thumb range slider.
            value={[sliderValue]}
            thumbLabel={label}
            onValueChange={(v) => {
              setDraft(String(Array.isArray(v) ? v[0] : v))
              setError(null)
            }}
            onValueCommitted={(v) => commit(String(Array.isArray(v) ? v[0] : v))}
          />
        )}
      </div>
      {error && (
        <p id={errorId} className="mt-1 text-xs text-destructive">
          {error}
        </p>
      )}
    </div>
  )
}

function Pow2Select({
  id,
  spec,
  value,
  onCommit,
  compact = false,
  ...aria
}: {
  id: string
  spec: FieldSpec
  value: number
  onCommit: CommitFn
  compact?: boolean
  'aria-label'?: string
  'aria-describedby'?: string
}) {
  const range = spec.kind === 'pow2' || spec.kind === 'pow2List' ? spec : { minExp: 0, maxExp: 30 }
  const exps = Array.from({ length: range.maxExp - range.minExp + 1 }, (_, i) => range.minExp + i)
  const values = [...new Set([...exps.map((e) => 2 ** e), value])].sort((a, b) => a - b)
  return (
    <select {...aria} id={id} className={selectClass} value={value} onChange={(e) => onCommit(Number(e.target.value))}>
      {values.map((v) => (
        <option key={v} value={v}>
          {compact ? v : pow2Label(v)}
        </option>
      ))}
    </select>
  )
}

const SUPERSCRIPT = '⁰¹²³⁴⁵⁶⁷⁸⁹'

function pow2Label(n: number) {
  const exp = Math.log2(n)
  if (!Number.isInteger(exp)) return n.toLocaleString('en-US')
  const sup = String(exp).replace(/\d/g, (d) => SUPERSCRIPT[Number(d)])
  return `2${sup} = ${n.toLocaleString('en-US')}`
}
