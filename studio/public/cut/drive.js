// Google Drive on the phone, no PC needed:
// 1) your own Drive (private files): Android's file picker has Google Drive built in (☰ → Drive);
// 2) a pasted Drive link to a file: downloaded natively (Capacitor Filesystem.downloadFile, no CORS);
// 3) a pasted link to a shared folder ("Anyone with the link"): listed with the Drive API and a free
//    API key (Settings), recursively, then the files you tick are downloaded.
// Downloaded files are routed: clips/photos/songs -> media, LUT/title/SFX packs -> pack import,
// .txt/.lrc -> lyric sheet.

/** All Drive ids in a pasted text (links or bare ids). */
export function parseDriveLinks(text) {
  const out = []; const seen = new Set();
  const add = (id, kind) => { if (id && !seen.has(id)) { seen.add(id); out.push({ id, kind }); } };
  const s = String(text || '');
  for (const m of s.matchAll(/\/folders\/([A-Za-z0-9_-]{10,})/g)) add(m[1], 'folder');
  for (const m of s.matchAll(/\/file\/d\/([A-Za-z0-9_-]{10,})/g)) add(m[1], 'file');
  for (const m of s.matchAll(/\/(?:document|spreadsheets|presentation)\/d\/([A-Za-z0-9_-]{10,})/g)) add(m[1], 'doc');
  for (const m of s.matchAll(/(\S*)[?&]id=([A-Za-z0-9_-]{10,})/g)) add(m[2], /folderview/.test(m[1]) ? 'folder' : 'file');
  if (!out.length && /^[A-Za-z0-9_-]{20,}$/.test(s.trim())) add(s.trim(), 'file');
  return out;
}

export const apiFileUrl = (id, key) => `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(id)}?alt=media&supportsAllDrives=true&key=${encodeURIComponent(key)}`;
export const directFileUrl = (id) => `https://drive.usercontent.google.com/download?id=${encodeURIComponent(id)}&export=download&confirm=t`;

const FOLDER = 'application/vnd.google-apps.folder';
/**
 * List a shared folder recursively (Drive API v3 + API key). Returns [{id, name, path, mimeType, size}].
 * fetchFn is injectable for tests.
 */
export async function listDriveFolder(folderId, key, { fetchFn = fetch, depth = 4, path = '', max = 2000, onProgress } = {}) {
  if (!key) throw new Error('A shared folder needs a free Google API key (Settings → Google Drive)');
  const out = [];
  const walk = async (id, p, d) => {
    let token = '';
    do {
      const q = encodeURIComponent(`'${id}' in parents and trashed = false`);
      const url = `https://www.googleapis.com/drive/v3/files?q=${q}&fields=nextPageToken,files(id,name,mimeType,size)&pageSize=1000&supportsAllDrives=true&includeItemsFromAllDrives=true&key=${encodeURIComponent(key)}${token ? `&pageToken=${encodeURIComponent(token)}` : ''}`;
      const r = await fetchFn(url); if (!r.ok) throw new Error(r.status === 404 ? 'Folder not found: share it as "Anyone with the link"' : r.status === 403 ? 'Drive refused the key: enable "Google Drive API" for it' : `Drive ${r.status}`);
      const j = await r.json(); token = j.nextPageToken || '';
      for (const f of j.files || []) {
        if (f.mimeType === FOLDER) { if (d < depth) await walk(f.id, `${p}${f.name}/`, d + 1); }
        else if (!f.mimeType?.startsWith('application/vnd.google-apps')) { out.push({ id: f.id, name: f.name, path: `${p}${f.name}`, mimeType: f.mimeType, size: +f.size || 0 }); onProgress?.(out.length); if (out.length >= max) return; }
      }
    } while (token && out.length < max);
  };
  await walk(folderId, path, 0); return out;
}

/** What a downloaded file is for. */
export function routeOf(name, path = name) {
  const n = String(name).toLowerCase(), p = String(path).toLowerCase();
  if (/\.(cube|setting|drfx|zip)$/.test(n)) return 'pack';
  if (/\.(wav|aiff?)$/.test(n) && /sound|sfx|effect|impact|whoosh|riser|transition/.test(p)) return 'pack';
  if (/\.(mp3|m4a|aac|wav|flac|ogg|opus|aiff?)$/.test(n)) return 'song';
  if (/\.(mp4|mov|m4v|webm|mkv|3gp|jpe?g|png|webp|heic|gif)$/.test(n)) return 'media';
  if (/\.(txt|lrc|srt)$/.test(n)) return 'lyrics';
  return 'skip';
}
export function routeFiles(files) {
  const r = { media: [], song: [], pack: [], lyrics: [], skip: [] };
  for (const f of files) r[routeOf(f.name, f.drivePath || f.name)].push(f);
  return r;
}

const mimeOf = (name) => ({ mp4: 'video/mp4', mov: 'video/quicktime', m4v: 'video/mp4', webm: 'video/webm', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', mp3: 'audio/mpeg', m4a: 'audio/mp4', wav: 'audio/wav', flac: 'audio/flac', ogg: 'audio/ogg', zip: 'application/zip', txt: 'text/plain', lrc: 'text/plain' }[String(name).split('.').pop().toLowerCase()] || 'application/octet-stream');

/**
 * Download one Drive file to a File. On the phone: native download to the cache (big videos never pass
 * through JS memory as base64), then read back. In a browser: the Drive API with the key (CORS-enabled).
 */
export async function downloadDriveFile(f, { key, onProgress, Cap = globalThis.Capacitor, fetchFn = fetch } = {}) {
  const name = f.name || `drive-${f.id}`; const FS = Cap?.Plugins?.Filesystem;
  if (Cap?.isNativePlatform?.() && FS?.downloadFile) {
    const path = `drive/${f.id}-${name.replace(/[^\w.-]+/g, '_')}`;
    let h = null; if (onProgress && FS.addListener) h = await FS.addListener('progress', (e) => { if (e.url?.includes(f.id) && e.contentLength) onProgress(e.bytes / e.contentLength); });
    try {
      const r = await FS.downloadFile({ url: key ? apiFileUrl(f.id, key) : directFileUrl(f.id), path, directory: 'CACHE', recursive: true, progress: !!onProgress });
      const uri = r.path?.startsWith('file:') || r.path?.startsWith('/') ? r.path : (await FS.getUri({ path, directory: 'CACHE' })).uri;
      const blob = await (await fetchFn(Cap.convertFileSrc(uri))).blob();
      if (blob.size < 20000 && /^text\/html/.test(blob.type)) throw new Error(`"${name}" is not shared as "Anyone with the link" (Drive sent a sign-in page)`);
      const file = new File([blob], name, { type: blob.type && blob.type !== 'application/octet-stream' ? blob.type : mimeOf(name) }); file.drivePath = f.path || name; file.cachePath = path;
      return file;
    } finally { h?.remove?.(); }
  }
  if (!key) throw new Error('In the browser, Drive links need the free Google API key (Settings → Google Drive); in the app they work without it');
  const r = await fetchFn(apiFileUrl(f.id, key)); if (!r.ok) throw new Error(r.status === 404 ? `"${name}" not found or not shared` : `Drive ${r.status} for "${name}"`);
  const total = +r.headers.get('content-length') || f.size || 0; const parts = []; let got = 0;
  if (r.body?.getReader) { const rd = r.body.getReader(); for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); got += value.length; if (total) onProgress?.(got / total); } }
  else parts.push(new Uint8Array(await r.arrayBuffer()));
  const file = new File(parts, name, { type: r.headers.get('content-type')?.split(';')[0] || mimeOf(name) }); file.drivePath = f.path || name; return file;
}

/** Name of a single shared file (Drive API with key), else a generic name. */
export async function driveFileMeta(id, key, fetchFn = fetch) {
  if (!key) return { id, name: `drive-${id.slice(0, 6)}` };
  const r = await fetchFn(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(id)}?fields=id,name,mimeType,size&supportsAllDrives=true&key=${encodeURIComponent(key)}`);
  if (!r.ok) return { id, name: `drive-${id.slice(0, 6)}` }; const j = await r.json(); return { id, name: j.name, mimeType: j.mimeType, size: +j.size || 0 };
}
