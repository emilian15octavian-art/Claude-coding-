// App-shell cache so the Studio opens instantly (and offline shows the last UI). API calls are never cached.
const CACHE = 'bd316-studio-1.0.0'; // bump with every release (scripts/release.mjs does it)
const SHELL = ['./', 'index.html', 'styles.css', 'app.js', 'lutgl.js', 'layers.js', 'manifest.webmanifest', 'icon.svg', 'icon-512.png', 'icon-192.png', 'brand/logo-white.png', 'brand/Nunito-Black.ttf', 'brand/Nunito-ExtraBold.ttf', 'brand/Nunito-Bold.ttf'];
self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.includes('/api/')) return;
  // network first (fresh UI after updates), cache as fallback
  e.respondWith(fetch(e.request).then((r) => { if (r.ok) { const copy = r.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); } return r; }).catch(() => caches.match(e.request)));
});
