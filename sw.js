// Offline support: try the network first (so updates arrive), fall back to the saved copy.
const CACHE = 'calisthenics-v21';
const FILES = ['./', 'index.html', 'style.css', 'plan.js', 'meals.js', 'schedule.js', 'hydration.js', 'sleep.js', 'weekly.js', 'figure.js', 'video.js', 'app.js', 'samples.html', 'manifest.webmanifest', 'icon.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  const old = (k) => k.startsWith('calisthenics-') && k !== CACHE;
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter(old).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(self.location.origin)) return;
  e.respondWith(
    // 'no-cache' stops the phone reusing an old copy without checking.
    fetch(e.request.url, { cache: 'no-cache' })
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(e.request, copy));
        }
        return res;
      })
      .catch(() => caches.match(e.request, { ignoreSearch: true })),
  );
});
