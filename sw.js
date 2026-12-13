// Service worker — precaches the full app shell (every runtime file), serves
// same-origin GETs stale-while-revalidate, and falls back to the cached
// index.html for navigations when offline.
//
// CACHE_NAME must be bumped on every deploy-affecting change so clients
// deterministically refresh (v1 pain point: users saw stale builds). After a
// deploy, a hard refresh may be needed once — documented in README.md.

const CACHE_NAME = 'overlap-v16';

const PRECACHE = [
  './',
  './index.html',
  './styles.css',
  './manifest.webmanifest',
  './src/app.js',
  './src/constants.js',
  './src/el.js',
  './src/normalize.js',
  './src/hasher.js',
  './src/catalog.js',
  './src/storage.js',
  './src/payload.js',
  './src/rules.js',
  './src/router.js',
  './src/components.js',
  './src/services/profileService.js',
  './src/services/eventService.js',
  './src/services/settingsService.js',
  './src/services/matchService.js',
  './src/services/transferService.js',
  './src/services/qrRenderer.js',
  './src/services/themeController.js',
  './src/views/home.js',
  './src/views/eventEditor.js',
  './src/views/eventView.js',
  './src/views/eventProfile.js',
  './src/views/profileEditor.js',
  './src/views/transfer.js',
  './src/views/settings.js',
  './vendor/qrcode-generator.js',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-180.png',
  './icons/icon-512-maskable.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  let url;
  try {
    url = new URL(req.url);
  } catch {
    return;
  }
  if (url.origin !== self.location.origin) return; // no cross-origin calls, ever

  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put('./index.html', copy));
          return res;
        })
        .catch(() => caches.match('./index.html').then((cached) => cached || caches.match('./'))),
    );
    return;
  }

  // Stale-while-revalidate for same-origin GETs.
  event.respondWith(
    caches.match(req).then((cached) => {
      const network = fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
          }
          return res;
        })
        .catch(() => cached);
      return cached || network;
    }),
  );
});