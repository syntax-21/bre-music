/* Bre Music v1.2.0 — Network-First Service Worker with Offline App-Shell Fallback.
   Online: always fetches fresh assets from server (zero stale-cache issue) and updates cache.
   Offline: serves cached app shell so IndexedDB offline songs & cached lyrics keep working without 404. */
const CACHE_NAME = 'bre-shell-v122';
const CACHE_NAME = 'bre-shell-v123';
const CORE_SHELL = [
  '/',
  '/index.html',
  '/manifest.webmanifest',
  '/logo-mark.png',
  '/favicon-32.png',
  '/css/base.css',
  '/css/views.css',
  '/css/player.css',
  '/css/modals.css',
  '/css/responsive.css',
  '/js/core.js',
  '/js/i18n.js',
  '/js/library.js',
  '/js/player.js',
  '/js/lyrics.js',
  '/js/ui.js',
  '/js/router.js',
  '/js/features.js',
  '/js/views/home.js',
  '/js/views/search.js',
  '/js/views/library.js',
  '/js/views/import-backup.js',
  '/js/views/settings.js',
  '/js/modals.js',
  '/js/widgets.js',
  '/app.js',
  '/i18n/id.json',
];

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) =>
      Promise.allSettled(
        CORE_SHELL.map((url) =>
          fetch(url, { cache: 'reload' })
            .then((res) => (res && res.ok ? cache.put(url, res.clone()) : null))
            .catch(() => null)
        )
      )
    ).catch(() => {})
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // Never intercept cross-origin requests (YouTube IFrame, Google Fonts, etc.)
  if (url.origin !== self.location.origin) return;

  // API endpoints: always network, return clean JSON 503 when offline
  if (url.pathname.startsWith('/api/')) {
    event.respondWith(
      fetch(req).catch(() =>
        new Response(JSON.stringify({ error: 'Offline', offline: true }), {
          status: 503,
          headers: { 'Content-Type': 'application/json; charset=utf-8' },
        })
      )
    );
    return;
  }

  // Page navigations: Network-First, fallback to cached /index.html (never 404 offline)
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put('/index.html', copy)).catch(() => {});
          }
          return res;
        })
        .catch(async () => {
          const cache = await caches.open(CACHE_NAME);
          return (await cache.match('/index.html')) || (await cache.match('/')) || Response.error();
        })
    );
    return;
  }

  // Same-origin static assets: Network-First with cache fallback
  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res && res.ok && res.type === 'basic') {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((c) => c.put(req, copy)).catch(() => {});
        }
        return res;
      })
      .catch(async () => {
        const cache = await caches.open(CACHE_NAME);
        return (await cache.match(req)) || (await cache.match(url.pathname)) || Response.error();
      })
  );
});
