/* service worker: bump VERSION on every deploy */
const VERSION = 'tcb-v12';
const SHELL = ['./', 'index.html', 'style.css?v=12', 'config.js?v=12', 'engine.js?v=12', 'furigana.js?v=12', 'vendor/supabase.js?v=2.121.0', 'store.js?v=12', 'sound.js?v=12', 'app.js?v=12', 'duel.js?v=12', 'parent.js?v=12', 'cards.json', 'manifest.json', 'icons/icon-192.png'];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION && k !== VERSION + '-assets').map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.hostname.endsWith('supabase.co')) return; // API/realtime: always network
  const isArt = url.pathname.includes('/art/');
  const isLib = url.hostname === 'esm.sh';
  if (url.origin === location.origin && !isArt) {
    // app shell: network first (fresh deploys), cache fallback offline
    e.respondWith(fetch(req).then(r => { if (r.ok) { const cp = r.clone(); caches.open(VERSION).then(c => c.put(req, cp)); } return r; }).catch(() => caches.match(req, { ignoreSearch: false }).then(r => r || caches.match('index.html'))));
    return;
  }
  if (isArt || isLib) {
    // cache first
    e.respondWith(caches.match(req).then(hit => hit || fetch(req).then(r => { if (r.ok || r.type === 'opaque') { const cp = r.clone(); caches.open(VERSION + '-assets').then(c => c.put(req, cp)); } return r; })));
  }
});
