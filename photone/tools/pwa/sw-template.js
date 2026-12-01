/* PHOTONE Service Worker (generiert durch tools/pwa/finalize.mjs – nicht von Hand bearbeiten). */
/* global __PRECACHE__ */
const VERSION = '__VERSION__';
const APP_CACHE = `photone-app-${VERSION}`;
const SONG_CACHE = 'photone-songs-__SONGS__';
const PRECACHE = __PRECACHE__;

self.addEventListener('install', event => {
  event.waitUntil(
    caches
      .open(APP_CACHE)
      // Kein automatisches skipWaiting: Die App aktiviert neue Versionen erst, wenn kein Song läuft.
      .then(cache => cache.addAll(PRECACHE.map(u => new Request(u, { cache: 'reload' })))),
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches
      .keys()
      .then(keys => Promise.all(keys.filter(k => (k.startsWith('photone-app-') && k !== APP_CACHE) || (k.startsWith('photone-songs-') && k !== SONG_CACHE)).map(k => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

function timeout(ms) {
  return new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), ms));
}

async function networkFirst(request, cacheName, ms) {
  const cache = await caches.open(cacheName);
  try {
    const res = await Promise.race([fetch(request), timeout(ms)]);
    if (res && res.ok) cache.put(request, res.clone());
    return res;
  } catch (e) {
    const hit = (await cache.match(request)) || (await caches.match(request));
    if (hit) return hit;
    throw e;
  }
}

async function cacheFirst(request, cacheName) {
  const hit = await caches.match(request);
  if (hit) return hit;
  const res = await fetch(request);
  if (res && res.ok && res.type === 'basic') {
    const cache = await caches.open(cacheName);
    cache.put(request, res.clone());
  }
  return res;
}

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (req.headers.has('range')) return; // Medien-Range-Anfragen dem Browser überlassen
  if (req.mode === 'navigate') {
    event.respondWith(
      networkFirst(req, APP_CACHE, 3500).catch(async () => (await caches.match('./')) || (await caches.match('index.html')) || Response.error()),
    );
    return;
  }
  const path = url.pathname;
  if (/\/songs\/[^/]+\/(audio|preview)\.mp3$/.test(path)) {
    event.respondWith(cacheFirst(req, SONG_CACHE));
    return;
  }
  if (/\/songs\/(index\.json|[^/]+\/song\.json)$/.test(path)) {
    event.respondWith(networkFirst(req, SONG_CACHE, 3000));
    return;
  }
  event.respondWith(cacheFirst(req, APP_CACHE));
});

self.addEventListener('message', event => {
  if (event.data === 'skipWaiting') self.skipWaiting();
});
