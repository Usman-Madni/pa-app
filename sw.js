// Butler's copy on the device (a service worker). It keeps the app's own files, so Butler opens at once and without
// internet: Butler itself (and index.html, which leads to it) opens from this copy straight away, while a newer one is
// fetched behind it; when one arrives, the open page is told ("New version ready") and it's what opens next time. The
// other files are fetched fresh when there's a connection. Only Butler's own files and its fonts are kept; your data never passes through here (the data file,
// OneDrive and To Do are reached directly, as before).
const CACHE = 'butler-v1';
const CORE = ['PA%20App.html', 'PA%20App%20Guide.html', 'index.html', 'manifest.webmanifest', 'icon.svg', 'icon-maskable.svg'];

// What opens from the copy first. Not on this computer's test server (sw.js?copy tries it there): a change must show at once.
const PAGES = ['PA%20App.html', 'index.html'];
const COPY_FIRST = self.location.hostname !== 'localhost' || self.location.search === '?copy';
// Fetch a page again and keep it. A Butler that differs from the copy just opened is said to the open pages.
async function renew(page, hit) {
  const old = hit && hit.clone();
  const r = await fetch(page, { cache: 'no-cache' });
  if (!r.ok) return r; // keep the copy there is
  const text = await r.clone().text();
  const newer = !!old && (await old.text()) !== text;
  if (!old || newer) await (await caches.open(CACHE)).put(page, r.clone());
  if (newer && page === 'PA%20App.html') for (const c of await self.clients.matchAll({ type: 'window', includeUncontrolled: true })) c.postMessage({ butler: 'new-version' });
  return r;
}

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(CORE.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const own = url.origin === self.location.origin;
  const font = /^(fonts\.googleapis\.com|fonts\.gstatic\.com)$/.test(url.hostname);
  if (!own && !font) return; // OneDrive, Microsoft, price services: straight to the network
  const hidden = /[?&]widgets\b/.test(url.search); // Butler's page with no screen (ticks, widgets): from the copy, like Butler
  if (own && url.search && !hidden) return; // sign-in answers and the like: never from the copy
  if (font) { // fonts: the copy first, refreshed in the background
    e.respondWith(caches.open(CACHE).then(async (c) => {
      const hit = await c.match(req);
      const fresh = fetch(req).then((r) => { if (r.ok || r.type === 'opaque') c.put(req, r.clone()); return r; }).catch(() => hit);
      return hit || fresh;
    }));
    return;
  }
  const page = PAGES.find((f) => url.pathname.endsWith('/' + f)) || (url.pathname.endsWith('/') ? 'index.html' : '');
  if (page && COPY_FIRST) {
    const copy = caches.open(CACHE).then((c) => c.match(page));
    const fresh = copy.then((hit) => renew(page, hit));
    e.waitUntil(fresh.catch(() => { /* no connection: next time */ }));
    e.respondWith(copy.then((hit) => hit || fresh));
    return;
  }
  // The other files: fresh when online (kept for next time), the copy when not.
  e.respondWith(fetch(req).then((r) => {
    if (r.ok) { const copy = r.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
    return r;
  }).catch(async () => (await caches.match(req)) || (req.mode === 'navigate' ? caches.match('PA%20App.html') : Response.error())));
});
