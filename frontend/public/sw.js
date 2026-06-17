const CACHE_NAME = 'aegis-etl-cache-v2';

// Install: take control immediately so old broken caches are replaced
self.addEventListener('install', event => {
  self.skipWaiting();
  event.waitUntil(caches.open(CACHE_NAME));
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(
        keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k))
      ))
      .then(() => self.clients.claim())
  );
});

// Network-first for navigations and JS/CSS so redesigns are never stuck on stale assets
self.addEventListener('fetch', event => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  // Never intercept cross-origin requests (API calls to the backend at :8000, CDN assets, etc.)
  // Let the browser handle them directly so CORS headers flow through untouched.
  if (url.origin !== self.location.origin) return;

  const isAppShell = request.mode === 'navigate' || url.pathname.endsWith('.js') || url.pathname.endsWith('.css');

  if (isAppShell) {
    event.respondWith(
      fetch(request)
        .then(response => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then(cache => cache.put(request, copy));
          }
          return response;
        })
        .catch(() => caches.match(request).then(cached => cached || caches.match('/index.html')))
    );
    return;
  }

  event.respondWith(
    caches.match(request).then(cached => cached || fetch(request))
  );
});
