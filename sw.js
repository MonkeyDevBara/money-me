/* MoneyBos service worker — cache-first agar 100% offline */
const CACHE = 'moneybos-v11';
const ASSETS = [
  './', 'index.html', 'manifest.webmanifest', 'css/style.css?v=11',
  'js/core.js?v=11', 'js/goals.js?v=11', 'js/ui.js?v=11', 'js/views.js?v=11', 'js/goals-view.js?v=11', 'js/app.js?v=11',
  'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png'
];
// Saat merilis: naikkan CACHE dan semua ?v= (di sini, index.html, app.js) agar edge cache tidak menyajikan file lama.
self.addEventListener('install', (e) => {
  // cache:'reload' = lewati cache HTTP browser agar aset baru benar-benar terunduh
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS.map((u) => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(
    caches.match(e.request, { ignoreSearch: e.request.mode === 'navigate' }).then((hit) => hit || fetch(e.request).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); }
      return res;
    }).catch(() => caches.match('index.html')))
  );
});
