// Makes the game work offline once it has been opened online.
// Our own files: newest version from the network when there is one, saved copy when there isn't.
// The physics library and fonts never change at their address, so the saved copy is always used.
const CACHE = 'hamster-v1';
const OWN = ['./', 'manifest.webmanifest', 'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png'];
const PLANCK = 'https://cdn.jsdelivr.net/npm/planck@1.0.6/dist/planck.min.js';
const FONTS = 'https://fonts.googleapis.com/css2?family=Nunito:wght@600;800&display=swap';

async function saveFonts(cache) {
  const res = await fetch(FONTS); if (!res.ok) return;
  const css = await res.clone().text(); await cache.put(FONTS, res);
  await Promise.allSettled([...css.matchAll(/url\((https:[^)]+)\)/g)].map(m => cache.add(m[1])));
}

self.addEventListener('install', e => e.waitUntil((async () => {
  const cache = await caches.open(CACHE);
  await cache.addAll([...OWN.map(u => new Request(u, {cache: 'reload'})), PLANCK]);
  await saveFonts(cache).catch(() => {}); // nice to have: without it the text falls back to the system font
  self.skipWaiting();
})()));

self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('hamster-') && k !== CACHE) await caches.delete(k);
  await self.clients.claim();
})()));

self.addEventListener('fetch', e => {
  const req = e.request; if (req.method !== 'GET') return;
  const url = new URL(req.url), own = url.origin === location.origin;
  if (own) e.respondWith((async () => {
    const cache = await caches.open(CACHE), key = req.mode === 'navigate' ? './' : url.origin + url.pathname;
    const stop = new AbortController(), timer = setTimeout(() => stop.abort(), 4000); // a dead slow connection counts as offline
    try {
      const res = await fetch(req.url, {cache: 'no-cache', signal: stop.signal});
      if (res.ok) await cache.put(key, res.clone());
      return res;
    } catch (err) {
      const saved = await cache.match(key); if (saved) return saved; throw err;
    } finally { clearTimeout(timer); }
  })());
  else if (/(^|\.)(jsdelivr\.net|googleapis\.com|gstatic\.com)$/.test(url.hostname)) e.respondWith((async () => {
    const cache = await caches.open(CACHE), saved = await cache.match(req.url); if (saved) return saved;
    const res = await fetch(req); if (res.ok || res.type === 'opaque') await cache.put(req.url, res.clone()); return res;
  })());
});
