// Hashed build assets use their cached copy. Pages and data try the network with a deadline.
// After one online visit, the app shell, its code and the last /api/mandi answer load offline.
const CACHE = 'rural-companion-__BUILD_ID__';

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    const response = await fetch('/', { cache: 'reload' });
    if (!response.ok) throw new Error('Could not cache the app');
    const html = await response.clone().text();
    // Cache all screen chunks during installation, including tools the person has not opened.
    // Entry assets alone would leave newly opened record screens unavailable offline.
    const manifest = await fetch('/offline-assets.json', { cache: 'reload' });
    if (!manifest.ok) throw new Error('Could not cache the screen assets');
    const screenAssets = await manifest.json();
    if (!Array.isArray(screenAssets) || !screenAssets.every((name) => typeof name === 'string' && /^assets\/[^?#]+\.(?:js|css)$/.test(name))) {
      throw new Error('Invalid offline asset manifest');
    }
    const assets = [...html.matchAll(/<(?:script|link)\b[^>]*?(?:src|href)=["']([^"']+)["']/gi)]
      .map((match) => new URL(match[1], self.location.origin))
      .filter((url) => url.origin === self.location.origin && url.pathname.startsWith('/assets/'))
      .map((url) => url.href);
    await cache.addAll([...new Set([...assets, ...screenAssets.map((name) => new URL(`/${name}`, self.location.origin).href)])]);
    await cache.put('/', response);
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('rural-companion-') && k !== CACHE).map((k) => caches.delete(k))))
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

  event.respondWith((async () => {
    if (url.pathname.startsWith('/assets/')) {
      const asset = await caches.match(req);
      if (asset) return asset;
    }
    return fetch(req, { signal: AbortSignal.timeout(url.pathname.startsWith('/api/') ? 20_000 : 5_000) })
      .then(async (res) => {
        if (res.ok) {
          const copy = res.clone();
          event.waitUntil(caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {}));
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
      });
  })());
});
