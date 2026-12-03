// The page's side of the engine: a worker plus a typed `request()` that
// turns postMessage's fire-and-forget into a Promise.
//
// The app has two engines, created once at module level, outside React
// (components read them; they never own them):
//   - `engine`: live results, started immediately;
//   - `sizeEngine`: slow worst-case sizes, started on first use, which in
//     practice is after `engine` is ready, so the two don't compete for the
//     CPU while booting.

import {
  CANCELLED,
  type EngineRequest,
  type EngineStatus,
  type RequestEnvelope,
  type ResponseMap,
  type SweepChunk,
  type WorkerMessage,
} from './protocol'

type Pending = {
  resolve: (value: unknown) => void
  reject: (error: Error) => void
  onProgress?: (chunk: SweepChunk) => void
}

function createEngine(name: string, { lazy }: { lazy: boolean }) {
  let worker: Worker | null = null

  // Requests waiting for a reply, by id.
  const pending = new Map<number, Pending>()
  let nextId = 1

  let status: EngineStatus = lazy ? { stage: 'idle' } : { stage: 'loading-runtime' }
  const listeners = new Set<() => void>()

  function setStatus(next: EngineStatus) {
    status = next
    for (const listener of listeners) listener()
  }

  function start(): Worker {
    if (worker) return worker
    // Vite recognizes this exact `new Worker(new URL(...), ...)` shape and
    // bundles worker.ts as a separate file.
    const created = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module', name })
    created.onmessage = (event: MessageEvent<WorkerMessage>) => {
      const message = event.data
      if (message.type === 'status') {
        setStatus(message.status)
        return
      }
      const entry = pending.get(message.id)
      if (!entry) return // cancelled on this side already
      if (message.type === 'progress') {
        entry.onProgress?.(message.chunk)
        return
      }
      pending.delete(message.id)
      if (message.ok) entry.resolve(message.result)
      else entry.reject(new Error(message.error))
    }
    // The worker script itself failed to load or threw outside a request.
    created.onerror = (event) => {
      const error = new Error(event.message || `${name} worker crashed`)
      setStatus({ stage: 'failed', error: error.message })
      for (const entry of pending.values()) entry.reject(error)
      pending.clear()
    }
    if (status.stage === 'idle') setStatus({ stage: 'loading-runtime' })
    worker = created
    return created
  }

  if (!lazy) start()

  /**
   * Send a request; the result type follows from the request type. If
   * `signal` aborts, the worker is told to stop and the promise rejects
   * with an AbortError (the standard error for aborted async work).
   * `onProgress` receives partial results of long jobs (sweeps).
   */
  function request<T extends EngineRequest['type']>(
    request: Extract<EngineRequest, { type: T }>,
    { signal, onProgress }: { signal?: AbortSignal; onProgress?: (chunk: SweepChunk) => void } = {},
  ): Promise<ResponseMap[T]> {
    const target = start()
    const id = nextId++
    return new Promise((resolve, reject) => {
      if (signal?.aborted) {
        reject(signal.reason)
        return
      }
      pending.set(id, { resolve: resolve as (value: unknown) => void, reject, onProgress })
      const envelope: RequestEnvelope = { kind: 'request', id, request }
      target.postMessage(envelope)

      signal?.addEventListener(
        'abort',
        () => {
          if (!pending.has(id)) return // already answered
          pending.delete(id)
          const cancel: RequestEnvelope = { kind: 'cancel', id }
          target.postMessage(cancel)
          reject(signal.reason)
        },
        { once: true },
      )
    })
  }

  return {
    request,
    // getStatus + subscribe is the shape React's useSyncExternalStore expects.
    getStatus: () => status,
    subscribe(listener: () => void) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
  }
}

export const engine = createEngine('soundcalc-live', { lazy: false })
export const sizeEngine = createEngine('soundcalc-sizes', { lazy: true })

export function isCancelled(error: unknown) {
  return error instanceof Error && (error.name === 'AbortError' || error.message === CANCELLED)
}
