const CACHE_NAME = 'snaprate-v4-ocr-v1';
const ASSETS = [
  './',
  './index.html',
  './app.js',
  './digit-model.js',
  './ocr.js',
  './manifest.json',
  './apple-touch-icon.png',
  './icon-192.png',
  './icon-512.png'
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(ASSETS.map((url) => new Request(url, { cache: 'reload' }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k.startsWith('snaprate-') && k !== CACHE_NAME).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  const scope = self.registration.scope;
  if (!url.href.startsWith(scope)) return;
  const path = url.origin + url.pathname;
  const asset = ASSETS.find((entry) => new URL(entry, scope).href === path);
  if (!asset) return;
  e.respondWith(caches.open(CACHE_NAME).then(async (cache) =>
    (await cache.match(new URL(asset, scope))) || fetch(e.request)
  ));
});
