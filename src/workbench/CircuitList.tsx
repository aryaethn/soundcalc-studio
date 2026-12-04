// Left pane: soundcalc's verdict for the zkVM, then its circuits in
// soundcalc's (pipeline) order. Compact rows show the credited bits; the
// detailed view adds the limiting round and expected size.

import { Flash } from '@/components/Flash'
import { RegimeTerm, Term } from '@/learn/Term'
import { SegmentedSwitch } from '@/components/SegmentedSwitch'
import type { CircuitResult, Verdict, ZkvmResult } from '@/engine/protocol'
import { useScenario, useScenarioResult } from '@/state/scenario-context'
import { useStudio } from '@/state/studio'
import { creditedSecurity, limitingRounds, targetStatus, TARGET_BITS } from './security'
import { StatusMark } from './StatusMark'
import { WorstCaseSize } from './WorstCaseSize'
import { staleClass } from './stale'

// Grid columns per view, shared by the header row and every circuit row so
// they line up. Kept as complete strings so Tailwind can find them.
const columns = {
  compact: 'grid-cols-[auto_minmax(0,1fr)_auto]',
  detailed: 'grid-cols-[auto_minmax(0,1fr)_auto_6.5rem_3.5rem]',
}

export function CircuitList() {
  const shown = useScenarioResult()

  if (shown.state === 'pending') return <p className="text-sm text-muted-foreground">Computing…</p>
  if (shown.state === 'failed') return <p className="text-sm text-destructive">{lastLine(shown.error.message)}</p>

  const zkvm = shown.data
  return (
    <>
      {shown.state === 'rejected' && (
        <p className="mb-3 text-xs font-medium text-status-misses">Out of date: showing the last accepted result.</p>
      )}
      <div aria-busy={shown.state === 'updating'} className={staleClass(shown.state)}>
        <VerdictCard zkvm={zkvm} />
        <div className="mt-4 mb-2 flex items-center justify-between gap-2">
          <h2 id="circuit-list-heading" className="text-sm font-medium">
            {zkvm.circuits.length} circuits
          </h2>
          <ViewSwitch />
        </div>
        <DetailedHeader />
        <ul aria-labelledby="circuit-list-heading" className="text-sm">
          {zkvm.circuits.map((circuit) => (
            <li key={circuit.name}>
              <CircuitRow circuit={circuit} verdict={zkvm.verdict} />
            </li>
          ))}
        </ul>
      </div>
    </>
  )
}

function VerdictCard({ zkvm }: { zkvm: ZkvmResult }) {
  const { selectCircuit } = useScenario()
  const { verdict } = zkvm
  const final = zkvm.circuits.at(-1)
  // How many circuits share the weakest value: with ties, "weakest" is
  // just the first of them, and saying so avoids a misleading verdict.
  const tied = zkvm.circuits.filter((c) => creditedSecurity(c, verdict)?.bits === verdict.securityBits).length

  return (
    <div role="group" aria-label="zkVM verdict" data-tour="verdict" className="rounded-lg bg-muted/60 p-3">
      <p className="flex items-center gap-1.5">
        {/* The {' '} are real spaces for anything reading the text (screen
            readers, copy-paste). Flexbox doesn't draw whitespace between its
            items, so the visual spacing still comes from gap. */}
        <StatusMark bits={verdict.securityBits} />{' '}
        <span className="font-mono text-lg font-semibold tabular-nums">
          <Flash value={verdict.securityBits}>{verdict.securityBits}</Flash>
        </span>{' '}
        <span className="text-sm">
          <Term id="bits">bits</Term>
        </span>{' '}
        <span className="text-sm text-muted-foreground">
          · <RegimeTerm regime={verdict.regime} />
        </span>
      </p>
      {verdict.weakestCircuit && (
        <p className="mt-1 text-sm text-muted-foreground">
          weakest:{' '}
          <button
            type="button"
            className="text-foreground underline underline-offset-2 hover:no-underline"
            onClick={() => selectCircuit(verdict.weakestCircuit!)}
          >
            {verdict.weakestCircuit}
          </button>
          {tied > 1 && ` (tied with ${tied - 1} more)`}
        </p>
      )}
      {final && (
        <div className="mt-1 text-sm text-muted-foreground">
          <p className="truncate">final proof: {final.name}</p>
          {/* whitespace-nowrap keeps each "value + unit + label" together;
              the line may wrap between them, never inside one. */}
          <p>
            <span className="whitespace-nowrap">
              <span className="font-mono text-foreground tabular-nums">
                {final.expectedProofSizeKib === null ? 'TODO' : `${final.expectedProofSizeKib} KiB`}
              </span>{' '}
              <Term id="proofSize">expected</Term>
            </span>{' '}
            ·{' '}
            <span className="whitespace-nowrap">
              <span className="text-foreground">
                <WorstCaseSize circuitName={final.name} />
              </span>{' '}
              worst case
            </span>
          </p>
        </div>
      )}
    </div>
  )
}

function ViewSwitch() {
  const view = useStudio((s) => s.circuitListView)
  const setView = useStudio((s) => s.setCircuitListView)
  return (
    <SegmentedSwitch
      label="Circuit list detail"
      value={view}
      onChange={setView}
      options={[
        { value: 'compact', label: 'Compact' },
        { value: 'detailed', label: 'Detailed' },
      ]}
    />
  )
}

/** Column labels for the detailed view. Hidden from screen readers: each row's label already names every value. */
function DetailedHeader() {
  const view = useStudio((s) => s.circuitListView)
  if (view !== 'detailed') return null
  return (
    <div aria-hidden className={`${columns.detailed} grid gap-2 px-2 pb-1 text-xs text-muted-foreground`}>
      <span className="size-3.5" />
      <span>circuit</span>
      <span>bits</span>
      <span>limited by</span>
      <span className="text-right">KiB</span>
    </div>
  )
}

function CircuitRow({ circuit, verdict }: { circuit: CircuitResult; verdict: Verdict }) {
  const view = useStudio((s) => s.circuitListView)
  const { selectedCircuit, overrides, selectCircuit } = useScenario()
  const isSelected = selectedCircuit === circuit.name
  const isEdited = circuit.name in overrides

  const credited = creditedSecurity(circuit, verdict)
  if (!credited) return null
  const showRegime = verdict.regime === 'mixed'
  const limiting = limitingRounds(circuit.securityLevels[credited.regime])
  const size = circuit.expectedProofSizeKib === null ? 'TODO' : `${circuit.expectedProofSizeKib}`

  // One sentence for screen readers instead of reading every cell.
  const statusWords = { meets: 'meets', near: 'near', misses: 'misses' }[targetStatus(credited.bits)]
  const label =
    `${circuit.name}: ${credited.bits} bits ${credited.regime}, ${statusWords} the ${TARGET_BITS}-bit target` +
    (view === 'detailed' ? `, limited by ${limiting.join(' and ')}, ${size} KiB expected` : '') +
    (isEdited ? ', edited' : '')

  return (
    <button
      type="button"
      aria-label={label}
      aria-current={isSelected ? 'true' : undefined}
      onClick={() => selectCircuit(circuit.name)}
      className={
        // Tailwind finds classes by scanning the source text, so each class
        // must appear whole somewhere (see `columns`); joining whole class
        // strings at runtime is fine, building one from pieces is not.
        columns[view] +
        ' grid w-full items-center gap-2 rounded px-2 py-1 text-left hover:bg-muted aria-[current=true]:bg-accent aria-[current=true]:font-medium'
      }
    >
      <StatusMark bits={credited.bits} />
      <span className="truncate">
        {circuit.name}
        {isEdited && <span className="ml-1 text-xs text-primary">●</span>}
      </span>
      <span className="font-mono whitespace-nowrap tabular-nums">
        <Flash value={credited.bits}>{credited.bits}</Flash>
        {showRegime && <span className="ml-1 text-xs text-muted-foreground">{credited.regime}</span>}
      </span>
      {view === 'detailed' && (
        <>
          <span className="truncate text-xs text-muted-foreground" title={limiting.join(', ')}>
            {limiting[0]}
            {limiting.length > 1 && ` +${limiting.length - 1}`}
          </span>
          <span className="text-right font-mono text-xs whitespace-nowrap text-muted-foreground tabular-nums">
            {size}
          </span>
        </>
      )}
    </button>
  )
}

/** Python tracebacks end with the actual error, e.g. "KeyError: 'num_constraints'". */
function lastLine(message: string) {
  return message.trim().split('\n').at(-1)
}
