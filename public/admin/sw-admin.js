// AI-Hive admin service worker (scope /admin/). One job: the Web Share Target. In the phone's Gallery app,
// Share → AI-Hive posts the chosen photos/videos to /admin/share; they are stored in this browser's IndexedDB
// (the same "bd316-hive-media" store the gallery tray uses) and the admin page opens with the tray showing them.
// Nothing is uploaded and no admin page is cached: every other request goes straight to the network.
const DB = 'bd316-hive-media', STORE = 'media';
const EXT = { mp4: 'video', mov: 'video', m4v: 'video', webm: 'video', jpg: 'image', jpeg: 'image', png: 'image', webp: 'image', heic: 'image', heif: 'image', gif: 'image', mp3: 'audio', wav: 'audio', flac: 'audio', m4a: 'audio', ogg: 'audio', aac: 'audio' };
const kindOf = (f) => { const t = (f.type || '').split('/')[0]; return ['video', 'image', 'audio'].includes(t) ? t : EXT[(f.name || '').split('.').pop().toLowerCase()] || 'other'; };

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

function openDb() {
  return new Promise((ok, bad) => {
    const rq = indexedDB.open(DB, 1);
    rq.onupgradeneeded = () => { const s = rq.result.createObjectStore(STORE, { keyPath: 'id', autoIncrement: true }); s.createIndex('added', 'added'); };
    rq.onsuccess = () => ok(rq.result); rq.onerror = () => bad(rq.error);
  });
}

async function receive(req) {
  let n = 0;
  try {
    const form = await req.formData();
    const files = form.getAll('media').filter((f) => f && typeof f === 'object' && f.size > 0 && kindOf(f) !== 'other');
    if (files.length) {
      const db = await openDb();
      await new Promise((ok, bad) => {
        const t = db.transaction(STORE, 'readwrite'); const s = t.objectStore(STORE); const now = Date.now();
        files.forEach((f, i) => s.add({ name: f.name || `shared-${now + i}`, type: f.type, size: f.size, kind: kindOf(f), source: 'share', saved: false, added: now + i, blob: f, needsThumb: true }));
        t.oncomplete = ok; t.onerror = () => bad(t.error);
      });
      db.close(); n = files.length;
    }
  } catch { n = -1; }
  return Response.redirect(`/admin/?shared=${n}#gallery`, 303);
}

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method === 'POST' && url.origin === self.location.origin && url.pathname === '/admin/share') e.respondWith(receive(e.request));
});
