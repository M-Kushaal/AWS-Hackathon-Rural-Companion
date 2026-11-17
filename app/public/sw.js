// Network first, cache as fallback. Same-origin GET requests only.
// After one online visit, the app shell, its code and the last /api/mandi answer load offline.
const CACHE = 'rural-companion-v2';

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(['/'])));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // map tiles and weather go straight to the network

  const fromCache = async () => {
    const hit = await caches.match(req);
    if (!hit) return null;
    // Mark the copy, so the app can say it is showing saved data rather than a live answer.
    const headers = new Headers(hit.headers);
    headers.set('x-from-cache', '1');
    return new Response(await hit.blob(), { status: hit.status, statusText: hit.statusText, headers });
  };

  event.respondWith(
    fetch(req)
      .then(async (res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy));
          return res;
        }
        // The API answered with an error (server down behind the proxy): use the saved copy if there is one.
        if (url.pathname.startsWith('/api/')) return (await fromCache()) || res;
        return res;
      })
      .catch(async () => {
        const hit = await fromCache();
        if (hit) return hit;
        if (req.mode === 'navigate') return (await caches.match('/')) || Response.error();
        return Response.error();
      })
  );
});
