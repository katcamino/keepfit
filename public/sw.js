const CACHE = 'bgp-v2';
const ASSETS = [
  '/',
  '/assets/tailwind.cdn.js',
  '/assets/brand.css',
  '/assets/style.css',
  '/assets/app.js',
  '/assets/icon.svg',
  '/assets/fonts/TT-Hoves-Pro-Expanded-Light.ttf',
  '/assets/fonts/TT-Hoves-Pro-Expanded-Thin.ttf',
];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(ASSETS)));
});

self.addEventListener('activate', event => {
  event.waitUntil(caches.delete('bgp-v1'));
});

self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;
  event.respondWith(fetch(event.request).then(async response => {
    if (response.ok) {
      const cache = await caches.open(CACHE);
      await cache.put(event.request, response.clone());
    }
    return response;
  }).catch(() => caches.match(event.request, {cacheName: CACHE})));
});
