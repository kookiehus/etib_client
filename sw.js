/* ETIB PARFUM: кешируем только оболочку сайта (страница, стили, скрипт, иконки).
   Фото грузятся с сайта etibparfum-catalog напрямую; каталог (cards.js) — всегда из сети, а последняя копия хранится на случай, если сети нет. */
const V = 'etib-dopamine-v116';
const DATA = 'etib-cards';
const SHELL = ['./', 'index.html', 'style.css', 'app.js', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'apple-touch-icon.png'];
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(V).then((c) => Promise.all(SHELL.map((f) => c.add(f).catch(() => {})))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((x) => x !== V && x !== DATA).map((x) => caches.delete(x)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const r = e.request;
  if (r.method !== 'GET') return;
  const u = new URL(r.url);
  /* каталог cards.js: сначала из сети, последняя удачная копия (без ?t=) — на случай, если сети нет */
  if (/\/cards\.js$/.test(u.pathname)) {
    const key = u.origin + u.pathname;
    e.respondWith(caches.open(DATA).then((c) => fetch(r).then((res) => {
      if (res && (res.ok || res.type === 'opaque')) c.put(key, res.clone());
      return res;
    }).catch(() => c.match(key).then((h) => h || Response.error()))));
    return;
  }
  if (u.origin !== location.origin) return; /* остальные чужие адреса (фото, шрифты) — напрямую из сети */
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
