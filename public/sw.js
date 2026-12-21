const SCOPE = new URL(self.registration.scope);
const CACHE = 'keepfit-v1:' + SCOPE.pathname;
const ASSETS = [
  './',
  'assets/tailwind.cdn.js',
  'assets/brand.css',
  'assets/style.css',
  'assets/app.js',
  'assets/habit-route.js',
  'assets/route-atlas.png',
  'assets/habit-pit-stop.js',
  'assets/pit-stop.js',
  'assets/team-track.png',
  'assets/preparation.jpg',
  'assets/intro/garage/nutrition-arches.jpg',
  'assets/intro/garage/movement-arches.jpg',
  'assets/intro/garage/recovery-arches.jpg',
  'assets/team-forming.svg',
  'assets/rating-leader.jpg',
  'assets/rating-car.png',
  'assets/rating-avatars.jpg',
  'assets/icon.svg',
  'assets/fonts/TT-Hoves-Pro-Expanded-Light.ttf',
  'assets/fonts/TT-Hoves-Pro-Expanded-Thin.ttf',
].map(path => new URL(path, SCOPE).href);

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(ASSETS)));
});

self.addEventListener('activate', event => {
  if (SCOPE.pathname === '/') {
    event.waitUntil(Promise.all(['bgp-v1', 'bgp-v2'].map(name => caches.delete(name))));
  }
});

self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== SCOPE.origin ||
      !url.pathname.startsWith(SCOPE.pathname) || url.searchParams.has('sso')) return;
  const isAsset = url.pathname.startsWith(SCOPE.pathname + 'assets/');
  if (!isAsset && event.request.mode !== 'navigate') return;
  event.respondWith(fetch(event.request).then(async response => {
    if (response.ok) {
      const cache = await caches.open(CACHE);
      await cache.put(event.request, response.clone());
    }
    return response;
  }).catch(async () => {
    const cache = await caches.open(CACHE);
    return await cache.match(event.request) ||
      (!isAsset && await cache.match(SCOPE.href)) || Response.error();
  }));
});
