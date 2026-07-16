const CACHE = 'fincontrol-v19';
const STATIC = [
  '/',
  '/index.html',
  '/manifest.json',
  '/css/styles.css',
  '/js/api.js',
  '/js/utils.js',
  '/js/components.js',
  '/js/app.js',
  '/js/reports.js',
  '/js/insights.js',
  '/js/subscription.js',
  '/js/theme.js',
  '/js/auth.js',
  '/icons/icon-192.png',
  '/icons/icon-512.png'
];

self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(CACHE).then(c => c.addAll(STATIC)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  // Só intercepta GET http(s); API sempre vai à rede (nunca cache)
  if (e.request.method !== 'GET' || !e.request.url.startsWith('http') || e.request.url.includes('/api/')) {
    return;
  }
  // Demais recursos: rede primeiro, cai no cache se offline
  e.respondWith(
    fetch(e.request)
      .then(res => {
        if (res.ok) {
          const clone = res.clone();
          caches.open(CACHE).then(c => c.put(e.request, clone));
        }
        return res;
      })
      .catch(() => caches.match(e.request))
  );
});
