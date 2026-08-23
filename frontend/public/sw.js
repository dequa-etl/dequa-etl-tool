// Bump this version whenever you want all clients to drop their cache.
const CACHE_NAME = 'dequa-etl-cache-v4';

// Paths that must NEVER be served from cache — always go straight to the network.
const BYPASS_PREFIXES = ['/api/', '/health', '/ws'];

// If the network doesn't answer within this window, fall back to cache instead of
// hanging the page load (e.g. Docker engine still starting: the port accepts the
// connection but never responds, which otherwise stalls every request for minutes).
const NETWORK_TIMEOUT_MS = 3000;

const shouldBypass = (url) => {
  const path = new URL(url).pathname;
  return BYPASS_PREFIXES.some(p => path.startsWith(p));
};

// Vite content-hashed bundles: a changed file always gets a new URL, so a cached
// entry for a given URL can never be stale — safe to serve cache-first.
const isImmutableAsset = (url) => new URL(url).pathname.startsWith('/assets/');

const fetchWithTimeout = (request) =>
  new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('sw-network-timeout')), NETWORK_TIMEOUT_MS);
    fetch(request).then(
      res => { clearTimeout(timer); resolve(res); },
      err => { clearTimeout(timer); reject(err); }
    );
  });

const putInCache = (request, response) => {
  if (response && response.ok) {
    const clone = response.clone();
    caches.open(CACHE_NAME).then(cache => cache.put(request, clone));
  }
  return response;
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

  // Content-hashed assets → cache-first (immutable), network only on miss.
  if (isImmutableAsset(url)) {
    event.respondWith(
      caches.match(request).then(cached =>
        cached || fetch(request).then(res => putInCache(request, res))
      )
    );
    return;
  }

  // Everything else (HTML, manifest, images) → network-first with a short timeout.
  // On network success: update the cache.
  // On timeout/failure: serve from cache if available, otherwise serve index.html
  // so the app shell renders and can show an offline message.
  event.respondWith(
    fetchWithTimeout(request)
      .then(res => putInCache(request, res))
      .catch(() =>
        caches.match(request)
          .then(cached => cached || caches.match('/index.html'))
          .then(res => res || new Response('Service temporarily unavailable', { status: 503 }))
      )
  );
});
