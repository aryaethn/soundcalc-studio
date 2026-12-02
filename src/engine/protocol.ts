// The messages exchanged between the page (client.ts) and the engine worker
// (worker.ts). Both sides import these types, so a change here is checked on
// both ends of the postMessage channel.

// ---- Data soundcalc returns ----

/** Regime ("UDR", "JBR", ...) → round label → security bits. Includes a "total" round. */
export type SecurityLevels = Record<string, Record<string, number>>

export type PresetInfo = { id: string; name: string; version: string | null }

export type CircuitResult = {
  name: string
  securityLevels: SecurityLevels
  expectedProofSizeBits: number | null
  /** Whole KiB, rounded down the same way soundcalc's reports do. */
  expectedProofSizeKib: number | null
}

export type ZkvmResult = { name: string; version: string | null; circuits: CircuitResult[] }

/** The soundcalc commit the engine is running. */
export type SoundcalcSource = { repo: string; commit: string; date: string }

// ---- Page → worker ----

export type EngineRequest =
  | { type: 'listPresets' }
  | { type: 'compute'; presetId: string }

/** What each request type resolves to. */
export type ResponseMap = {
  listPresets: PresetInfo[]
  compute: ZkvmResult
}

/** Every request travels with an id so its reply can be matched to it. */
export type RequestEnvelope = { id: number; request: EngineRequest }

// ---- Worker → page ----

export type EngineStatus =
  | { stage: 'loading-runtime' }
  | { stage: 'loading-soundcalc' }
  | { stage: 'ready'; source: SoundcalcSource; bootMs: number }
  | { stage: 'failed'; error: string }

export type WorkerMessage =
  | { type: 'status'; status: EngineStatus }
  | { type: 'response'; id: number; ok: true; result: ResponseMap[keyof ResponseMap] }
  | { type: 'response'; id: number; ok: false; error: string }
