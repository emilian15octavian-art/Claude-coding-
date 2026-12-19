// Hive media cache: photos, videos and sounds picked from the phone gallery (or shared into AI-Hive from the
// phone's Gallery app) are kept in this browser's IndexedDB with a small thumbnail, so swapping a template slot
// or re-editing never needs the phone's file picker again. Nothing here is uploaded.
// The pure helpers (kindOf, fmtDur, filterItems, nextPick, evictList) are unit-tested in tests/media-store.test.mjs.
export const DB_NAME = 'bd316-hive-media';
export const STORE = 'media';
export const MAX_ITEMS = 200; // oldest unsaved items go first above this

export const PILLS = [
  { id: 'gallery', label: 'Gallery pick' },
  { id: 'recent', label: 'Recent hive media' },
  { id: 'video', label: 'Videos' },
  { id: 'image', label: 'Photos' },
  { id: 'saved', label: 'Saved hooks / audio' },
];

const EXT = { mp4: 'video', mov: 'video', m4v: 'video', webm: 'video', jpg: 'image', jpeg: 'image', png: 'image', webp: 'image', heic: 'image', heif: 'image', gif: 'image', mp3: 'audio', wav: 'audio', flac: 'audio', m4a: 'audio', ogg: 'audio', aac: 'audio' };
export function kindOf(type = '', name = '') {
  const t = String(type).split('/')[0];
  if (t === 'video' || t === 'image' || t === 'audio') return t;
  return EXT[String(name).split('.').pop().toLowerCase()] || 'other';
}

export function fmtDur(sec) {
  if (!Number.isFinite(sec) || sec < 0) return '';
  const s = Math.round(sec);
  return s >= 3600 ? `${Math.floor(s / 3600)}:${String(Math.floor(s / 60) % 60).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}` : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

// accept: 'media' (photos + videos), 'audio', 'image', 'video'
// Aspect check against a target frame (default 9:16 reel): how much of the picture a centred cover-crop cuts away.
// Returns { fit: 'fits' | 'crop', cut: 0..99 (percent of the picture lost), side: 'sides' | 'top-bottom' | '' }.
export function aspectFit(w, h, target = '9:16') {
  const [tw, th] = String(target).split(':').map(Number);
  if (!(w > 0 && h > 0 && tw > 0 && th > 0)) return null;
  const r = w / h, tr = tw / th, keep = Math.min(r, tr) / Math.max(r, tr);
  const cut = Math.round((1 - keep) * 100);
  return cut <= 5 ? { fit: 'fits', cut, side: '' } : { fit: 'crop', cut, side: r > tr ? 'sides' : 'top-bottom' };
}

export function filterItems(items, pill, accept = 'media') {
  const ok = (it) => (accept === 'media' ? it.kind === 'image' || it.kind === 'video' : it.kind === accept);
  const byNew = (a, b) => b.added - a.added || b.id - a.id;
  let out = items.filter(ok);
  if (pill === 'gallery') out = out.filter((it) => it.source === 'gallery' || it.source === 'share');
  else if (pill === 'video' || pill === 'image') out = out.filter((it) => it.kind === pill);
  else if (pill === 'saved') out = out.filter((it) => it.saved || it.kind === 'audio'); // saved hooks; every sound counts for the audio picker
  return out.sort(byNew);
}

// Numbered multi-select in tap order (1, 2, 3 …): tapping a picked item removes it and renumbers the rest.
export function nextPick(order, id, max = Infinity) {
  if (order.includes(id)) return order.filter((x) => x !== id);
  if (max === 1) return [id];
  return order.length >= max ? order : [...order, id];
}

// Ids to delete so at most `max` remain: oldest first, saved items never.
export function evictList(items, max = MAX_ITEMS) {
  const extra = items.length - max;
  if (extra <= 0) return [];
  return items.filter((it) => !it.saved).sort((a, b) => a.added - b.added || a.id - b.id).slice(0, extra).map((it) => it.id);
}

// ---------- IndexedDB (browser only) ----------
export function openDb() {
  return new Promise((ok, bad) => {
    const rq = indexedDB.open(DB_NAME, 1);
    rq.onupgradeneeded = () => { const s = rq.result.createObjectStore(STORE, { keyPath: 'id', autoIncrement: true }); s.createIndex('added', 'added'); };
    rq.onsuccess = () => ok(rq.result);
    rq.onerror = () => bad(rq.error);
  });
}
const tx = async (mode, fn) => {
  const db = await openDb();
  return new Promise((ok, bad) => {
    const t = db.transaction(STORE, mode); const s = t.objectStore(STORE);
    const res = fn(s);
    t.oncomplete = () => { db.close(); ok(res?.result ?? res); };
    t.onerror = () => { db.close(); bad(t.error); };
  });
};

export const all = () => tx('readonly', (s) => s.getAll());
export const get = (id) => tx('readonly', (s) => s.get(id));
export const remove = (ids) => tx('readwrite', (s) => { for (const id of [].concat(ids)) s.delete(id); });
export async function update(id, patch) {
  const it = await get(id); if (!it) return null;
  const next = { ...it, ...patch };
  await tx('readwrite', (s) => s.put(next));
  return next;
}

const THUMB = 240;
async function frameOf(file, kind) {
  if (kind === 'image') {
    const bmp = await createImageBitmap(file);
    const s = THUMB / Math.min(bmp.width, bmp.height);
    const c = new OffscreenCanvas(Math.max(1, Math.round(bmp.width * s)), Math.max(1, Math.round(bmp.height * s)));
    c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height); bmp.close?.();
    return { thumb: await c.convertToBlob({ type: 'image/jpeg', quality: 0.8 }), w: c.width, h: c.height };
  }
  // video / audio: metadata (duration), and for video one frame at 0.5 s
  const url = URL.createObjectURL(file);
  const el = document.createElement(kind === 'video' ? 'video' : 'audio');
  el.muted = true; el.preload = 'metadata'; el.playsInline = true; el.src = url;
  try {
    await new Promise((ok, bad) => { el.onloadedmetadata = ok; el.onerror = () => bad(new Error('unreadable')); setTimeout(() => bad(new Error('timeout')), 15000); });
    const dur = el.duration;
    if (kind !== 'video') return { dur };
    el.currentTime = Math.min(0.5, (dur || 1) / 2);
    await new Promise((ok) => { el.onseeked = ok; setTimeout(ok, 4000); });
    const s = THUMB / Math.max(1, Math.min(el.videoWidth, el.videoHeight));
    const c = new OffscreenCanvas(Math.max(1, Math.round(el.videoWidth * s)), Math.max(1, Math.round(el.videoHeight * s)));
    c.getContext('2d').drawImage(el, 0, 0, c.width, c.height);
    return { dur, thumb: await c.convertToBlob({ type: 'image/jpeg', quality: 0.8 }), w: c.width, h: c.height };
  } finally { URL.revokeObjectURL(url); el.removeAttribute('src'); el.load?.(); }
}

// Store files (File/Blob with name/type) and return their records; thumbnails are made one by one.
export async function addFiles(files, source = 'gallery') {
  const out = [];
  let n = 0;
  for (const f of files) {
    const kind = kindOf(f.type, f.name);
    if (kind === 'other') continue;
    let meta = {};
    try { meta = await frameOf(f, kind); } catch { /* keep the file, no thumbnail */ }
    const rec = { name: f.name || `${kind}-${Date.now()}`, type: f.type, size: f.size, kind, source, saved: false, added: Date.now() + n++, blob: f, ...meta };
    rec.id = await tx('readwrite', (s) => s.add(rec));
    out.push(rec);
  }
  const ids = evictList(await all());
  if (ids.length) await remove(ids);
  return out;
}

// Files shared in by the service worker arrive without thumbnails: make them now.
export async function fillThumbs() {
  for (const it of await all()) {
    if (it.needsThumb) {
      let meta = {};
      try { meta = await frameOf(it.blob, it.kind); } catch { /* leave it plain */ }
      await update(it.id, { ...meta, needsThumb: false });
    }
  }
}

export const toFile = (it) => (it.blob instanceof File ? it.blob : new File([it.blob], it.name, { type: it.type }));
