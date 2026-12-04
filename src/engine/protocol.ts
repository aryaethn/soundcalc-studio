// The messages exchanged between the page (client.ts) and the engine worker
// (worker.ts). Both sides import these types, so a change here is checked on
// both ends of the postMessage channel.

// ---- Data soundcalc returns ----

/** Regime ("UDR", "JBR", ...) → round label → security bits. Includes a "total" round. */
export type SecurityLevels = Record<string, Record<string, number>>

export type PresetInfo = {
  id: string
  name: string
  version: string | null
  /** Why soundcalc can't load this preset (e.g. an incomplete config), or null. */
  problem: string | null
}

export type CircuitResult = {
  name: string
  securityLevels: SecurityLevels
  expectedProofSizeBits: number | null
  /** Whole KiB, rounded down the same way soundcalc's reports do. */
  expectedProofSizeKib: number | null
}

/**
 * soundcalc's zkVM-level verdict: the regime with the best worst case and
 * that regime's weakest circuit. "mixed" when no regime covers every
 * circuit (each circuit is then credited with its own best regime).
 */
export type Verdict = {
  securityBits: number
  regime: string
  weakestCircuit: string | null
}

export type ZkvmResult = {
  name: string
  version: string | null
  verdict: Verdict
  /** In soundcalc's order: the pipeline, ending with the final proof. */
  circuits: CircuitResult[]
}

export type WorstCaseCircuit = {
  name: string
  worstProofSizeBits: number | null
  /** Whole KiB, rounded down like soundcalc's reports. */
  worstProofSizeKib: number | null
}

/** One sweep point's values: parameter key → value, for the swept circuit. */
export type SweepValues = Record<string, number | number[]>

export type SweepPointResult =
  | {
      verdict: Verdict
      circuit: {
        name: string
        securityLevels: SecurityLevels
        expectedProofSizeKib: number | null
        /** null unless worst case was requested (and known). */
        worstProofSizeKib: number | null
      }
    }
  | { error: string }

/** A batch of results, streamed while a sweep runs. `start` is the first point's index. */
export type SweepChunk = { start: number; results: SweepPointResult[] }

export type SweepInfo = { circuitIndex: number; isFinal: boolean }

/** The soundcalc commit the engine is running. */
export type SoundcalcSource = { repo: string; commit: string; date: string }

// ---- Page → worker ----

export type EngineRequest =
  | { type: 'listPresets' }
  | { type: 'presetToml'; presetId: string }
  | { type: 'computeToml'; toml: string }
  /** Slow: run by the second worker one circuit at a time, cancellable. */
  | { type: 'worstCase'; toml: string }
  /** soundcalc's own markdown report for a scenario (slow: includes worst-case sizes). */
  | { type: 'report'; toml: string }
  /**
   * Many points of one circuit; results stream back as progress messages
   * (SweepChunk), the response comes at the end. Cancellable.
   */
  | { type: 'sweep'; toml: string; circuit: string; points: SweepValues[]; worstCase: boolean }

/** What each request type resolves to. */
export type ResponseMap = {
  listPresets: PresetInfo[]
  presetToml: string
  computeToml: ZkvmResult
  worstCase: WorstCaseCircuit[]
  report: string
  sweep: SweepInfo
}

/**
 * Page → worker messages. Every request travels with an id so its reply can
 * be matched to it; a cancel names the request it cancels.
 */
export type RequestEnvelope = { kind: 'request'; id: number; request: EngineRequest } | { kind: 'cancel'; id: number }

/** The error message a cancelled request is rejected with. */
export const CANCELLED = 'cancelled'

// ---- Worker → page ----

export type EngineStatus =
  /** Created lazily: not started until first needed. */
  | { stage: 'idle' }
  | { stage: 'loading-runtime' }
  | { stage: 'loading-soundcalc' }
  | { stage: 'ready'; source: SoundcalcSource; bootMs: number }
  | { stage: 'failed'; error: string }

export type WorkerMessage =
  | { type: 'status'; status: EngineStatus }
  /** Part of a long job's result, before its response (e.g. a sweep batch). */
  | { type: 'progress'; id: number; chunk: SweepChunk }
  | { type: 'response'; id: number; ok: true; result: ResponseMap[keyof ResponseMap] }
  | { type: 'response'; id: number; ok: false; error: string }
