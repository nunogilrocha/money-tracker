// Keeps the app itself on the phone, so it opens without a connection.
// Money data never passes through here: /api requests go straight to the network.
// The build fills in the version and the file list (see vite.config.ts).
const CACHE = 'app-__VERSION__'
const FILES = __FILES__
const SLOW = 4000

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const page = await fetch('/', { cache: 'reload' })
    // A login page must never be stored as if it were the app.
    if (!page.ok || page.redirected) throw new Error('App page not available')
    const cache = await caches.open(CACHE)
    await cache.addAll(FILES)
    await cache.put('/', page)
    await self.skipWaiting()
  })())
})

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const name of await caches.keys()) {
      if (name.startsWith('app-') && name !== CACHE) await caches.delete(name)
    }
    await self.clients.claim()
  })())
})

async function openPage(request) {
  const saved = await caches.match('/')
  const network = fetch(request)
  if (!saved) return network
  try {
    const slow = new Promise((resolve) => setTimeout(resolve, SLOW))
    const response = await Promise.race([network, slow])
    // Redirects to the login page are passed on. Server errors open the saved app instead.
    return response && response.status < 500 ? response : saved
  } catch {
    return saved
  } finally {
    network.catch(() => {})
  }
}

self.addEventListener('fetch', (event) => {
  const { request } = event
  const url = new URL(request.url)
  if (request.method !== 'GET' || url.origin !== location.origin) return
  // Cloudflare uses /cdn-cgi/ to log in.
  if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/cdn-cgi/')) return
  if (request.mode === 'navigate') event.respondWith(openPage(request))
  else if (FILES.includes(url.pathname)) {
    event.respondWith(caches.match(url.pathname).then((saved) => saved ?? fetch(request)))
  }
})
