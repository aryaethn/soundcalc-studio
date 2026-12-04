/// <reference lib="webworker" />
// The service worker (decisions 32a–32c): makes the whole Studio work
// offline after one visit.
//
// A service worker is a script the browser keeps between visits. It sits
// between the site's pages (and their workers) and the network, and can
// answer their requests itself. Its life has three events:
//   install   a new version arrives: download every file of the site into a
//             cache named after that version (the build lists the files);
//   activate  it takes over: delete the caches of older versions;
//   fetch     each request: answer from the cache, else from the network.
//
// A new version installs in the background but waits while an older one
// still controls open tabs, so a tab never mixes two versions. The page
// shows "A new version is ready" and, when the user agrees, tells the
// waiting version to take over (see register.ts).
//
// scripts/build-sw.ts fills in VERSION and FILES and strips the types.

declare const self: ServiceWorkerGlobalScope
declare const VERSION: string
declare const FILES: string[]

const PREFIX = 'soundcalc-studio-'
const CACHE = PREFIX + VERSION

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) =>
      // cache: 'no-cache' asks the server even if the browser's HTTP cache
      // has a copy: that copy could belong to the previous deploy.
      cache.addAll(FILES.map((file) => new Request(file, { cache: 'no-cache' }))),
    ),
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      for (const name of await caches.keys()) {
        if (name.startsWith(PREFIX) && name !== CACHE) await caches.delete(name)
      }
      // The first version takes over the open tab right away: it has no
      // older version to wait for, and the visitor is offline-ready now.
      await self.clients.claim()
    })(),
  )
})

self.addEventListener('fetch', (event) => {
  const request = event.request
  const url = new URL(request.url)
  if (request.method !== 'GET' || !url.href.startsWith(self.registration.scope)) return

  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE)
      // Pages are routes of one app (/workbench, /learn…): offline, any of
      // them is the app's index.html, which then shows the right page.
      if (request.mode === 'navigate') {
        const app = await cache.match(self.registration.scope + 'index.html')
        if (app) return app
      }
      // ignoreVary: servers mark responses "Vary: Origin" (or Accept-Encoding),
      // and a cached copy then only matches requests with the same headers.
      // The files were saved with plain requests; the page asks for its
      // scripts with an Origin header. They're the same file either way.
      return (await cache.match(request, { ignoreSearch: true, ignoreVary: true })) ?? fetch(request)
    })(),
  )
})

// "Reload" in the page: the waiting version takes over now.
self.addEventListener('message', (event) => {
  if (event.data === 'skip-waiting') void self.skipWaiting()
})
