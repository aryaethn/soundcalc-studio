// The engine worker: runs Pyodide and soundcalc off the main thread, so the
// page never freezes while Python boots or computes.
//
// It talks to the page only through messages (see protocol.ts):
//   - it pushes status updates while booting (no request needed),
//   - it answers each request with a response carrying the same id.

import { loadPyodide, type PyodideAPI } from 'pyodide'
import type { PyCallable } from 'pyodide/ffi'
import bridgeSource from './bridge.py?raw'
import type {
  EngineRequest,
  EngineStatus,
  RequestEnvelope,
  ResponseMap,
  SoundcalcSource,
  WorkerMessage,
} from './protocol'

// Our tsconfig types `self` as a browser window, whose postMessage has a
// different signature. Describe the two members of the worker scope we use.
const scope = self as unknown as {
  postMessage(message: WorkerMessage): void
  onmessage: ((event: MessageEvent<RequestEnvelope>) => void) | null
}

const BASE = import.meta.env.BASE_URL

type Bridge = { listPresets: PyCallable; presetToml: PyCallable; computeToml: PyCallable }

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

function handle(bridge: Bridge, request: EngineRequest): ResponseMap[keyof ResponseMap] {
  switch (request.type) {
    case 'listPresets':
      return JSON.parse(bridge.listPresets() as string) as ResponseMap['listPresets']
    case 'presetToml':
      return bridge.presetToml(request.presetId) as ResponseMap['presetToml']
    case 'computeToml':
      return JSON.parse(bridge.computeToml(request.toml) as string) as ResponseMap['computeToml']
    default: {
      // If a new request type is added to protocol.ts but not handled here,
      // this line stops compiling.
      const unhandled: never = request
      throw new Error(`Unknown request: ${JSON.stringify(unhandled)}`)
    }
  }
}

scope.onmessage = async (event) => {
  const { id, request } = event.data
  try {
    const bridge = await ready
    scope.postMessage({ type: 'response', id, ok: true, result: handle(bridge, request) })
  } catch (error) {
    scope.postMessage({ type: 'response', id, ok: false, error: String(error) })
  }
}
