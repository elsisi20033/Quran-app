// Offline support: app shell + page data (stale-while-revalidate), fonts & audio cache-first.
const VERSION = 'v16';
const SHELL = `shell-${VERSION}`;
const DATA = 'data-v1';
const FONTS = 'fonts-v1';
const ASSETS = ['./', 'index.html', 'css/app.css', 'js/app.js', 'js/quran.js', 'js/store.js', 'js/ui.js', 'js/mushaf.js', 'js/sync.js', 'js/firebase-config.js', 'data/meta.json', 'data/similar.json', 'data/1405/meta.json', 'fonts/oldmadina-qmh.woff2', 'manifest.webmanifest', 'icons/icon.svg'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(SHELL).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith('shell-') && k !== SHELL).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  if (/\.woff2$/.test(url.pathname) || url.hostname === 'fonts.gstatic.com') {
    e.respondWith(cacheFirst(e.request, FONTS));
  } else if (url.origin === location.origin && /\/data\/(\d+\/)?pages\//.test(url.pathname)) {
    e.respondWith(cacheFirst(e.request, DATA));
  } else if (url.origin === location.origin || url.hostname === 'fonts.googleapis.com') {
    e.respondWith(staleWhileRevalidate(e.request, SHELL));
  }
});
async function cacheFirst(req, name) {
  const c = await caches.open(name);
  const hit = await c.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok || res.type === 'opaque') c.put(req, res.clone());
  return res;
}
async function staleWhileRevalidate(req, name) {
  const c = await caches.open(name);
  const hit = await c.match(req, { ignoreSearch: true });
  const net = fetch(req).then((res) => { if (res.ok) c.put(req, res.clone()); return res; }).catch(() => hit);
  return hit || net;
}
