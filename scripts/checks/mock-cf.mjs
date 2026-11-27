// Simulated Cloudflare services for checks that run the real worker code outside Cloudflare:
// KV storage (a Map), D1 (a real in-memory SQLite database), static assets (the built dist/ folder) and Workers AI.
import fs from 'node:fs';
import path from 'node:path';
import { dist } from './lib.mjs';

let sqlite = null;
try { sqlite = await import('node:sqlite'); } catch { /* older Node: no database */ }
export const makeDB = () => {
  if (!sqlite) return undefined;
  const db = new sqlite.DatabaseSync(':memory:');
  const prepare = (sql) => {
    const st = db.prepare(sql); let args = [];
    const o = { bind: (...a) => { args = a; return o; }, run: async () => ({ meta: { changes: Number(st.run(...args).changes) } }), all: async () => ({ results: st.all(...args) }), first: async () => st.get(...args) ?? null };
    return o;
  };
  return { prepare, batch: async (list) => { for (const s of list) await s.run(); return []; } };
};
export const makeKV = () => {
  const m = new Map(), meta = new Map();
  return {
    m,
    get: async (k, t) => { const v = m.get(k); return v == null ? null : (t === 'json' ? JSON.parse(v) : v); },
    put: async (k, v, o) => { m.set(k, v); if (o?.metadata) meta.set(k, o.metadata); },
    delete: async (k) => { m.delete(k); },
    getWithMetadata: async (k) => ({ value: m.get(k) ?? null, metadata: meta.get(k) }),
    list: async (o = {}) => ({ keys: [...m.keys()].filter((n) => !o.prefix || n.startsWith(o.prefix)).map((name) => ({ name, metadata: meta.get(name) })), list_complete: true }),
  };
};
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.mjs': 'text/javascript', '.wasm': 'application/wasm', '.txt': 'text/plain; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.avif': 'image/avif', '.woff2': 'font/woff2', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json', '.gz': 'application/gzip' };
export const ASSETS = { fetch: async (req) => {
  const p = decodeURIComponent(new URL(req.url).pathname);
  const f = path.join(dist, p.endsWith('/') ? `${p}index.html` : p);
  if (!f.startsWith(dist) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) return new Response('Not found', { status: 404 });
  return new Response(fs.readFileSync(f), { headers: { 'content-type': TYPES[path.extname(f)] ?? 'application/octet-stream' } });
} };
export const AI = { run: async (model) => ({ response: /guard/.test(model) ? 'safe' : 'Banana time for the band.' }) };
export const ADMIN_KEY = 'secret-key-123';
export const makeEnv = () => ({ WALL: makeKV(), DB: makeDB(), ASSETS, AI, ADMIN_KEY });
