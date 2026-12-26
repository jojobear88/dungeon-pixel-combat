// Offline support. Game files are network-first, so a new deploy shows up on the next online visit;
// the cached copy is used only when the network fails. A new game file must be added to SHELL.
// Raise VERSION when SHELL or the caching rules change.
const VERSION = 'v3', PREFIX = 'furedia-pixel-';
const GAME = `${PREFIX}game-${VERSION}`, FONTS = `${PREFIX}fonts-${VERSION}`;
const SHELL = ['./', 'rig.js', 'cast.js', 'heroes.js', 'foes.js', 'beasts.js', 'meta.js', 'world.js', 'game.js', 'ads.js', 'ui.js', 'privacy.html',
  'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/maskable-512.png', 'icons/apple-touch-icon.png'];
const FONT_CSS = 'https://fonts.googleapis.com/css2?family=Handjet:wght@500;700;800&display=swap';
const ROOT = new URL('./', self.location).href, KNOWN = new Set(SHELL.map(p => new URL(p, ROOT).href));

// The web font is optional: without it the game falls back to a system font, so a failure here never blocks the install.
async function cacheFonts() {
  const cache = await caches.open(FONTS), signal = AbortSignal.timeout(10000);
  const css = await fetch(FONT_CSS, { signal }); if (!css.ok) return;
  const files = [...(await css.clone().text()).matchAll(/url\((https:\/\/fonts\.gstatic\.com\/[^)]+)\)/g)].map(m => m[1]);
  await cache.put(FONT_CSS, css);
  await Promise.allSettled([...new Set(files)].map(async u => { const r = await fetch(u, { signal }); if (r.ok) await cache.put(u, r); }));
}

self.addEventListener('install', e => e.waitUntil((async () => {
  const cache = await caches.open(GAME);
  await cache.addAll(SHELL.map(p => new Request(new URL(p, ROOT), { cache: 'reload' })));
  await cacheFonts().catch(() => { });
  await self.skipWaiting();
})()));

self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith(PREFIX) && k !== GAME && k !== FONTS) await caches.delete(k);
  await self.clients.claim();
})()));

async function networkFirst(e, key) {
  const cache = await caches.open(GAME);
  try {
    const r = await fetch(e.request);
    if (r.ok && !r.redirected) e.waitUntil(cache.put(key, r.clone()).catch(() => { }));
    if (r.status < 500) return r;
    return await cache.match(key) || r;
  } catch (err) {
    const hit = await cache.match(key); if (hit) return hit;
    throw err;
  }
}

async function cacheFirst(e) {
  const cache = await caches.open(FONTS), hit = await cache.match(e.request.url); if (hit) return hit;
  const r = await fetch(e.request.url); if (r.ok) e.waitUntil(cache.put(e.request.url, r.clone()).catch(() => { }));
  return r;
}

// Only the game's own files and its font are handled here. Everything else, ads included, goes straight to the network.
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  const u = new URL(e.request.url);
  if (u.hostname === 'fonts.googleapis.com' || u.hostname === 'fonts.gstatic.com') return e.respondWith(cacheFirst(e));
  let key = u.origin + u.pathname; if (key === `${ROOT}index.html`) key = ROOT;
  if (KNOWN.has(key)) e.respondWith(networkFirst(e, key));
});
