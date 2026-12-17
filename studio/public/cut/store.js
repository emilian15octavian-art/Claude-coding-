// Drafts, media library and settings in IndexedDB (projects are JSON; media bytes live in OPFS).
const DB = 'bd316-cut', VER = 1;
let dbp = null;
function db() {
  if (!dbp) dbp = new Promise((res, rej) => {
    const r = indexedDB.open(DB, VER);
    r.onupgradeneeded = () => { const d = r.result; for (const s of ['projects', 'media', 'kv']) if (!d.objectStoreNames.contains(s)) d.createObjectStore(s, { keyPath: s === 'kv' ? 'k' : 'id' }); };
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
  return dbp;
}
async function tx(store, mode, fn) {
  const d = await db();
  return new Promise((res, rej) => { const t = d.transaction(store, mode); const s = t.objectStore(store); const out = fn(s); t.oncomplete = () => res(out?.result ?? out); t.onerror = () => rej(t.error); });
}
export const saveProject = (p) => { p.updated = Date.now(); return tx('projects', 'readwrite', (s) => s.put(JSON.parse(JSON.stringify(p)))); };
export const loadProject = (id) => tx('projects', 'readonly', (s) => s.get(id));
export const deleteProject = (id) => tx('projects', 'readwrite', (s) => s.delete(id));
export const listProjects = async () => ((await tx('projects', 'readonly', (s) => s.getAll())) || []).sort((a, b) => b.updated - a.updated);
export const saveMedia = (m) => tx('media', 'readwrite', (s) => s.put(m));
export const listMedia = async () => ((await tx('media', 'readonly', (s) => s.getAll())) || []).sort((a, b) => b.added - a.added);
export const deleteMedia = (id) => tx('media', 'readwrite', (s) => s.delete(id));
export const getKV = async (k, d = null) => (await tx('kv', 'readonly', (s) => s.get(k)))?.v ?? d;
export const setKV = (k, v) => tx('kv', 'readwrite', (s) => s.put({ k, v }));
