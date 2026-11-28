// Service worker: simpan "cangkang" aplikasi agar terbuka cepat dan tetap tampil saat offline.
// (Permainan online tetap membutuhkan koneksi ke server.) Strategi: jaringan dulu, cache sebagai cadangan.
const CACHE = 'psa-v2';
const SHELL = ['./', 'index.html', 'css/style.css', 'css/3d.css', 'js/app.js', 'js/scene.js', 'js/util.js', 'js/heroes.js', 'js/audio.js',
  'js/board.js', 'js/dice.js', 'js/net.js', 'manifest.webmanifest', 'icons/icon.svg'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api/') || url.pathname.startsWith('/guru') || url.pathname === '/ws') return;
  e.respondWith(
    fetch(req).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
      return res;
    }).catch(() => caches.match(req).then((r) => r || caches.match('index.html')))
  );
});
