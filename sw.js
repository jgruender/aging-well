// Offline support: try the network first (so updates arrive), fall back to the saved copy.
const CACHE = 'calisthenics-v25';
const FILES = ['./', 'index.html', 'style.css', 'plan.js', 'meals.js', 'schedule.js', 'reminders.js', 'hydration.js', 'sleep.js', 'weekly.js', 'figure.js', 'video.js', 'app.js', 'samples.html', 'manifest.webmanifest', 'icon.png'];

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

// Reminders: the server sends an empty push; we ask it what to say, then show it.
self.addEventListener('push', (e) => {
  e.waitUntil((async () => {
    let item = { title: 'Aging Well', body: 'A small step is due.' };
    try {
      const saved = await (await caches.open('aw-config')).match('aw-config');
      const cfg = saved ? await saved.json() : null;
      const sub = await self.registration.pushManager.getSubscription();
      if (cfg && sub) {
        const res = await fetch(`${cfg.url}/pop`, { headers: { 'x-endpoint': sub.endpoint } });
        if (res.ok) item = await res.json();
      }
    } catch (err) { /* offline or server down: show the generic line */ }
    await self.registration.showNotification(item.title, { body: item.body, icon: 'icon.png', tag: item.title });
  })());
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then((list) => (list[0] ? list[0].focus() : self.clients.openWindow('./'))));
});
