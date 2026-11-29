/*
 * DeutschReel service worker. Two jobs only:
 *   1. keep the app's built files on the phone, so it opens fast
 *   2. show a friendly offline screen instead of the browser's error page
 * It never stores pages with your data, and never touches /api requests.
 */
const VERSION = 'v1';
const SHELL = `dr-shell-${VERSION}`;
const ASSETS = `dr-assets-${VERSION}`;
const OFFLINE = '/offline.html';
const MAX_ASSETS = 150; // old files from earlier versions get pushed out

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(SHELL)
      .then((cache) => cache.addAll([OFFLINE, '/icons/icon-192.png']))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(keys.filter((k) => k.startsWith('dr-') && k !== SHELL && k !== ASSETS).map((k) => caches.delete(k)));
      await self.clients.claim();
    })()
  );
});

async function fromCacheFirst(request) {
  const cache = await caches.open(ASSETS);
  const hit = await cache.match(request);
  if (hit) return hit;
  const response = await fetch(request);
  // Only real files are kept: never an error or a redirect to the login.
  if (response.status === 200 && !response.redirected) {
    await cache.put(request, response.clone());
    const keys = await cache.keys();
    await Promise.all(keys.slice(0, Math.max(0, keys.length - MAX_ASSETS)).map((k) => cache.delete(k)));
  }
  return response;
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/')) return;

  if (request.mode === 'navigate') {
    // Pages always come from the network; offline shows the friendly screen.
    event.respondWith(
      fetch(request).catch(async () => (await caches.match(OFFLINE)) ?? Response.error())
    );
    return;
  }
  // Built files have a unique name per version, so a stored copy is always right.
  if (url.pathname.startsWith('/_next/static/') || url.pathname.startsWith('/icons/')) {
    event.respondWith(fromCacheFirst(request));
  }
});
