// Netz zuerst (damit Updates ankommen), sonst Zwischenspeicher (offline).
const CACHE = 'norristrong-v13';
const ANIM = ['anim/back-pressure.jpg', 'anim/back-pressure.mp4', 'anim/bar-holds.jpg', 'anim/bar-holds.mp4', 'anim/beinpresse.jpg', 'anim/beinpresse.mp4', 'anim/bizeps-curl-kh.jpg', 'anim/bizeps-curl-kh.mp4', 'anim/bizeps-curl-lh.jpg', 'anim/bizeps-curl-lh.mp4', 'anim/cup.jpg', 'anim/cup.mp4', 'anim/dead-hangs.jpg', 'anim/dead-hangs.mp4', 'anim/frontbeuge.jpg', 'anim/frontbeuge.mp4', 'anim/grip-fat-bar-rollen.jpg', 'anim/grip-fat-bar-rollen.mp4', 'anim/grip-rollen-lh.jpg', 'anim/grip-rollen-lh.mp4', 'anim/kniebeuge.jpg', 'anim/kniebeuge.mp4', 'anim/kreuzheben.jpg', 'anim/kreuzheben.mp4', 'anim/latzug-breit.jpg', 'anim/latzug-breit.mp4', 'anim/latzug-eng.jpg', 'anim/latzug-eng.mp4', 'anim/military-press.jpg', 'anim/military-press.mp4', 'anim/pronation.jpg', 'anim/pronation.mp4', 'anim/push-press.jpg', 'anim/push-press.mp4', 'anim/rising.jpg', 'anim/rising.mp4', 'anim/seitliches-heben-kh.jpg', 'anim/seitliches-heben-kh.mp4', 'anim/trizeps-kabelzug.jpg', 'anim/trizeps-kabelzug.mp4', 'anim/vorgebeugtes-rudern.jpg', 'anim/vorgebeugtes-rudern.mp4', 'anim/zercher-squat.jpg', 'anim/zercher-squat.mp4'];
const FILES = ['./','index.html','styles.css','app.js','plan.js','store.js','xlsx.js','excel.js','figure.js','onedrive.js','outlook.js','config.js','logo.jpg','bg.jpg','manifest.webmanifest','icon-logo-192.png','icon-logo-512.png','icon-logo-maskable.png', ...ANIM];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(r => { if (r.ok && !u.search) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); } return r; })
    .catch(() => caches.match(e.request, {ignoreSearch:true})));
});
