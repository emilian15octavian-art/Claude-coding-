// Runtime test (Miniflare, open source): the worker is loaded into workerd, the same engine Cloudflare runs in
// production, with real KV and D1 emulation. The other worker test runs the code in Node, which is more forgiving:
// this one catches what only breaks on Cloudflare (module loading, missing Web APIs, bindings, the cron handler).
// Workers AI is deliberately NOT provided here, so every feature must also survive "no AI available".
import fs from 'node:fs';
import path from 'node:path';
import { result, root, dist, requireDist } from './lib.mjs';

const r = result('runtime', 'Runtime: the worker runs in Cloudflare’s own engine (workerd), with and without AI');
requireDist(r);
let Miniflare;
let convert = (o) => o;
try { const m = await import('miniflare'); Miniflare = m.Miniflare; if (m.convertV4MiniflareOptions) convert = m.convertV4MiniflareOptions; } catch { r.note('Miniflare is not installed here: skipped.'); r.finish(); process.exit(0); }
// Miniflare 5 (shipped by wrangler 4.158) takes a new options format; convertV4MiniflareOptions keeps this check's 3/4-style options working


const TYPES = { '.html': 'text/html; charset=utf-8', '.json': 'application/json', '.js': 'text/javascript', '.css': 'text/css', '.gz': 'application/gzip' };
const KEY = 'runtime-test-key';
const mf = new Miniflare(convert({
  // every worker module listed explicitly (entry first): works on Miniflare 3/4 and through the v5 converter
  modulesRoot: root,
  modules: ['worker/index.js', ...fs.readdirSync(path.join(root, 'worker')).filter((f) => f.endsWith('.js') && f !== 'index.js').map((f) => `worker/${f}`)]
    .map((rel) => ({ type: 'ESModule', path: path.join(root, rel) }))
    // JSON the worker imports (`import x from '../data/*.json' with { type: 'json' }`): wrangler bundles it in production;
    // workerd here has no JSON module type, so each file is handed over as an ES module with the same name
    .concat(fs.readdirSync(path.join(root, 'data')).filter((f) => f.endsWith('.json')).map((f) => ({ type: 'ESModule', path: path.join(root, 'data', f), contents: `export default ${fs.readFileSync(path.join(root, 'data', f), 'utf8')};` }))),
  compatibilityDate: '2025-09-01',
  kvNamespaces: ['WALL'], d1Databases: ['DB'],
  bindings: { ADMIN_KEY: KEY },
  serviceBindings: {
    // the static site, served from the built dist/ folder
    ASSETS: async (request) => {
      const p = decodeURIComponent(new URL(request.url).pathname);
      const f = path.join(dist, p.endsWith('/') ? `${p}index.html` : p);
      if (!f.startsWith(dist) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) return new Response('Not found', { status: 404 });
      return new Response(fs.readFileSync(f), { headers: { 'content-type': TYPES[path.extname(f)] ?? 'application/octet-stream' } });
    },
  },
  // the worker's calls to other websites must not leave this machine
  outboundService: async () => Response.json({}),
}));

const O = 'https://claude-coding.bleedingdebts316.workers.dev';
const call = (p, { method = 'GET', body, admin = false, headers = {} } = {}) => mf.dispatchFetch(`${O}${p}`, { method, body, headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '10.7.7.7', ...(admin ? { Authorization: `Bearer ${KEY}` } : {}), ...headers }, redirect: 'manual' });
const expect = async (name, fn) => { try { const why = await fn(); if (why) r.error(`${name}: ${why}`, 'Reproduce with `npm run check:runtime` and fix the worker code.'); } catch (e) { r.error(`${name}: crashed (${String(e?.message || e).slice(0, 200)})`, 'This fails in Cloudflare’s engine. Fix the worker code.'); } };
let n = 0;
const t = async (name, fn) => { n++; await expect(name, fn); };

try {
  await mf.ready;
  await t('fan wall', async () => { const x = await call('/api/wall'); const d = await x.json(); return x.status === 200 && Array.isArray(d.posts) ? '' : `status ${x.status}`; });
  await t('launch', async () => { const x = await call('/api/launch'); return x.status === 200 && 'launch' in (await x.json()) ? '' : `status ${x.status}`; });
  await t('founders', async () => { const x = await call('/api/founders'); return x.status === 200 ? '' : `status ${x.status}`; });
  await t('QR redirect', async () => { const x = await call('/qr', { headers: { 'Accept-Language': 'ro' } }); return x.status === 302 && (x.headers.get('location') || '').includes('/ro/') ? '' : `status ${x.status} to ${x.headers.get('location')}`; });
  await t('static site through the worker', async () => { const x = await call('/version.json'); return x.status === 200 && (await x.json()).built ? '' : `status ${x.status}`; });
  await t('Mr. D.O.M. answers with no AI available', async () => {
    const x = await call('/api/dom', { method: 'POST', body: JSON.stringify({ lang: 'en', messages: [{ role: 'user', content: 'Where can I listen to your music?' }] }) });
    const d = await x.json().catch(() => ({}));
    return x.status === 200 && typeof d.reply === 'string' && d.reply.length > 10 ? '' : `status ${x.status}, reply ${JSON.stringify(d).slice(0, 120)}`;
  });
  await t('admin is locked without the key', async () => { const x = await call('/api/fans/admin/claude-desk', { method: 'POST', body: '{}' }); return x.status === 401 ? '' : `status ${x.status} (must be 401)`; });
  await t('admin login', async () => { const x = await call('/api/wall/admin/check', { method: 'POST', body: '{}', admin: true }); return x.status === 200 ? '' : `status ${x.status}`; });
  await t('Claude desk (KV)', async () => {
    let x = await call('/api/fans/admin/claude-desk', { method: 'POST', body: JSON.stringify({ add: 'Runtime test job for Claude' }), admin: true });
    const jobs = (await x.json()).jobs || [];
    if (jobs.length !== 1) return `job not stored (status ${x.status})`;
    x = await call('/api/fans/admin/claude-desk', { method: 'POST', body: JSON.stringify({ reply: { id: jobs[0].id, text: 'done' } }), admin: true });
    return (await x.json()).jobs?.[0]?.status === 'done' ? '' : 'answer not stored';
  });
  await t('AI switchboard status (D1)', async () => {
    const x = await call('/api/fans/admin/ai-status', { method: 'POST', body: '{}', admin: true }); const d = await x.json();
    return x.status === 200 && d.providers?.length >= 5 && d.providers.every((p) => p.percent >= 0) ? '' : `status ${x.status}`;
  });
  await t('ask the AI with no provider: a clear error, not a crash', async () => {
    const x = await call('/api/fans/admin/ai-ask', { method: 'POST', body: JSON.stringify({ prompt: 'hello' }), admin: true }); const d = await x.json().catch(() => ({}));
    return x.status === 503 && d.error ? '' : `status ${x.status} ${JSON.stringify(d).slice(0, 100)}`;
  });
  await t('post text for a clip with no AI: the fixed text', async () => {
    const x = await call('/api/fans/admin/clip-copy', { method: 'POST', body: JSON.stringify({ said: 'we wrote this after work', platform: 'reel' }), admin: true }); const d = await x.json().catch(() => ({}));
    return x.status === 200 && /#christianmetal/.test(d.text || '') ? '' : `status ${x.status} ${JSON.stringify(d).slice(0, 100)}`;
  });
  await t('hive jobs and Studio queue', async () => {
    const a = await call('/api/fans/admin/hive', { method: 'POST', body: '{}', admin: true }), b = await call('/api/fans/admin/studio', { method: 'POST', body: '{}', admin: true });
    return a.status === 200 && b.status === 200 && Array.isArray((await b.json()).list) ? '' : `hive ${a.status}, studio ${b.status}`;
  });
  await t('fan comment with spam filter (D1 rate limits)', async () => {
    const x = await call('/api/wall', { method: 'POST', body: JSON.stringify({ name: 'Test', text: 'Great song!' }) });
    return x.status < 500 ? '' : `status ${x.status}`;
  });
  // The hive's shift (the cron handler) must finish without throwing, with no AI and no outside world
  await t('hive shift (cron) runs to the end', async () => {
    const w = await mf.getWorker();
    const out = await w.scheduled({ cron: '17 2 * * *' });
    if (out?.outcome && out.outcome !== 'ok') return `outcome ${out.outcome}`;
    const x = await call('/api/wall/admin/bots', { method: 'POST', body: '{}', admin: true });
    return x.status < 500 ? '' : `bots report status ${x.status}`;
  });
  r.note(`${n} features exercised inside workerd (no Workers AI, no outside network).`);
} catch (e) {
  r.error(`The worker does not start in Cloudflare’s engine: ${String(e?.message || e).slice(0, 400)}`, 'Fix the import or syntax named here: this would break the live site.');
} finally { await mf.dispose().catch(() => {}); }
r.finish();
