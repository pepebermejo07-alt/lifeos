// LifeOS · service worker: caché de la app + notificaciones push
const CACHE = 'lifeos-v23';
const SHELL = ['/vendor/qrcode.mjs', '/', '/index.html', '/styles.css', '/app.js', '/engine.js', '/presets.js', '/manifest.webmanifest', '/icons/icon-192.png'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE && k !== 'lifeos-nav').map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.pathname.startsWith('/api/') || u.origin !== location.origin) return;
  // red primero, caché si no hay conexión
  e.respondWith(fetch(e.request).then(r => { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); return r; }).catch(() => caches.match(e.request).then(r => r || caches.match('/'))));
});
self.addEventListener('push', (e) => {
  let d = {}; try { d = e.data.json(); } catch { d = { title: 'LifeOS', body: e.data?.text() }; }
  e.waitUntil(self.registration.showNotification(d.title || 'LifeOS', { body: d.body || '', tag: d.tag, data: { url: d.url || '/#/hoy' }, icon: '/icons/icon-192.png', badge: '/icons/icon-192.png' }));
});
// iOS abre la app instalada sin respetar la URL del aviso: dejamos la ruta apuntada y la app la lee al abrirse
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = e.notification.data?.url || '/#/hoy';
  e.waitUntil((async () => {
    if (url.startsWith('http') && !url.startsWith(self.location.origin)) return clients.openWindow(url);
    const c = await caches.open('lifeos-nav'); await c.put('/__nav', new Response(JSON.stringify({ url, at: Date.now() })));
    const all = await clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const w of all) { w.postMessage({ nav: url }); if ('focus' in w) return w.focus(); }
    return clients.openWindow(url);
  })());
});
