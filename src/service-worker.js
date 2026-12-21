// build.js supplies the current build's cache name and complete asset list.
const prefix = 'planes-airclub-'
const cacheName = prefix + version
const home = self.registration.scope
const files = new Set(assets.map((path) => new URL(path, home).href))

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(cacheName)
      .then((cache) => cache.addAll([...files].map((url) => new Request(url, { cache: 'reload' })))),
  )
})

// Stay waiting until a pilot accepts the update or all open games close.
self.addEventListener('message', (event) => {
  if (event.data === 'release-notes') event.source.postMessage({ type: 'release-notes', version, notes })
  if (event.data === 'load-update') event.waitUntil(self.skipWaiting())
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      for (const name of await caches.keys())
        if (name.startsWith(prefix) && name !== cacheName) await caches.delete(name)
      await self.clients.claim()
    })(),
  )
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET') return
  const url = new URL(request.url)
  if (request.mode === 'navigate') {
    url.search = ''
    if (url.href === home + 'index.html') url.href = home
  }
  if (!files.has(url.href)) return
  event.respondWith(
    caches.open(cacheName).then(async (cache) => (await cache.match(url.href)) || fetch(request)),
  )
})
