// Bump this version whenever you want all clients to drop their cache.
const CACHE_NAME = 'aegis-etl-cache-v3';

// Paths that must NEVER be served from cache — always go straight to the network.
const BYPASS_PREFIXES = ['/api/', '/health', '/ws'];

const shouldBypass = (url) => {
  const path = new URL(url).pathname;
  return BYPASS_PREFIXES.some(p => path.startsWith(p));
};

// Install: open cache but don't pre-cache anything — let the app warm it naturally.
self.addEventListener('install', event => {
  self.skipWaiting();
  event.waitUntil(caches.open(CACHE_NAME));
});

// Activate: delete every old cache so stale hashed assets can't come back.
self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(
        keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const { request } = event;

  // Only intercept GET requests.
  if (request.method !== 'GET') return;

  const url = request.url;

  // Never intercept cross-origin requests.
  if (!url.startsWith(self.location.origin)) return;

  // API calls, health checks, and websockets → pure network, no caching.
  if (shouldBypass(url)) return;

  // Everything else (HTML, JS, CSS, images, manifest) → network-first.
  // On network success: update the cache.
  // On network failure: serve from cache if available, otherwise serve index.html
  // so the app shell renders and can show an offline message.
  event.respondWith(
    fetch(request)
      .then(response => {
        if (response.ok) {
          const clone = response.clone();
          caches.open(CACHE_NAME).then(cache => cache.put(request, clone));
        }
        return response;
      })
      .catch(() =>
        caches.match(request)
          .then(cached => cached || caches.match('/index.html'))
          .then(res => res || new Response('Service temporarily unavailable', { status: 503 }))
      )
  );
});
