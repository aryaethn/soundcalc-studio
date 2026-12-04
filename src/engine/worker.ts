// The engine worker: runs Pyodide and soundcalc off the main thread, so the
// page never freezes while Python boots or computes.
//
// It talks to the page only through messages (see protocol.ts):
//   - it pushes status updates while booting (no request needed),
//   - it answers each request with a response carrying the same id,
//   - it runs one request at a time, in arrival order; a cancel message
//     skips that queue and stops a long job between two circuits.
//
// The app runs two of these: one for live results, one for slow
// worst-case sizes, so a slow job never delays an edit's result.

import { loadPyodide, type PyodideAPI } from 'pyodide'
import type { PyCallable } from 'pyodide/ffi'
import { sweepPointBuilder } from '@/state/scenario'
import bridgeSource from './bridge.py?raw'
import {
  CANCELLED,
  type EngineRequest,
  type EngineStatus,
  type RequestEnvelope,
  type ResponseMap,
  type SoundcalcSource,
  type SweepInfo,
  type SweepPointResult,
  type WorkerMessage,
  type WorstCaseCircuit,
} from './protocol'

// Our tsconfig types `self` as a browser window, whose postMessage has a
// different signature. Describe the two members of the worker scope we use.
const scope = self as unknown as {
  postMessage(message: WorkerMessage): void
  onmessage: ((event: MessageEvent<RequestEnvelope>) => void) | null
}

const BASE = import.meta.env.BASE_URL

type Bridge = {
  listPresets: PyCallable
  presetToml: PyCallable
  computeToml: PyCallable
  prepareWorstCase: PyCallable
  worstCaseAt: PyCallable
  prepareSweep: PyCallable
  sweepBatch: PyCallable
  reportMarkdown: PyCallable
}

function sendStatus(status: EngineStatus) {
  scope.postMessage({ type: 'status', status })
}

async function boot(): Promise<Bridge> {
  const started = performance.now()

  sendStatus({ stage: 'loading-runtime' })
  // loadPyodide itself is small and bundled with this worker. The heavy
  // runtime files (WebAssembly, standard library) come from our own
  // public/pyodide/ folder, copied there by scripts/prepare-engine.ts.
  const pyodide: PyodideAPI = await loadPyodide({ indexURL: `${BASE}pyodide/` })

  sendStatus({ stage: 'loading-soundcalc' })
  const [zip, source] = await Promise.all([
    fetchOk(`${BASE}engine/soundcalc.zip`).then((r) => r.arrayBuffer()),
    fetchOk(`${BASE}engine/soundcalc.json`).then((r) => r.json() as Promise<SoundcalcSource>),
  ])
  // Extract into Pyodide's in-memory file system. Its working directory
  // (/home/pyodide) is on Python's import path, so `import soundcalc` works.
  pyodide.unpackArchive(zip, 'zip')
  pyodide.runPython(bridgeSource)

  const bridge: Bridge = {
    listPresets: pyodide.globals.get('list_presets'),
    presetToml: pyodide.globals.get('preset_toml'),
    computeToml: pyodide.globals.get('compute_toml'),
    prepareWorstCase: pyodide.globals.get('prepare_worst_case'),
    worstCaseAt: pyodide.globals.get('worst_case_at'),
    prepareSweep: pyodide.globals.get('prepare_sweep'),
    sweepBatch: pyodide.globals.get('sweep_batch'),
    reportMarkdown: pyodide.globals.get('report_markdown'),
  }
  sendStatus({ stage: 'ready', source, bootMs: Math.round(performance.now() - started) })
  return bridge
}

async function fetchOk(url: string): Promise<Response> {
  const response = await fetch(url)
  if (!response.ok) throw new Error(`GET ${url} failed: HTTP ${response.status}`)
  return response
}

// Boot starts as soon as the worker is created. Requests that arrive earlier
// simply wait on this promise.
const ready = boot()
ready.catch((error: unknown) => sendStatus({ stage: 'failed', error: String(error) }))

// Ids of requests the page cancelled. Checked before a job starts and
// between circuits of a long one.
const cancelled = new Set<number>()

class Cancelled extends Error {
  constructor() {
    super(CANCELLED)
  }
}

function throwIfCancelled(id: number) {
  if (cancelled.has(id)) throw new Cancelled()
}

/**
 * Let the worker's event loop run, so a waiting cancel message is handled.
 * Not setTimeout(0): browsers clamp nested timeouts to at least 4 ms, which
 * over 60 circuits would add a quarter of a second. A MessageChannel
 * message is delivered as soon as the loop is free.
 */
const yieldChannel = new MessageChannel()
function yieldToEventLoop() {
  return new Promise<void>((resolve) => {
    yieldChannel.port1.onmessage = () => resolve()
    yieldChannel.port2.postMessage(null)
  })
}

/** Points per sweep batch: about 10–40 ms of work for ZisK's largest circuits. */
const SWEEP_BATCH = 25

async function handle(bridge: Bridge, id: number, request: EngineRequest): Promise<ResponseMap[keyof ResponseMap]> {
  switch (request.type) {
    case 'listPresets':
      return JSON.parse(bridge.listPresets() as string) as ResponseMap['listPresets']
    case 'presetToml':
      return bridge.presetToml(request.presetId) as ResponseMap['presetToml']
    case 'computeToml':
      return JSON.parse(bridge.computeToml(request.toml) as string) as ResponseMap['computeToml']
    case 'report':
      return bridge.reportMarkdown(request.toml) as ResponseMap['report']
    case 'worstCase': {
      const count = bridge.prepareWorstCase(request.toml) as number
      const circuits: WorstCaseCircuit[] = []
      for (let index = 0; index < count; index++) {
        await yieldToEventLoop()
        throwIfCancelled(id)
        circuits.push(JSON.parse(bridge.worstCaseAt(index) as string) as WorstCaseCircuit)
      }
      return circuits
    }
    case 'sweep': {
      const info = JSON.parse(bridge.prepareSweep(request.toml, request.circuit) as string) as SweepInfo
      const pointToml = sweepPointBuilder(request.toml, request.circuit)
      // In batches: each batch is one call into Python and one message to
      // the page (fewer, larger messages are cheaper), and between batches
      // the worker can notice a cancel.
      for (let start = 0; start < request.points.length; start += SWEEP_BATCH) {
        await yieldToEventLoop()
        throwIfCancelled(id)
        const texts = request.points.slice(start, start + SWEEP_BATCH).map(pointToml)
        const results = JSON.parse(bridge.sweepBatch(JSON.stringify(texts), request.worstCase) as string)
        scope.postMessage({ type: 'progress', id, chunk: { start, results: results as SweepPointResult[] } })
      }
      return info
    }
    default: {
      // If a new request type is added to protocol.ts but not handled here,
      // this line stops compiling.
      const unhandled: never = request
      throw new Error(`Unknown request: ${JSON.stringify(unhandled)}`)
    }
  }
}

// One job at a time: each request waits for the previous one to finish.
// Without this, two long jobs could interleave at their yield points and
// share Python's state.
let queue: Promise<void> = Promise.resolve()

scope.onmessage = (event) => {
  const message = event.data
  if (message.kind === 'cancel') {
    cancelled.add(message.id)
    return
  }
  const { id, request } = message
  queue = queue.then(async () => {
    try {
      throwIfCancelled(id)
      const bridge = await ready
      const result = await handle(bridge, id, request)
      scope.postMessage({ type: 'response', id, ok: true, result })
    } catch (error) {
      scope.postMessage({
        type: 'response',
        id,
        ok: false,
        error: error instanceof Cancelled ? CANCELLED : String(error),
      })
    } finally {
      cancelled.delete(id)
    }
  })
}
