// The page's side of offline use (decisions 32a, 32c, 32e): registers the
// service worker (service-worker.ts) and tracks what the footer shows:
// whether the site is saved for offline use, whether the network is there,
// and whether a new version is waiting.

import { create } from 'zustand'

export type OfflineState = {
  /** Service workers exist here (not in development, where files change constantly). */
  supported: boolean
  /** Every file is saved: the site works without a network. */
  ready: boolean
  /** Saving the files for the first time. */
  saving: boolean
  online: boolean
  /**
   * waiting: a new version is downloaded and waits for "Reload".
   * elsewhere: another tab switched to the new version; this tab still runs
   * the old one, whose files are gone, so it needs a reload too.
   */
  update: { kind: 'waiting'; worker: ServiceWorker } | { kind: 'elsewhere' } | null
}

export const useOffline = create<OfflineState>()(() => ({
  supported: import.meta.env.PROD && 'serviceWorker' in navigator,
  ready: false,
  saving: false,
  online: navigator.onLine,
  update: null,
}))

let reloadRequested = false

/** "Reload": the waiting version takes over, and this page reloads from it. */
export function applyUpdate() {
  const { update } = useOffline.getState()
  reloadRequested = true
  if (update?.kind === 'waiting') update.worker.postMessage('skip-waiting')
  else location.reload()
}

export function registerServiceWorker() {
  window.addEventListener('online', () => useOffline.setState({ online: true }))
  window.addEventListener('offline', () => useOffline.setState({ online: false }))
  if (!useOffline.getState().supported) return

  const hadController = navigator.serviceWorker.controller !== null

  // A worker's state goes installing → installed → activating → activated.
  const follow = (worker: ServiceWorker | null) => {
    if (!worker) return
    const check = () => {
      if (worker.state === 'installing') useOffline.setState({ saving: !useOffline.getState().ready })
      // Installed while an older version runs this tab: an update.
      if (worker.state === 'installed' && navigator.serviceWorker.controller)
        useOffline.setState({ update: { kind: 'waiting', worker } })
      if (worker.state === 'activated') useOffline.setState({ ready: true, saving: false })
    }
    check()
    worker.addEventListener('statechange', check)
  }

  void navigator.serviceWorker
    .register(`${import.meta.env.BASE_URL}sw.js`)
    .then((registration) => {
      if (registration.active) useOffline.setState({ ready: true })
      if (registration.waiting && navigator.serviceWorker.controller)
        useOffline.setState({ update: { kind: 'waiting', worker: registration.waiting } })
      follow(registration.installing)
      registration.addEventListener('updatefound', () => follow(registration.installing))
    })
    .catch(() => useOffline.setState({ supported: false }))

  // A new version took over this tab. Expected after "Reload"; on a first
  // visit, the first version taking over is not an update; otherwise it
  // was another tab's "Reload".
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (reloadRequested) location.reload()
    else if (hadController) useOffline.setState({ update: { kind: 'elsewhere' } })
  })
}
