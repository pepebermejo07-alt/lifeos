// LifeOS · service worker: caché de la app + notificaciones push
const CACHE = 'lifeos-v33';
const SHELL = ['/vendor/qrcode.mjs', '/', '/index.html', '/styles.css', '/app.js', '/sky.js', '/bank.js', '/reminders.js', '/engine.js', '/presets.js', '/manifest.webmanifest', '/icons/icon-192.png'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE && k !== 'lifeos-nav').map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.pathname.startsWith('/api/') || u.origin !== location.origin) return;
  // red primero; si tarda más de 2,5 s (mala cobertura) o no hay red, la copia guardada
  const net = fetch(e.request).then(r => { if (r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); } return r; });
  const cached = () => caches.match(e.request).then(r => r || (e.request.mode === 'navigate' ? caches.match('/index.html') : undefined));
  e.respondWith(new Promise((res) => { let done = false; const t = setTimeout(() => cached().then(r => { if (r && !done) { done = true; res(r); } }), 2500);
    net.then(r => { if (!done) { done = true; clearTimeout(t); res(r); } }).catch(() => cached().then(r => { if (!done) { done = true; clearTimeout(t); res(r || Response.error()); } })); }));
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
