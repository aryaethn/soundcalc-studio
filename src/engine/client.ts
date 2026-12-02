// The page's side of the engine: one worker for the whole app, and a typed
// `request()` that turns postMessage's fire-and-forget into a Promise.
//
// It is created once, at module level, outside React. Components read it;
// they never own it (React may run components and effects more than once).

import type { EngineRequest, EngineStatus, RequestEnvelope, ResponseMap, WorkerMessage } from './protocol'

type Pending = { resolve: (value: unknown) => void; reject: (error: Error) => void }

function createEngine() {
  const worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })

  // Requests waiting for a reply, by id.
  const pending = new Map<number, Pending>()
  let nextId = 1

  let status: EngineStatus = { stage: 'loading-runtime' }
  const listeners = new Set<() => void>()

  function setStatus(next: EngineStatus) {
    status = next
    for (const listener of listeners) listener()
  }

  worker.onmessage = (event: MessageEvent<WorkerMessage>) => {
    const message = event.data
    if (message.type === 'status') {
      setStatus(message.status)
      return
    }
    const entry = pending.get(message.id)
    if (!entry) return
    pending.delete(message.id)
    if (message.ok) entry.resolve(message.result)
    else entry.reject(new Error(message.error))
  }

  // The worker script itself failed to load or threw outside a request.
  worker.onerror = (event) => {
    const error = new Error(event.message || 'Engine worker crashed')
    setStatus({ stage: 'failed', error: error.message })
    for (const entry of pending.values()) entry.reject(error)
    pending.clear()
  }

  /** Send a request; the result type follows from the request type. */
  function request<T extends EngineRequest['type']>(
    request: Extract<EngineRequest, { type: T }>,
  ): Promise<ResponseMap[T]> {
    const id = nextId++
    return new Promise((resolve, reject) => {
      pending.set(id, { resolve: resolve as (value: unknown) => void, reject })
      const envelope: RequestEnvelope = { id, request }
      worker.postMessage(envelope)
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

export const engine = createEngine()
