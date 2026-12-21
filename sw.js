// Netz zuerst (damit Updates ankommen), sonst Zwischenspeicher (offline).
const CACHE = 'norristrong-v6';
const FILES = ['./','index.html','styles.css','app.js','plan.js','store.js','xlsx.js','excel.js','onedrive.js','config.js','logo.jpg','bg.jpg','manifest.webmanifest','icon-logo-192.png','icon-logo-512.png','icon-logo-maskable.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(r => { if (r.ok && !u.search) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); } return r; })
    .catch(() => caches.match(e.request, {ignoreSearch:true})));
});
