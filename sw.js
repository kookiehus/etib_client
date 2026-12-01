/* ETIB PARFUM: кешируем только оболочку сайта (страница, стили, скрипт, иконки).
   Каталог и фото грузятся с сайта etibparfum-catalog и здесь не кешируются — всегда свежие. */
const V = 'etib-premium-v2';
const SHELL = ['./', 'index.html', 'style.css', 'app.js', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'apple-touch-icon.png'];
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(V).then((c) => Promise.all(SHELL.map((f) => c.add(f).catch(() => {})))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((x) => x !== V).map((x) => caches.delete(x)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const r = e.request;
  if (r.method !== 'GET') return;
  const u = new URL(r.url);
  if (u.origin !== location.origin) return; /* чужие адреса (каталог, фото, шрифты) — напрямую из сети */
  if (/\.(png|svg|webmanifest)$/i.test(u.pathname)) {
    e.respondWith(caches.match(r, { ignoreSearch: true }).then((hit) => hit || fetch(r)));
    return;
  }
  /* страница, стили, скрипт — сначала из сети, без сети — из копии */
  e.respondWith(caches.open(V).then((c) => fetch(r).then((res) => {
    if (res && res.ok && SHELL.some((f) => u.pathname.endsWith(f.replace('./', '/')) || u.pathname.endsWith('/'))) c.put(r, res.clone());
    return res;
  }).catch(() => c.match(r, { ignoreSearch: true }).then((h) => h || c.match('index.html')))));
});
