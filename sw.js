// Офлайн и быстрый запуск: код приложения берётся из сети, а без сети — из кэша. Данные (GitHub API) не кэшируются здесь:
// последний снимок данных приложение хранит само. Из сети — мимо кэша браузера (no-cache): GitHub Pages разрешает
// держать файлы 10 минут, и без этого новая версия приходила бы не сразу.
const CACHE = 'parserss-app-1.4.10';
const SHELL = ['./', 'index.html', 'app.css', 'js/app.js', 'js/api.js', 'js/model.js', 'manifest.webmanifest', 'icons/icon-v2.svg',
  'icons/icon-192-v2.png', 'fonts/onest-cyrillic.woff2', 'fonts/onest-latin.woff2', 'fonts/unbounded-cyrillic.woff2', 'fonts/unbounded-latin.woff2'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== self.location.origin) return; // GitHub API и фото ss.com — напрямую
  e.respondWith(fetch(url.href, { cache: 'no-cache' }).then((res) => {
    if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); }
    return res;
  }).catch(() => caches.match(e.request, { ignoreSearch: true }).then((r) => r || caches.match('index.html'))));
});
