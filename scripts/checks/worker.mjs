// Worker simulation tests: every live feature of worker/ is exercised end to end against simulated Cloudflare
// services (KV storage, a real SQLite database standing in for D1, Workers AI and outside websites), including
// abuse cases (spam, fake files, password guessing). Runs in `npm run check` and in Cloudflare's deploy gate, so a
// change that breaks a feature is never deployed. Add a test here whenever a feature is added.
import fs from 'node:fs';
import path from 'node:path';
import { result, root } from './lib.mjs';

const r = result('worker', 'Worker: every live feature, simulated end to end');
const ok = (cond, msg, fix = 'Run `npm run check:worker` and fix the feature named here.') => { if (!cond) r.error(msg, fix); return cond; };
let passed = 0;
const t = async (name, fn) => {
  try { await fn(); passed++; } catch (e) { r.error(`${name}: crashed (${String(e?.message || e).slice(0, 120)})`, 'Fix the worker code named here.'); }
};

// ---------- simulated Cloudflare ----------
let sqlite = null;
try { sqlite = await import('node:sqlite'); } catch { /* older Node: database tests are skipped */ }
const makeDB = () => {
  if (!sqlite) return undefined;
  const db = new sqlite.DatabaseSync(':memory:');
  const prep = (sql) => {
    const st = db.prepare(sql);
    let args = [];
    const o = {
      bind: (...a) => { args = a; return o; },
      run: async () => ({ meta: { changes: Number(st.run(...args).changes) } }),
      all: async () => ({ results: st.all(...args) }),
      first: async () => st.get(...args) ?? null,
    };
    return o;
  };
  return { prepare: prep, batch: async (list) => { for (const s of list) await s.run(); return []; } };
};
const makeKV = () => {
  const m = new Map(), meta = new Map();
  return {
    m,
    get: async (k, t2) => { const v = m.get(k); return v == null ? null : (t2 === 'json' ? JSON.parse(v) : t2 === 'arrayBuffer' ? v : v); },
    put: async (k, v, o) => { m.set(k, v); if (o?.metadata) meta.set(k, o.metadata); },
    delete: async (k) => { m.delete(k); },
    getWithMetadata: async (k) => ({ value: m.get(k) ?? null, metadata: meta.get(k) }),
    list: async (o = {}) => ({ keys: [...m.keys()].filter((n) => !o.prefix || n.startsWith(o.prefix)).map((name) => ({ name, metadata: meta.get(name) })), list_complete: true }),
  };
};
const dist = path.join(root, process.env.OUT_DIR || 'dist');
const ASSETS = { fetch: async (req) => {
  const p = new URL(req.url).pathname;
  const f = path.join(dist, p.endsWith('/') ? `${p}index.html` : p);
  return fs.existsSync(f) ? new Response(fs.readFileSync(f), { headers: { 'content-security-policy': 'x', 'strict-transport-security': 'x', 'x-content-type-options': 'nosniff', 'referrer-policy': 'x' } }) : new Response('', { status: 404 });
} };
const AI = { run: async (model) => ({ response: model.includes('guard') ? 'safe' : 'Banana time for the band.\nHey friend, thank you so much for supporting us. — Mr. D.I.P. & RUSH' }) };
const outside = [];
globalThis.fetch = async (u, o = {}) => {
  u = String(u); outside.push(u.split('?')[0]);
  if (u.includes('open-meteo')) return Response.json({ current: { temperature_2m: 6.4, weather_code: 61 } });
  if (u.includes('indexnow')) return new Response('', { status: 202 });
  if (u.includes('osv.dev')) return Response.json({ results: JSON.parse(o.body).queries.map(() => ({})) });
  return Response.json({});
};
// VIRAL_EXAM off for the posting-mechanics tests (bare test posts); the exam has its own tests with it on
// BRAND_GATE off likewise (bare test media carry no signature logo); the signature gate has its own tests with it on
const env = () => ({ WALL: makeKV(), DB: makeDB(), ASSETS, AI, ADMIN_KEY: 'secret-key-123', KOFI_TOKEN: 'kofi-token', VIRAL_EXAM: 'off', BRAND_GATE: 'off' });
const ip = (n) => ({ 'CF-Connecting-IP': `10.0.0.${n}` });
const req = (url, method = 'GET', body, headers = {}) => new Request(`https://claude-coding.bleedingdebts316.workers.dev${url}`, { method, body, headers: { 'Content-Type': 'application/json', ...headers } });
const admin = { Authorization: 'Bearer secret-key-123' };

const { wall } = await import(path.join(root, 'worker/wall.js'));
const { fans } = await import(path.join(root, 'worker/fans.js'));
const index = await import(path.join(root, 'worker/index.js'));
const { runBots, TEAM, BUDGET, pickEmail } = await import(path.join(root, 'worker/bots.js'));
const { runChecks } = await import(path.join(root, 'worker/health.js'));
const W = (e, url, method, body, h) => wall(req(url, method, body, h), e, new URL(`https://x${url}`).pathname, { domChat: (rq) => index.domChat(rq, e), fans, qrRedirect: index.qrRedirect });
const F = (e, url, method, body, h) => fans(req(url, method, body, h), e, new URL(`https://x${url}`).pathname);

// ---------- fan wall ----------
await t('fan wall', async () => {
  const e = env();
  let res = await W(e, '/api/wall/admin/post', 'POST', JSON.stringify({ title: 'Hello', text: 'First news' }), admin);
  ok(res.status === 200, 'Admin cannot post on the fan wall');
  const pid = (await res.json()).post.id;
  res = await W(e, '/api/wall/admin/post', 'POST', JSON.stringify({ text: 'x' }), { Authorization: 'Bearer wrong' });
  ok(res.status === 401, 'A wrong admin key is not refused');
  res = await W(e, '/api/wall/comment', 'POST', JSON.stringify({ postId: pid, name: 'Ana', text: 'great song' }), ip(1));
  ok(res.status === 200, 'A kind comment is refused');
  res = await W(e, '/api/wall/comment', 'POST', JSON.stringify({ postId: pid, name: 'Troll', text: 'you are a f*cking joke' }), ip(2));
  ok(res.status === 422, 'An insulting comment is not blocked');
  res = await W(e, '/api/wall/comment', 'POST', JSON.stringify({ postId: pid, name: 'Spam', text: 'visit www.spam.top now' }), ip(3));
  ok(res.status === 422, 'A spam link in a comment is not blocked');
  if (e.DB) {
    res = await W(e, '/api/wall/comment', 'POST', JSON.stringify({ postId: pid, name: 'Ana', text: 'again quickly' }), ip(1));
    ok(res.status === 429, 'Comment rate limit does not work');
    await W(e, '/api/wall/react', 'POST', JSON.stringify({ postId: pid, emoji: '🤘' }), ip(1));
    res = await W(e, '/api/wall/react', 'POST', JSON.stringify({ postId: pid, emoji: '🤘' }), ip(1));
    ok((await res.json()).reactions['🤘'] === 1, 'A visitor can react twice with the same emoji');
  }
  res = await W(e, '/api/wall');
  const d = await res.json();
  ok(d.posts.length === 1 && d.posts[0].title === 'Hello' && d.posts[0].comments.length === 1, 'The fan wall feed is wrong');
  ok((await (await W(e, '/api/wall/news')).json()).posts.length === 1, 'The News feed is wrong');
});

// ---------- videos, uploads, streaming ----------
await t('videos', async () => {
  const e = env();
  const pid = (await (await W(e, '/api/wall/admin/post', 'POST', JSON.stringify({ text: 'clip', hasVideo: true, onVideos: true }), admin)).json()).post.id;
  const fake = new TextEncoder().encode('<html>not a video</html>');
  let res = await wall(new Request(`https://x/api/wall/admin/media/${pid}`, { method: 'PUT', body: fake, headers: { 'Content-Type': 'video/mp4', ...admin } }), e, `/api/wall/admin/media/${pid}`);
  ok(res.status === 415, 'A fake video file is accepted');
  const mp4 = new Uint8Array(2000); mp4.set([0, 0, 0, 32, 0x66, 0x74, 0x79, 0x70]);
  res = await wall(new Request(`https://x/api/wall/admin/media/${pid}`, { method: 'PUT', body: mp4, headers: { 'Content-Type': 'video/mp4', ...admin } }), e, `/api/wall/admin/media/${pid}`);
  ok(res.status === 200, 'A real MP4 upload is refused');
  res = await W(e, `/api/wall/vid/${pid}`, 'GET', undefined, { Range: 'bytes=100-199' });
  ok(res.status === 206 && res.headers.get('Content-Range') === 'bytes 100-199/2000', 'Video streaming (HTTP ranges, needed by iPhones) is broken');
  ok((await (await W(e, '/api/wall/videos')).json()).posts.length === 1, 'The Videos page feed is wrong');
  res = await W(e, '/api/wall/admin/post', 'POST', JSON.stringify({ link: 'https://www.instagram.com/reel/C7abcDEF123/' }), admin);
  ok((await res.json()).post.embed?.src === 'https://www.instagram.com/reel/C7abcDEF123/embed/', 'Instagram reel links do not work');
  res = await W(e, '/api/wall/admin/post', 'POST', JSON.stringify({ link: 'https://evil.example/reel/x' }), admin);
  ok(res.status === 400, 'An unknown link is accepted as a reel');
});

// ---------- admin lock ----------
await t('admin lock', async () => {
  if (!sqlite) return r.note('Admin lock test skipped (no SQLite in this Node version).');
  const e = env();
  for (let i = 0; i < 10; i++) await W(e, '/api/wall/admin/check', 'POST', '{}', { Authorization: `Bearer guess${i}`, ...ip(66) });
  let res = await W(e, '/api/wall/admin/check', 'POST', '{}', { ...admin, ...ip(66) });
  ok(res.status === 429, 'Password guessing is not locked out after 10 wrong keys');
  res = await W(e, '/api/wall/admin/check', 'POST', '{}', { ...admin, ...ip(67) });
  ok(res.status === 200, 'The band is locked out by someone else\'s wrong guesses');
});

// ---------- Ko-fi, founders, launch, milestones, collaborate, share pages, weather ----------
await t('fans', async () => {
  const e = env();
  const kofi = (data) => fans(new Request('https://x/api/kofi', { method: 'POST', body: new URLSearchParams({ data: JSON.stringify(data) }) }), e, '/api/kofi');
  let res = await kofi({ verification_token: 'wrong', from_name: 'Bad' });
  ok(res.status === 401, 'Ko-fi webhook accepts a wrong token');
  res = await kofi({ verification_token: 'kofi-token', kofi_transaction_id: 't1', is_public: true, from_name: 'Maria', message: 'Love Killer Maze!', amount: '5.00', currency: 'EUR', email: 'maria@example.com' });
  ok(res.status === 200, 'A valid Ko-fi donation is refused');
  await kofi({ verification_token: 'kofi-token', kofi_transaction_id: 't1', is_public: true, from_name: 'Maria' });
  await kofi({ verification_token: 'kofi-token', kofi_transaction_id: 't2', is_public: false, from_name: 'Secret Person', amount: '10' });
  const stored = await e.WALL.get('founders', 'json');
  ok(stored.length === 2, 'Ko-fi duplicates are not ignored');
  ok(!JSON.stringify(stored).includes('maria@example.com'), 'Ko-fi e-mail addresses are stored (privacy)');
  ok(stored.every((f) => f.thanks && f.thanks.length > 20), 'Thank-you drafts are missing');
  const pub = (await (await F(e, '/api/founders')).json()).founders;
  ok(pub.length === 1 && pub[0].name === 'Maria', 'Private supporters appear in the Hall of Founders');
  res = await F(e, '/api/fans/admin/launch', 'POST', JSON.stringify({ title: 'Launch', date: new Date(Date.now() + 864e5).toISOString(), kind: 'single' }), admin);
  ok(res.status === 200 && (await (await F(e, '/api/launch')).json()).launch?.title === 'Launch', 'The launch countdown cannot be set');
  // 🎟️ Patreon supporters vault: hidden until set, wrong code refused, right code opens it, admin only
  ok((await (await F(e, '/api/vault')).json()).open === false, 'The supporters vault shows before it is set');
  res = await F(e, '/api/fans/admin/vault', 'POST', JSON.stringify({ code: 'debt dec26', items: [{ title: 'Demo', url: 'https://example.com/demo', note: 'early' }, { title: 'No link', url: 'javascript:alert(1)' }] }));
  ok(res.status === 401 || res.status === 403, 'Anyone can change the supporters vault');
  res = await F(e, '/api/fans/admin/vault', 'POST', JSON.stringify({ code: 'debt dec26', items: [{ title: 'Demo', url: 'https://example.com/demo', note: 'early' }, { title: 'No link', url: 'javascript:alert(1)' }] }), admin);
  ok(res.status === 200 && (await res.json()).items.length === 1, 'The vault keeps unsafe links');
  ok((await (await F(e, '/api/vault')).json()).open === true, 'The vault stays hidden after it is set');
  res = await F(e, '/api/vault', 'POST', JSON.stringify({ code: 'wrong' }), ip(11));
  ok(res.status === 403, 'A wrong vault code opens the vault');
  res = await F(e, '/api/vault', 'POST', JSON.stringify({ code: 'DEBTDEC26' }), ip(12));
  ok(res.status === 200 && (await res.json()).items?.[0]?.title === 'Demo', 'The right vault code does not open the vault');
  // 🎞️ stock search: needs the Pixabay key (Keys box), admin only, returns playable video links
  res = await F(e, '/api/fans/admin/stock', 'POST', JSON.stringify({ q: 'storm' }), admin);
  ok(res.status === 400, 'Stock search runs without a Pixabay key');
  await e.WALL.put('keys', JSON.stringify({ pixabay: 'pxkey' }));
  { const rf = globalThis.fetch; globalThis.fetch = async (u, o) => (/pixabay\.com\/api\/videos/.test(String(u)) ? Response.json({ totalHits: 1, hits: [{ id: 7, tags: 'storm, sky', duration: 12, pageURL: 'https://pixabay.com/videos/id-7/', videos: { large: { url: 'https://cdn.pixabay.com/video/7.mp4', width: 1920, height: 1080 } } }, { id: 8, tags: 'beach, happy, summer', duration: 9, pageURL: 'x', videos: { large: { url: 'https://cdn.pixabay.com/video/8.mp4' } } }] }) : rf(u, o));
    try { res = await F(e, '/api/fans/admin/stock', 'POST', JSON.stringify({ q: 'storm <script>' }), admin); const st = await res.json(); ok(st.hits?.[0]?.url === 'https://cdn.pixabay.com/video/7.mp4' && st.q === 'storm script' && st.hits.length === 1, 'Stock search does not return clean, on-theme Pixabay video links (a beach clip got through)'); } finally { globalThis.fetch = rf; } }
  res = await F(e, '/api/fans/admin/stock', 'POST', JSON.stringify({ q: 'storm' }));
  ok(res.status === 401 || res.status === 403, 'Anyone can use the stock search');
  await F(e, '/api/fans/admin/milestones', 'POST', JSON.stringify({ milestones: [{ title: 'First 10 founders', current: 2, goal: 10, reward: 'Credits' }] }), admin);
  ok((await (await F(e, '/api/milestones')).json()).milestones[0]?.goal === 10, 'Milestones cannot be saved');
  // RM-06: launch, founders and newsletter milestones count by themselves (live showed launch 0/1 and newsletter 0/100 after the launch)
  await e.WALL.put('launch', JSON.stringify({ title: 'Launch', date: new Date(Date.now() - 864e5).toISOString() }));
  await F(e, '/api/fans/admin/milestones', 'POST', JSON.stringify({ milestones: [{ title: 'Official launch on 10 December', current: 0, goal: 1, reward: 'Wallpapers' }, { title: 'First 10 founders', current: 0, goal: 10, reward: 'Credits' }, { title: '100 people in the community (newsletter)', current: 0, goal: 100, reward: 'Video' }, { title: 'Plays of the new single', current: 7, goal: 50, reward: 'x', source: 'manual' }] }), admin);
  const join = (email, ip) => F(e, '/api/newsletter/joined', 'POST', JSON.stringify({ email }), { 'cf-connecting-ip': ip });
  await join('Fan@Example.com', '1.1.1.1'); await join('fan@example.com ', '2.2.2.2'); await join('other@example.org', '3.3.3.3'); await join('spam@example.org', '3.3.3.3');
  const bad = await join('not-an-email', '4.4.4.4');
  const ms6 = (await (await F(e, '/api/milestones')).json()).milestones;
  const foundersNow = ((await e.WALL.get('founders', 'json')) ?? []).length;
  ok(ms6[0].current === 1 && ms6[1].current === foundersNow && foundersNow > 0 && ms6[2].current === 0 && ms6[3].current === 7 && bad.status === 400, `Milestones do not count launch/founders by themselves, or unverified newsletter reports raise the public number (${JSON.stringify(ms6.map((m) => m.current))}, founders ${foundersNow}, bad ${bad.status})`);
  const adm6 = await (await F(e, '/api/fans/admin/milestones', 'POST', '{}', admin)).json();
  ok(adm6.newsletterRecorded === 2, `The admin page does not see the recorded newsletter sign-ups (${adm6.newsletterRecorded})`);
  // setting the next launch keeps the launch milestone reached (review 23 Dec)
  await F(e, '/api/fans/admin/launch', 'POST', JSON.stringify({ title: 'Next single', date: new Date(Date.now() + 30 * 864e5).toISOString(), kind: 'single' }), admin);
  ok((await (await F(e, '/api/milestones')).json()).milestones[0].current === 1, 'The launch milestone falls back to 0 when the next launch is set');
  ok(!JSON.stringify(await e.WALL.get('nl-subs', 'json')).includes('example'), 'The newsletter counter stores an e-mail address');
  res = await F(e, '/api/collab', 'POST', JSON.stringify({ type: 'artist', name: 'Ion', email: 'ion@example.ro', message: 'We play Christian rock in Cluj, let us collaborate!' }), ip(5));
  ok(res.status === 200, 'The Collaborate form refuses a real message');
  res = await F(e, '/api/collab', 'POST', JSON.stringify({ type: 'artist', name: 'Spam', email: 'x@y.zz', message: 'cheap stuff at https://spam.example now' }), ip(6));
  ok(res.status === 422, 'The Collaborate form accepts links in the message');
  const pid = (await (await W(e, '/api/wall/admin/post', 'POST', JSON.stringify({ title: 'Big news <script>', text: 'Hello' }), admin)).json()).post.id;
  const html = await (await F(e, `/n/${pid}?l=ro`)).text();
  ok(html.includes('og:title') && html.includes('/ro/noutati/#post-') && !html.includes('<script>'), 'News share pages are broken or unsafe');
  // share links work in all 14 languages (the worker's news slugs match the site's routes)
  { const { NEWS_SLUG } = await import(path.join(root, 'worker/fans.js'));
    const routes = fs.readFileSync(path.join(root, 'src/i18n/routes.ts'), 'utf8').match(/\n\s*news: \{([^}]+)\}/)[1];
    const site = Object.fromEntries([...routes.matchAll(/(\w+): '([^']+)'/g)].map((m) => [m[1], m[2]]));
    ok(Object.keys(site).length === 14 && Object.entries(site).every(([l, sl]) => NEWS_SLUG[l] === sl), `The share-link news slugs differ from src/i18n/routes.ts (${Object.keys(site).filter((l) => NEWS_SLUG[l] !== site[l]).join(', ')})`); }
  // one language per share preview (DIP 23 Dec): a post with a careful translation previews in that language only
  const roDict = JSON.parse(fs.readFileSync(path.join(dist, 'live-i18n/ro.json'), 'utf8'));
  const [orig, roText] = Object.entries(roDict).find(([k, v]) => k.length > 20 && !k.includes('\n') && v !== k) ?? [];
  ok(orig, 'dist/live-i18n/ro.json has no translated post to test the share preview with');
  const pid2 = (await (await W(e, '/api/wall/admin/post', 'POST', JSON.stringify({ title: '', text: orig }), admin)).json()).post.id;
  const html2 = await (await F(e, `/n/${pid2}?l=ro`)).text();
  const escd = (t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  ok(html2.includes(escd(roText.split('\n')[0].slice(0, 60))) && !html2.includes(escd(orig.slice(0, 60))), `A Romanian share preview still shows the original text (${orig.slice(0, 40)})`);
  const wres = await fans(new Request('https://x/api/weather?lat=44.43&lon=26.10'), e, '/api/weather');
  const wd = (await wres.json()).weather;
  ok(wd?.temp === 6 && wd.kind === 'rain' && wd.exact === true, 'The weather corner is broken');
});

// ---------- QR redirect, Mr. D.O.M. ----------
await t('qr and chat', async () => {
  const q = index.qrRedirect(new Request('https://x/qr', { headers: { 'Accept-Language': 'el-GR,el;q=0.9' } }));
  ok(q.status === 302 && q.headers.get('Location').includes('/el/syndesmoi/'), 'The QR code redirect is broken');
  const e = env();
  const res = await index.default.fetch(req('/api/dom', 'POST', JSON.stringify({ lang: 'en', messages: [{ role: 'user', content: 'Where can I listen?' }] }), ip(8)), e);
  ok(res.status === 200 && (await res.json()).reply, 'Mr. D.O.M. does not answer');
});

// ---------- video in parts: Safari (iPhone, iPad, Mac) plays a video only when the server answers 206 ----------
await t('media in parts', async () => {
  let turn = 0;
  const bytes = new Uint8Array(1000).map((_, i) => i % 251), e = { ...env(), ASSETS: { fetch: async () => { // the file arrives in pieces of 70 bytes, like the real thing; every second time without its length
    let at = 0; const body = new ReadableStream({ pull(c) { if (at >= 1000) c.close(); else { c.enqueue(bytes.slice(at, at + 70)); at += 70; } } });
    return new Response(body, { headers: { 'Content-Type': 'video/mp4', ETag: '"a"', ...(turn++ % 2 ? {} : { 'Content-Length': '1000' }) } });
  } } };
  const ask = (h) => index.default.fetch(new Request('https://x/vera/vera-hello.mp4', { headers: h }), e);
  for (const again of [0, 1]) { turn = again;
  for (const [range, status, cr, first, n] of [['bytes=0-', 206, 'bytes 0-999/1000', 0, 1000], ['bytes=65-215', 206, 'bytes 65-215/1000', 65, 151], ['bytes=0-1', 206, 'bytes 0-1/1000', 0, 2], ['bytes=990-', 206, 'bytes 990-999/1000', 237, 10], ['bytes=-5', 206, 'bytes 995-999/1000', 242, 5], ['bytes=500-99999', 206, 'bytes 500-999/1000', 249, 500], ['bytes=1000-', 416, 'bytes */1000', undefined, 0]]) {
    turn = again; const res = await ask({ Range: range }), b = new Uint8Array(await res.arrayBuffer());
    ok(res.status === status && res.headers.get('Content-Range') === cr && b.length === n && b[0] === first && b.every((x, i) => x === (first + i) % 251), `Video in parts: ${range} gives ${res.status} ${res.headers.get('Content-Range')} (${b.length} bytes)`, 'See worker/range.js: iPhones do not play videos without it.');
  }
  }
  const whole = await ask({}), stale = await ask({ Range: 'bytes=0-1', 'If-Range': '"old"' });
  ok(whole.status === 200 && whole.headers.get('Accept-Ranges') === 'bytes' && stale.status === 200, 'A whole video no longer loads normally');
  const paths = fs.readFileSync(path.join(root, 'wrangler.jsonc'), 'utf8');
  ok(['film', 'reels', 'vera'].every((d) => paths.includes(`"/${d}/*"`)), 'A video folder is missing from run_worker_first in wrangler.jsonc');
});

// ---------- ZT: experience guard, live side (comic age + every page reachable) ----------
await t('site check', async () => {
  const withHealth = (h) => ({ fetch: async (req) => (new URL(req.url).pathname === '/health.json' ? Response.json(h) : ASSETS.fetch(req)) });
  const fresh = await runChecks({ ...env(), ASSETS: withHealth({ comicNewest: new Date(Date.now() - 5 * 864e5).toISOString().slice(0, 10) }), AI: undefined }, 'https://x', { links: false });
  const late = await runChecks({ ...env(), ASSETS: withHealth({ comicNewest: '2026-01-01' }), AI: undefined }, 'https://x', { links: false });
  ok(!fresh.problems.some((p) => /Comic late/.test(p)) && late.problems.some((p) => /Comic late: the newest episode is \d+ days old/.test(p)), `The daily site check does not flag a late comic (${JSON.stringify(late.problems)})`);
  ok(!fresh.problems.some((p) => /^Page /.test(p)), `A key page is unreachable in the build: ${fresh.problems.filter((p) => /^Page /.test(p)).join('; ')}`);
});

// ---------- bot team ----------
await t('bot team', async () => {
  const e = env();
  let health = {};
  try { health = JSON.parse(fs.readFileSync(path.join(dist, 'health.json'), 'utf8')); } catch { /* not built */ }
  const out = await runBots(e, 'https://claude-coding.bleedingdebts316.workers.dev', { domChat: (rq) => index.domChat(rq, e), health, runChecks, force: true, deps: { wall, fans, qrRedirect: index.qrRedirect } });
  ok(out.spent <= BUDGET, `A bot shift spent ${out.spent} requests (budget ${BUDGET})`);
  ok(out.results.courier, 'The Courier (publishing) was skipped in a full shift');
  if (out.results.domLab) {
    const q = await e.WALL.get('dom-quality', 'json');
    ok(Array.isArray(q) && typeof q[0]?.score === 'number', 'The Dom Lab does not record a daily quality score');
    ok(!/^Error/.test(out.results.domLab.summary), `The Dom Lab crashed: ${out.results.domLab.summary}`);
  }
  const crashed = Object.entries(out.results).filter(([, v]) => /^Error|Paused/.test(v.summary)).map(([k]) => k);
  ok(!crashed.length, `Bots crashed: ${crashed.join(', ')}`);
  ok(out.results.tester?.ok !== false, `The Tester bot found broken features: ${out.results.tester?.summary}`);
  r.note(`Bot shift: ${Object.keys(out.results).length}/${TEAM.length} bots ran, ${out.spent}/${BUDGET} requests.`);
});

// Regression (30 Dec): the Council still planned "a countdown to the 10 December launch" weeks after it went live.
await t('planners know the launch is past', async () => {
  const e = env(); const sys = [];
  e.AI = { run: async (model, inp) => { for (const msg of inp?.messages ?? []) if (msg.role === 'system') sys.push(msg.content); return AI.run(model, inp); } };
  const { council, strategist } = await import(path.join(root, 'worker/bots.js'));
  await council(e, {}); await strategist(e, {}, {});
  const today = new Date().toISOString().slice(0, 10);
  ok(sys.length === 2 && sys.every((c) => c.includes(today) && !/launching their own app/.test(c)), "The Council or Strategist is not told today's date / still thinks the launch is ahead");
});

// Regression (27 Nov): after 3 calm runs the back-off doubled the Promoter to 48 h, so every other day had no posts.
await t('promoter runs daily', async () => {
  const e = env();
  const day = new Date(Date.now() - 25 * 36e5).toISOString(), fresh = new Date().toISOString();
  await e.WALL.put('bots', JSON.stringify({ results: Object.fromEntries(TEAM.map(([n]) => [n, n === 'promoter' ? { date: day, ok: true, calm: 5, summary: 'x' } : { date: fresh, ok: true, summary: 'x' }])) }));
  const out = await runBots(e, 'https://claude-coding.bleedingdebts316.workers.dev', {});
  ok(out.results.promoter && out.results.promoter.date !== day, 'The Promoter skipped a day after calm runs (back-off doubled its 24 h rest), so a whole day gets no posts');
});

await t('dom lab', async () => {
  const e = env();
  await e.WALL.put('bots', JSON.stringify({ results: Object.fromEntries(TEAM.filter(([n]) => n !== 'domLab').map(([n]) => [n, { date: new Date().toISOString(), ok: true, summary: 'x' }])) }));
  const out = await runBots(e, 'https://claude-coding.bleedingdebts316.workers.dev', { domChat: (rq) => index.domChat(rq, e) });
  ok(out.results.domLab && !/^Error|Paused/.test(out.results.domLab.summary), `The Dom Lab crashed: ${out.results.domLab?.summary}`);
  const q = await e.WALL.get('dom-quality', 'json');
  ok(Array.isArray(q) && typeof q[0]?.score === 'number', 'The Dom Lab does not record a daily quality score');
  if (q[0].score < 85) ok(((await e.WALL.get('hive-tasks', 'json')) ?? []).some((x) => x.by === 'domLab'), 'A weak Mr. D.O.M. score did not file an improvement job');
  // Regression (27 Nov): the Dom Lab asks several questions in a row from one worker; Mr. D.O.M.'s spam guard answered
  // the later ones with a 429 "Easy, tiger" (no link) and the lab scored that as a bad answer for 10 shifts.
  {
    const { askDom } = await import(path.join(root, 'worker/bots.js'));
    let calls = 0;
    const stub = async () => (++calls === 1 ? new Response(JSON.stringify({ reply: 'Easy, tiger!' }), { status: 429 }) : new Response(JSON.stringify({ reply: 'Listen here 👉 /de/musik/' })));
    const d = await askDom(stub, 'https://x.test', 'de', 'Wo kann ich euch hören?', 1);
    ok(calls === 2 && /\/de\/musik\//.test(d.reply), 'The Dom Lab scores a spam-guard 429 as an answer instead of waiting and asking again');
    const busy = await askDom(async () => new Response('{}', { status: 429 }), 'https://x.test', 'en', 'q', 1);
    ok(busy.limited === true, 'The Dom Lab does not mark a still-busy spam guard as not scored');
  }
});

await t('purifier', async () => {
  const e = env();
  const old = new Date(Date.now() - 40 * 864e5).toISOString(), fresh = new Date().toISOString();
  await e.WALL.put('inbox', JSON.stringify([{ id: 'a', status: 'replied', date: old }, { id: 'b', status: 'new', date: old }, { id: 'c', status: 'replied', date: fresh }]));
  await e.WALL.put('founders', JSON.stringify([{ id: 'f', name: 'Maria', public: true }]));
  await e.WALL.put('bots', JSON.stringify({ results: Object.fromEntries(TEAM.map(([n]) => [n, { date: fresh, ok: true, summary: 'x' }])) }));
  const res = JSON.parse(await e.WALL.get('bots')); delete res.results.purifier; await e.WALL.put('bots', JSON.stringify(res));
  await runBots(e, 'https://x', {});
  const left = (await e.WALL.get('inbox', 'json')).map((m) => m.id).join('');
  ok(left === 'bc', `The Purifier deleted the wrong messages (left: ${left})`);
  ok((await e.WALL.get('founders', 'json')).length === 1, 'The Purifier touched the founders');
});

await t('fan survey and listener', async () => {
  const { survey } = await import(path.join(root, 'worker/survey.js'));
  const e = env();
  const send = (body, ip) => survey(new Request('https://x/api/survey', { method: 'POST', headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': ip }, body: JSON.stringify(body) }), e);
  let r = await send({ song: 'Killer Maze', more: ['games', 'live', 'hack'], found: 'tiktok', idea: 'Play a show in Cluj please' }, '10.9.0.1');
  const d = await r.json();
  ok(r.status === 200 && d.total === 1 && d.song['Killer Maze'] === 1 && d.more.games === 1 && !d.more.hack, `The survey does not count answers properly: ${JSON.stringify(d)}`);
  ok(!JSON.stringify(d).includes('Cluj'), 'The public survey results show a fan\'s private idea');
  ok((await send({ song: 'cornucopium' }, '10.9.0.1')).status === 429, 'One visitor can answer the survey twice in a day');
  ok((await send({}, '10.9.0.2')).status === 400, 'An empty survey is accepted');
  ok((await send({ idea: 'fuck this band' }, '10.9.0.3')).status === 400, 'A rude survey idea is accepted');
  await send({ more: ['songs'], idea: 'More acoustic versions' }, '10.9.0.4');
  await send({ more: ['songs'], idea: 'A video for Killer Maze' }, '10.9.0.5');
  const { runBots } = await import(path.join(root, 'worker/bots.js'));
  const fresh = new Date().toISOString();
  await e.WALL.put('bots', JSON.stringify({ results: Object.fromEntries(TEAM.filter(([n]) => n !== 'listener').map(([n]) => [n, { date: fresh, ok: true, summary: 'x' }])) }));
  const out = await runBots(e, 'https://x', {});
  ok(/3 new answers/.test(out.results.listener?.summary || ''), `The Listener did not read the survey: ${out.results.listener?.summary}`);
  const desk = (await e.WALL.get('claude-desk', 'json')) ?? [];
  ok(desk.some((j) => j.by === 'listener'), 'The Listener did not pass the fans\' ideas to the Claude desk');
});

await t('self-healing reports and the Medic', async () => {
  const { heal } = await import(path.join(root, 'worker/heal.js'));
  const e = env();
  const send = (body, ip) => heal(new Request('https://x/api/heal', { method: 'POST', headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': ip }, body: JSON.stringify(body) }), e);
  for (let i = 0; i < 4; i++) ok((await send({ kind: 'error', msg: 'TypeError: x is undefined @ games.js:10', page: '/play/' }, `10.7.0.${i}`)).status === 200, 'A heal report is refused');
  ok((await send({ kind: 'hack', msg: 'x', page: '/' }, '10.7.1.1')).status === 400, 'An unknown heal report kind is accepted');
  await send({ kind: 'input-stuck', msg: 'freed 6 stuck control(s)', page: '/play/', n: 6 }, '10.7.2.1');
  const { runBots } = await import(path.join(root, 'worker/bots.js'));
  const fresh = new Date().toISOString();
  await e.WALL.put('bots', JSON.stringify({ results: Object.fromEntries(TEAM.filter(([n]) => n !== 'medic').map(([n]) => [n, { date: fresh, ok: true, summary: 'x' }])) }));
  const out = await runBots(e, 'https://x', {});
  ok(/1 repeating/.test(out.results.medic?.summary || '') && /6 stuck/.test(out.results.medic?.summary || ''), `The Medic did not read the reports: ${out.results.medic?.summary}`);
  ok(((await e.WALL.get('claude-desk', 'json')) ?? []).some((j) => j.by === 'medic'), 'The Medic did not file the repeating error on the Claude desk');
});

await t('merge watcher', async () => {
  const { mergeWatch, qolRules } = await import(path.join(root, 'worker/bots.js'));
  const e = env();
  const first = await mergeWatch(e, 'https://claude-coding.bleedingdebts316.workers.dev');
  ok(first.ok, `The merge watcher finds problems in the built site: ${(first.problems || []).join('; ')}`);
  ok(/checked/.test(first.summary), `The merge watcher did not check the new release: ${first.summary}`);
  const again = await mergeWatch(e, 'https://claude-coding.bleedingdebts316.workers.dev');
  ok(/No new release/.test(again.summary), 'The merge watcher re-checks the same release every shift');
  const notes = qolRules('<html><head><title>x</title></head><body><img src="a.png"><button></button><i id="d"></i><b id="d"></b></body></html>', '/t/');
  ok(notes.length >= 4, `The comfort rules miss obvious problems (found ${notes.length}: ${notes.join('; ')})`);
});

await t('hive jobs', async () => {
  const e = env();
  await F(e, '/api/fans/admin/hive', 'POST', JSON.stringify({ add: 'Write one caption for the launch', lang: 'en' }), admin);
  await e.WALL.put('bots', JSON.stringify({ results: Object.fromEntries(TEAM.filter(([n]) => n !== 'workerBee').map(([n]) => [n, { date: new Date().toISOString(), ok: true, summary: 'x' }])) }));
  await runBots(e, 'https://x', {});
  const tasks = await e.WALL.get('hive-tasks', 'json');
  ok(tasks[0]?.status === 'done' && tasks[0].result, 'The Worker bee does not complete hive jobs');
  ok((await e.WALL.get('handoff', 'json'))?.finishedJobs?.length === 1, 'The handoff report is missing finished jobs');
});

await t('opportunity division', async () => {
  const e = env();
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (u, o) => {
    u = String(u);
    if (u.includes('api.deezer.com/search/playlist')) return Response.json({ data: [{ title: 'Heavy Worship', link: 'https://www.deezer.com/playlist/1', nb_tracks: 40, user: { id: 9, name: 'Ana' } }, { title: 'Tiny', link: 'https://www.deezer.com/playlist/2', nb_tracks: 3, user: { id: 8, name: 'X' } }, { title: 'Bad', link: 'https://open.spotify.com/playlist/3', nb_tracks: 50, user: { id: 7, name: 'Y' } }] });
    if (u.includes('api.mixcloud.com')) return Response.json({ data: [{ name: 'Metal Hour', url: 'https://www.mixcloud.com/dj/metal-hour/', user: { name: 'DJ Iron', url: 'https://www.mixcloud.com/dj/' } }] });
    if (u.endsWith('/robots.txt')) return new Response(u.includes('ever-metal') ? 'User-agent: *\nDisallow: /' : 'User-agent: *\nAllow: /');
    if (u.includes('archaicmetallurgy')) return new Response('<p>Promos: reviews [at] archaicmetallurgy.com or logo@x.png</p>');
    if (u.includes('searchPosts')) return Response.json({ posts: [{ uri: 'at://did:plc:z/app.bsky.feed.post/abc', author: { handle: 'zine.bsky.social', displayName: 'Zine' }, record: { text: 'Submissions open for metal bands!' } }] });
    return realFetch(u, o);
  };
  try {
    await e.WALL.put('bots', JSON.stringify({ results: Object.fromEntries(TEAM.filter(([n]) => !['playlistScout', 'djScout', 'socialScout', 'oppDesk', 'contactFinder'].includes(n)).map(([n]) => [n, { date: new Date().toISOString(), ok: true, summary: 'x' }])) }));
    const out = await runBots(e, 'https://x', {});
    const opps = await e.WALL.get('opps', 'json');
    ok(opps.some((o) => o.kind === 'playlist' && o.who === 'Ana'), 'The Playlist scout found nothing');
    ok(!opps.some((o) => /spotify/.test(o.url)) && !opps.some((o) => o.title === 'Tiny'), 'Spotify links or tiny playlists got into Opportunities');
    ok(opps.some((o) => o.kind === 'dj') && opps.some((o) => o.kind === 'open call'), 'The DJ or Social scout found nothing');
    ok(opps.some((o) => o.kind === 'funding') && !opps.some((o) => o.kind === 'contest'), 'Funding seeds missing (or live contests seeded)');
    ok(opps.filter((o) => o.draft).length === 3, `The Opportunity desk should draft 3 pitches (${out.results.oppDesk?.summary})`);
    ok(opps.find((o) => o.title === 'Archaic Metallurgy')?.email === 'reviews@archaicmetallurgy.com' || opps.filter((o) => o.contactTried).length === 3, 'The Contact finder does not read published submission addresses');
    ok(pickEmail('<a>logo@2x.png</a> info@site.ro, submissions (at) site.ro', 'www.site.ro') === 'submissions@site.ro', 'pickEmail does not prefer submission addresses');
    ok(!opps.find((o) => o.title === 'Ever Metal')?.email, 'The Contact finder ignored robots.txt');
    ok(opps.find((o) => o.title === 'DOC Radio')?.email === 'hello@docradio.org', 'Research e-mails missing');
    const id = opps.find((o) => o.kind === 'dj').id;
    const res = await F(e, '/api/fans/admin/opps', 'POST', JSON.stringify({ id, status: 'pitched' }), admin);
    ok((await res.json()).opps.find((o) => o.id === id)?.status === 'pitched', 'Marking a lead as pitched does not work');
    const ck = await (await F(e, '/api/fans/admin/opps', 'POST', JSON.stringify({ id, closer: true }), admin)).json();
    ok(ck.opps.find((o) => o.id === id)?.closer?.length > 20, 'The Closer kit is not written');
    ok((await F(e, '/api/fans/admin/opps', 'POST', '{}', {})).status === 401, 'Opportunities are not behind the admin key');
    const n = opps.length; await runBots(e, 'https://x', { force: true });
    ok((await e.WALL.get('opps', 'json')).length === n, 'Scouts add duplicate leads');
  } finally { globalThis.fetch = realFetch; }
});

await t('connection doctor', async () => {
  const e = env(); e.META_PAGE_TOKEN = 'expired-key'; e.BSKY_HANDLE = 'bleedingdebts316.bsky.social'; e.BSKY_APP_PASSWORD = 'app-pass';
  const realFetch = globalThis.fetch;
  let fixed = false;
  globalThis.fetch = async (u, o = {}) => {
    u = String(u);
    if (u.includes('graph.facebook.com')) {
      if (!fixed) return Response.json({ error: { message: 'Error validating access token: Session has expired' } }, { status: 400 });
      if (u.includes('/me?')) return Response.json({ id: 'PAGE1', name: 'Bleeding debts 316', instagram_business_account: { id: 'IG1', username: 'd.i.p.8one.official' } });
      return Response.json({ id: 'FBPOST1' });
    }
    if (u.includes('bsky.social')) return u.endsWith('createSession') ? Response.json({ accessJwt: 'jwt', did: 'did:plc:band', handle: 'bleedingdebts316.bsky.social' }) : Response.json({ uri: 'at://did:plc:band/app.bsky.feed.post/9' });
    return realFetch(u, o);
  };
  try {
    const when = new Date(Date.now() - 6e4).toISOString();
    await e.WALL.put('studio', JSON.stringify([{ id: 'x1', text: 'Countdown', media: null, platforms: ['facebook', 'bluesky'], when, status: 'queued', results: {} }]));
    const { courier } = await import(path.join(root, 'worker/meta.js'));
    for (let i = 0; i < 4; i++) await courier(e); // an expired key must not burn the post
    let it = (await e.WALL.get('studio', 'json'))[0];
    ok(it.status === 'queued' && it.results.facebook?.auth && it.results.facebook.tries === 0 && it.results.bluesky?.ok, `An expired key made the post fail instead of wait (${JSON.stringify(it.results)})`);
    await e.WALL.put('bots', JSON.stringify({ results: Object.fromEntries(TEAM.filter(([n]) => !['connector', 'supportDesk'].includes(n)).map(([n]) => [n, { date: new Date().toISOString(), ok: true, summary: 'x' }])) }));
    const out = await runBots(e, 'https://x', {});
    ok(out.results.supportDesk?.cards?.some((c) => c.level === 'now' && /facebook/.test(c.title)), `The Support desk has no card for the broken account (${out.results.supportDesk?.summary})`);
    ok(out.results.connector?.ok === false && /META_PAGE_TOKEN/.test(out.results.connector.summary), `The Connection doctor did not flag the expired key (${out.results.connector?.summary})`);
    // The 🔑 Keys box: a pasted user key becomes the band Page's permanent key and is used from then on
    fixed = true;
    e.META_APP_ID = '1'; e.META_APP_SECRET = 's';
    const realFetch2 = globalThis.fetch;
    globalThis.fetch = async (u, o = {}) => {
      u = String(u);
      if (u.includes('oauth/access_token')) return Response.json({ access_token: 'long-user' });
      if (u.includes('me/accounts')) return Response.json({ data: [{ id: 'P1', name: 'Bleeding debts 316', access_token: 'permanent-page' }, { id: 'P2', name: 'Mr D.I.P.', access_token: 'second-page' }] });
      if (u.includes('debug_token')) return Response.json({ data: { expires_at: 0 } });
      return realFetch2(u, o);
    };
    const kr = await (await F(e, '/api/fans/admin/keys', 'POST', JSON.stringify({ platform: 'meta', value: ' "short-user-key" ' }), admin)).json();
    ok(/expires: never/.test(kr.status || '') && (await e.WALL.get('keys', 'json'))?.meta === 'permanent-page', `The Keys box does not make a permanent Page key (${JSON.stringify(kr)})`);
    ok(!JSON.stringify(kr).includes('permanent-page'), 'The Keys box sends a key back to the browser');
    ok((await e.WALL.get('keys', 'json'))?.metaPages?.[0]?.name === 'Mr D.I.P.' && /also posting to/.test(kr.status), 'Other Facebook Pages are not saved for cross-posting');
    ok((await F(e, '/api/fans/admin/keys', 'POST', '{}', {})).status === 401, 'The Keys box is not behind the admin key');
    const { withKeys } = await import(path.join(root, 'worker/keys.js'));
    ok((await withKeys(e)).META_PAGE_TOKEN === 'permanent-page', 'Saved keys are not used');
    // 🔗 One-tap connect: start link → Facebook login → callback saves the permanent Page key
    let r0 = await (await F(e, '/api/fans/admin/connect', 'POST', JSON.stringify({ platform: 'meta' }), admin)).json();
    const state = new URL(r0.url).searchParams.get('state');
    ok(r0.url?.startsWith('https://www.facebook.com/') && state, `The Connect button does not open Facebook's login (${JSON.stringify(r0)})`);
    await e.WALL.put('keys', JSON.stringify({}));
    const cb = await F(e, `/api/fans/oauth/meta?code=abc&state=${state}`, 'GET');
    ok(cb.status === 302 && decodeURIComponent(cb.headers.get('Location')).includes('✅') && (await e.WALL.get('keys', 'json'))?.meta === 'permanent-page', `The Facebook login callback does not save the key (${cb.headers.get('Location')})`);
    const replay = await F(e, `/api/fans/oauth/meta?code=abc&state=${state}`, 'GET');
    ok(decodeURIComponent(replay.headers.get('Location')).includes('expired'), 'A login link can be used twice');
    globalThis.fetch = realFetch2;
    await courier(e);
    it = (await e.WALL.get('studio', 'json'))[0];
    ok(it.status === 'published' && it.results.facebook?.ok, 'The waiting post did not go out after the key was fixed');
    // More than a day late: skip that platform instead of posting an old countdown
    await e.WALL.put('studio', JSON.stringify([{ id: 'x2', text: 'Old', media: null, platforms: ['facebook'], when: new Date(Date.now() - 30 * 36e5).toISOString(), status: 'queued', results: {} }]));
    fixed = false; await courier(e);
    ok((await e.WALL.get('studio', 'json'))[0].results.facebook?.skipped, 'A post more than a day late was not skipped');
  } finally { globalThis.fetch = realFetch; }
});

// 📸 Instagram feature map, trial reels, carousel alt text, first comment, cross-post adapters, poster preflight,
// connection health (all with stubbed official APIs: nothing leaves this machine)
await t('instagram features + cross-post', async () => {
  const igf = await import(path.join(root, 'worker/igfeatures.js'));
  const meta = await import(path.join(root, 'worker/meta.js'));
  ok(igf.GRAPH_VERSION === 'v25.0' && meta.metaAuthUrl({ META_APP_ID: '1' }, 'https://x/cb', 's').includes('/v25.0/dialog/oauth'), 'The Graph API version is not v25.0 in one place');
  ok(['cover_url', 'thumb_offset', 'share_to_feed', 'audio_name', 'collaborators', 'user_tags', 'location_id', 'trial_params'].every((f) => igf.IG_FEATURES.reel.fields.includes(f)) && igf.IG_FEATURES.carousel.max === 10 && igf.IG_FEATURES.story.media_type === 'STORIES' && /comments/.test(igf.IG_FEATURES.firstComment.endpoint), 'The Instagram feature map misses official fields');
  ok(igf.IG_NOT_IN_API.some((x) => /music library/i.test(x)) && igf.IG_NOT_IN_API.some((x) => /poll/i.test(x)) && igf.IG_NOT_IN_API.some((x) => /live/i.test(x)), 'The feature map does not say what the API cannot do (music, polls, live)');
  // the Promoter's choice: one trial reel a day, only with the direct route, collaborators only when set, alt text always
  const reelItem = { kind: 'reel', media: { type: 'video', url: 'https://cdn.example/r.mp4' }, poster: 'https://cdn.example/p.jpg', text: 'hook\n#bleedingdebts316', platforms: ['instagram', 'bluesky'] };
  const ig = igf.planIg(reelItem, { slides: [{ alt: 'Reel cover: faith' }], trialFree: true, direct: true, trialOn: true, comments: true });
  const ig0 = igf.planIg(reelItem, { slides: [{ alt: 'Reel cover: faith' }], trialFree: true, direct: true });
  ok(!ig0.trial && !ig0.firstComment && ig0.alt[0] === 'Reel cover: faith', `Trial reels or the first comment are on without the band's switch / the comments permission (${JSON.stringify(ig0)})`);
  ok(ig.trial?.graduation_strategy === 'MANUAL' && ig.alt[0] === 'Reel cover: faith' && ig.cover === reelItem.poster && /link in bio/.test(ig.firstComment) && !ig.collaborators, `The Promoter does not pick a trial reel, alt text, cover and first comment (${JSON.stringify(ig)})`);
  ok(!igf.planIg(reelItem, { trialFree: false, direct: true, trialOn: true }).trial && !igf.planIg(reelItem, { trialFree: true, direct: false, trialOn: true }).trial && !igf.planIg(reelItem, { trialFree: true, direct: true, blocked: true, trialOn: true }).trial && !igf.planIg(reelItem, { trialFree: true, direct: true, trialOn: false }).trial, 'Trial reels are picked more than once a day, without the direct route, while blocked or switched off');
  ok(igf.planIg(reelItem, { collaborators: ['@Friend.Band', 'bad name!'] }).collaborators?.join() === 'friend.band', 'Collaborators are not cleaned or used only when set');
  ok(igf.trialRefusal({ subcode: 2207081 })?.code === 2207081 && igf.trialRefusal(new Error('x (2207078)'))?.code === 2207078 && !igf.trialRefusal(new Error('timeout')), 'Trial reel refusals (2207081/2207078) are not recognised');
  // cross-post adapters: the same carousel on every platform
  const car = { media: { type: 'carousel', url: 'https://cdn.example/1.jpg', urls: [1, 2, 3, 4, 5].map((k) => `https://cdn.example/${k}.jpg`) }, ig: { alt: ['one', 'two', 'three', 'four', 'five'], firstComment: 'c', trial: null } };
  const fbP = igf.crossPlan(car, 'facebook'), bsP = igf.crossPlan(car, 'bluesky'), thP = igf.crossPlan(car, 'threads'), xP = igf.crossPlan(car, 'x'), ytP = igf.crossPlan(car, 'youtube');
  ok(fbP.images.length === 5 && fbP.images[2].alt === 'three' && bsP.images.length === 4 && bsP.dropped.some((d) => /limit/.test(d)) && thP.images.length === 5 && xP.kind === 'text' && xP.dropped.some((d) => /media/.test(d)) && ytP.skip, `The cross-post adapters do not map the carousel per platform (${JSON.stringify({ fb: fbP.images.length, bs: bsP.images.length, x: xP, yt: ytP.skip })})`);
  const vbs = igf.crossPlan({ ...reelItem, ig: { cover: reelItem.poster, alt: ['cover'], trial: { graduation_strategy: 'MANUAL' } } }, 'bluesky');
  ok(vbs.images[0]?.url === reelItem.poster && vbs.dropped.some((d) => /trial/.test(d)) && igf.crossPlan(reelItem, 'youtube').video?.url && igf.crossPlan(reelItem, 'facebook').video, 'A reel is not mapped to poster image (Bluesky), Short (YouTube) and video (Facebook)');

  // ---- stubbed official APIs ----
  const calls = [];
  let refuse = 0, refuseAtPublish = 0, igAuthBroken = false, igUnknown = false, threadsRefreshFails = false, fbExpiresAt = 0, xLimited = false, scopes = ['pages_manage_posts', 'instagram_content_publish', 'publish_video', 'instagram_manage_comments'];
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (u, o = {}) => {
    u = String(u);
    const body = o.body instanceof URLSearchParams ? Object.fromEntries(o.body) : typeof o.body === 'string' ? (() => { try { return JSON.parse(o.body); } catch { return {}; } })() : {};
    calls.push({ u: u.split('?')[0], body });
    if (u.includes('graph.facebook.com')) {
      if (u.includes('debug_token')) return Response.json({ data: { scopes, expires_at: fbExpiresAt, data_access_expires_at: 0 } });
      if (igAuthBroken && /\/IG1\//.test(u)) return Response.json({ error: { message: 'Error validating access token: Session has expired', code: 190 } }, { status: 400 });
      if (u.includes('/me?')) return Response.json({ id: 'PAGE1', name: 'Bleeding debts 316', instagram_business_account: { id: 'IG1', username: 'd.i.p.8one.official' } });
      if (u.endsWith('/IG1/media')) {
        if (body.trial_params && refuse) return Response.json({ error: { message: 'The user is not eligible for trial reels', code: 100, error_subcode: refuse } }, { status: 400 });
        if (body.trial_params && igUnknown) return Response.json({ error: { message: 'An unknown error occurred', code: 1 } }, { status: 500 });
        return Response.json({ id: body.is_carousel_item ? `CH${calls.length}` : 'CONT1' });
      }
      if (u.includes('/CONT1?')) return Response.json({ status_code: 'FINISHED' });
      if (u.endsWith('/IG1/media_publish')) return refuseAtPublish ? Response.json({ error: { message: 'Trial reel limit reached', code: 100, error_subcode: refuseAtPublish } }, { status: 400 }) : Response.json({ id: 'IGPOST1' });
      if (u.endsWith('/IGPOST1/comments')) return Response.json({ id: 'CMT1' });
      if (u.endsWith('/PAGE1/photos')) return Response.json({ id: `PH${calls.length}` });
      return Response.json({ id: 'FB1' });
    }
    if (u.includes('graph.threads.net')) {
      if (u.includes('refresh_access_token')) return threadsRefreshFails ? Response.json({ error: { message: 'Session has been invalidated' } }, { status: 400 }) : Response.json({ access_token: 'fresh', expires_in: 5 * 86400 });
      if (u.includes('/v1.0/me?')) return Response.json({ id: 'TH1', username: 'band' });
      if (u.endsWith('/me/threads')) return Response.json({ id: body.is_carousel_item ? `THC${calls.length}` : 'THP' });
      if (u.endsWith('/me/threads_publish')) return Response.json({ id: 'THPOST' });
      return Response.json({ status: 'FINISHED' });
    }
    if (u.includes('bsky.social')) {
      if (u.endsWith('createSession')) return Response.json({ accessJwt: 'jwt', did: 'did:plc:band', handle: 'band.bsky.social' });
      if (u.endsWith('getSession')) return Response.json({ handle: 'band.bsky.social', active: true });
      if (u.endsWith('uploadBlob')) return Response.json({ blob: { ref: `b${calls.length}` } });
      return Response.json({ uri: 'at://did:plc:band/app.bsky.feed.post/1' });
    }
    if (u.includes('cdn.example')) return new Response(new Uint8Array(10), { headers: { 'Content-Type': 'image/jpeg' } });
    if (u.includes('api.x.com')) return xLimited ? Response.json({ title: 'Too Many Requests' }, { status: 429 }) : Response.json({ data: { id: 'X1', username: 'band' } });
    if (u.includes('api.telegram.org')) return Response.json({ ok: true, result: u.endsWith('getMe') ? { id: 1, username: 'bot' } : u.endsWith('getChat') ? { title: 'BD' } : { status: 'administrator' } });
    if (u.includes('discord.com')) return Response.json({ id: 'D1', name: 'hook' });
    if (u.includes('backend.composio.dev')) return Response.json({ successful: true, data: { id: 'CZ1' } });
    return realFetch(u, o);
  };
  const past = new Date(Date.now() - 6e4).toISOString();
  try {
    // 1) a trial reel: trial_params sent on the REELS container (no share_to_feed), then the first comment
    const e = env(); e.META_PAGE_TOKEN = 'page-key-ig'; e.META_APP_ID = '1'; e.META_APP_SECRET = 's'; e.BSKY_HANDLE = 'band.bsky.social'; e.BSKY_APP_PASSWORD = 'pw';
    const reel = { id: 'r1', text: 'nobody tells you this about day jobs.\nwe still play.\n#bleedingdebts316', media: { type: 'video', url: 'https://cdn.example/r.mp4' }, platforms: ['instagram'], when: past, status: 'queued', results: {}, ig: { trial: { graduation_strategy: 'MANUAL' }, alt: ['Reel cover'], firstComment: 'free songs: link in bio\n#christianmetal' } };
    await e.WALL.put('studio', JSON.stringify([reel]));
    await meta.courier(e);
    let it = (await e.WALL.get('studio', 'json'))[0];
    const box = calls.find((c) => c.u.endsWith('/IG1/media'));
    ok(box?.u.includes('/v25.0/') && box.body.media_type === 'REELS' && box.body.trial_params === '{"graduation_strategy":"MANUAL"}' && !('share_to_feed' in box.body), `The trial reel container is not sent with trial_params (${JSON.stringify(box)})`);
    ok(it.status === 'published' && calls.some((c) => c.u.endsWith('/IGPOST1/comments') && /link in bio/.test(c.body.message)) && it.results.instagram.firstComment?.ok && it.results.instagram.features?.used.some((f) => /trial reel/.test(f)), `The trial reel or its first comment did not go out (${JSON.stringify(it.results)})`);
    // 2) Instagram refuses (2207081): HELD, never posted as a normal reel; the other platform still goes out
    calls.length = 0; refuse = 2207081;
    await e.WALL.put('studio', JSON.stringify([{ ...reel, id: 'r2', text: 'a calm line before the heavy part.\nthen the riff.\n#bleedingdebts316', platforms: ['instagram', 'bluesky'], poster: 'https://cdn.example/poster.jpg', results: {} }]));
    await meta.courier(e);
    it = (await e.WALL.get('studio', 'json'))[0];
    ok(it.status === 'held' && it.results.instagram?.held && /not eligible/.test(it.held?.issues?.[0] || '') && !calls.some((c) => c.u.endsWith('/media_publish')) && !calls.some((c) => c.u.endsWith('/IG1/media') && !c.body.trial_params), `A refused trial reel was not held, or was posted as a normal reel (${JSON.stringify({ status: it.status, r: it.results.instagram, calls: calls.map((c) => c.u) })})`);
    ok(it.results.bluesky?.ok && (await e.WALL.get('ig-trial-block', 'json'))?.code === 2207081, 'After a trial refusal the other platforms did not post, or trials were not paused');
    await meta.courier(e); // held stays held (no silent retry as a normal reel)
    ok(!calls.some((c) => c.u.endsWith('/media_publish')), 'A held trial reel was retried by itself');
    // the band unticks "Trial reel" in the Studio: back in the queue, posted as a normal reel (share_to_feed)
    refuse = 0; calls.length = 0;
    let d = await (await F(e, '/api/fans/admin/studio', 'POST', JSON.stringify({ features: { id: 'r2', trial: false, alt: ['Reel cover: the riff'] } }), admin)).json();
    ok(d.list[0].status === 'queued' && !d.list[0].ig.trial && d.list[0].ig.alt[0] === 'Reel cover: the riff' && Array.isArray(d.igNotInApi), 'The Studio cannot untick the trial reel or edit alt text');
    await meta.courier(e);
    it = (await e.WALL.get('studio', 'json'))[0];
    const normal = calls.find((c) => c.u.endsWith('/IG1/media'));
    ok(it.status === 'published' && normal?.body.share_to_feed === 'true' && !normal.body.trial_params, `After unticking, the reel did not post normally (${JSON.stringify(normal?.body)})`);
    // 3) trial reel with only Composio for Instagram (no direct key): held, nothing sent to Composio
    const ec = env(); ec.COMPOSIO_API_KEY = 'ak_test';
    await ec.WALL.put('composio-accounts', JSON.stringify({ t: Date.now(), byToolkit: { instagram: { id: 'ca1' } } }));
    await ec.WALL.put('studio', JSON.stringify([{ ...reel, id: 'r3', results: {} }]));
    calls.length = 0; await meta.courier(ec);
    it = (await ec.WALL.get('studio', 'json'))[0];
    ok(it.status === 'held' && /direct Instagram connection/.test(it.held?.issues?.[0] || '') && !calls.some((c) => /INSTAGRAM_POST/.test(c.u)), `A trial reel went to a route that would post it as a normal reel (${it.status}, ${calls.map((c) => c.u).join(' ')})`);
    // 3b) 📵 daily cap (CAP3, 25 Dec: 6 posts on Instagram): 3 already on the account today (any source) → the post moves
    // whole to tomorrow, same time, and nothing is sent to Instagram; with only 2 it goes out
    // fixtures are placed later in the same Romania day as `past` (never before midnight), so the test cannot flip at 00:00
    const today3 = [1, 2, 3].map((k) => ({ id: `mbs${k}`, caption: `picture ${k} from the planner`, at: new Date(Date.parse(past) + k * 1e3).toISOString() }));
    await ec.WALL.put('ig-recent', JSON.stringify(today3));
    const capItem = { id: 'cap1', text: 'a new riff for tonight.\nturn it up.\n#bleedingdebts316', media: { type: 'video', url: 'https://cdn.example/r.mp4' }, platforms: ['instagram'], when: past, status: 'queued', results: {} };
    await ec.WALL.put('studio', JSON.stringify([capItem]));
    calls.length = 0; const capRun = await meta.courier(ec);
    it = (await ec.WALL.get('studio', 'json'))[0];
    ok(it.status === 'queued' && it.capMoved?.from === past && Date.parse(it.when) - Date.parse(past) >= 864e5 && !calls.some((c) => /INSTAGRAM_POST/.test(c.u)) && /moved to tomorrow/.test(capRun.summary), `The Instagram daily cap did not move the 4th post of the day (${it.status}, ${it.when}, ${capRun.summary})`);
    const { igPostsToday, nextIgDay, roDay } = await import(path.join(root, 'worker/meta.js'));
    // the Studio's own post of today counts once, even when the read-back already lists it; yesterday's posts never count
    const mine = [{ results: { instagram: { ok: true, id: 'mbs1', at: new Date().toISOString() } } }, { results: { instagram: { ok: true, id: 'S9', at: new Date().toISOString() } } }, { results: { instagram: { ok: true, id: 'S8', at: new Date(Date.now() - 2 * 864e5).toISOString() } } }];
    ok(igPostsToday(mine, today3) === 4 && igPostsToday([], [{ id: 'old', at: new Date(Date.now() - 2 * 864e5).toISOString() }]) === 0, 'The Instagram daily count double-counts or counts old posts');
    ok(roDay(nextIgDay('2026-12-30T21:30:00Z', Date.parse('2026-12-30T21:40:00Z'))) === '2026-12-31' && nextIgDay('2026-12-30T21:30:00Z', Date.parse('2026-12-30T21:40:00Z')) === '2026-12-31T21:30:00.000Z', 'A capped post does not move to the next Romania day at the same time');
    // a wave post (lateness measured from courierAt) moves with its courierAt and is not dropped as stale at the next wake-up
    const wave = { ...capItem, id: 'capw', by: 'promoter', wave: 1, waveDay: 'x', courierAt: past, missed: true };
    await ec.WALL.put('studio', JSON.stringify([wave]));
    calls.length = 0; await meta.courier(ec);
    it = (await ec.WALL.get('studio', 'json'))[0];
    ok(it.capMoved && Date.parse(it.courierAt) - Date.parse(past) === Date.parse(it.when) - Date.parse(it.capMoved.from) && !it.missed, `A capped wave post did not move its courierAt (${it.when} / ${it.courierAt})`);
    const later = Date.now; Date.now = () => later() + 6 * 36e5;
    try { await meta.courier(ec); } finally { Date.now = later; }
    it = (await ec.WALL.get('studio', 'json'))[0];
    ok(it.status === 'queued' && !it.stale && !calls.some((c) => /INSTAGRAM_POST/.test(c.u)), `A capped wave post was dropped at the next wake-up (${it.status}, stale ${it.stale})`);
    // already out on another platform: only Instagram is skipped, the post counts as published
    await ec.WALL.put('studio', JSON.stringify([{ ...capItem, id: 'capb', platforms: ['facebook', 'instagram'], results: { facebook: { ok: true, id: 'F1', at: past } } }]));
    calls.length = 0; await meta.courier(ec);
    it = (await ec.WALL.get('studio', 'json'))[0];
    ok(it.results.instagram?.capped && it.results.instagram.skipped && it.status === 'published' && !calls.some((c) => /INSTAGRAM_POST/.test(c.u)), `A post already out elsewhere was not just skipped on Instagram (${JSON.stringify(it.results.instagram)}, ${it.status})`);
    await ec.WALL.put('ig-recent', JSON.stringify(today3.slice(0, 2)));
    await ec.WALL.put('studio', JSON.stringify([{ ...capItem, id: 'cap2' }]));
    calls.length = 0; await meta.courier(ec);
    it = (await ec.WALL.get('studio', 'json'))[0];
    ok(!it.capMoved && calls.some((c) => /INSTAGRAM_POST/.test(c.u)), `With 2 posts today the 3rd was not sent to Instagram (${JSON.stringify(it.results)})`);
    // 4) carousel: alt text on every child (Instagram), photos with alt text (Facebook, Threads, Bluesky)
    const ek = env(); ek.META_PAGE_TOKEN = 'page-key-ig'; ek.BSKY_HANDLE = 'band.bsky.social'; ek.BSKY_APP_PASSWORD = 'pw'; ek.THREADS_TOKEN = 'th';
    await ek.WALL.put('studio', JSON.stringify([{ id: 'c1', text: 'the whys: why no label?\nswipe →\n#bleedingdebts316', media: { type: 'carousel', url: 'https://cdn.example/1.jpg', urls: [1, 2, 3].map((k) => `https://cdn.example/${k}.jpg`) }, platforms: ['instagram', 'facebook', 'threads', 'bluesky'], when: past, status: 'queued', results: {}, ig: { alt: ['slide one', 'slide two', 'slide three'], firstComment: 'link in bio' } }]));
    calls.length = 0; const cr = await meta.courier(ek);
    it = (await ek.WALL.get('studio', 'json'))[0];
    const firstRun = calls.length;
    ok(firstRun <= TEAM.find(([n]) => n === 'courier')[2], `One Courier wake-up made ${firstRun} requests, over its TEAM cost`);
    const cr2 = it.status === 'published' ? cr : await meta.courier(ek); // what did not fit waits for the next wake-up
    it = (await ek.WALL.get('studio', 'json'))[0];
    const kids = calls.filter((c) => c.u.endsWith('/IG1/media') && c.body.is_carousel_item === 'true');
    const parent = calls.find((c) => c.u.endsWith('/IG1/media') && c.body.media_type === 'CAROUSEL');
    ok(kids.length === 3 && kids.map((k) => k.body.alt_text).join() === 'slide one,slide two,slide three' && parent?.body.children.split(',').length === 3, `The Instagram carousel is not built with alt text per slide (${JSON.stringify(kids.map((k) => k.body))})`);
    ok(it.status === 'published' && it.platforms.every((p) => it.results[p]?.ok), `The carousel did not reach every platform within two wake-ups (${cr.summary} / ${cr2.summary}; ${JSON.stringify(it.results)})`);
    const fbPh = calls.filter((c) => c.u.endsWith('/PAGE1/photos')), fbFeed = calls.find((c) => c.u.endsWith('/PAGE1/feed'));
    const thKids = calls.filter((c) => c.u.endsWith('/me/threads') && c.body.is_carousel_item === 'true');
    const bsRec = calls.find((c) => c.u.endsWith('createRecord'))?.body.record;
    // the Courier's request meter decides which multi-photo extras fit; whatever goes out keeps its alt text
    ok((fbFeed ? fbPh.length === 3 && fbPh.every((c) => c.body.alt_text_custom) && fbFeed.body['attached_media[0]'] : fbPh.length === 1 && fbPh[0].body.alt_text_custom === 'slide one'), `Facebook photos are posted without alt text (${JSON.stringify(fbPh.map((c) => c.body))})`);
    ok(thKids.every((c) => c.body.alt_text) && (thKids.length === 3 || calls.some((c) => c.u.endsWith('/me/threads') && c.body.alt_text === 'slide one')), 'Threads photos are posted without alt text');
    ok(bsRec?.embed?.images?.length >= 1 && bsRec.embed.images.every((im, k) => im.alt === ['slide one', 'slide two', 'slide three'][k]), `Bluesky images are posted without their alt text (${JSON.stringify(bsRec?.embed)})`);
    ok(/~\d+ of 15 requests/.test(cr.summary), `The Courier does not report its request use (${cr.summary})`);
    // with a roomy meter every extra fits: 3 Facebook photos + 1 post, a 3-item Threads carousel, 3 Bluesky images
    const { publishFacebook } = meta; const { publishThreads } = await import(path.join(root, 'worker/threads.js')); const { publishBluesky } = await import(path.join(root, 'worker/bluesky.js'));
    calls.length = 0; const carItem = (await ek.WALL.get('studio', 'json'))[0];
    await publishFacebook(ek, carItem, { meter: igf.meter(50) }); await publishThreads(ek, carItem, { meter: igf.meter(50) }); await publishBluesky(ek, carItem, { meter: igf.meter(50) });
    ok(calls.filter((c) => c.u.endsWith('/PAGE1/photos') && c.body.published === 'false' && c.body.alt_text_custom).length === 3 && calls.find((c) => c.u.endsWith('/PAGE1/feed'))?.body['attached_media[2]'], 'Facebook does not post a carousel as a multi-photo post with alt text');
    ok(calls.filter((c) => c.u.endsWith('/me/threads') && c.body.is_carousel_item === 'true' && c.body.alt_text).length === 3 && calls.some((c) => c.u.endsWith('/me/threads') && c.body.media_type === 'CAROUSEL'), 'Threads does not post a carousel with alt text');
    ok(calls.filter((c) => c.u.endsWith('uploadBlob')).length === 3 && calls.filter((c) => c.u.endsWith('createRecord')).pop()?.body.record.embed.images.length === 3, 'Bluesky does not post the carousel slides');
    // 5) poster preflight: a missing poster HOLDS the item (Bluesky would 404); once approved, Bluesky is skipped
    const ep = env(); ep.BSKY_HANDLE = 'band.bsky.social'; ep.BSKY_APP_PASSWORD = 'pw'; ep.META_PAGE_TOKEN = 'page-key-ig';
    await ep.WALL.put('studio', JSON.stringify([{ id: 'p1', text: 'the riff hits at 0:03.\n#bleedingdebts316', media: { type: 'video', url: 'https://cdn.example/r.mp4' }, poster: 'https://claude-coding.bleedingdebts316.workers.dev/reels/no-such-poster.jpg', platforms: ['bluesky', 'facebook'], when: past, status: 'queued', results: {} }]));
    calls.length = 0; await meta.courier(ep);
    it = (await ep.WALL.get('studio', 'json'))[0];
    ok(it.status === 'held' && /poster image missing: no-such-poster\.jpg/.test(it.held?.issues?.[0] || '') && !calls.some((c) => c.u.includes('bsky.social') || c.u.includes('PAGE1/videos')), `A missing poster did not hold the post (${it.status} ${JSON.stringify(it.held)})`);
    await F(ep, '/api/fans/admin/studio', 'POST', JSON.stringify({ approve: 'p1' }), admin);
    await meta.courier(ep);
    it = (await ep.WALL.get('studio', 'json'))[0];
    ok(it.status === 'published' && it.results.bluesky?.skipped && /poster/.test(it.results.bluesky.error) && it.results.facebook?.ok, `After approval the post did not go out without the missing poster (${JSON.stringify(it.results)})`);
    // 5a) a factory item waiting below the grade bar can be approved by the band (status -> queued, approved, reason cleared)
    await ep.WALL.put('studio', JSON.stringify([{ id: 'w1', by: 'promoter', text: 'graded draft.\n#bleedingdebts316', platforms: ['facebook'], when: new Date(Date.now() + 864e5).toISOString(), status: 'waiting', grade: { score: 80 }, waiting: { why: 'content-quality grade 80/100' }, results: {} }]));
    await F(ep, '/api/fans/admin/studio', 'POST', JSON.stringify({ approve: 'w1', text: 'graded draft, checked by the band.\n#bleedingdebts316' }), admin);
    it = (await ep.WALL.get('studio', 'json'))[0];
    ok(it.status === 'queued' && it.approved === true && !it.waiting && /checked by the band/.test(it.text), `A waiting (below-grade) item could not be approved (${it.status} ${JSON.stringify(it.waiting)})`);
    // 5b) the poster is only checked for Bluesky: a reel going elsewhere is never held for it
    await ep.WALL.put('studio', JSON.stringify([{ id: 'p2', text: 'no bluesky here, just the riff.\n#bleedingdebts316', media: { type: 'video', url: 'https://cdn.example/r.mp4' }, poster: 'https://claude-coding.bleedingdebts316.workers.dev/reels/no-such-poster.jpg', platforms: ['facebook'], autoTargets: false, when: past, status: 'queued', results: {} }]));
    await meta.courier(ep);
    ok((await ep.WALL.get('studio', 'json'))[0].status === 'published', 'A post without Bluesky was held for a missing poster');
    // 5c) more trial-reel holds: refused at media_publish, an unknown error, a broken direct key while Composio is connected
    const et = env(); et.META_PAGE_TOKEN = 'page-key-ig';
    refuseAtPublish = 2207078; calls.length = 0;
    await et.WALL.put('studio', JSON.stringify([{ ...reel, id: 't1', results: {} }]));
    await meta.courier(et);
    it = (await et.WALL.get('studio', 'json'))[0];
    ok(it.status === 'held' && it.results.instagram?.code === 2207078 && !it.igContainer && (await et.WALL.get('ig-trial-block', 'json'))?.code === 2207078 && Date.parse((await et.WALL.get('ig-trial-block', 'json')).until) - Date.now() < 1.1 * 864e5, `A trial reel refused at media_publish was not held with a 1-day pause (${JSON.stringify(it.results.instagram)})`);
    refuseAtPublish = 0; igUnknown = true;
    const eu = env(); eu.META_PAGE_TOKEN = 'page-key-ig';
    await eu.WALL.put('studio', JSON.stringify([{ ...reel, id: 't2', results: {} }]));
    await meta.courier(eu);
    it = (await eu.WALL.get('studio', 'json'))[0];
    ok(it.status === 'held' && !it.results.instagram?.tries && (await eu.WALL.get('ig-trial-block', 'json'))?.until, `An unknown trial-reel error was retried instead of held with a 1-day pause (${JSON.stringify(it.results.instagram)})`);
    igUnknown = false; igAuthBroken = true;
    const ea = env(); ea.META_PAGE_TOKEN = 'page-key-auth'; ea.COMPOSIO_API_KEY = 'ak_test';
    await ea.WALL.put('composio-accounts', JSON.stringify({ t: Date.now(), byToolkit: { instagram: { id: 'ca1' } } }));
    await ea.WALL.put('studio', JSON.stringify([{ ...reel, id: 't3', results: {} }]));
    calls.length = 0; await meta.courier(ea);
    it = (await ea.WALL.get('studio', 'json'))[0];
    ok(it.status === 'held' && /key does not work/.test(it.held?.issues?.[0] || '') && !calls.some((c) => /INSTAGRAM_POST/.test(c.u)), `A trial reel with a broken direct key went through Composio as a normal reel (${it.status}, ${JSON.stringify(it.held)})`);
    const blk = await ea.WALL.get('ig-trial-block', 'json');
    ok(blk?.code === 'auth' && Date.parse(blk.until) > Date.now(), `A broken direct key did not pause trial reels, so the Promoter keeps planning trials that get held (${JSON.stringify(blk)})`);
    // a normal post with a broken direct key falls back to Composio
    await ea.WALL.put('studio', JSON.stringify([{ ...reel, id: 't4', ig: { alt: ['cover'] }, results: {} }]));
    calls.length = 0; await meta.courier(ea);
    it = (await ea.WALL.get('studio', 'json'))[0];
    ok(it.results.instagram?.ok && calls.some((c) => /INSTAGRAM_POST_IG_USER_MEDIA/.test(c.u)), `A normal post with a broken direct key did not fall back to Composio (${JSON.stringify(it.results.instagram)})`);
    igAuthBroken = false;
    // 5d) no comments permission: no comment request at all, the Studio says why
    const en = env(); Object.assign(en, { META_PAGE_TOKEN: 'page-key-nocomment', META_APP_ID: '1', META_APP_SECRET: 's' }); scopes = ['pages_manage_posts', 'instagram_content_publish', 'publish_video'];
    await en.WALL.put('studio', JSON.stringify([{ ...reel, id: 'n1', ig: { alt: ['cover'], firstComment: 'link in bio' }, results: {} }]));
    calls.length = 0; await meta.courier(en);
    it = (await en.WALL.get('studio', 'json'))[0];
    ok(it.results.instagram?.ok && it.results.instagram.firstComment?.skipped && /comments permission/.test(it.results.instagram.firstComment.error) && !calls.some((c) => c.u.endsWith('/comments')), `The first comment was sent without the comments permission (${JSON.stringify(it.results.instagram)})`);
    scopes = ['pages_manage_posts', 'instagram_content_publish', 'publish_video', 'instagram_manage_comments'];
    // 5e) a shift with 2 due items (carousel + reel) and the Connector: real requests stay within 40; the second item
    // waits for the next wake-up instead of being lost
    const es = env(); Object.assign(es, { META_PAGE_TOKEN: 'page-key-shift', META_APP_ID: '1', META_APP_SECRET: 's', THREADS_TOKEN: 'th', BSKY_HANDLE: 'band.bsky.social', BSKY_APP_PASSWORD: 'pw', X_API_KEY: 'a', X_API_SECRET: 'b', X_ACCESS_TOKEN: 'c', X_ACCESS_SECRET: 'd' });
    threadsRefreshFails = false;
    const shiftItems = [
      { id: 's1', text: 'why no label? the honest answer.\nswipe →\n#bleedingdebts316', media: { type: 'carousel', url: 'https://cdn.example/1.jpg', urls: [1, 2, 3, 4].map((k) => `https://cdn.example/${k}.jpg`) }, platforms: ['instagram', 'facebook', 'threads', 'bluesky', 'x'], when: past, status: 'queued', results: {}, ig: { alt: ['a', 'b', 'c', 'd'] } },
      { id: 's2', by: 'promoter', slot: 5, text: 'the breakdown at 0:07 was written on a night shift.\n#bleedingdebts316', media: { type: 'video', url: 'https://cdn.example/r.mp4' }, poster: 'https://cdn.example/p.jpg', platforms: ['instagram', 'facebook', 'threads', 'bluesky', 'x'], when: new Date(Date.now() - 3e4).toISOString(), status: 'queued', results: {}, ig: { alt: ['cover'], cover: 'https://cdn.example/p.jpg' } },
    ];
    await es.WALL.put('studio', JSON.stringify(shiftItems));
    await es.WALL.put('bots', JSON.stringify({ results: Object.fromEntries(TEAM.filter(([n]) => !['connector', 'courier'].includes(n)).map(([n]) => [n, { date: new Date().toISOString(), ok: true, summary: 'x' }])) }));
    calls.length = 0;
    const so = await runBots(es, 'https://x', {});
    let sl = await es.WALL.get('studio', 'json');
    r.note(`Budget shift (carousel + reel + Connector): ${calls.length} real requests of 40; Courier: ${so.results.courier?.summary}`);
    ok(calls.length <= 40 && so.spent <= 40, `A shift with 2 posts and the Connector made ${calls.length} real requests (limit 40; ${so.results.courier?.summary})`);
    ok(sl.find((x) => x.id === 's2').status === 'queued' && !sl.find((x) => x.id === 's2').platforms.some((p) => sl.find((x) => x.id === 's2').results[p]?.ok), `The second post was not deferred whole (${JSON.stringify(sl.find((x) => x.id === 's2').results)}; ${so.results.courier?.summary})`);
    for (let w = 0; w < 4 && sl.some((x) => x.status === 'queued'); w++) { calls.length = 0; await meta.courier(es); ok(calls.length <= 15, `A Courier wake-up made ${calls.length} requests (limit 15)`); sl = await es.WALL.get('studio', 'json'); }
    ok(sl.every((x) => x.status === 'published'), `Deferred posts were lost instead of going out at the next wake-ups (${JSON.stringify(sl.map((x) => [x.id, x.status, Object.fromEntries(Object.entries(x.results).map(([p, v]) => [p, v.ok || v.error]))]))})`);
    // 6) connection health: everything connected stays within the connector's request cost; expiry → Reconnect
    const eh = env(); Object.assign(eh, { META_PAGE_TOKEN: 'page-key-health', META_APP_ID: '1', META_APP_SECRET: 's', THREADS_TOKEN: 'th', BSKY_HANDLE: 'band.bsky.social', BSKY_APP_PASSWORD: 'pw', X_API_KEY: 'a', X_API_SECRET: 'b', X_ACCESS_TOKEN: 'c', X_ACCESS_SECRET: 'd', TELEGRAM_BOT_TOKEN: 't', TELEGRAM_CHAT: '@c', DISCORD_WEBHOOK: 'https://discord.com/api/webhooks/1/x' });
    fbExpiresAt = Math.floor(Date.now() / 1000) + 5 * 86400; threadsRefreshFails = true;
    await eh.WALL.put('threads-token', JSON.stringify({ token: 'th', at: new Date(Date.now() - 40 * 864e5).toISOString() }));
    await eh.WALL.put('bots', JSON.stringify({ results: Object.fromEntries(TEAM.filter(([n]) => !['connector', 'supportDesk'].includes(n)).map(([n]) => [n, { date: new Date().toISOString(), ok: true, summary: 'x' }])) }));
    calls.length = 0;
    const hr = await runBots(eh, 'https://x', {});
    const cost = TEAM.find(([n]) => n === 'connector')[2];
    const rep = (await eh.WALL.get('connections', 'json'))?.report ?? {};
    ok(calls.length <= cost, `The connection health check used ${calls.length} requests, over its ${cost} (${calls.map((c) => c.u.replace(/^https:\/\/[^/]+/, '')).join(' ')})`);
    ok(['facebook', 'threads', 'bluesky', 'x'].every((p) => rep[p]?.ok) && calls.some((c) => c.u.endsWith('getSession')) && calls.some((c) => c.u.endsWith('/2/users/me')), `Not every platform got its read-only health check (${JSON.stringify(rep)})`);
    ok(rep.facebook?.reconnect && rep.facebook.daysLeft <= 5 && /Reconnect soon/.test(hr.results.connector?.summary || ''), `A key expiring in 5 days does not ask to reconnect (${JSON.stringify(rep.facebook)})`);
    ok(rep.threads?.refreshError && (await eh.WALL.get('threads-refresh', 'json'))?.ok === false && hr.results.supportDesk?.cards?.some((c) => /renewal failed/.test(c.title)) && hr.results.supportDesk.cards.some((c) => /facebook key expires/.test(c.title)), `A failed Threads renewal or an expiring key is not shown to the band (${JSON.stringify(hr.results.supportDesk?.cards?.map((c) => c.title))})`);
    // X's 429 is "try later", not "disconnected"; posts at risk and an expiring key are both reported
    xLimited = true;
    await eh.WALL.put('studio', JSON.stringify([{ id: 'risk', text: 'x', platforms: ['telegram'], when: new Date(Date.now() + 36e5).toISOString(), status: 'queued', results: {} }]));
    eh.TELEGRAM_BOT_TOKEN = 'broken'; const tgFetch = globalThis.fetch;
    globalThis.fetch = async (u, o) => (String(u).includes('api.telegram.org') ? Response.json({ ok: false, description: 'Unauthorized' }, { status: 401 }) : tgFetch(u, o));
    await eh.WALL.put('bots', JSON.stringify({ results: Object.fromEntries(TEAM.filter(([n]) => n !== 'connector').map(([n]) => [n, { date: new Date().toISOString(), ok: true, summary: 'x' }])) }));
    const hr2 = await runBots(eh, 'https://x', {});
    globalThis.fetch = tgFetch; xLimited = false;
    const rep2 = (await eh.WALL.get('connections', 'json'))?.report ?? {};
    ok(rep2.x?.ok && rep2.x.rateLimited, `X rate limiting (429) is reported as disconnected (${JSON.stringify(rep2.x)})`);
    ok(/Posts at risk/.test(hr2.results.connector?.summary || '') && /Reconnect soon/.test(hr2.results.connector.summary) && hr2.results.connector.summary.indexOf('at risk') < hr2.results.connector.summary.indexOf('Reconnect soon'), `Posts at risk and expiring keys are not both reported (${hr2.results.connector?.summary})`);
    d = await (await F(eh, '/api/fans/admin/studio', 'POST', '{}', admin)).json();
    ok(d.health?.report?.facebook?.reconnect && d.threadsRefresh?.ok === false, 'The Studio does not get the connection health for the Reconnect button');
    // a failed renewal in the Courier is recorded too (it used to be swallowed)
    await eh.WALL.delete('threads-refresh'); await eh.WALL.put('studio', '[]');
    await meta.courier(eh);
    ok((await eh.WALL.get('threads-refresh', 'json'))?.ok === false, 'The Courier still swallows a failed Threads renewal');
  } finally { globalThis.fetch = realFetch; }
});

await t('studio', async () => {
  const e = env(); e.META_PAGE_TOKEN = 'page-key';
  const calls = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (u, o = {}) => {
    u = String(u);
    if (!u.includes('graph.facebook.com')) return realFetch(u, o);
    calls.push(u.replace(/access_token=[^&]+/, 'access_token=***').split('?')[0]);
    if (u.includes('/me?')) return Response.json({ id: 'PAGE1', name: 'Bleeding debts 316', instagram_business_account: { id: 'IG1', username: 'd.i.p.8one.official' } });
    if (u.endsWith('/IG1/media')) return Response.json({ id: 'CONT1' });
    if (u.includes('/CONT1?')) return Response.json({ status_code: 'FINISHED' });
    if (u.endsWith('/media_publish')) return Response.json({ id: 'IGPOST1' });
    if (u.endsWith('/PAGE1/videos')) return Response.json({ id: 'FBVID1' });
    return Response.json({ id: 'X' });
  };
  const graphFetch = globalThis.fetch;
  globalThis.fetch = async (u, o = {}) => {
    u = String(u);
    if (u.includes('bsky.social')) {
      calls.push(u);
      if (u.endsWith('createSession')) return Response.json({ accessJwt: 'jwt', did: 'did:plc:band', handle: 'bleedingdebts316.bsky.social' });
      if (u.endsWith('createRecord')) return Response.json({ uri: 'at://did:plc:band/app.bsky.feed.post/1' });
      return Response.json({ blob: { ref: 'b' } });
    }
    if (u.includes('api.telegram.org')) { calls.push(u.replace(/bot[^/]+/, 'bot***')); return Response.json({ ok: true, result: u.endsWith('getMe') ? { id: 42, username: 'bd316bot' } : u.endsWith('getChat') ? { title: 'Bleeding Debts 316' } : u.endsWith('getChatMember') ? { status: 'administrator', can_post_messages: true } : { message_id: 77 } }); }
    if (u.includes('discord.com/api/webhooks')) { calls.push(u.split('?')[0]); return Response.json({ id: 'DC1', name: 'Cross 316' }); }
    if (u.includes('graph.threads.net')) {
      calls.push(u.split('?')[0]);
      if (u.includes('refresh_access_token')) return Response.json({ access_token: 'fresh-threads-token' });
      if (u.includes('/v1.0/me?')) return Response.json({ id: 'TH1', username: 'd.i.p.8one.official' });
      if (u.endsWith('/me/threads')) return Response.json({ id: 'THC1' });
      if (u.endsWith('/me/threads_publish')) return Response.json({ id: 'THPOST1' });
      return Response.json({ status: 'FINISHED' });
    }
    return graphFetch(u, o);
  };
  try {
    let res = await F(e, '/api/fans/admin/meta', 'POST', '{}', admin);
    const info = await res.json();
    ok(info.meta?.connected && info.meta.igUser === 'd.i.p.8one.official', 'The Meta connection check is broken');
    const soon = new Date(Date.now() + 864e5).toISOString();
    res = await F(e, '/api/fans/admin/studio', 'POST', JSON.stringify({ add: { text: 'Launch countdown', media: { url: 'https://claude-coding.bleedingdebts316.workers.dev/_astro/bd316-32.jpg', type: 'image' }, platforms: ['facebook', 'instagram'], autoTargets: false, when: soon } }), admin);
    const item = (await res.json()).item;
    ok(item?.results?.facebook?.scheduled === true, 'Facebook is not scheduled natively at the exact time');
    const vres = await F(e, '/api/fans/admin/studio', 'POST', JSON.stringify({ add: { text: 'A video reel for later', media: { url: 'https://claude-coding.bleedingdebts316.workers.dev/api/wall/vid/abc', type: 'video' }, platforms: ['facebook', 'instagram'], when: soon } }), admin);
    const vitem = (await vres.json()).item;
    ok(vitem && !vitem.results?.facebook, 'A video was pre-scheduled natively on Facebook (the Page token has no video rights; Composio posts videos at posting time)');
    await e.WALL.put('studio', JSON.stringify(((await e.WALL.get('studio', 'json')) ?? []).filter((x) => x.id !== vitem?.id)));
    res = await F(e, '/api/fans/admin/studio', 'POST', JSON.stringify({ add: { text: 'No media', platforms: ['instagram'], when: soon } }), admin);
    ok(res.status === 400, 'An Instagram post without media is accepted');
    // 📁 a reel from the band's Google Drive: stored by file id (no public link), never pre-scheduled on Facebook
    res = await F(e, '/api/fans/admin/studio', 'POST', JSON.stringify({ add: { text: 'Drive reel', media: { drive: '1ASo-W9cIYWH3_oIaR6avg8QAFKSl_Zqi', name: 'reel 1.mp4' }, platforms: ['facebook', 'instagram', 'tiktok'], when: soon } }), admin);
    const dItem = (await res.json()).item;
    ok(dItem?.media?.drive === '1ASo-W9cIYWH3_oIaR6avg8QAFKSl_Zqi' && dItem.media.type === 'video' && !dItem.media.url, 'A Google Drive reel is not stored by file id');
    ok(!dItem?.results?.facebook, 'A Drive reel was pre-scheduled on Facebook without its video');
    ok(dItem?.platforms.includes('tiktok'), 'TikTok cannot be chosen for a Studio post');
    res = await F(e, '/api/fans/admin/studio', 'POST', JSON.stringify({ add: { text: 'Bad drive id', media: { drive: '../../etc' }, platforms: ['instagram'], when: soon } }), admin);
    ok(res.status === 400, 'A bad Drive file id is accepted');
    await e.WALL.put('studio', JSON.stringify(((await e.WALL.get('studio', 'json')) ?? []).filter((x) => x.id !== dItem?.id)));
    const list = await e.WALL.get('studio', 'json'); list[0].when = new Date(Date.now() - 6e4).toISOString(); await e.WALL.put('studio', JSON.stringify(list));
    // Bluesky text post through the Courier
    e.BSKY_HANDLE = 'bleedingdebts316.bsky.social'; e.BSKY_APP_PASSWORD = 'app-pass';
    await F(e, '/api/fans/admin/studio', 'POST', JSON.stringify({ add: { text: 'New song out now, link in bio', platforms: ['bluesky'], autoTargets: false, when: new Date(Date.now() - 6e4).toISOString() } }), admin);
    const { courier } = await import(path.join(root, 'worker/meta.js'));
    const c = await courier(e);
    const after = (await e.WALL.get('studio', 'json'))[0];
    ok(c.ok && after.status === 'published' && after.results.instagram?.id === 'IGPOST1', `The Courier does not publish due Instagram posts (${c.summary})`);
    await courier(e);
    const bs = (await e.WALL.get('studio', 'json')).find((x) => x.platforms[0] === 'bluesky');
    ok(bs?.results?.bluesky?.id?.startsWith('at://'), 'The Courier does not publish to Bluesky');
    // 🔁 Duplicate guard: the same text queued again (e.g. also scheduled elsewhere) is skipped, not posted twice
    await F(e, '/api/fans/admin/studio', 'POST', JSON.stringify({ add: { text: 'NEW SONG out now!! link in bio 🤘', platforms: ['bluesky'], when: new Date(Date.now() - 6e4).toISOString() } }), admin);
    const dc = await courier(e);
    const dup = (await e.WALL.get('studio', 'json')).filter((x) => x.platforms[0] === 'bluesky').at(-1);
    ok(dup?.status === 'skipped' && dup.duplicate?.of && !dup.results?.bluesky?.ok && /duplicate/.test(dc.summary), `The Courier posts a duplicate (${dc.summary})`);
    // the 6th "flex" post rides along with another due post in the same wake-up (6 wake-ups a day is the limit)
    {
      const e3 = env(); e3.BSKY_HANDLE = 'bleedingdebts316.bsky.social'; e3.BSKY_APP_PASSWORD = 'app-pass';
      const past = new Date(Date.now() - 6e4).toISOString();
      await e3.WALL.put('studio', JSON.stringify([
        { id: 'fx-a', by: 'promoter', text: 'Flex test one: a carousel about the riff we wrote after work', platforms: ['bluesky'], when: past, status: 'queued', results: {} },
        { id: 'fx-b', by: 'promoter', slot: 5, text: 'Flex test two: the extra reel in the format that works best', platforms: ['bluesky'], when: past, status: 'queued', results: {} },
        { id: 'fx-c', by: 'promoter', text: 'Flex test three: a regular post that must wait for its own wake-up', platforms: ['bluesky'], when: past, status: 'queued', results: {} },
      ]));
      await courier(e3);
      const st = Object.fromEntries((await e3.WALL.get("studio", "json")).map((x) => [x.id, `${x.status}:${JSON.stringify(x.results)}`.slice(0, 160)]));
      ok(st["fx-a"].startsWith("published") && st["fx-b"].startsWith("published") && st["fx-c"].startsWith("queued"), `The flex post does not ride along with exactly one other post (${JSON.stringify(st)})`);
    }
    // retries never starve fresh posts; a day-old retry is closed with what it reached
    {
      const e4 = env(); e4.BSKY_HANDLE = 'bleedingdebts316.bsky.social'; e4.BSKY_APP_PASSWORD = 'app-pass';
      const old = new Date(Date.now() - 30 * 36e5).toISOString(), past = new Date(Date.now() - 6e4).toISOString();
      await e4.WALL.put('studio', JSON.stringify([
        { id: 'old', by: 'marketing-series', text: 'An old post that keeps failing on one platform', platforms: ['bluesky', 'threads'], when: old, status: 'queued', results: { bluesky: { ok: true, at: old }, threads: { ok: false, error: 'boom', tries: 1 } } },
        { id: 'retry', by: 'marketing-series', text: 'A recent retry that failed once on threads already', platforms: ['bluesky', 'threads'], when: past, status: 'queued', results: { threads: { ok: false, error: 'boom', tries: 1 } } },
        { id: 'fresh', by: 'promoter', text: 'A fresh autopilot post that has never been tried yet', platforms: ['bluesky'], when: past, status: 'queued', results: {} },
      ]));
      await courier(e4);
      const st = Object.fromEntries((await e4.WALL.get('studio', 'json')).map((x) => [x.id, x.status]));
      ok(st.old === 'published' && st.fresh === 'published' && st.retry === 'queued', `Old retries still block fresh posts (${JSON.stringify(st)})`);
    }
    // 26 Nov 2026 (2): a video whose Facebook PRE-schedule failed at queue time must not wait behind newer posts
    {
      const e6 = env(); e6.BSKY_HANDLE = 'bleedingdebts316.bsky.social'; e6.BSKY_APP_PASSWORD = 'app-pass';
      const t0 = new Date(Date.now() - 3 * 36e5).toISOString(), t1 = new Date(Date.now() - 36e5).toISOString();
      await e6.WALL.put('studio', JSON.stringify([
        { id: 'newer', text: 'A newer fresh post that is due later in the day', platforms: ['bluesky'], when: t1, status: 'queued', results: {} },
        { id: 'hook', text: 'The hook reel queued earlier whose pre-schedule failed', platforms: ['bluesky'], when: t0, status: 'queued', results: { facebook: { ok: false, error: '(#100) No permission to publish the video', tries: 1 } } },
      ]));
      await courier(e6);
      const s6 = Object.fromEntries((await e6.WALL.get('studio', 'json')).map((x) => [x.id, x.results?.bluesky?.ok ? 'sent' : 'waiting']));
      ok(s6.hook === 'sent' && s6.newer === 'waiting', `A failed Facebook pre-schedule pushed a due post behind a newer one (${JSON.stringify(s6)})`);
    }
    // 26 Nov 2026: yesterday's reel (out on 3 platforms, never tried on one) took today's wake-up from today's reel
    {
      const e5 = env(); e5.BSKY_HANDLE = 'bleedingdebts316.bsky.social'; e5.BSKY_APP_PASSWORD = 'app-pass';
      const y = new Date(Date.now() - 12 * 36e5).toISOString(), t1 = new Date(Date.now() - 2 * 36e5).toISOString(), t2 = new Date(Date.now() - 36e5).toISOString();
      await e5.WALL.put('studio', JSON.stringify([
        { id: 'partial', text: 'Yesterday reel that went out on three platforms already', platforms: ['bluesky', 'threads'], when: y, status: 'queued', results: { threads: { ok: true, id: 'T1', at: y } } },
        { id: 'later', text: 'A later fresh reel from today that waits its turn', platforms: ['bluesky'], when: t2, status: 'queued', results: {} },
        { id: 'today', text: 'Today reel that reached nobody yet and is due first', platforms: ['bluesky'], when: t1, status: 'queued', results: {} },
      ]));
      await courier(e5);
      const s5 = Object.fromEntries((await e5.WALL.get('studio', 'json')).map((x) => [x.id, x.results?.bluesky?.ok ? 'sent' : 'waiting']));
      ok(s5.today === 'sent' && s5.partial === 'waiting' && s5.later === 'waiting', `A partly-posted retry or a later post took the wake-up from the post due first (${JSON.stringify(s5)})`);
    }
    // ✍️ editor gate: invented facts, misquoted verse, wrong countdown, "watch till the end" on a photo are held
    {
      const { editorCheck } = await import(path.join(root, 'worker/meta.js'));
      const nov20 = Date.UTC(2026, 10, 20, 12);
      const bad = (text, media = { type: 'image' }) => editorCheck({ text, media }, nov20);
      ok(bad('Mr. D.I.P. runs a car repair shop, RUSH is an electrician').length && bad('Mr. D.I.P. and I write after work').length && bad('Matthew 11:28 - "Come to me, all who are weary"').length
        && bad('Watch till the end for the last line.').length && bad('33 days until our heavy sounds take over').length && bad('#debtcollectors').length, 'The editor misses invented facts, a misquote, a wrong countdown or a bad hashtag');
      ok(!bad('Our own app launches 10 December (20 days). Link in bio. #bleedingdebts316').length && !bad('Watch till the end.', { type: 'video' }).length && !editorCheck({ text: 'Mr. D.I.P. runs a car repair shop', approved: true }, nov20).length, 'The editor holds a correct post (or ignores the band\'s approval)');
      // one language per caption (DIP 23 Dec)
      ok(bad('New riff tonight, and we want you there.\nȚară nouă, că e gata!\n#bleedingdebts316').some((x) => /mixes English and Romanian/.test(x)), 'The language check misses Romanian words that start or end with a diacritic');
      ok(bad('New riff tonight, and we want you there.\nPiesa nouă e gata, mulțumim că sunteți cu noi!\n#bleedingdebts316').some((x) => /mixes English and Romanian/.test(x)), 'The editor lets an English caption with a Romanian block through');
      ok(!bad('Groove metal from Romania for fans of Gojira, RATM and Implant Pentru Refuz.\nSave this riff, and send it to a friend.').some((x) => /mixes/.test(x)) && !bad('Piesa nouă e gata și vă mulțumim.\nAscultați acum, pe site.').some((x) => /mixes/.test(x)) && !editorCheck({ text: 'New riff, and we love you.\nPiesa nouă e gata, mulțumim!', approved: true }).length, 'The language check flags a band name, an all-Romanian post or the band\'s approved post');
      // Spotify: the band's stance may be said, but nobody is sent there (band decision 25 Nov 2026)
      ok(bad('Listen on Spotify now!').length && bad('Pre-save it: https://open.spotify.com/track/x').length, 'The editor lets a Spotify link or "listen on Spotify" through');
      ok(!bad('We are on every store except Spotify, on purpose: small artists deserve better. #bleedingdebts316').length, 'The editor blocks the band\'s honest Spotify stance');
      const { CAPTION_BANK, bankCaption, pickBank } = await import(path.join(root, 'worker/captionbank.js'));
      ok(CAPTION_BANK.length >= 25 && CAPTION_BANK.every((b) => !bad(bankCaption(b), { type: 'video' }).length), 'A caption-bank block fails the editor');
      ok(pickBank(0, [CAPTION_BANK[0].id]).id !== CAPTION_BANK[0].id, 'The caption bank repeats a block that was just used');
      // 🔥 viral exam (switched ON here): visual, audio, text hook, description, captions
      const { viralExam, examAndFix } = await import(path.join(root, 'worker/viral.js'));
      const goodCap = 'nobody tells you how lonely a two-man band is.\ngroove metal from romania, made after our day jobs.\nSend this to the friend who still believes in heavy music.\n#groovemetal #rapmetal #romanianmetal #bleedingdebts316';
      ok(viralExam({ text: goodCap, media: { type: 'video', url: 'https://x/reels/a.mp4' } }).passed, 'A strong reel fails the viral exam');
      ok(!viralExam({ text: goodCap, media: { type: 'image', url: 'https://x/a.jpg' } }).passed, 'A single photo passes the viral exam (no motion, no sound)');
      ok(viralExam({ text: goodCap, media: { type: 'carousel', urls: ['a', 'b'] } }).passed, 'A strong carousel fails the viral exam');
      ok(!viralExam({ text: goodCap.replace(/^[^\n]+/, 'Bleeding Debts 316 is an independent metal band from Romania'), media: { type: 'video' } }).passed, 'A generic opener passes the viral exam');
      ok(!viralExam({ text: goodCap.replace(/^[^\n]+/, 'this is a very long opening line that goes on and on and never lands in two seconds at all'), media: { type: 'video' } }).passed, 'A 19-word opener passes the viral exam');
      const fixMe = { text: goodCap.replace(/Send this[^\n]+\n/, ''), media: { type: 'video' }, captions: { facebook: 'heavy riff\n#metal #a #b' } };
      ok(examAndFix(fixMe, 0).passed && /send this|share this|tag the/i.test(fixMe.text) && /send this|share this|tag the/i.test(fixMe.captions.facebook), 'The exam does not add a missing share ask (caption and per-platform captions)');
      const { viralScore } = await import(path.join(root, 'worker/viral.js'));
      const strong = viralScore({ text: 'why nobody signs a christian metal band from romania\ngroove metal, made after our day jobs.\nwhat would you have done?\nsend this to the friend who still believes in heavy music.\n#groovemetal #christianmetal #romanianmetal', media: { type: 'video', url: 'https://x/r.mp4' } });
      const weak = viralScore({ text: 'New post', media: { type: 'image', url: 'https://x/a.jpg' } });
      ok(strong.score >= 90 && weak.score <= 20 && weak.tips.length >= 5 && strong.exam, `The virality score does not separate a strong reel from a weak photo post (${strong.score} vs ${weak.score})`);
      ok(examAndFix({ text: 'x', media: { type: 'image' }, approved: true }).passed, 'The band\'s approval does not override the exam');
      // Regression (2 Dec 2026): Promoter carousels scoring 62-74 passed the 4-of-5 exam and went out with no engagement.
      const midCarousel = { text: 'two guys. zero label.\ngroove metal from romania, made after our day jobs.\nsend this to a friend.\n#groovemetal #romania #diymetal', media: { type: 'carousel', urls: ['a', 'b'] } };
      const mc = examAndFix(midCarousel, 0);
      ok(!mc.passed && midCarousel.exam.viral < 80 && mc.issues.some((i) => /below the bar of 80/.test(i)), `A carousel under the viral bar (${midCarousel.exam?.viral}) still passes: the score must gate posting`);
      const bankFails = CAPTION_BANK.filter((b) => !examAndFix({ text: bankCaption(b), media: { drive: '1abcdefghijk', type: 'video' } }, 0).passed).map((b) => b.id);
      // the score bar (reels 85) is stricter than the exam: blocks below it are the band's to rewrite, the Fixer skips them
      ok(CAPTION_BANK.length - bankFails.length >= 8, `Fewer than 8 caption-bank blocks clear the reel bar, the Fixer cannot repair a day of posts: ${bankFails.join(',')}`);
      if (bankFails.length) r.note(`Caption-bank blocks below the reel bar (band to strengthen: curiosity hook in line 1, end with a question): ${bankFails.join(', ')}`);
      // 🧯 Fixer (26 Nov 2026: the Promoter queued "Here are the extracted HOOK PATTERNS with [blanks]", "Blank line")
      const { fixQueue, repairPost, crowdedDays } = await import(path.join(root, 'worker/fixer.js'));
      const { leaksIn } = await import(path.join(root, 'worker/leaks.js'));
      const leaky = ['Here are the extracted HOOK PATTERNS with [blanks] as templates:\n1. Contrarian take', "hook pattern 1: when you're [doing X] but [unexpected situation] happens", 'Hook: We wrote a song.\n\nBlank line\n\nPOV: two guys.\n#metal', 'Reusable Hook Patterns\n\n1. The [hidden] thing'];
      ok(leaky.every((t) => leaksIn(t).length), 'The leak detector misses a model note left in a caption');
      // 19 Dec: a slot went out with the model's label as line 1
      ok(['hook stacking caption for Bleeding Debts 316:\nWhy does the past get loud at night?', "Here's a rewritten caption:\nTwo guys, one room.", 'Caption:\nNew riff tonight.', 'carousel caption for Bleeding Debts 316\nTwo guys, one room.', "Here's a possible carousel post caption for Bleeding Debts 316:\nSwipe."].every((t) => leaksIn(t).length), 'The leak detector misses a "… caption for Bleeding Debts 316:" first line');
      const real = [goodCap, 'Killer Maze lyrics:\n[Chorus]\nCutting winds approaching\n#metal', 'Pre-chorus [x2]', 'InsurREXion [MANIA] premieres Friday', 'Here is the riff we promised you.', 'Version 2 of InsurREXion is out', 'Title: Killer Maze, out now', 'Caption this riff', '#1 riff', 'Lyrics:', ...CAPTION_BANK.map(bankCaption)];
      real.push("Here's a new version of Killer Maze, out now", 'Here is the version we played live in Cluj', 'Caption this riff:', 'Drop your best caption below:', 'Rewrite the ending with us:', 'Two guys, one room.\nCaption: none needed.');
      const fp = real.filter((t) => leaksIn(t).length);
      ok(!fp.length, `The leak detector flags a real caption: ${JSON.stringify(fp[0])}`);
      const fNow = Date.parse('2026-11-26T11:20:00Z');
      const mk = (id, text, h, extra = {}) => ({ id, by: 'promoter', text, media: { type: 'video', url: 'https://x/r.mp4' }, platforms: ['instagram', 'tiktok'], slot: 1, when: new Date(fNow + h * 36e5).toISOString(), status: 'queued', results: {}, ...extra });
      const fq = leaky.map((t, i) => mk(`f${i}`, t, i + 1, { slot: i }));
      fq.push(mk('fok', goodCap, 2), mk('fsent', leaky[0], -1, { results: { instagram: { ok: true } } }), mk('ffar', leaky[1], 72), mk('fband', leaky[1], 3, { by: undefined }));
      const fWhen = fq.map((x) => [x.when, x.platforms.join(), x.slot, x.status]);
      const { fixed: fixedNow } = fixQueue(fq, fNow);
      ok(fixedNow.length === 4 && fq.slice(0, 4).every((x) => !leaksIn(x.text).length && x.fixed?.bank), `The Fixer does not repair every broken bot post (${fixedNow.length}/4)`);
      ok(fq.every((x, i) => JSON.stringify([x.when, x.platforms.join(), x.slot, x.status]) === JSON.stringify(fWhen[i])), 'The Fixer moved a post (time, platforms, slot or status changed): it must keep the schedule');
      ok(fq[4].text === goodCap && !fq[4].fixed, 'The Fixer rewrote a post that was fine');
      ok(fq[5].text === leaky[0] && fq[6].text === leaky[1], 'The Fixer touched a post that already went out, or one more than 48 h away');
      ok(fq[7].text === leaky[1] && !fq[7].fixed, 'The Fixer rewrote a post the band wrote themselves (it must only be held for them)');
      ok(new Set(fq.slice(0, 4).map((x) => x.fixed.bank)).size === 4, 'The Fixer gave two posts the same caption');
      ok(fq.slice(0, 4).every((x) => examAndFix(x, 0).passed), 'A repaired reel fails the viral exam');
      const reelQ = [{ id: 'r1', text: bankCaption(CAPTION_BANK[0]), status: 'queued', when: new Date(fNow + 36e5).toISOString(), platforms: ['instagram'], media: { drive: '1abcdefghijk', type: 'video' }, results: {} }, mk('r2', leaky[1], 2)];
      fixQueue(reelQ, fNow); ok(reelQ[1].fixed && reelQ[1].fixed.bank !== CAPTION_BANK[0].id, 'The Fixer reused a caption block a queued reel already uses (duplicate guard would skip it)');
      const full = CAPTION_BANK.map((b, i) => ({ id: `u${i}`, text: bankCaption(b), status: 'published', when: new Date(fNow - 864e5).toISOString(), platforms: ['instagram'], results: { instagram: { ok: true } } }));
      const lastOne = mk('ex', leaky[1], 1); full.push(lastOne); fixQueue(full, fNow);
      ok(lastOne.text === leaky[1] && !lastOne.fixed, 'With every caption block used, the Fixer repeated one instead of leaving the post for the editor to hold');
      const carousel = mk('car', leaky[0], 1, { media: { type: 'carousel', urls: ['a', 'b'] } }); fixQueue([carousel], fNow);
      ok(carousel.fixed && !/\b(riff|vocal|speaker|snare|drop|hear|listen|sound|guitar|drum)/i.test(carousel.text), `A silent carousel got a caption about sound (${carousel.text.split('\n')[0]})`);
      const onlyThreads = mk('th', goodCap, 1, { captions: { threads: 'Hook: x\nBlank line' } }); repairPost(onlyThreads, 0, []);
      ok(onlyThreads.text === goodCap && !onlyThreads.captions.threads && !onlyThreads.fixed, 'A broken Threads caption replaced a good main caption');
      const fHeld = mk('fh', leaky[1], 1, { status: 'held' }); fixQueue([fHeld], fNow);
      ok(fHeld.status === 'held' && /approve/.test(fHeld.held?.note || ''), 'The Fixer released a held post without the band (it must stay held, with a note)');
      ok(repairPost({ text: leaky[0], approved: true, by: 'promoter', platforms: [] }).why.length === 0, 'The Fixer overrode the band\'s approval');
      const lib = mk('lib', 'Two guys, no label. Join the newsletter: link in bio.\nGroove metal from Romania. #metal', 1); repairPost(lib, 0, []);
      ok(lib.text === 'Two guys, no label. Join the newsletter: on our site.\nGroove metal from Romania. #metal' && !lib.fixed, `The Fixer does not turn "link in bio" into "on our site" (${JSON.stringify(lib.text)})`);
      // 🌱 Growth: daily score, 30-day history, a problem repeating 3 days goes to the Claude desk once
      {
        const { growth, dayStats, repeats } = await import(path.join(root, 'worker/growth.js'));
        const gNow = Date.parse('2026-11-26T20:00:00Z');
        const st = dayStats({ courier: { ok: false, date: '2026-11-26T16:37:00Z' }, promoter: { ok: true }, scout: { ok: false, date: '2026-11-20T02:37:00Z' } }, { patients: [{ bot: 'courier', kind: 'quality', summary: 'long text' }] }, [
          { status: 'held', when: '2026-11-29T16:30:00Z', held: { at: '2026-11-20T10:00:00Z' }, results: {} },
          { status: 'queued', when: '2026-11-28T16:30:00Z', results: {} },
          { status: 'published', when: '2026-11-26T11:37:00Z', results: { instagram: { ok: true } } },
          { status: 'held', when: '2026-11-26T16:30:00Z', held: { at: '2026-11-26T16:37:00Z' }, fixed: { at: '2026-11-26T16:37:00Z' }, results: { facebook: { ok: false, error: 'limit', at: '2026-11-26T16:37:00Z' } } },
          { status: 'published', when: '2026-11-20T11:37:00Z', results: {} },
        ], gNow);
        ok(st.patients.join() === 'courier', `The Growth bot stores whole Healer patients instead of bot names (${JSON.stringify(st.patients)})`);
        ok(st.posts.published === 1 && st.posts.held === 1 && st.posts.repaired === 1 && st.failing.join() === 'courier' && st.platformFails.facebook === 1, `The Growth bot scores the day wrong (${JSON.stringify(st)})`);
        const day = (d, f) => ({ date: d, failing: f, posts: { held: 1 }, platformFails: { facebook: 1 } });
        const rp = repeats([day('2026-11-24', ['courier']), day('2026-11-25', ['courier', 'learner']), day('2026-11-26', ['courier'])]).map((r) => r.key).sort();
        ok(rp.join() === 'bot-courier,held,platform-facebook', `The Growth bot misses or invents a repeat problem (${rp})`);
        ok(!repeats([day('2026-11-25', ['courier']), day('2026-11-26', ['courier'])]).length, 'The Growth bot calls a 2-day problem a repeat');
        ok(!repeats([day('2026-11-22', ['courier']), day('2026-11-24', ['courier']), day('2026-11-26', ['courier'])]).length, 'The Growth bot calls 3 records with gaps "3 days in a row"');
        // D4: auth waits (an account waiting for a reconnect) are an alert, no longer ignored
        const msg = dayStats({ supportDesk: { ok: false, date: '2026-11-26T16:37:00Z', summary: '2 thing(s) need you now' } }, {}, [], gNow), broke = dayStats({ supportDesk: { ok: false, crashes: 1, date: '2026-11-26T16:37:00Z' } }, {}, [], gNow);
        ok(!msg.failing.length && broke.failing.includes('supportDesk'), 'The Support desk counts as failing when it only has a message for the band (a crash must still count)');
        const aw = dayStats({}, {}, [{ status: 'queued', when: '2026-11-26T16:30:00Z', results: { threads: { ok: false, auth: true, error: 'token expired (auth)', at: '2026-11-26T16:37:00Z' }, tiktok: { ok: false, skipped: true, auth: true, error: 'not connected (auth)', at: '2026-11-26T15:00:00Z' }, bluesky: { ok: true, at: '2026-11-26T16:37:00Z' } } }], gNow);
        ok(aw.authWaits.threads === 1 && aw.authWaits.tiktok === 1 && !aw.authWaits.bluesky && !aw.platformFails.threads, `Growth ignores auth waits (${JSON.stringify(aw)})`);
        const awDay = (d) => ({ date: d, failing: [], posts: { held: 0 }, platformFails: {}, authWaits: { threads: 3 } });
        ok(repeats([awDay('2026-11-24'), awDay('2026-11-25'), awDay('2026-11-26')]).some((r) => r.key === 'auth-threads' && /reconnect/.test(r.text)), 'Growth does not raise an alert when an account waits on auth for 3 days in a row');
        const eg = env();
        await eg.WALL.put('growth', JSON.stringify([day('2026-11-24', ['courier']), day('2026-11-25', ['courier'])]));
        await eg.WALL.put('bots', JSON.stringify({ results: { courier: { ok: false, date: '2026-11-26T16:37:00Z' } } }));
        await eg.WALL.put('studio', JSON.stringify([{ status: 'held', when: '2026-11-26T16:30:00Z', held: { at: '2026-11-26T16:37:00Z' }, results: { facebook: { ok: false, at: '2026-11-26T16:37:00Z' } } }]));
        const g1 = await growth(eg, gNow); await growth(eg, gNow);
        const desk = (await (await import(path.join(root, 'worker/desk.js'))).deskList(eg)).filter((j) => j.by === 'growth');
        const hist = await eg.WALL.get('growth', 'json');
        ok(g1.ok && hist.length === 3 && hist.at(-1).filed.includes('bot-courier'), `The Growth bot does not keep its history (${JSON.stringify(hist?.map((h) => h.date))})`);
        ok(desk.length === 3 && desk.every((j) => /root cause/.test(j.text)), `The Growth bot does not file each repeat problem exactly once on the Claude desk (${desk.length})`);
        const { deskReply } = await import(path.join(root, 'worker/desk.js'));
        for (const j of desk) await deskReply(eg, j.id, 'fixed at the root, check added');
        await eg.WALL.put('bots', JSON.stringify({ results: { courier: { ok: false, date: new Date(gNow + 864e5 - 36e5).toISOString() } } }));
        await eg.WALL.put('studio', JSON.stringify([{ status: 'held', when: new Date(gNow + 864e5 - 36e5).toISOString(), held: { at: new Date(gNow + 864e5 - 36e5).toISOString() }, results: { facebook: { ok: false, at: new Date(gNow + 864e5 - 36e5).toISOString() } } }]));
        const g3 = await growth(eg, gNow + 864e5);
        ok(repeats(await eg.WALL.get('growth', 'json')).length > 0, 'Test setup: the 7-day refile guard is not exercised (no repeat found)');
        const desk2 = (await (await import(path.join(root, 'worker/desk.js'))).deskList(eg)).filter((j) => j.by === 'growth');
        ok(desk2.length === 3 && (await eg.WALL.get('growth', 'json')).at(-1).filed.length === 0 && g3.ok, `The Growth bot refiles a problem within 7 days of the band answering it (${desk2.length} cards)`);
      }
      ok(crowdedDays(Array.from({ length: 7 }, (_, i) => ({ status: 'queued', when: `2026-11-27T${String(8 + i).padStart(2, '0')}:00:00Z` }))).length === 1, 'The schedule check misses a day with more than 6 posts');
      const { postGuard: pg } = await import(path.join(root, 'worker/bots.js'));
      ok(pg(leaky[1] + ' Two guys, day jobs, no label. #metal') === null, 'The Promoter guard lets a hook-pattern note through as a caption');
      const ev = env(); delete ev.VIRAL_EXAM; ev.BSKY_HANDLE = 'bleedingdebts316.bsky.social'; ev.BSKY_APP_PASSWORD = 'app-pass';
      await ev.WALL.put('studio', JSON.stringify([{ id: 've1', text: 'New song out now, link in bio', media: { url: 'https://claude-coding.bleedingdebts316.workers.dev/a.jpg', type: 'image' }, platforms: ['bluesky'], when: new Date(Date.now() - 6e4).toISOString(), status: 'queued', results: {} }]));
      await (await import(path.join(root, 'worker/meta.js'))).courier(ev);
      const ve = (await ev.WALL.get('studio', 'json'))[0];
      ok(ve.status === 'held' && ve.held?.issues?.some((i) => /viral exam/.test(i)), `A post that fails the viral exam is not held (${ve.status})`);
      // an unknown / disconnected platform never falls back to the Facebook route (25 Nov 2026: TikTok went to Facebook)
      const ef = env(); ef.META_PAGE_TOKEN = 'page-token';
      await ef.WALL.put('studio', JSON.stringify([{ id: 'tk1', text: 'x', media: { url: 'https://claude-coding.bleedingdebts316.workers.dev/reels/a.mp4', type: 'video' }, platforms: ['tiktok'], when: new Date(Date.now() - 6e4).toISOString(), status: 'queued', results: {} }]));
      const fbCalls = []; const rf = globalThis.fetch; globalThis.fetch = async (u, o) => { if (/graph\.facebook\.com/.test(String(u))) fbCalls.push(String(u)); return rf(u, o); };
      try { await (await import(path.join(root, 'worker/meta.js'))).courier(ef); } finally { globalThis.fetch = rf; }
      const tk = (await ef.WALL.get('studio', 'json'))[0];
      ok(!fbCalls.some((u) => /\/videos|\/photos|\/feed/.test(u)) && !tk.results?.tiktok?.ok, `A TikTok post fell back to the Facebook route (${JSON.stringify(tk.results)})`);
      const e5 = env(); e5.BSKY_HANDLE = 'bleedingdebts316.bsky.social'; e5.BSKY_APP_PASSWORD = 'app-pass';
      const past = new Date(Date.now() - 6e4).toISOString(), old = new Date(Date.now() - 50 * 36e5).toISOString();
      await e5.WALL.put('studio', JSON.stringify([
        { id: 'inv', by: 'studio', text: 'RUSH fixes cars by day and writes riffs by night', platforms: ['bluesky'], when: past, status: 'queued', results: {} },
        { id: 'late', by: 'showrunner', text: 'A post whose moment passed two days ago', platforms: ['bluesky'], when: old, status: 'queued', results: {} },
      ]));
      await courier(e5);
      const st5 = Object.fromEntries((await e5.WALL.get('studio', 'json')).map((x) => [x.id, x.status]));
      ok(st5.inv === 'held' && st5.late === 'skipped', `The Courier posts invented facts or a two-day-late post (${JSON.stringify(st5)})`);
    }
    // ⏰ missed = priority: a promoter post that missed its slot today goes out first (and may ride along)
    {
      const e6 = env(); e6.BSKY_HANDLE = 'bleedingdebts316.bsky.social'; e6.BSKY_APP_PASSWORD = 'app-pass';
      const now = new Date(); const sameDay = (h) => { const d = new Date(now); d.setUTCHours(h, 0, 0, 0); return d.toISOString(); };
      const missedWhen = now.getUTCHours() >= 3 ? new Date(Math.max(Date.parse(sameDay(0)) + 6e4, Date.now() - 3 * 36e5)).toISOString() : null;
      if (missedWhen) {
        await e6.WALL.put('studio', JSON.stringify([
          { id: 'now', by: 'studio', text: 'A regular post due right now from the band', platforms: ['bluesky'], when: new Date(Date.now() - 6e4).toISOString(), status: 'queued', results: {} },
          { id: 'miss', by: 'promoter', text: 'An autopilot post that missed its slot earlier today', platforms: ['bluesky'], when: missedWhen, status: 'queued', results: {} },
        ]));
        await courier(e6);
        const st6 = Object.fromEntries((await e6.WALL.get('studio', 'json')).map((x) => [x.id, x.status]));
        ok(st6.miss === 'published' && st6.now === 'published', `A missed post is not rescued with priority (${JSON.stringify(st6)})`);
      }
    }
    const { samePost, findDuplicate } = await import(path.join(root, 'worker/meta.js'));
    ok(samePost('Bands are stronger together.\nWe met at a show. #metal', 'bands are STRONGER together!! 🤘\nother text') && !samePost('Episode 1: The Riff After the Shift. Ten hours.\nnew episode every friday', 'Episode 2: Vocals at Midnight. Neighbours asleep.\nnew episode every friday'), 'The duplicate matcher is wrong');
    const q = { id: 'q', text: 'Bands are stronger together. Tag the band you love.', platforms: ['instagram'], results: {} };
    const igc = [{ id: '1', caption: 'Bands are stronger together. Tag the band you love. #metal', permalink: 'https://www.instagram.com/p/x/', at: new Date().toISOString() }];
    ok(findDuplicate(q, [], igc).instagram?.where === 'instagram' && !Object.keys(findDuplicate({ ...q, allowRepeat: true }, [], igc)).length, 'The duplicate guard misses a caption already on Instagram');
    // only the platform that already has it is skipped (Metricool posted to Instagram: Facebook still gets the post)
    const both = findDuplicate({ ...q, platforms: ['instagram', 'facebook'] }, [], igc);
    ok(both.instagram && !both.facebook, 'An Instagram-only repeat stops the post on every platform');
    // countdowns and episode numbers are different posts; a shared hook line with a different body is a different post
    ok(!samePost('20 days until our app goes live. Install it free and join the fan wall today.', '19 days until our app goes live. Install it free and join the fan wall today.'), 'A countdown is treated as a duplicate');
    ok(!samePost('Christian metal sounds like this now.\nwritten after a ten hour shift, recorded at night, mixed until the ears quit.', 'Christian metal sounds like this now.\nour arcade has eight free games, a leaderboard and a fan pass for you.'), 'A shared hook line alone counts as a duplicate');
    // same text already published on Facebook from the Studio: only Facebook is skipped for the new item
    const hist = [{ id: 'h', text: q.text, platforms: ['facebook'], results: { facebook: { ok: true, at: new Date().toISOString() } } }];
    const fb = findDuplicate({ ...q, platforms: ['facebook', 'bluesky'] }, hist, []);
    ok(fb.facebook?.of === 'h' && !fb.bluesky, 'The Studio history check is not per platform');
    // Threads: photo post through the Courier, token kept fresh in KV
    e.THREADS_TOKEN = 'threads-token';
    ok((await (await F(e, '/api/fans/admin/meta', 'POST', '{}', admin)).json()).threads?.username === 'd.i.p.8one.official', 'The Threads connection check is broken');
    await F(e, '/api/fans/admin/studio', 'POST', JSON.stringify({ add: { text: 'Countdown to 10 December', media: { url: 'https://claude-coding.bleedingdebts316.workers.dev/a.jpg', type: 'image' }, platforms: ['threads'], autoTargets: false, when: new Date(Date.now() - 6e4).toISOString() } }), admin);
    await courier(e);
    const th = (await e.WALL.get('studio', 'json')).find((x) => x.platforms[0] === 'threads');
    ok(th?.results?.threads?.id === 'THPOST1', `The Courier does not publish to Threads (${JSON.stringify(th?.results)})`);
    ok((await e.WALL.get('threads-token', 'json'))?.token === 'fresh-threads-token', 'The Threads token is not refreshed');
    // Telegram + Discord
    e.TELEGRAM_BOT_TOKEN = '123:abc'; e.TELEGRAM_CHAT = '@bleedingdebts316'; e.DISCORD_WEBHOOK = 'https://discord.com/api/webhooks/1/x';
    const conn = await (await F(e, '/api/fans/admin/meta', 'POST', '{}', admin)).json();
    ok(conn.telegram?.connected && conn.discord?.connected, 'The Telegram/Discord connection check is broken');
    await F(e, '/api/fans/admin/studio', 'POST', JSON.stringify({ add: { text: 'Hello hive', media: { url: 'https://claude-coding.bleedingdebts316.workers.dev/a.jpg', type: 'image' }, platforms: ['telegram', 'discord'], autoTargets: false, when: new Date(Date.now() - 6e4).toISOString() } }), admin);
    await courier(e);
    const td = (await e.WALL.get('studio', 'json')).find((x) => x.platforms[0] === 'telegram');
    ok(td?.results?.telegram?.id === '77' && td?.results?.discord?.id === 'DC1', `The Courier does not publish to Telegram/Discord (${JSON.stringify(td?.results)})`);
    // Showrunner: a proposal when autopilot is off
    const e2 = env(); e2.META_PAGE_TOKEN = 'page-key';
    await e2.WALL.put('bots', JSON.stringify({ results: Object.fromEntries(TEAM.filter(([n]) => n !== 'showrunner').map(([n]) => [n, { date: new Date().toISOString(), ok: true, summary: 'x' }])) }));
    await runBots(e2, 'https://claude-coding.bleedingdebts316.workers.dev', { health: { studioPhotos: [{ url: '/_astro/a.jpg', alt: 'singer' }] } });
    const prop = (await e2.WALL.get('studio', 'json'))?.[0];
    ok(prop?.status === 'proposed' && prop.media.url.startsWith('https://'), 'The Showrunner does not prepare a proposal');
    res = await F(e2, '/api/fans/admin/studio', 'POST', JSON.stringify({ approve: prop.id }), admin);
    ok((await res.json()).list[0].status === 'queued', 'Approving a hive proposal does not queue it');
  } finally { globalThis.fetch = realFetch; }
});

await t('hook rule and knowledge', async () => {
  const e = env();
  let res = await F(e, '/api/fans/admin/knowledge', 'POST', JSON.stringify({ title: 'Hooks talk', text: 'x'.repeat(300) }), admin);
  ok((await res.json()).kb?.length === 1, 'The knowledge base does not store transcripts');
  res = await F(e, '/api/fans/admin/hookrule', 'POST', JSON.stringify({ rule: '1. One plain idea. 2. Never political, no fake urgency. 3. Close the loop you open.' }), admin);
  const hr = await res.json();
  ok(hr.version === 2 && hr.history.length === 1, 'Hook rule versions are not kept');
  res = await F(e, '/api/fans/admin/hookrule', 'POST', JSON.stringify({ revert: true }), admin);
  ok((await res.json()).rule.startsWith('1. One idea, plain everyday words'), 'Hook rule revert does not restore the previous version');
  const { playbook } = await import(path.join(root, 'worker/fans.js'));
  ok((await playbook(e)).includes('ABSOLUTE HOOK RULE'), 'Writer bots do not receive the Absolute Hook Rule');
});

await t('knowledge from a link only', async () => {
  const e = env();
  const article = `<html><head><title>How to write hooks &amp; captions</title><script>var tracker = "NOPE-SCRIPT";</script><style>.x{color:red}</style></head><body><nav>Home | NOPE-NAV</nav><main><article><h1>Hooks that work</h1><p>${'Open with one surprising, concrete idea that a viewer understands in two seconds. '.repeat(6)}</p><p>Tom &amp; Jerry&#39;s rule &#8212; close the loop.</p></article></main><footer>NOPE-FOOTER</footer></body></html>`;
  const seen = []; const rf = globalThis.fetch;
  globalThis.fetch = async (u, o = {}) => {
    u = String(u); seen.push({ u, ua: new Headers(o.headers).get('user-agent') || '', redirect: o.redirect });
    if (u === 'https://blog.example.org/robots.txt') return new Response('User-agent: *\nDisallow: /private/\nAllow: /private/ok\n', { headers: { 'content-type': 'text/plain' } });
    if (u === 'https://blog.example.org/hooks') return new Response(article, { headers: { 'content-type': 'text/html; charset=utf-8' } });
    if (u === 'https://blog.example.org/old') return new Response('', { status: 301, headers: { location: '/hooks' } });
    if (u === 'https://blog.example.org/to-local') return new Response('', { status: 302, headers: { location: 'https://192.168.1.1/admin' } });
    if (u === 'https://blog.example.org/loop') return new Response('', { status: 302, headers: { location: '/loop' } });
    if (u === 'https://blog.example.org/huge') return new Response('x', { headers: { 'content-type': 'text/html', 'content-length': String(3 * 1024 * 1024) } });
    if (u === 'https://blog.example.org/stream') return new Response(new ReadableStream({ start(c) { const chunk = new Uint8Array(512 * 1024).fill(97); for (let i = 0; i < 5; i++) c.enqueue(chunk); c.close(); } }), { headers: { 'content-type': 'text/plain' } });
    if (u === 'https://blog.example.org/file.pdf') return new Response('%PDF-1.7', { headers: { 'content-type': 'application/pdf' } });
    if (u === 'https://blog.example.org/thin') return new Response('<html><body><div id="app"></div></body></html>', { headers: { 'content-type': 'text/html' } });
    if (u.endsWith('/robots.txt')) return new Response('', { status: 404 });
    return new Response('unexpected', { status: 599 });
  };
  const learn = async (body) => (await F(e, '/api/fans/admin/knowledge', 'POST', JSON.stringify(body), admin)).json();
  try {
    let d = await learn({ source: 'https://blog.example.org/hooks' });
    ok(d.link?.ok === true && d.link.host === 'blog.example.org' && d.link.insights > 0, `A link-only article is not learned: ${JSON.stringify(d.link)}`);
    ok(d.kb.length === 1 && d.kb[0].title === 'How to write hooks & captions' && d.kb[0].source === 'https://blog.example.org/hooks', 'A learned link does not keep the page title and address');
    const stored = await e.WALL.get(`kbtext:${d.kb[0].id}`);
    ok(/Open with one surprising/.test(stored) && /Tom & Jerry's rule — close the loop/.test(stored), 'Article text or its entities are not decoded');
    ok(!/NOPE-(SCRIPT|NAV|FOOTER)|color:red/.test(stored), 'Scripts, styles, navigation or footers leak into the learned text');
    ok(seen.some((x) => x.u === 'https://blog.example.org/robots.txt'), 'robots.txt is not checked before reading a page');
    ok(seen.every((x) => /BleedingDebts316/.test(x.ua) && x.redirect === 'manual'), 'The link reader does not name the site in its User-Agent or follows redirects blindly');
    d = await learn({ source: 'https://blog.example.org/old' });
    ok(d.link?.ok === true && d.kb.length === 2, 'A redirect to an article on the same public site is not followed');
    d = await learn({ title: 'Pasted', text: 'y'.repeat(300), source: 'https://blog.example.org/private/x' });
    ok(!d.link && d.kb.length === 3 && d.kb[0].title === 'Pasted', 'A pasted transcript with a link no longer learns from the transcript');
    const n = seen.length;
    for (const [src, re, why] of [
      ['https://www.youtube.com/watch?v=abc', /tactiq/, 'YouTube link is scraped instead of asking for the transcript'],
      ['https://youtu.be/abc', /Paste the transcript/, 'youtu.be link is not refused'],
      ['https://www.instagram.com/p/abc/', /Paste the transcript/, 'Instagram link is not refused'],
      ['https://vm.tiktok.com/abc', /Paste the transcript/, 'TikTok link is not refused'],
      ['https://x.com/band/status/1', /Paste the transcript/, 'X link is not refused'],
      ['https://10.0.0.5/notes', /private or internal/, 'private IP link is not refused'],
      ['https://127.0.0.1/', /private or internal/, 'loopback link is not refused'],
      ['https://[::1]/', /private or internal/, 'IPv6 loopback link is not refused'],
      ['https://169.254.169.254/latest/meta-data', /private or internal/, 'cloud metadata address is not refused'],
      ['https://localhost/', /private or internal/, 'localhost is not refused'],
      ['http://blog.example.org/hooks', /Only https/, 'plain http link is not refused'],
      ['https://blog.example.org:8443/hooks', /unusual port/, 'unusual port is not refused'],
    ]) {
      d = await learn({ source: src });
      ok(d.link?.ok === false && re.test(d.link.error), `${why}: ${JSON.stringify(d.link)}`);
    }
    ok(seen.length === n, 'Refused links (social, private, http) still caused outgoing requests');
    for (const [src, re, why] of [
      ['https://blog.example.org/private/notes', /robots/, 'robots.txt Disallow for all agents is not respected'],
      ['https://blog.example.org/to-local', /private or internal/, 'a redirect to a private address is followed'],
      ['https://blog.example.org/loop', /more than 3 times/, 'a redirect loop is not stopped after 3 redirects'],
      ['https://blog.example.org/huge', /larger than 2 MB/, 'a page announced over 2 MB is not refused'],
      ['https://blog.example.org/stream', /larger than 2 MB/, 'a page streaming over 2 MB is not cut off'],
      ['https://blog.example.org/file.pdf', /not a web page/, 'a non-HTML link is not refused'],
      ['https://blog.example.org/thin', /too little readable text/, 'a page with almost no text is learned'],
    ]) {
      d = await learn({ source: src });
      ok(d.link?.ok === false && re.test(d.link.error), `${why}: ${JSON.stringify(d.link)}`);
    }
    ok(seen.filter((x) => x.u.includes('/loop')).length === 4, 'The redirect limit is not exactly 3 hops');
    ok(d.kb.length === 3, 'A refused link still adds an entry to the knowledge base');
    d = await learn({ text: 'too short' });
    ok(d.link?.ok === false && /over 200 characters/.test(d.link.error), 'A short transcript without a link gives no reason');
    const { robotsAllows } = await import(path.join(root, 'worker/linkreader.js'));
    ok(robotsAllows('User-agent: *\nDisallow: /private/\nAllow: /private/ok', '/private/ok') && !robotsAllows('User-agent: *\nDisallow: /', '/a') && robotsAllows('User-agent: Googlebot\nDisallow: /', '/a') && robotsAllows('User-agent: *\nDisallow:', '/a'), 'robots.txt rules are read wrongly');
  } finally { globalThis.fetch = rf; }
});

await t('AI switchboard', async () => {
  const { makeRouter, withAI, classify, PROVIDERS } = await import(path.join(root, 'worker/airouter.js'));
  const realFetch = globalThis.fetch;
  const calls = [];
  let groqMode = 'ok';
  globalThis.fetch = async (u, o = {}) => {
    u = String(u); calls.push(u);
    if (u.includes('api.groq.com')) return groqMode === 'ok' ? Response.json({ choices: [{ message: { content: 'groq says hi' } }] }) : new Response('rate limit reached', { status: 429 });
    if (u.includes('generativelanguage')) return Response.json({ choices: [{ message: { content: 'gemini says hi' } }] });
    return Response.json({});
  };
  try {
    const msg = { messages: [{ role: 'user', content: 'hello' }], max_tokens: 20 };
    ok(classify({ status: 429, message: 'rate limit' }) === 'rate' && classify(new Error('4006: you have used up your daily free allocation')) === 'day' && classify(new Error('boom')) === 'down', 'Limit errors are not told apart');

    // 1) under the limit: Cloudflare answers, nothing leaves the building
    let e = env(); await e.WALL.put('keys', JSON.stringify({ groq: 'gk', gemini: 'mk' }));
    let ai = makeRouter(e);
    let out = await ai.run('@cf/meta/llama-3.1-8b-instruct-fast', msg);
    ok(out.response.includes('Banana') && !calls.length, 'Under the limit the first provider must answer');
    await ai.flush();
    ok((await makeRouter(e).status()).providers.find((p) => p.id === 'cf').calls === 1, 'AI use is not saved between requests');

    // 2) approaching the limit (80%): it switches BEFORE the limit is hit
    await e.DB.prepare('UPDATE ai_usage SET units = ? WHERE provider = ?').bind(PROVIDERS.cf.budget * 0.81, 'cf').run();
    ai = makeRouter(e);
    ok((await ai.status()).active === 'groq', 'At 80% of the allowance the next provider must become active');
    out = await ai.run('@cf/meta/llama-3.1-8b-instruct-fast', msg);
    ok(out.response === 'groq says hi' && out.provider === 'groq', 'Approaching the limit does not switch provider');

    // 3) the backup says "limit reached": same request moves on to the next one, and the backup rests
    groqMode = 'limit';
    out = await ai.run('@cf/meta/llama-3.1-8b-instruct-fast', msg);
    ok(out.provider === 'gemini', 'A rate-limited provider is not skipped within the same request');
    await ai.flush();
    const st = await makeRouter(e).status();
    ok(st.providers.find((p) => p.id === 'groq').resting && st.active === 'gemini', 'A rate-limited provider is not rested');

    // 4) Cloudflare's own "daily allocation used" error: switch at once and rest it until tomorrow
    e = env(); await e.WALL.put('keys', JSON.stringify({ gemini: 'mk' }));
    e.AI = { run: async () => { throw new Error('4006: you have used up your daily free allocation of 10,000 neurons'); } };
    ai = makeRouter(e);
    out = await ai.run('@cf/meta/llama-3.1-8b-instruct-fast', msg);
    ok(out.provider === 'gemini', 'A daily-limit error does not switch provider');
    ok(Date.parse((await ai.status()).providers.find((p) => p.id === 'cf').resting) > Date.now() + 60000, 'A provider at its daily limit must rest until tomorrow');

    // 5) safety classifier stays on Cloudflare; no provider left -> a clear error (callers use their fixed texts)
    e = env(); const n0 = calls.length;
    ok((await makeRouter(e).run('@cf/meta/llama-guard-3-8b', msg)).response === 'safe' && calls.length === n0, 'The safety model must never be sent to another provider');
    e.AI = { run: async () => { throw new Error('429 too many requests'); } };
    let threw = false; try { await makeRouter(e).run('@cf/meta/llama-3.1-8b-instruct-fast', msg); } catch { threw = true; }
    ok(threw, 'With no provider left the switchboard must fail clearly');

    // 6) wired in: the worker entry, the hive, the key box and the admin page
    e = env();
    const wrapped = withAI(e);
    ok(wrapped.AI.__router && withAI(wrapped) === wrapped, 'withAI must wrap env.AI exactly once');
    let res = await index.default.fetch(req('/api/fans/admin/ai-status', 'POST', '{}', admin), e);
    const s2 = await res.json();
    ok(s2.active === 'cf' && s2.providers.length >= 5, 'The admin page cannot read the AI status');
    res = await index.default.fetch(req('/api/fans/admin/ai-ask', 'POST', JSON.stringify({ prompt: 'Write a hook' }), admin), e);
    const a2 = await res.json();
    ok(a2.text?.includes('Banana') && a2.provider === 'cf', 'The admin page cannot ask the AI');
    ok((await index.default.fetch(req('/api/fans/admin/ai-ask', 'POST', JSON.stringify({ prompt: 'x' })), e)).status === 401, 'Asking the AI must need the admin key');
    groqMode = 'ok';
    res = await index.default.fetch(req('/api/fans/admin/keys', 'POST', JSON.stringify({ platform: 'groq', value: 'gsk_test' }), admin), e);
    const k = await res.json();
    ok(k.status?.startsWith('✅ Groq') && (await e.WALL.get('keys', 'json')).groq === 'gsk_test' && !JSON.stringify(k).includes('gsk_test'), 'A backup AI key is not tested and saved (or it leaks)');
    const src = fs.readFileSync(path.join(root, 'worker/index.js'), 'utf8');
    ok(/env = withAI\(env\)/.test(src) && /withAI\(await withKeys\(env\)\)/.test(src), 'The switchboard is not wired into every request and the hive shift');
  } finally { globalThis.fetch = realFetch; }
});

await t('Claude desk', async () => {
  const e = env();
  let res = await F(e, '/api/fans/admin/claude-desk', 'POST', JSON.stringify({ add: 'Add the lyrics for the new video' }), admin);
  let jobs = (await res.json()).jobs;
  ok(jobs.length === 1 && jobs[0].status === 'open' && jobs[0].by === 'band', 'A job for Claude is not stored');
  res = await F(e, '/api/fans/admin/claude-desk', 'POST', JSON.stringify({ reply: { id: jobs[0].id, text: 'Done: lyrics panel added.' } }), admin);
  jobs = (await res.json()).jobs;
  ok(jobs[0].status === 'done' && jobs[0].reply.startsWith('Done') && jobs[0].answered, 'Claude cannot answer a job');
  ok((await F(e, '/api/fans/admin/claude-desk', 'POST', JSON.stringify({ reply: { id: 'nope', text: 'x' } }), admin)).status === 400, 'Answering a missing job must fail clearly');
  ok((await F(e, '/api/fans/admin/claude-desk', 'POST', JSON.stringify({ add: 'sneaky job' }))).status === 401, 'The Claude desk must need the admin key');
  const { deskAdd, deskList } = await import(path.join(root, 'worker/desk.js'));
  await deskAdd(e, 'Hive bot "x" is paused', 'support desk', 'bot-x-2026-01-01'); await deskAdd(e, 'Hive bot "x" is paused', 'support desk', 'bot-x-2026-01-01');
  ok((await deskList(e)).filter((j) => j.id === 'bot-x-2026-01-01').length === 1, 'A bot must not file the same open problem twice');
  {
    const d = { WALL: (() => { const m = new Map(); return { get: async (k) => (m.has(k) ? JSON.parse(m.get(k)) : null), put: async (k, v) => { m.set(k, v); } }; })() };
    for (const day of ['01', '02', '03']) for (const b of ['bot-trendScout', 'curator']) await deskAdd(d, `${b} finding, day ${day}`, 'bot', `${b}-2026-12-${day}`);
    let l = await deskList(d);
    ok(l.length === 2 && l.every((j) => j.seen === 3 && /day 03/.test(j.text)), `The same finding on three days must stay one desk job (${l.length} jobs)`);
    await deskAdd(d, 'another bot is paused', 'bot', 'bot-domLab-2026-12-03');
    ok((await deskList(d)).length === 3, 'Two different bots must not share one desk job');
    const { deskReply } = await import(path.join(root, 'worker/desk.js'));
    for (const j of (await deskList(d))) await deskReply(d, j.id, 'fixed');
    await deskAdd(d, 'curator again', 'bot', 'curator-2026-12-03'); await deskAdd(d, 'curator again', 'bot', 'curator-2026-12-03');
    ok((await deskList(d)).filter((j) => j.status === 'open').length === 1, 'A finding that comes back after an answer must be filed once');
    await deskAdd(d, 'A question the band asked', 'band'); await deskReply(d, (await deskList(d)).at(-1).id, 'An answer the band has not read yet');
    await deskAdd(d, 'A real wish from the band', 'band');
    for (let i = 0; i < 120; i += 1) await deskAdd(d, `idea number ${i}`, 'hunter', `hunter-idea-${i}`);
    l = await deskList(d);
    ok(l.length === 80 && l.some((j) => j.by === 'band' && j.status === 'open') && l.some((j) => j.by === 'band' && j.reply) && l.at(-1).text === 'idea number 119', 'Bot jobs pushed an open job or an unread answer of the band off the desk');
  }
  res = await F(e, '/api/fans/admin/claude-desk', 'POST', JSON.stringify({ remove: jobs[0].id }), admin);
  ok(!(await res.json()).jobs.some((j) => j.id === jobs[0].id), 'A job cannot be removed');
});

await t('Mr. D.O.M. always guides somewhere', async () => {
  const ask = async (answer, lang, q, n) => { const e = env(); e.AI = { run: async () => ({ response: answer }) }; return (await (await index.default.fetch(req('/api/dom', 'POST', JSON.stringify({ lang, messages: [{ role: 'user', content: q }] }), ip(n)), e)).json()).reply; };
  // the live Dom Lab case that failed: a German "where can I hear you" answered without any page
  let reply = await ask('Bei uns findest du alles, was du brauchst!', 'de', 'Wo kann ich euch hören?', 81);
  ok(reply.endsWith('👉 /de/musik/') && (reply.match(/\/de\//g) || []).length === 1, `A German "where can I hear you" gets no guiding link: ${JSON.stringify(reply)}`);
  reply = await ask('Смотрите наши клипы!', 'ru', 'Где посмотреть ваши клипы?', 82);
  ok(reply.endsWith('👉 /ru/video/'), `A Russian "where are your videos" is not guided to the Videos page: ${JSON.stringify(reply)}`);
  reply = await ask('Écrivez-nous !', 'fr', 'Comment réserver le groupe pour un festival ?', 83);
  ok(reply.endsWith('👉 /fr/contact/'), `A French booking question is not guided to Contact: ${JSON.stringify(reply)}`);
  // answers that already guide stay as they are; unrelated answers get no forced link
  reply = await ask('Pe pagina Muzică: /ro/muzica/', 'ro', 'Unde vă pot asculta?', 84);
  ok(!reply.includes('👉'), `A guiding link is added twice: ${JSON.stringify(reply)}`);
  reply = await ask('Why did the monkey cross the road? To get to the riff.', 'en', 'Tell me a joke', 85);
  ok(!reply.includes('👉'), `A joke gets a forced link: ${JSON.stringify(reply)}`);
  // the visitor's own words for "listen" in more languages (found by the review), and no link from word fragments
  const { withGuide, fallback } = index; const R = 'Rush and Mr. D.I.P. are the band.';
  const want = { 'nl|Waar kan ik jullie horen?': '/nl/muziek/', 'es|¿Dónde puedo oír vuestras canciones?': '/es/musica/', 'it|Dove posso sentire le vostre canzoni?': '/it/musica/', 'el|Πού μπορώ να σας ακούσω;': '/el/mousiki/', 'ar|أين يمكنني الاستماع إليكم؟': '/ar/musiqa/', 'sr|Gde da slušam vašu muziku?': '/sr/muzika/', 'de|Wie buche ich die Band?': '/de/kontakt/', 'en|Where can I listen? Do you have a notebook?': '/en/music/' };
  for (const [k, path] of Object.entries(want)) { const [l, q] = k.split('|'); ok(withGuide(R, q, l).endsWith(`👉 ${path}`), `"${q}" is not guided to ${path}: ${JSON.stringify(withGuide(R, q, l))}`); }
  for (const q of ['Ki a zenekar tagjai?', 'Tell me about your heart for God', 'Are you on Facebook?', 'Is there a soundtrack?', 'Tell me a joke about music', 'Who wrote this song?', 'Ich habe ein Buch gelesen']) ok(!withGuide(R, q, 'en').includes('👉'), `"${q}" gets a forced page link`);
  // without AI, the fallback understands the German question and still answers "who is in the band" with the members
  ok(/SoundCloud|Killer Maze/i.test(fallback('Wo kann ich euch hören?', 'de')), 'The offline fallback does not understand "hören"');
  ok(/Rush The Flow/.test(fallback('Who is in the band? Tell me from the heart', 'en')), 'The offline fallback answers a members question with the songs');
});

await t('Mr. D.O.M. never invents a link', async () => {
  const { honestLinks, supportAnswer } = index, KOFI = fs.readFileSync(path.join(root, 'src/content/settings/site.json'), 'utf8').match(/"kofiUrl": "([^"]+)"/)[1];
  ok(supportAnswer('How can I support the band?', 'en').includes(`${KOFI}\n`), 'The Ko-fi address in worker/index.js is not the one in site.json');
  const facts = 'Music: /ro/muzica/ and /ro/muzica/killer-maze/. Listen: https://soundcloud.com/bleedingdebts316 Watch: https://www.youtube.com/@bleedingdebts316. Booking: bleedingdebts316@gmail.com. Contact /ro/contact/';
  const same = ['Ascultă aici: /ro/muzica/killer-maze/ sau https://soundcloud.com/bleedingdebts316.', 'Scrie la bleedingdebts316@gmail.com', 'Mr. D.I.P. și RUSH cântă, e tare. Nu e așa?', 'Site: https://bleedingdebts316.com/ro/muzica/', 'Pagina de start: /ro/'];
  for (const x of same) ok(honestLinks(x, facts) === x, `A true answer is changed: ${JSON.stringify([x, honestLinks(x, facts)])}`);
  const bad = [['Donează la http://bleedingdebts316.ro/ro/kofidonatie/ acum', /\.ro\/ro|bleedingdebts316\.ro/], ['Vezi /ro/sponsorizare/ pentru detalii', /sponsorizare/], ['Pe soundcloud.com/bleeding-debts-oficial.', /oficial/], ['Mail: contact@bleedingdebts316.ro', /\.ro/], ['Ko-fi: https://ko-fi.com/bleedingdebts', /ko-fi\.com\/bleedingdebts/], ['https://bleedingdebts316.com/ro/doneaza/', /doneaza/]];
  for (const [x, no] of bad) ok(!no.test(honestLinks(x, facts)), `An invented address stays in the answer: ${honestLinks(x, facts)}`);
  ok(honestLinks('Pe soundcloud.com/bleeding-debts-oficial.', facts).includes('https://soundcloud.com/bleedingdebts316.'), 'A wrong SoundCloud address is not replaced by the real one');
  ok(honestLinks('O donație.\n\nhttp://x-y.ro/a/(http://x-y.ro/a/)', facts) === 'O donație.', 'A removed address leaves its brackets behind');
  // asked in each language: one fixed answer with the real address, the AI is not asked
  const asks = { en: 'How can I support the band?', ro: 'Cum pot susține trupa?', fr: 'Comment soutenir le groupe ?', it: 'Come posso sostenere la band?', es: '¿Cómo puedo apoyar a la banda?', de: 'Wie kann ich die Band unterstützen?', nl: 'Hoe kan ik de band steunen?', pl: 'Jak mogę wesprzeć zespół?', hu: 'Hogyan támogathatom a zenekart?', ru: 'Как поддержать группу?', bg: 'Как мога да подкрепя групата?', sr: 'Како могу да подржим бенд?', el: 'Πώς μπορώ να στηρίξω την μπάντα;', ar: 'كيف يمكنني دعم الفرقة؟' };
  let n = 200;
  for (const [l, q] of Object.entries(asks)) {
    const e = env(); let ai = 0; e.AI = { run: async () => { ai++; return { response: 'http://bleedingdebts316.ro/kofi' }; } };
    const d = await (await index.default.fetch(req('/api/dom', 'POST', JSON.stringify({ lang: l, messages: [{ role: 'user', content: q }] }), ip(n++)), e)).json();
    ok(d.reply.includes(KOFI) && !ai && d.reply === supportAnswer(q, l), `${l}: "${q}" does not get the fixed answer (${d.reply.slice(0, 80)})`);
    const chip = JSON.parse(fs.readFileSync(path.join(root, `src/content/i18n/${l}.json`), 'utf8')).dom.chip7;
    ok(supportAnswer(chip, l), `${l}: the suggestion "${chip}" does not get the fixed answer`);
  }
  // ✉️ "How can I contact you?" in each language: one fixed answer (real address + this site's contact page), never the AI
  const { contactAnswer } = index, MAIL = JSON.parse(fs.readFileSync(path.join(root, 'src/content/band/band.json'), 'utf8')).email;
  const routes = fs.readFileSync(path.join(root, 'src/i18n/routes.ts'), 'utf8').match(/contact: \{([^}]+)\}/)[1];
  const contactAsks = { en: 'How can I contact you?', ro: 'Cum vă pot contacta?', fr: 'Comment vous contacter ?', it: 'Come posso contattarvi?', es: '¿Cómo puedo contactar con la banda?', de: 'Wie kann ich euch kontaktieren?', nl: 'Hoe kan ik contact opnemen?', pl: 'Jak mogę się z wami skontaktować?', hu: 'Hogyan érhetlek el?', ru: 'Как с вами связаться?', bg: 'Как да се свържа с вас?', sr: 'Како могу да вас контактирам?', el: 'Πώς μπορώ να επικοινωνήσω μαζί σας;', ar: 'كيف يمكنني التواصل معكم؟' };
  for (const [l, q] of Object.entries(contactAsks)) {
    const e = env(); let ai = 0; e.AI = { run: async () => { ai++; return { response: 'Υπάρχει μια Möglichkeit' }; } };
    const d = await (await index.default.fetch(req('/api/dom', 'POST', JSON.stringify({ lang: l, messages: [{ role: 'user', content: q }] }), ip(n++)), e)).json();
    const slug = routes.match(new RegExp(`${l}: '([^']+)'`))[1];
    ok(!ai && d.reply.includes(MAIL) && d.reply.includes(`/${l}/${slug}/`), `${l}: "${q}" does not get the fixed contact answer (${d.reply.slice(0, 80)})`);
  }
  for (const q of ['Who writes the songs?', 'Кто пишет песни?', 'Do you play contact sports?', 'Who is in the band?']) ok(!contactAnswer(q, q.startsWith('Кто') ? 'ru' : 'en'), `"${q}" wrongly gets the contact answer`);
  for (const q of ['Who are the founders of the band?', 'Can you play a support slot for our tour?', 'Who is in the band?', 'Where can I listen?', 'Do you support other bands?', 'Is this song about abandonment?']) ok(!supportAnswer(q, 'en'), `"${q}" gets the donation answer`);
});

await t('Mr. D.O.M. links are cleaned', async () => {
  const e = env();
  e.AI = { run: async () => ({ response: 'Listen on the Music page: /ro/muzica/. Also on SoundCloud.\n\n/muzica/' }) };
  const res = await index.default.fetch(req('/api/dom', 'POST', JSON.stringify({ lang: 'ro', messages: [{ role: 'user', content: 'Unde ascult?' }] }), ip(77)), e);
  const reply = (await res.json()).reply;
  ok(reply.includes('/ro/muzica/') && !/(^|\s)\/muzica\//.test(reply), `A path without its language part is left in the answer: ${JSON.stringify(reply)}`);
});

// ---------- Composio Connect (ck_ consumer key) ----------
await t('composio connect key', async () => {
  const e = env(); e.COMPOSIO_API_KEY = 'ck_test';
  const realFetch = globalThis.fetch; const seen = [];
  const sse = (obj) => new Response(`: connected\n\nevent: message\ndata: ${JSON.stringify({ jsonrpc: '2.0', id: 1, result: { content: [{ type: 'text', text: JSON.stringify(obj) }] } })}\n\n`, { headers: { 'Content-Type': 'text/event-stream' } });
  globalThis.fetch = async (u, o = {}) => {
    u = String(u);
    if (!u.startsWith('https://connect.composio.dev/mcp')) return realFetch(u, o);
    ok(o.headers?.['x-consumer-api-key'] === 'ck_test' && !o.headers?.['x-api-key'], 'Composio Connect is called without the consumer key header');
    const b = JSON.parse(o.body); seen.push(b.params);
    if (b.params.name === 'COMPOSIO_MANAGE_CONNECTIONS') return sse({ successful: true, data: { results: { instagram: { accounts: [{ id: 'instagram_a', status: 'ACTIVE', is_default: true }] }, facebook: { accounts: [{ id: 'facebook_old', status: 'ACTIVE', is_default: false }, { id: 'facebook_b', status: 'ACTIVE', is_default: true }] }, threads: { status: 'initiated', accounts: [{ id: 'threads_x', status: 'INITIATED' }] } } } });
    const tool = b.params.arguments.tools[0];
    const data = { INSTAGRAM_GET_USER_INFO: { id: 'IG7' }, INSTAGRAM_POST_IG_USER_MEDIA: { id: 'C7' }, INSTAGRAM_POST_IG_USER_MEDIA_PUBLISH: { id: 'P7' }, FACEBOOK_LIST_MANAGED_PAGES: { data: [{ id: 'PG', name: 'Bleeding Debts 316' }] }, FACEBOOK_CREATE_PHOTO_POST: { id: 'F7' } }[tool.tool_slug];
    return sse({ successful: true, data: { results: [{ tool_slug: tool.tool_slug, response: data ? { successful: true, data } : { successful: false, error: 'unknown' } }] } });
  };
  try {
    const cz = await import(path.join(root, 'worker/composio.js'));
    ok(cz.isConnectKey(e) && (await cz.connectedPlatforms(e)).join() === 'instagram,facebook', 'Connect mode does not read the connected accounts (initiated ones must not count)');
    const asked = seen.find((x) => x.name === 'COMPOSIO_MANAGE_CONNECTIONS')?.arguments?.toolkits?.map((x) => x.name) ?? [];
    ok(asked.includes('metricool_mcp') && asked.includes('googledrive'), `Connect mode never asks for Metricool (TikTok/YouTube) or Google Drive (${asked.join(',')})`);
    const item = { text: 'Riff at 2am #bleedingdebts316', media: { url: 'https://claude-coding.bleedingdebts316.workers.dev/_astro/a.jpg', type: 'image' }, captions: {} };
    const ig = await cz.publishVia(e, 'instagram', item); const fb = await cz.publishVia(e, 'facebook', item);
    ok(ig.id === 'P7' && fb.id === 'F7', `Connect mode does not publish (${JSON.stringify([ig, fb])})`);
    const ex = seen.filter((x) => x.name === 'COMPOSIO_MULTI_EXECUTE_TOOL').map((x) => x.arguments.tools[0]);
    ok(ex.find((x) => x.tool_slug === 'FACEBOOK_CREATE_PHOTO_POST')?.account === 'facebook_b', 'Connect mode posts with the wrong (non-default) Facebook account');
    const st = await cz.composioStatus(e);
    ok(/Connect/.test(st.route) && st.platforms.find((x) => x.platform === 'threads')?.connected === false, 'The admin status does not say Connect mode or counts an unfinished connection');
  } finally { globalThis.fetch = realFetch; }
});

// ---------- 📅 Promoter + Composio autopilot posting ----------
await t('composio autopilot', async () => {
  const e = env(); e.COMPOSIO_API_KEY = 'cmp-test';
  const realFetch = globalThis.fetch;
  const calls = [];
  let ytFail = false; // set true to make Composio refuse the YouTube search (the 403 that paused trendScout 9-16 Dec)
  globalThis.fetch = async (u, o = {}) => {
    u = String(u);
    if (u.includes('public.api.bsky.app')) return Response.json({ posts: [{ record: { text: 'When the pit opens during the worship song\nmore text' }, likeCount: 300 }] });
    if (!u.includes('backend.composio.dev')) return realFetch(u, o);
    ok(o.headers?.['x-api-key'] === 'cmp-test', 'Composio is called without the API key header');
    if (u.includes('/connected_accounts')) return Response.json({ items: ['instagram', 'facebook', 'threads', 'twitter', 'youtube', 'notion', 'metricool_mcp'].map((s, i) => ({ id: `ca_${i}`, user_id: 'band', status: 'ACTIVE', toolkit: { slug: s } })) });
    const slug = u.split('/tools/execute/')[1]; const b = JSON.parse(o.body); calls.push({ slug, ...b });
    if (ytFail && slug === 'YOUTUBE_SEARCH_YOU_TUBE') return Response.json({ successful: false, error: 'HTTP request failed: 403 Client Error: Forbidden for url: http' });
    const data = { INSTAGRAM_GET_USER_INFO: { id: 'IG9' }, INSTAGRAM_POST_IG_USER_MEDIA: { id: 'CONT1' }, INSTAGRAM_POST_IG_USER_MEDIA_PUBLISH: { id: 'IGPOST' }, FACEBOOK_LIST_MANAGED_PAGES: { data: [{ id: 'P0', name: 'Other page' }, { id: 'P1', name: 'Bleeding Debts 316' }] }, FACEBOOK_CREATE_PHOTO_POST: { id: 'FBPOST', post_id: 'P1_2' }, INSTAGRAM_CREATE_CAROUSEL_CONTAINER: { id: 'CAR1' }, NOTION_SEARCH_NOTION_PAGE: { results: [{ id: 'aaaa', properties: { title: { type: 'title', title: [{ plain_text: 'Shopping list' }] } } }, { id: '11111111-2222-3333-4444-555555555555', properties: { Name: { type: 'title', title: [{ plain_text: 'Hive Learning' }] } } }] }, NOTION_GET_PAGE_MARKDOWN: { markdown: b.arguments?.page_id === 'abcdefabcdefabcdefabcdefabcdefab' ? 'Sub page notes: carousels with a question on slide 1 got the most saves. Text on screen in big white letters, three words max.' : 'Reel 1: hook said nobody tells you this about recording at home. Loop ending returned to the first frame. <page url="https://app.notion.com/p/abcdefabcdefabcdefabcdefabcdefab">Carousel notes</page>' }, YOUTUBE_SEARCH_YOU_TUBE: { items: [{ id: { videoId: 'v1' }, snippet: { title: 'The hook formula nobody teaches' } }, { id: { videoId: 'v2' }, snippet: { title: 'Why your reels flop' } }] }, YOUTUBE_GET_VIDEO_DETAILS_BATCH: { items: [{ snippet: { title: 'When the drummer misses the breakdown' }, statistics: { viewCount: '900000' } }, { snippet: { title: 'POV: first gig in a basement' }, statistics: { viewCount: '50000' } }] }, INSTAGRAM_GET_IG_MEDIA_INSIGHTS: { data: [{ name: 'reach', values: [{ value: 200 }] }, { name: 'likes', values: [{ value: 20 }] }, { name: 'comments', values: [{ value: 4 }] }, { name: 'saved', values: [{ value: 2 }] }, { name: 'shares', values: [{ value: 1 }] }] }, THREADS_CREATE_POST: { id: 'THPOST' }, METRICOOL_MCP_GET_BRAND_SETTINGS: { data: [{ id: 8106502, label: 'Bleeding debts 316 ', timezone: 'Europe/Bucharest', networksData: { facebookData: '1', instagramData: 'd.i.p', tiktokData: 'princeps_rival', youtubeData: 'UCA4' } }] }, METRICOOL_MCP_CREATE_SCHEDULED_POST: { data: { id: 'MC1' } }, TWITTER_CREATION_OF_A_POST: { data: { id: 'XPOST' } } }[slug];
    return Response.json(data ? { successful: true, data } : { successful: false, error: 'unknown tool' });
  };
  try {
    const { postGuard, PROMO_SLOTS, scorePost, pickComic, pickFormat, pickWhy, weekVolume, daySlots } = await import(path.join(root, 'worker/bots.js'));
    ok(postGuard('Listen to the new song on https://open.spotify.com/track/x now, friends!') === null, 'The post guard lets a Spotify link through');
    ok(postGuard('We just hit 50k followers, thank you all so much for this!') === null, 'The post guard lets an invented follower number through');
    ok(postGuard('Comment below to win an iPhone, giveaway starts right now!!') === null, 'The post guard lets engagement bait through');
    ok(postGuard('We are so excited to announce our new journey of a lifetime, friends!') === null, 'The post guard lets the polished AI-marketing voice through');
    ok(scorePost({ reach: 200, likes: 20, comments: 4, saved: 2, shares: 1 }) === 322, 'The Learner scores posts wrongly');
    ok(scorePost({ reach: 110, likes: 4, saved: 1 }) > scorePost({ reach: 15, likes: 4, saved: 1 }) * 3, 'A post seen by 15 friends beats a reel seen by 110 strangers again (score by reach, not by likes per reach)');
    // the scripted reel series: files there, short, and their own captions pass every gate unchanged
    { const { examAndFix } = await import(path.join(root, 'worker/viral.js'));
      const scripted = JSON.parse(fs.readFileSync(path.join(root, 'src/lib/reels.json'), 'utf8')).filter((r) => r.caption);
      ok(scripted.length >= 11 && new Set(scripted.map((r) => r.series)).size >= 4, `Only ${scripted.length} scripted reels`);
      for (const r of scripted) {
        const it = { text: r.caption, media: { url: `https://x.test${r.url}`, type: 'video' }, scripted: true }, ex = examAndFix(it, 0);
        ok(fs.existsSync(path.join(root, 'public', r.url)) && fs.existsSync(path.join(root, 'public', r.from[0])) && r.seconds >= 7 && r.seconds <= 14, `Reel ${r.id}: file or cover missing, or not 7-14 seconds`);
        ok(postGuard(r.caption) === r.caption && ex.passed && it.text === r.caption, `Reel ${r.id}: its caption does not pass as written (${ex.issues.join('; ')})`);
      } }
    { const { freeSlots, DAY_CAP, oneAsk } = await import(path.join(root, 'worker/bots.js'));
      const at = (h) => ({ when: `2026-12-24T${h}:30:00.000Z` });
      ok(!freeSlots(daySlots(), ['11', '16', '20'].map(at)).length && freeSlots(daySlots(), [at('08')]).length === DAY_CAP - 1 && freeSlots(daySlots(), [at('11')]).every((x) => x.hour !== 11), 'The Promoter adds posts on top of a day that others already filled (max 3 a day, 3 hours apart)');
      ok(oneAsk('a\nWhat would you add?\n#x') === 'a\nWhat would you add?\n#x' && /send|share|tag/i.test(oneAsk('a\nb\n#x')), 'Captions do not get exactly one ask');
      const six = postGuard('Heavy music, honest faith, hear it on our site.\n#a #b #c #d #e'); ok((six.match(/#\w+/g) || []).length === 5 && /#bleedingdebts316/.test(six), 'A caption leaves with more than 5 hashtags (the Instagram limit)');
      ok(pickFormat({ reels: [{ id: 'old', theme: 'band' }, { id: 'news-1', theme: 'x', caption: 'c' }] }, new Date(Date.UTC(2026, 11, 28)), 4, 'reel', 'band')?.item.id === 'news-1' && pickFormat({ reels: [{ id: 'old', theme: 'band' }, { id: 'news-1', theme: 'x', caption: 'c' }] }, new Date(Date.UTC(2026, 11, 28)), 1, 'reel', 'band')?.item.id === 'old', 'The evening is not led by a scripted reel, or midday burns one'); }
    const eps = [1, 2, 3].map((k) => ({ n: k, title: `T${k}`, logline: 'x', peek: [`/comics/ep${k}-0.jpg`] }));
    ok(pickComic(eps, new Date(Date.UTC(2026, 10, 20)), 2, 'carousel')?.n === 1 && pickComic(eps, new Date(Date.UTC(2026, 10, 27)), 2, 'carousel')?.n === 2 && pickComic(eps, new Date(Date.UTC(2026, 10, 21)), 2, 'carousel') === null && pickComic(eps, new Date(Date.UTC(2026, 10, 20)), 3, 'carousel') === null, 'The comic sneak peek is not on Friday 18:30 or does not advance one episode a week');
    const hf = { reels: [{ id: 'band-1', theme: 'band', url: '/reels/band-1.mp4', from: ['/slides/band-1-1.jpg'] }, { id: 'comic-1', theme: 'comic', url: '/reels/comic-1.mp4', from: ['/comics/ep1-0.jpg'] }], textPosts: [{ id: 'band-2', theme: 'band', url: '/posts/band-2.jpg', says: 'x' }, { id: 'faith-1', theme: 'faith', url: '/posts/faith-1.jpg', says: 'y' }] };
    const tue = new Date(Date.UTC(2026, 10, 24)), wed = new Date(Date.UTC(2026, 10, 25));
    ok(pickFormat(hf, tue, 4, 'carousel', 'band')?.item.id === 'band-1' && pickFormat(hf, wed, 4, 'carousel', 'band')?.format === 'reel' && pickFormat(hf, tue, 3, 'carousel', 'band') === null, 'Reels are not posted every evening (22:30 slot), or not by theme');
    const { withShareAsk, HOOK_FORMULAS: HF } = await import(path.join(root, 'worker/bots.js'));
    const shared = withShareAsk('we got 0 streams on spotify.\nthe real reason: we are not there.\nlink in bio\n\n#metal #bleedingdebts316', 1);
    ok(/send this|share this|tag the/i.test(shared) && shared.indexOf('#metal') > shared.search(/send this|share this|tag the/i) && withShareAsk('Send this to a friend\n#x', 0) === 'Send this to a friend\n#x', 'Posts do not get one share ask before the hashtags (or get two)');
    ok(HF.slice(0, 6).some((f) => f.name === 'Why Not Because') && HF.length >= 22, 'The educational / triggering hook formulas are missing');
    ok(pickFormat(hf, wed, 1, 'single', 'faith')?.item.id === 'faith-1' && pickFormat(hf, wed, 0, 'single', 'faith') === null && pickFormat({}, wed, 1, 'single', 'faith') === null, 'The 13:30 text post is not picked by theme');
    ok(pickFormat(hf, tue, 4, 'carousel', 'band', new Set(['band-1']))?.item.id === 'comic-1' && pickFormat(hf, tue, 4, 'carousel', 'band', new Set(['band-1', 'comic-1'])) === null, 'A reel is reposted within a month');
    const whys = ['whyjob', 'whyfree', 'whylabel'].map((theme) => ({ theme, says: 'q / a / b / c', variants: [[`/slides/${theme}-1-1.jpg`]] })).concat([{ theme: 'faith', says: 'x', variants: [[]] }]);
    const mon = new Date(Date.UTC(2026, 10, 23)), wed2 = new Date(Date.UTC(2026, 10, 25)), mon2 = new Date(Date.UTC(2026, 10, 30));
    ok(pickWhy(whys, mon, 2, 'carousel')?.theme === 'whyjob' && pickWhy(whys, wed2, 2, 'carousel')?.theme === 'whyfree' && pickWhy(whys, mon2, 2, 'carousel')?.theme === 'whylabel' && pickWhy(whys, mon, 3, 'carousel') === null && pickWhy(whys, new Date(Date.UTC(2026, 10, 24)), 2, 'carousel') === null, 'THE WHYS do not post Monday/Wednesday 18:30 in order');
    // 𝕏 direct X posting: OAuth 1.0a signature matches X's documented example; post text fits 280 with the site link
    {
      const X = await import(path.join(root, 'worker/x.js'));
      const xe = { X_API_KEY: 'xvz1evFS4wEEPTGEFPHBog', X_API_SECRET: 'kAcSOqF21Fu85e7zjz7ZN2U4ZRhfV3WpwPAoE3Z7kBw', X_ACCESS_TOKEN: '370773112-GmHxMAgYyLbNEtIKZeRNFsMKPR9EyMZeS9weJAEb', X_ACCESS_SECRET: 'LswwdoUaIvS8ltyTt5jkRh4J50vUPVVHtR2YPi5kE' };
      const hdr = await X.oauthHeader(xe, 'POST', 'https://api.twitter.com/1.1/statuses/update.json?include_entities=true', { nonce: 'kYjzVBB8Y0ZFabxSWbWovY3uYSQ2pTgmZeNu2VS4cg', timestamp: 1318622958, form: { status: 'Hello Ladies + Gentlemen, a signed OAuth request!' } });
      ok(decodeURIComponent(hdr.match(/oauth_signature="([^"]+)"/)[1]) === 'hCtSmYh+iHYCEqBWrE7C7hYmtUk=', 'The X request signature does not match X\'s documented example');
      const xt = X.xText({ text: `${'Long line about the band. '.repeat(20)}link in bio` });
      ok(xt.length <= 280 && xt.endsWith('bleedingdebts316.com') && !/link in bio/i.test(xt) && X.xConnected(xe) && !X.xConnected({ X_API_KEY: 'a' }), 'The X post text or the X connection check is wrong');
      const { saveKey } = await import(path.join(root, 'worker/keys.js'));
      let msg = ''; try { await saveKey(env(), 'x', 'one two three'); } catch (er) { msg = er.message; }
      ok(/all 4 X keys/.test(msg), 'The Keys box accepts an incomplete set of X keys');
    }
    // ✅ post check: what went live is compared with what was sent
    {
      const { verifyLive } = await import(path.join(root, 'worker/meta.js'));
      const sent = { text: 'why do we keep our day jobs?\n\n#bleedingdebts316 #metal', media: { type: 'video' } };
      ok(verifyLive(sent, { caption: 'why do we keep our day jobs?\n\n%23bleedingdebts316 %23metal', type: 'VIDEO' }).some((x) => /%23/.test(x)) && !verifyLive(sent, { caption: sent.text, type: 'VIDEO' }).length
        && verifyLive(sent, { caption: sent.text, type: 'IMAGE' }).length, 'The post check misses "%23" hashtags or a video posted as a photo');
    }
    // 🚧 Barrier: encoding junk is held before posting; a failed live check closes the platform
    {
      const { editorCheck, courier: courier7 } = await import(path.join(root, 'worker/meta.js'));
      ok(editorCheck({ text: 'new reel %23bleedingdebts316', media: { type: 'video' } }).some((x) => /encoding/.test(x)), 'The Barrier lets an encoded caption (%23) through');
      const e7 = env(); e7.BSKY_HANDLE = 'bleedingdebts316.bsky.social'; e7.BSKY_APP_PASSWORD = 'app-pass';
      await e7.WALL.put('barrier', JSON.stringify({ bluesky: { reason: 'test', at: new Date().toISOString(), release: '' } }));
      await e7.WALL.put('studio', JSON.stringify([{ id: 'b1', by: 'studio', text: 'A post that must wait behind the barrier', platforms: ['bluesky'], when: new Date(Date.now() - 6e4).toISOString(), status: 'queued', results: {} }]));
      await courier7(e7);
      const b1 = (await e7.WALL.get('studio', 'json'))[0];
      ok(!b1.results.bluesky?.ok && /Barrier/.test(b1.results.bluesky?.error || ''), `A closed platform still gets posts (${JSON.stringify(b1.results)})`);
    }
    // 🩺 Healer: diagnosis and treatment
    {
      const { diagnose } = await import(path.join(root, 'worker/bots.js'));
      ok(diagnose({ summary: 'Error: Composio Connect: quota exceeded' }) === 'temporary' && diagnose({ summary: 'Facebook key expired or invalid' }) === 'connection'
        && diagnose({ summary: "Error: Cannot read properties of undefined (reading 'x')", crashes: 1 }) === 'code' && diagnose({ summary: 'Mr. D.O.M. quality 50% today' }) === 'quality', 'The Healer misdiagnoses bot problems');
    }
    // 🩹 retest fixes: a skipped page-change animation is not reported as a crash; Mr. D.O.M.'s FAQ answers guide too
    {
      const healJs = fs.readFileSync(path.join(root, 'public/heal.js'), 'utf8');
      ok(/pagereveal/.test(healJs) && /transition was skipped/i.test(healJs), 'heal.js reports skipped page animations as crashes');
      const { domChat } = await import(path.join(root, 'worker/index.js'));
      const de = await (await domChat(new Request('https://claude-coding.bleedingdebts316.workers.dev/api/dom', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ lang: 'de', messages: [{ role: 'user', content: 'Wo kann ich euch hören?' }] }) }), { ...env(), AI: undefined })).json();
      ok(/\/[a-z]{2}\//.test(de.reply || '') || /ko-fi|soundcloud|youtube/i.test(de.reply || ''), `Mr. D.O.M.'s answer without AI does not guide anywhere (${String(de.reply).slice(0, 80)})`); // the D.O.M. Lab's own rule
      const { withGuide } = await import(path.join(root, 'worker/index.js'));
      ok(/\/de\/musik\//.test(withGuide('Hier ist unsere Musik.', 'Wo kann ich euch hören?', 'de')), 'Mr. D.O.M. does not add the music page to a German "where can I listen" answer');
    }
    // 📈 4-6 posts a day from real results
    const kinds = (o) => ({ posts: 20, scoreV: 2, kinds: Object.fromEntries(Object.entries(o).map(([k, avg]) => [k, { n: 5, avg }])) });
    ok(weekVolume({ posts: 3, kinds: {} }).lead === 'reel' && weekVolume(kinds({ reel: 110, carousel: 26 })).lead === 'reel' && weekVolume(kinds({ reel: 20, carousel: 40 })).lead === 'carousel' && weekVolume({}).posts === 3 && weekVolume({ ...kinds({ reel: 12, carousel: 34 }), scoreV: undefined }).lead === 'reel', 'The plan does not follow the results (three posts a day, reels lead unless another format clearly wins)');
    ok(daySlots({ lead: 'reel' }).map((x) => `${x.hour}${x.kind}`).join() === '11reel,16carousel,20reel', 'The three daily slots are wrong');
    ok(/#bleedingdebts316$/.test(postGuard('Heavy music, honest faith. Hear the new song on our site today.') || ''), 'The post guard does not add the band hashtag');
    // the Promoter writes tomorrow's 5 posts, one per peak slot, rotating themes, on every connected platform
    const health = { studioPhotos: [{ url: '/_astro/a.jpg', alt: 'The band on stage' }, { url: '/_astro/b.jpg', alt: 'RUSH in the studio' }, { url: '/_astro/c.jpg', alt: 'Mr. D.I.P. live' }, { url: '/_astro/d.jpg', alt: 'The crowd' }], songs: [{ title: 'Killer Maze', url: '/en/music/killer-maze/', cover: '/_astro/km.jpg' }], carousels: ['faith', 'song', 'feature', 'band', 'community'].map((theme) => ({ theme, says: 'one / two / three / four', variants: [1, 2].map((v) => [1, 2, 3, 4].map((k) => `/slides/${theme}-${v}-${k}.jpg`)) })) };
    const fresh = Object.fromEntries(TEAM.filter(([n]) => n !== 'promoter').map(([n]) => [n, { date: new Date().toISOString(), ok: true, summary: 'x' }]));
    await e.WALL.put('bots', JSON.stringify({ results: fresh }));
    let out = await runBots(e, 'https://claude-coding.bleedingdebts316.workers.dev', { health });
    let list = (await e.WALL.get('studio', 'json')) ?? [];
    const promo = list.filter((x) => x.by === 'promoter');
    ok(promo.length === 3, `The Promoter queued ${promo.length} posts instead of 3 (${out.results.promoter?.summary})`);
    ok(promo.every((x) => x.status === 'queued' && x.platforms.join() === (x.kind === 'reel' ? 'instagram,facebook,threads,x,tiktok,youtube' : 'instagram,facebook,threads,x') && /^https:\/\//.test(x.media.url) && /#bleedingdebts316/.test(x.text)), 'Promoter posts are not complete (platforms, public photo, band hashtag)');
    ok(new Set(promo.map((x) => x.theme)).size === 3 && promo.map((x) => new Date(x.when).getUTCHours()).join() === '11,16,20', 'The Promoter does not rotate themes or spread posts over the 3 slots');
    ok(promo.every((x) => Date.parse(x.when) > Date.now()), 'The Promoter queued posts in the past');
    ok(promo.every((x) => new Date(x.when).getUTCHours() >= 8), 'The Promoter schedules posts before 10:00 Romania time');
    const cars = promo.filter((x) => x.kind === 'carousel');
    ok(cars.length >= 3 && cars.every((x) => x.media.type === 'carousel' && x.media.urls.length >= 2) && !promo.some((x) => x.kind === 'single' || x.kind === 'text'), `The Promoter still makes single photos/text cards (they cannot pass the viral exam) or too few carousels (${cars.length})`);
    ok(cars.every((x) => ['facebook', 'threads', 'x', 'bluesky'].every((p) => x.captions[p] && !/swipe/i.test(x.captions[p]))), 'Single-image platforms get a carousel caption that says swipe');
    ok(cars.every((x) => x.media.urls.length === 4 && x.media.urls.every((u) => new RegExp(`/slides/${x.theme}-[12]-[1-4]\\.jpg$`).test(u))), 'Carousels do not use the designed slides for their theme');
    ok(out.results.courier && out.results.courier.summary !== 'x', 'The Courier did not run at a wake-up (it must publish at every posting slot)');
    await e.WALL.put('bots', JSON.stringify({ results: { ...fresh, promoter: { date: new Date(Date.now() - 25 * 36e5).toISOString(), ok: true } } }));
    await runBots(e, 'https://claude-coding.bleedingdebts316.workers.dev', { health });
    ok(((await e.WALL.get('studio', 'json')) ?? []).filter((x) => x.by === 'promoter').length === 3, 'The Promoter queues the same day twice');
    // one scripted reel each evening with its own caption on all networks; the day's first reel also goes to the Instagram story
    { const es = env(); es.COMPOSIO_API_KEY = 'cmp-test'; const reels = JSON.parse(fs.readFileSync(path.join(root, 'src/lib/reels.json'), 'utf8'));
      await es.WALL.put('bots', JSON.stringify({ results: fresh })); const o = await runBots(es, 'https://claude-coding.bleedingdebts316.workers.dev', { health: { ...health, reels } });
      const q = ((await es.WALL.get('studio', 'json')) ?? []).filter((x) => x.by === 'promoter'), rs = q.filter((x) => x.scripted);
      ok(rs.length === 1 && new Date(rs[0].when).getUTCHours() === 20 && rs.every((x) => x.kind === 'reel' && x.status === 'queued' && reels.some((r) => r.caption === x.text) && x.platforms.includes('tiktok')) && q.filter((x) => x.ig?.story).length === 1 && q.length === 3, `The evening does not get one scripted reel, or the day not one story (${o.results.promoter?.summary}; ${JSON.stringify(q.map((x) => [x.kind, x.reel, x.status, x.ig?.story]))})`); }
    // the Showrunner steps aside while the Promoter runs the feed
    const { showrunnerYields } = { showrunnerYields: /The Promoter runs the daily posts/.test(fs.readFileSync(path.join(root, 'worker/bots.js'), 'utf8')) };
    ok(showrunnerYields, 'The Showrunner does not step aside for the Promoter');
    // the Courier publishes through Composio: Instagram in 2 steps, the band's Facebook Page, Threads, X with the site link
    list = (await e.WALL.get('studio', 'json')); list[0].when = new Date(Date.now() - 6e4).toISOString(); list[0].text = `${'Long line about the band. '.repeat(14)}link in bio\n\n#bleedingdebts316 #metal`; list[0].platforms = ['instagram']; list[0].media = { url: list[0].media.url, type: 'image' }; delete list[0].slot; // not tied to a slot: the Courier re-times slot posts to their slot hour of the same day, which made this test fail before 08:30 UTC (Cloudflare build at 01:39, 26 Nov 2026); // a single photo (the Promoter now makes carousels; a band post can still be one) // written before the other accounts were connected: the Courier must add them
    const moved = list.find((x) => x.by === 'promoter' && x.status === 'queued' && x !== list[0]); const oldWhen = moved.when; moved.when = new Date(Date.parse(moved.when) - 2 * 36e5).toISOString(); // written under an older, earlier schedule
    await e.WALL.put('studio', JSON.stringify(list));
    const { courier } = await import(path.join(root, 'worker/meta.js'));
    const c = await courier(e);
    const it = (await e.WALL.get('studio', 'json')).find((x) => x.id === list[0].id);
    ok((await e.WALL.get('studio', 'json')).find((x) => x.id === moved.id).when === oldWhen, 'Queued autopilot posts do not follow a schedule change');
    ok(it.status === 'published' && ['instagram', 'facebook', 'threads', 'x'].every((p) => it.results[p]?.ok), `The Courier did not publish through Composio (${c.summary}: ${JSON.stringify(it.results)})`);
    const pub = calls.find((x) => x.slug === 'INSTAGRAM_POST_IG_USER_MEDIA_PUBLISH'), box = calls.find((x) => x.slug === 'INSTAGRAM_POST_IG_USER_MEDIA');
    ok(box?.arguments.ig_user_id === 'IG9' && box.arguments.image_url === it.media.url && pub?.arguments.creation_id === 'CONT1', 'Instagram is not published as container + publish');
    ok(!/%23/.test(box?.arguments.caption || '') && /#bleedingdebts316/.test(box?.arguments.caption || ''), `Instagram captions lose their hashtags (sent as "${String(box?.arguments.caption).slice(-60)}")`);
    ok(calls.find((x) => x.slug === 'FACEBOOK_CREATE_PHOTO_POST')?.arguments.page_id === 'P1', 'Facebook posts to the wrong Page');
    const xt = calls.find((x) => x.slug === 'TWITTER_CREATION_OF_A_POST')?.arguments.text || '';
    ok(xt.length <= 280 && xt.endsWith('bleedingdebts316.com') && !/link in bio/i.test(xt), `The X post is too long or has no site link (${xt.length})`);
    ok(calls.every((x) => x.connected_account_id?.startsWith('ca_')), 'Composio calls do not name the connected account');
    // 🔁 cross-posting: TikTok (and YouTube for videos) go through the band's Metricool brand; Instagram/Facebook never twice
    const mc = calls.filter((x) => x.slug === 'METRICOOL_MCP_CREATE_SCHEDULED_POST').map((x) => JSON.parse(x.arguments.info));
    // GROW-12: Metricool's ~20 posts a month are kept for reels, so a photo post skips TikTok with the reason and sends nothing
    ok(it.results.tiktok?.skipped && /kept for reels/.test(it.results.tiktok.error) && !mc.length, `A photo post used a Metricool hand-off, or TikTok was not skipped with the reason (${JSON.stringify(it.results.tiktok)}; ${mc.length} hand-offs)`);
    ok(!calls.some((x) => x.slug === 'THREADS_CREATE_AND_SHARE_POST') && calls.some((x) => x.slug === 'THREADS_CREATE_POST'), 'Threads still goes through the tool that re-shares every post as an Instagram story');
    ok(it.results.youtube?.skipped, 'YouTube should skip a photo post (it takes videos only)');
    // a carousel goes out as ONE Instagram carousel container with every slide, then publish
    list = (await e.WALL.get('studio', 'json')); const car = list.find((x) => x.kind === 'carousel' && x.status === 'queued'); car.when = new Date(Date.now() - 6e4).toISOString(); delete car.slot; // due now at any hour (the Courier re-snaps slotted posts to their evening slot)
    await e.WALL.put('studio', JSON.stringify(list)); calls.length = 0;
    await courier(e);
    const cc = calls.find((x) => x.slug === 'INSTAGRAM_CREATE_CAROUSEL_CONTAINER');
    ok(cc && cc.arguments.child_image_urls.length === car.media.urls.length && calls.find((x) => x.slug === 'INSTAGRAM_POST_IG_USER_MEDIA_PUBLISH')?.arguments.creation_id === 'CAR1', 'A carousel is not published as one Instagram carousel');
    ok(!calls.some((x) => x.slug === 'INSTAGRAM_POST_IG_USER_MEDIA'), 'A carousel was also posted as a single photo');
    // the Learner scores published posts from real Instagram results and the Promoter can use them
    list = (await e.WALL.get('studio', 'json')); for (const x of list.filter((y) => y.results?.instagram?.ok)) x.results.instagram.at = new Date(Date.now() - 2 * 864e5).toISOString();
    await e.WALL.put('studio', JSON.stringify(list));
    await e.WALL.put('bots', JSON.stringify({ results: { ...fresh, learner: { date: new Date(Date.now() - 25 * 36e5).toISOString(), ok: true } } }));
    const lo = await runBots(e, 'https://claude-coding.bleedingdebts316.workers.dev', { health });
    const learned = await e.WALL.get('promo-learn', 'json');
    ok(/Scored 2 post/.test(lo.results.learner?.summary || '') && learned?.posts === 2 && learned.bestHooks.length === 2, `The Learner did not score the published posts (${lo.results.learner?.summary})`);
    // the Trend Scout studies the week's top Shorts and keeps hook patterns; the Promoter hands them to the writer
    await e.WALL.put('bots', JSON.stringify({ results: { ...fresh, trendScout: { date: new Date(Date.now() - 25 * 36e5).toISOString(), ok: true } } }));
    const realAI = e.AI; e.AI = { run: async () => ({ response: 'nobody: / me: [doing X at 2am]\n- POV: [first time Y]\nwhen the [band member] [fails at Z]' }) };
    const so = await runBots(e, 'https://claude-coding.bleedingdebts316.workers.dev', { health });
    const tn = await e.WALL.get('trend-notes', 'json');
    ok(/Studied the top 2 Shorts \+ 1 Bluesky posts/.test(so.results.trendScout?.summary || '') && tn?.length === 3 && /^POV: \[first time Y\]$/.test(tn[1].p), `The Trend Scout did not keep hook patterns (${so.results.trendScout?.summary})`);
    ok(calls.some((x) => x.slug === 'YOUTUBE_SEARCH_YOU_TUBE' && x.arguments.order === 'viewCount' && x.arguments.videoDuration === 'short'), 'The Trend Scout does not search the most-viewed Shorts');
    // regression (9-16 Dec): a YouTube refusal must not crash the scout into a 7-day pause; Bluesky still counts
    ytFail = true;
    await e.WALL.put('bots', JSON.stringify({ results: { ...fresh, trendScout: { date: new Date(Date.now() - 25 * 36e5).toISOString(), ok: true } } }));
    const sf = await runBots(e, 'https://claude-coding.bleedingdebts316.workers.dev', { health });
    ok(sf.results.trendScout?.ok === true && /1 Bluesky posts/.test(sf.results.trendScout.summary) && /YouTube skipped \(.*403/.test(sf.results.trendScout.summary), `The Trend Scout crashes when YouTube refuses (${sf.results.trendScout?.summary})`);
    ytFail = false;
    // 🧾 by default no AI writes a caption (24 Dec 2026: it invented a verse on our living-room wall)
    { const ed = env(); ed.COMPOSIO_API_KEY = 'cmp-test'; let wrote = 0; ed.AI = { run: async (_m, o) => { if (/caption for Bleeding Debts|Rewrite this Instagram caption/.test(JSON.stringify(o?.messages ?? ''))) wrote++; return { response: 'POV: us in our living room, looking at the verse on our wall. Christian metal from Romania. What do you believe in?' }; } };
      await ed.WALL.put('bots', JSON.stringify({ results: { ...fresh, promoter: { date: new Date(Date.now() - 25 * 36e5).toISOString(), ok: true } } })); await runBots(ed, 'https://claude-coding.bleedingdebts316.workers.dev', { health });
      const q = ((await ed.WALL.get('studio', 'json')) ?? []).filter((x) => x.by === 'promoter'); ok(wrote === 0 && q.length > 0 && !q.some((x) => /living room/.test(x.text)), `The free AI writes captions again (${wrote} calls, ${q.length} posts)`); }
    await e.WALL.put('promo', JSON.stringify({ ...((await e.WALL.get('promo', 'json')) ?? {}), aiCaptions: true })); // the AI writer itself is still tested, switched on
    let seen = ''; e.AI = { run: async (_m, o) => { seen += JSON.stringify(o?.messages ?? ''); return { response: 'x' }; } };
    await e.WALL.put('studio', JSON.stringify(((await e.WALL.get('studio', 'json')) ?? []).filter((x) => x.by !== 'promoter')));
    await e.WALL.put('bots', JSON.stringify({ results: { ...fresh, promoter: { date: new Date(Date.now() - 25 * 36e5).toISOString(), ok: true } } }));
    await runBots(e, 'https://claude-coding.bleedingdebts316.workers.dev', { health });
    ok(seen.includes('trending this week') && seen.includes('POV: [first time Y]'), 'The Promoter does not use the trend patterns');
    e.AI = realAI;
    // the Notion Reader learns from the band's "Hive Learning" page tree once, and only again when it changes
    await e.WALL.put('bots', JSON.stringify({ results: { ...fresh, notionReader: { date: new Date(Date.now() - 25 * 36e5).toISOString(), ok: true } } }));
    const realAI2 = e.AI; e.AI = { run: async () => ({ response: 'Here are five rules for hooks, captions and reels:\n1. Put a question on the first carousel slide\n2. Keep on-screen text to three words in big letters\n3. End the reel on the first frame so it loops\nI\'m unable to watch the reels themselves, so these come from the captions.' }) };
    let nr = await runBots(e, 'https://claude-coding.bleedingdebts316.workers.dev', { health });
    const kbx = (await e.WALL.get('kb', 'json')) ?? [];
    ok(/Learned from 2 changed Notion page/.test(nr.results.notionReader?.summary || '') && kbx.filter((x) => x.source === 'notion').length === 2 && ((await e.WALL.get('kb-insights', 'json')) ?? [])[0] === 'Put a question on the first carousel slide', `The Notion Reader did not learn from the Hive Learning pages (${nr.results.notionReader?.summary})`);
    { const kbi = (await e.WALL.get('kb-insights', 'json')) ?? []; ok(kbi.length === 3 && !kbi.some((l) => /^(Here are|I'm unable)/.test(l)), `Model filler reached the writers' insights (${JSON.stringify(kbi)})`); }
    { const { isInsight } = await import('../../worker/insights.js'); ok(['Sure, here is what I found in the notes:', 'Based on the notes, the band should post more', 'I cannot see the videos, only the text', 'Rules:'].every((l) => !isInsight(l)) && isInsight('Open on a face before any text appears'), 'isInsight lets model filler through or drops a real rule'); }
    ok(calls.filter((x) => x.slug === 'NOTION_GET_PAGE_MARKDOWN').every((x) => ['11111111222233334444555555555555', 'abcdefabcdefabcdefabcdefabcdefab'].includes(x.arguments.page_id)), 'The Notion Reader read pages outside the Hive Learning tree');
    await e.WALL.put('bots', JSON.stringify({ results: { ...fresh, notionReader: { date: new Date(Date.now() - 25 * 36e5).toISOString(), ok: true } } }));
    nr = await runBots(e, 'https://claude-coding.bleedingdebts316.workers.dev', { health });
    ok(/nothing new/.test(nr.results.notionReader?.summary || ''), `The Notion Reader re-learns unchanged pages (${nr.results.notionReader?.summary})`);
    e.AI = realAI2;
    // the Season Planner plans 26 weeks, learns new formulas from the web, and the Promoter follows its week
    await e.WALL.put('bots', JSON.stringify({ results: { ...fresh, seasonPlanner: { date: new Date(Date.now() - 8 * 864e5).toISOString(), ok: true } } }));
    const realAI3 = e.AI; e.AI = { run: async () => ({ response: 'Riff Reveal: the [part] nobody hears on the first listen\nMoney Hook: make $[amount] fast with [x]' }) };
    const sp = await runBots(e, 'https://claude-coding.bleedingdebts316.workers.dev', { health });
    const plan = await e.WALL.get('season-plan', 'json'); const lf = await e.WALL.get('hook-formulas-learned', 'json');
    // the key dates of the next 26 weeks (this looked for Christmas all year round and failed from 28 December on)
    const due = [['2027-01-01', 'New Year'], ['2027-05-02', 'Easter (Orthodox, Romania)'], ['2027-12-25', 'Christmas']].filter(([d]) => Date.parse(d) > Date.now() && Date.parse(d) < Date.now() + 25 * 6048e5).map((x) => x[1]);
    ok(plan?.weeks?.length === 26 && plan.weeks.every((x) => x.focus && x.formulas.length === 2) && due.every((w) => plan.weeks.some((x) => x.keyDate?.what === w)), `The Season Planner did not plan 26 weeks with key dates (${sp.results.seasonPlanner?.summary})`);
    ok(lf?.length === 1 && lf[0].name === 'Riff Reveal', `The Season Planner did not learn (only) clean formulas from the web (${JSON.stringify(lf)})`);
    let seen2 = ''; e.AI = { run: async (_m, o) => { seen2 += JSON.stringify(o?.messages ?? ''); return { response: 'x' }; } };
    await e.WALL.put('studio', JSON.stringify(((await e.WALL.get('studio', 'json')) ?? []).filter((x) => x.by !== 'promoter')));
    await e.WALL.put('bots', JSON.stringify({ results: { ...fresh, promoter: { date: new Date(Date.now() - 25 * 36e5).toISOString(), ok: true } } }));
    await runBots(e, 'https://claude-coding.bleedingdebts316.workers.dev', { health });
    ok(seen2.includes("THIS WEEK'S PLAN") && seen2.includes('HOOK FORMULA for line 1'), 'The Promoter does not follow the Season Planner');
    ok(((await e.WALL.get('studio', 'json')) ?? []).filter((x) => x.by === 'promoter').every((x) => x.formula && x.method), 'Promoter posts do not record their hook formula and method (the Learner cannot score them)');
    ok(((await e.WALL.get('studio', 'json')) ?? []).filter((x) => x.by === 'promoter').every((x) => x.ig?.alt?.length && !x.ig.firstComment && !x.ig.trial && !x.ig.collaborators), 'Promoter posts do not carry alt text, or carry a first comment without the comments permission, a trial reel without the band\'s switch, or collaborators the band did not set');
    ok(seen2.includes('METHOD UNDER TEST'), 'The Promoter does not tell the writer which content method is being tested');
    ok(learned.methods && Object.keys(learned.methods).length >= 1, 'The Learner does not score content methods');
    e.AI = realAI3;
    // a day already covered by others (reels queued from another session) is not a Promoter failure when its own slots stay empty
    const tmr = new Date(Date.now() + 864e5).toISOString().slice(0, 10);
    const prev = (await e.WALL.get('studio', 'json')) ?? [];
    const dup = prev.filter((x) => x.by === 'promoter').map((x) => ({ ...x, id: 'old-' + x.id, when: new Date(Date.now() - 3 * 864e5).toISOString(), status: 'done' }));
    await e.WALL.put('studio', JSON.stringify([...prev.filter((x) => x.by !== 'promoter'), ...dup, { id: 'reel-x', by: 'admin', text: 'a reel', platforms: ['instagram'], when: `${tmr}T11:30:00Z`, status: 'queued', results: {} }]));
    e.AI = { run: async () => ({ response: dup[0]?.text || 'x' }) };
    await e.WALL.put('bots', JSON.stringify({ results: { ...fresh, promoter: { date: new Date(Date.now() - 25 * 36e5).toISOString(), ok: true } } }));
    const pc = await runBots(e, 'https://claude-coding.bleedingdebts316.workers.dev', { health });
    ok(/^0 post/.test(pc.results.promoter?.summary || '') && pc.results.promoter.ok === true && /\+1 already queued by others/.test(pc.results.promoter.summary), `The Promoter reports a failure on a day other posts already cover (${pc.results.promoter?.summary})`);
    await e.WALL.put('studio', JSON.stringify(prev)); // later tests use the Promoter's queued posts
    e.AI = realAI3;
    // the Connection doctor checks Composio and does not raise false alarms from the old Meta key
    e.META_PAGE_TOKEN = 'expired-old-key';
    await e.WALL.put('bots', JSON.stringify({ results: { ...fresh, connector: { date: new Date(Date.now() - 25 * 36e5).toISOString(), ok: true } } }));
    let cd = await runBots(e, 'https://claude-coding.bleedingdebts316.workers.dev', { health });
    ok(cd.results.connector?.ok === true && cd.results.connector.report?.instagram?.who === 'via Composio' && !cd.results.connector.report?.facebook?.error, `The Connection doctor raises a false alarm when Composio covers Facebook/Instagram (${cd.results.connector?.summary})`);
    delete e.META_PAGE_TOKEN;
    // admin panel: status, switch off, remove one post
    let res = await F(e, '/api/fans/admin/promo', 'POST', '{}', admin); let d = await res.json();
    ok(d.on === true && d.composio.key && d.composio.platforms.every((p) => p.connected) && d.next.length >= 3 && d.learn?.posts === 2, `The autopilot panel does not show the connections and the schedule (${JSON.stringify(d).slice(0, 200)})`);
    const n0 = d.next.length; res = await F(e, '/api/fans/admin/promo', 'POST', JSON.stringify({ on: false, remove: d.next[0].id }), admin); d = await res.json();
    ok(d.on === false && d.next.length === n0 - 1, 'The autopilot switch or remove button does not work');
    ok((await F(e, '/api/fans/admin/promo', 'POST', '{}', { Authorization: 'Bearer wrong' })).status === 401, 'The autopilot panel is open without the admin key');
    await e.WALL.put('bots', JSON.stringify({ results: { ...fresh, promoter: { date: new Date(Date.now() - 25 * 36e5).toISOString(), ok: true } } }));
    out = await runBots(e, 'https://claude-coding.bleedingdebts316.workers.dev', { health });
    ok(/switched off/.test(out.results.promoter?.summary || ''), 'The Promoter still writes posts when switched off');
    // no Composio key and no accounts: nothing is queued, nothing crashes
    const e2 = env(); await e2.WALL.put('bots', JSON.stringify({ results: fresh }));
    out = await runBots(e2, 'https://claude-coding.bleedingdebts316.workers.dev', { health });
    ok(/No account connected/.test(out.results.promoter?.summary || '') && !(await e2.WALL.get('studio', 'json'))?.length, 'The Promoter queues posts with no account connected');
  } finally { globalThis.fetch = realFetch; }
});

// ---------- 🎓 D1: the Promoter runs the viral exam + score bar BEFORE queuing (2 Dec 2026) ----------
// A failing AI draft gets ONE regeneration (with the exam's issues as instructions), then the safe template; nothing that
// fails examAndFix is ever queued, and a slot that cannot pass stays empty with the reason in the Promoter summary.
await t('promoter exam before queuing', async () => {
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (u, o = {}) => {
    if (!String(u).includes('backend.composio.dev')) return realFetch(u, o);
    return Response.json({ items: ['instagram', 'facebook', 'threads', 'twitter', 'youtube'].map((s, i) => ({ id: `ca_${i}`, user_id: 'band', status: 'ACTIVE', toolkit: { slug: s } })) });
  };
  try {
    const { examAndFix } = await import(path.join(root, 'worker/viral.js'));
    const health = { studioPhotos: [{ url: '/_astro/a.jpg', alt: 'The band on stage' }], songs: [{ title: 'Killer Maze', url: '/en/music/killer-maze/', cover: '/_astro/km.jpg' }], carousels: ['faith', 'song', 'feature', 'band', 'community'].map((theme) => ({ theme, says: 'one / two / three / four', variants: [1, 2].map((v) => [1, 2, 3, 4].map((k) => `/slides/${theme}-${v}-${k}.jpg`)) })) };
    const quiet = async (e) => { await e.WALL.put('promo', JSON.stringify({ aiCaptions: true })); return e.WALL.put('bots', JSON.stringify({ results: Object.fromEntries(TEAM.filter(([n]) => n !== 'promoter').map(([n]) => [n, { date: new Date().toISOString(), ok: true, summary: 'x' }])) })); };
    const queued = async (e) => ((await e.WALL.get('studio', 'json')) ?? []).filter((x) => x.by === 'promoter');
    // a) the AI always writes a failing draft: one regeneration per slot (2 draft calls), then the template; every queued post passes the exam
    let drafts = 0, lastPrompt = '';
    let e = env(); e.COMPOSIO_API_KEY = 'cmp-test'; delete e.VIRAL_EXAM;
    e.AI = { run: async (model, a) => { if (model.includes('guard')) return { response: 'safe' }; drafts++; lastPrompt = a.messages.at(-1).content; return { response: 'Bleeding Debts 316 is a christian metal band from romania making heavy music after work. Check out our website today.' }; } };
    await quiet(e);
    let out = await runBots(e, 'https://claude-coding.bleedingdebts316.workers.dev', { health });
    let q = await queued(e);
    ok(q.length > 0 && q.every((x) => examAndFix(structuredClone(x), 0).passed), `A Promoter post that fails the viral exam was queued (${out.results.promoter?.summary})`);
    const cap = TEAM.find(([n]) => n === 'promoter')[2];
    ok(/FAILED THE VIRAL EXAM/.test(lastPrompt) && /generic opener|opening line|hook/.test(lastPrompt), `A failing AI draft is not regenerated with the exam's issues (${lastPrompt.slice(-200)})`);
    ok(drafts <= cap && drafts > q.length, `The Promoter used ${drafts} AI calls (declared cost ${cap}) for ${q.length} posts: regenerations must fit the declared budget, and at least one must run`);
    ok(q.length === 3 && out.results.promoter.summary.match(/\((\d+) used the safe template\)/)?.[1] === '3', `Fallbacks are miscounted (${out.results.promoter?.summary})`);
    ok(/safe template/.test(out.results.promoter?.summary || ''), 'The Promoter summary does not say the template was used');
    const { checkDraft: assetCheck } = await import(path.join(root, 'worker/assetbrain.js'));
    ok(q.every((x) => assetCheck(x).ok), `A Promoter post was queued without a real soundbank asset (${JSON.stringify(q.map((x) => x.assets))})`);
    ok(q.every((x) => x.status === 'queued' && x.grade?.score >= 85 && typeof x.grade.before === 'number' && /not engagement/.test(x.grade.kind)), `A Promoter post was queued without a passing content-quality grade card (${JSON.stringify(q.map((x) => [x.status, x.grade?.before, x.grade?.score]))})`);
    // b) the regeneration passes: its text is queued, no template
    const good = 'why nobody signs a christian metal band from romania\ngroove metal, made after our day jobs.\nwhat would you have done?\nsend this to the friend who still believes in heavy music.\n#groovemetal #christianmetal #romanianmetal';
    e = env(); e.COMPOSIO_API_KEY = 'cmp-test'; delete e.VIRAL_EXAM; let calls = 0;
    e.AI = { run: async (model) => (model.includes('guard') ? { response: 'safe' } : { response: ++calls % 2 ? 'New post' : good }) };
    await quiet(e);
    out = await runBots(e, 'https://claude-coding.bleedingdebts316.workers.dev', { health });
    q = await queued(e);
    ok(q.some((x) => /why nobody signs/.test(x.text)) && q.every((x) => examAndFix(structuredClone(x), 0).passed), `The regenerated draft that passes the exam is not the one queued (${out.results.promoter?.summary})`);
    // c) nothing can pass (no site photos, so no slot has usable media beyond the failing templates): empty slots are reported, none queued
    e = env(); e.COMPOSIO_API_KEY = 'cmp-test'; delete e.VIRAL_EXAM; e.AI = { run: async (model) => ({ response: model.includes('guard') ? 'safe' : 'New post' }) };
    await quiet(e);
    out = await runBots(e, 'https://claude-coding.bleedingdebts316.workers.dev', { health: { ...health, carousels: [], studioPhotos: [{ url: '/_astro/a.jpg', alt: 'x' }] } });
    q = await queued(e);
    // themes rotate by day (PROMO_THEMES[(slot + day number) % 5]): find today's song slot instead of assuming one
    const dayNo = Math.floor((Date.now() + 864e5) / 864e5), songSlot = [1, 2, 4].find((i) => ['faith', 'song', 'feature', 'band', 'community'][(i + dayNo) % 5] === 'song'), firstEmpty = songSlot === 1 ? 2 : 1, hasSong = songSlot != null;
    ok(q.length === (hasSong ? 1 : 0) && (!hasSong || (q[0].theme === 'song' && q[0].slot === songSlot && q[0].media.type === 'carousel')) && new RegExp(`${hasSong ? 2 : 3} slot\\(s\\) left empty, failed the viral exam twice: slot ${firstEmpty} \\(`).test(out.results.promoter?.summary || '') && /visual: a single photo/.test(out.results.promoter?.summary || ''), `Only the song slot (cover + photo = a 2-slide carousel) may be queued; the other single-photo slots stay empty with their reason (${q.length} queued: ${out.results.promoter?.summary})`);
    // every safe template clears the exam + bar in the shapes the Promoter really queues: carousel (4 slides) and reel (video with sound),
    // for every theme, the real songs' genres and every share-ask variant (a lone photo can never clear the bar: the Promoter does not queue those)
    const { promoTemplate, genreOf, SHARE_ASKS } = await import(path.join(root, 'worker/bots.js'));
    const themes = ['faith', 'song', 'feature', 'band', 'community', 'comic', 'why-nobody'];
    const media = { carousel: { type: 'carousel', urls: ['https://x/1.jpg', 'https://x/2.jpg', 'https://x/3.jpg', 'https://x/4.jpg'] }, video: { type: 'video', url: 'https://x/r.mp4' } };
    for (const genre of ['', 'alternative metal, nu metal and emotional heavy music']) for (const theme of themes) for (const [kind, m] of [['carousel', media.carousel], ['single', media.video]]) for (let k = 0; k < SHARE_ASKS.length; k++) {
      const f = { why: 'the whys: why do indie bands play to empty rooms', comic: 'Episode 3: "T3". A short logline about the band. The full episode is free on our site (link in bio).', verse: '"Be strong and courageous. Do not be afraid." (Joshua 1:9)', song: 'Gray Gatz Be', feature: 'a free arcade with eight games and a leaderboard on our site', genre: genreOf({ genre }) };
      const text = promoTemplate(theme, f, kind);
      const r = examAndFix({ text, captions: {}, media: m, sound: undefined }, k);
      ok(r.passed, `Template ${theme}/${kind} (genre "${f.genre}", share variant ${k}) fails the exam: ${r.issues.join('; ')}`);
    }
    ok(!/groove/.test(promoTemplate('song', { song: 'Gray Gatz Be', genre: genreOf({ genre: 'alternative metal, nu metal and emotional heavy music' }) }, 'carousel')) && /alternative metal and nu metal/.test(promoTemplate('song', { song: 'Gray Gatz Be', genre: genreOf({ genre: 'alternative metal, nu metal and emotional heavy music' }) }, 'carousel')), 'The song template hard-codes the genre instead of using the release data');
    // every release carries the band's own genre words (src/content/releases/*.json), and the song template uses them
    for (const f of fs.readdirSync(path.join(root, 'src/content/releases')).filter((n) => n.endsWith('.json'))) {
      const rel = JSON.parse(fs.readFileSync(path.join(root, 'src/content/releases', f), 'utf8'));
      ok(typeof rel.genre === 'string' && rel.genre.length > 3 && genreOf(rel) !== 'heavy music' && promoTemplate('song', { song: rel.title, genre: genreOf(rel) }, 'carousel').includes(genreOf(rel)), `Release ${f} has no genre field for the song captions`);
    }
    // the Medic still hears real view-transition bugs (heal.js narrows its noise filter to skipped/aborted transitions)
    const re = new Function(`return ${fs.readFileSync(path.join(root, 'public/heal.js'), 'utf8').match(/const TRANSITION = (\/[^\n]*?\/i);/)[1]}`)();
    ok(re.test('Transition was skipped') && re.test('Transition was aborted because of invalid state') && re.test('Skipped ViewTransition due to page being hidden') && !re.test('document.startViewTransition is not a function') && !re.test('Cannot read properties of undefined (reading viewTransition)'), 'heal.js still filters real view-transition errors or no longer filters the benign ones');
  } finally { globalThis.fetch = realFetch; }
});

// ---------- 🧠 CF-1: the asset brain (data/soundbank-manifest.json + worker/assetbrain.js) ----------
// The index lists only real files (4 tracks, the band's lyric lines, reels in public/reels); missing stems are recorded,
// never faked; a draft without a real asset is rejected.
await t('asset brain: real assets only', async () => {
  const { buildManifest } = await import(path.join(root, '.claude/tools/index-assets.mjs'));
  const ab = await import(path.join(root, 'worker/assetbrain.js'));
  const committed = JSON.parse(fs.readFileSync(path.join(root, 'data/soundbank-manifest.json'), 'utf8'));
  ok(JSON.stringify(buildManifest(root)) === JSON.stringify(committed), 'data/soundbank-manifest.json is stale: run node .claude/tools/index-assets.mjs and commit it');
  ok(JSON.stringify((await import(path.join(root, 'worker/soundbank-manifest.js'))).default) === JSON.stringify(committed), 'worker/soundbank-manifest.js differs from data/soundbank-manifest.json: run node .claude/tools/index-assets.mjs and commit both');
  ok(!/with\s*\{\s*type:\s*['"]json/.test(fs.readdirSync(path.join(root, 'worker')).filter((f) => f.endsWith('.js')).map((f) => fs.readFileSync(path.join(root, 'worker', f), 'utf8')).join('\n')), 'A worker module imports JSON with an import attribute: workerd (Cloudflare) rejects it, use a generated .js module');
  const tracks = ab.assetsOf('track'), lyrics = ab.assetsOf('lyric'), clips = ab.assetsOf('clip');
  const releases = fs.readdirSync(path.join(root, 'src/content/releases')).filter((f) => f.endsWith('.json')).map((f) => f.replace(/\.json$/, '')).sort();
  ok(tracks.length === 4 && JSON.stringify(tracks.map((x) => x.song).sort()) === JSON.stringify(releases), `The index does not list the 4 tracks (${tracks.map((x) => x.song)})`);
  // (a) every lyric line is a line of the band's own sheet (content-lyrics/), each song has lines, timed lines carry their source
  const sheet = (song) => fs.readFileSync(path.join(root, `content-lyrics/${song}.txt`), 'utf8').split('\n').map((l) => l.trim());
  ok(lyrics.length >= 40 && releases.every((s) => lyrics.some((l) => l.song === s)), `Lyric lines missing from the index (${lyrics.length})`);
  ok(lyrics.every((l) => sheet(l.song).includes(l.line) && l.source === `content-lyrics/${l.song}.txt`), 'A lyric line in the index is not on the band\'s sheet');
  ok(lyrics.filter((l) => l.at != null).length >= 10 && lyrics.every((l) => l.at == null || /^content-lyrics\/(hooks\.json|timing\/)/.test(l.timedBy)), 'Lyric timings missing or not from content-lyrics/hooks.json / timing/');
  const km = lyrics.find((l) => l.line === 'Cutting winds approaching');
  ok(km?.hook && km.at === 56.7 && km.energy === 'high-drop' && km.section === 'chorus', `The Killer Maze hook line is not timed from hooks.json (${JSON.stringify(km)})`);
  ok(clips.length >= 20 && clips.every((c) => fs.existsSync(path.join(root, 'public', c.path))), 'A clip in the index has no file in public/reels');
  ok(clips.find((c) => c.id === 'clip:song-killer-maze')?.song === 'killer-maze' && clips.find((c) => c.id === 'clip:song-gray-gats-be')?.song === 'gray-gatz-be', 'Song reels are not linked to their tracks');
  ok(!ab.MANIFEST.assets.some((a) => a.kind === 'stem') && ab.MANIFEST.counts.stem === 0 && releases.every((s) => ab.MANIFEST.missing.some((m) => m.song === s && /stems/.test(m.what))) && tracks.every((x) => x.stems === 'missing'), 'Stems are faked or the missing stems are not recorded');
  ok(ab.MANIFEST.assets.every((a) => ab.MANIFEST.themes.includes(a.theme) && ab.MANIFEST.energies.includes(a.energy) && a.energyFrom), 'An asset has a theme/energy outside the plan or no energy source');
  // picking: a reel brief gets a real clip of the song, a carousel brief a lyric line of the song, always with the track
  const reelPick = ab.pickAssets({ theme: 'song', song: { title: 'Killer Maze', url: '/en/music/killer-maze/' }, format: 'reel', k: 1 });
  ok(reelPick[0]?.kind === 'clip' && reelPick[0].song === 'killer-maze' && reelPick.some((a) => a.id === 'track:killer-maze'), `Reel brief picks ${reelPick.map((a) => a.id)}`);
  const carPick = ab.pickAssets({ theme: 'faith', format: 'carousel' });
  ok(carPick[0]?.kind === 'lyric' && carPick[0].song === 'insurrexion-mania' && ab.assetFacts(carPick).title, `Faith carousel brief picks ${carPick.map((a) => a.id)}`);
  // (b) a draft without an asset (or with an invented one) is rejected
  ok(!ab.checkDraft({ text: 'New song out now link in bio' }).ok && /no asset/.test(ab.checkDraft({ text: 'x', assets: [] }).why), 'A text-only draft is not rejected');
  ok(!ab.checkDraft({ text: 'x', assets: ['clip:made-up-reel'] }).ok && ab.checkDraft({ text: 'x', assets: ['clip:song-killer-maze'] }).ok, 'An invented asset id passes the draft check');
  r.note(`Asset brain: ${tracks.length} tracks, ${lyrics.length} lyric lines (${lyrics.filter((l) => l.at != null).length} timed), ${clips.length} clips, ${ab.MANIFEST.missing.length} missing item(s) recorded (stems).`);
});

// ---------- 💯 CF-2: the grader + coach (worker/grader.js) ----------
// A content-quality score (never engagement), 5 pillars, bar 85, run WITH the viral exam. The coach is deterministic
// (template rewrites from the real assets, no AI needed); the optional AI audit is one call at most and capped.
await t('grader + coach: weak draft coached to the bar', async () => {
  const g = await import(path.join(root, 'worker/grader.js'));
  const ab = await import(path.join(root, 'worker/assetbrain.js'));
  const { examAndFix, viralScore } = await import(path.join(root, 'worker/viral.js'));
  const { postGuard, promoTemplate, withShareAsk } = await import(path.join(root, 'worker/bots.js'));
  ok(Object.values(g.RUBRIC.pillars).reduce((s, v) => s + v, 0) === 100 && g.GRADE_BAR === 85 && /not engagement/.test(g.GRADE_KIND), 'The rubric is not 100 points with an 85 bar, or the grade is not labelled as content quality');
  // (c) the weak draft scores under 50; the coach reaches ≥ 85 within 3 passes with a real asset attached, with no AI
  const media = { type: 'video', url: 'https://claude-coding.bleedingdebts316.workers.dev/reels/song-killer-maze.mp4' };
  const weak = { text: 'New song out now link in bio', media, assets: ['clip:song-killer-maze', 'track:killer-maze'] };
  const w = g.gradeContent(weak);
  ok(w.score < 50 && w.pillars.cia === 0 && w.dead.includes('link in bio') && w.dead.includes('new song out now'), `"New song out now link in bio" scores ${w.score} (must be < 50, CIA failed by the dead phrases)`);
  const c1 = await g.coach(weak, { k: 0 }), c2 = await g.coach(weak, { k: 0 });
  ok(c1.passed && c1.after >= 85 && c1.passes.length >= 1 && c1.passes.length <= g.MAX_PASSES && c1.aiUsed === 0, `The coach does not reach 85 within 3 passes without AI (${c1.before} → ${c1.after}, ${c1.passes.length} passes)`);
  ok(c1.text === c2.text && c1.after === c2.after, 'The coach is not deterministic (two runs gave different text)');
  ok(c1.text.includes('Killer Maze') && !/link in bio|out now/i.test(c1.text) && ab.assetsOf('lyric').some((l) => l.song === 'killer-maze' && c1.text.includes(l.line.replace(/[,.;:]+$/, ''))), 'The coached text does not quote the real asset (song + a line from the band\'s sheet) or keeps a dead phrase');
  const ex = examAndFix({ text: c1.text, media, captions: {} }, 0);
  ok(ex.passed && viralScore({ text: c1.text, media }).score >= 85 && postGuard(c1.text), `The coached text fails the viral exam / score bar / band rules (${ex.issues.join('; ')})`);
  ok(c1.card.before === w.score && c1.card.score === c1.after && c1.card.kind === g.GRADE_KIND && c1.card.passes.length === c1.passes.length, 'The grade card does not show Before → After');
  r.note(`Grade proof: "New song out now link in bio" ${c1.before}/100 → ${c1.after}/100 after ${c1.passes.length} coaching pass(es), no AI (content quality, not engagement).`);
  // no asset = rejected, never coached into a pass
  const bare = await g.coach({ text: 'New song out now link in bio', media }, { k: 0 });
  ok(!bare.passed && bare.grade.rejected && /no asset/.test(bare.grade.rejected), 'A draft with no asset is coached into a pass');
  // the optional AI audit: only below the bar after the passes, one call at most
  let aiCalls = 0;
  const stuck = await g.coach({ text: 'New song out now link in bio', media, assets: ['clip:song-killer-maze'] }, { k: 0, ai: async () => { aiCalls++; return null; } });
  ok(aiCalls === 0 && stuck.passed, 'The AI audit ran although the deterministic coach already reached the bar');
  // every Promoter template, coached with its slot's assets, clears the grade AND the exam AND the band rules
  const f = { why: 'the whys: why do indie bands play to empty rooms', comic: 'Episode 3: "T3". A short logline about the band. The full episode is free on our site (link in bio).', verse: '"Be strong and courageous. Do not be afraid." (Joshua 1:9)', song: 'Killer Maze', feature: 'the free arcade', genre: 'dark metal and groove metal' };
  const bad = [];
  for (const theme of ['faith', 'song', 'feature', 'band', 'community', 'comic', 'whyjob']) for (const kind of ['carousel', 'single']) for (let k = 0; k < 5; k++) {
    const m = kind === 'single' ? media : { type: 'carousel', urls: [1, 2, 3, 4].map((x) => `https://x/${x}.jpg`) };
    const as = ab.pickAssets({ theme, song: 'killer-maze', format: kind === 'single' ? 'reel' : 'carousel', k });
    const cc = await g.coach({ text: withShareAsk(postGuard(promoTemplate(theme, f, kind)), k), media: m, assets: as.map((a) => a.id) }, { k });
    if (!cc.passed || !examAndFix({ text: cc.text, media: m, captions: {} }, k).passed || !postGuard(cc.text)) bad.push(`${theme}/${kind}/${k}: ${cc.before}→${cc.after}`);
  }
  ok(!bad.length, `Promoter templates the coach cannot lift over the bar: ${bad.join(', ')}`);
  // the Courier holds a graded item below the bar (never posted), and the band's approval skips the grade
  const e = env(); delete e.VIRAL_EXAM; e.BSKY_HANDLE = 'bleedingdebts316.bsky.social'; e.BSKY_APP_PASSWORD = 'app-pass';
  const past = new Date(Date.now() - 6e4).toISOString();
  const graded = (id, extra = {}) => ({ id, by: 'promoter', text: 'why the riff hits harder after a night shift\nheavy metal from romania, two guys.\nswipe →\nsend this to the friend who gets it.\n#bleedingdebts316 #metal #romania', media, assets: ['clip:song-killer-maze'], grade: { score: 90 }, platforms: ['bluesky'], when: past, status: 'queued', results: {}, ...extra });
  await e.WALL.put('studio', JSON.stringify([graded('low')]));
  const { courier } = await import(path.join(root, 'worker/meta.js'));
  await courier(e);
  const low = (await e.WALL.get('studio', 'json'))[0];
  ok(low.status === 'held' && low.held.issues.some((x) => /content-quality grade \d+\/100 is below the bar of 85/.test(x)) && low.grade.score < 85 && !low.results.bluesky?.ok, `A graded post below 85 is not held by the Courier (${low.status}: ${JSON.stringify(low.held)})`);
  await e.WALL.put('studio', JSON.stringify([graded('band-ok', { approved: true })]));
  await courier(e);
  const appr = (await e.WALL.get('studio', 'json'))[0];
  ok(appr.status !== 'held', `The band's approval does not skip the grade gate (${appr.status}: ${JSON.stringify(appr.held)})`);
});
// ---------- 🌊 CF-3: the global wave scheduler (worker/waves.js) ----------
// Six Bucharest waves, DST-correct through Intl (winter EET, summer EEST), the 5.5/day pace guard per connected account,
// no account gets the same piece twice, X is never a target.
await t('wave scheduler: Bucharest waves, pace guard, no repeats', async () => {
  const w = await import(path.join(root, 'worker/waves.js'));
  // (d) the 6 waves in winter (15 Jan 2027, EET = UTC+2) and summer (15 Jul 2027, EEST = UTC+3), mapped by hand
  const want = {
    '2027-01-15': [['09:30', '07:30 UTC', '07:30 GMT', '02:30 EST', '23:30 PST'], ['13:15', '11:15 UTC', '11:15 GMT', '06:15 EST', '03:15 PST'], ['16:30', '14:30 UTC', '14:30 GMT', '09:30 EST', '06:30 PST'], ['19:45', '17:45 UTC', '17:45 GMT', '12:45 EST', '09:45 PST'], ['22:30', '20:30 UTC', '20:30 GMT', '15:30 EST', '12:30 PST'], ['01:15', '23:15 UTC', '23:15 GMT', '18:15 EST', '15:15 PST']],
    '2027-07-15': [['09:30', '06:30 UTC', '07:30 BST', '02:30 EDT', '23:30 PDT'], ['13:15', '10:15 UTC', '11:15 BST', '06:15 EDT', '03:15 PDT'], ['16:30', '13:30 UTC', '14:30 BST', '09:30 EDT', '06:30 PDT'], ['19:45', '16:45 UTC', '17:45 BST', '12:45 EDT', '09:45 PDT'], ['22:30', '19:30 UTC', '20:30 BST', '15:30 EDT', '12:30 PDT'], ['01:15', '22:15 UTC', '23:15 BST', '18:15 EDT', '15:15 PDT']],
  };
  for (const [date, rows] of Object.entries(want)) {
    const got = w.waveTable(date).map((x) => [x.bucharest, x.UTC, x['Europe/London'], x['America/New_York'], x['America/Los_Angeles']]);
    ok(JSON.stringify(got) === JSON.stringify(rows), `Bucharest waves on ${date} map wrongly: ${JSON.stringify(got)}`);
  }
  ok(w.waveTimes('2027-01-15')[5].utc === '2027-01-15T23:15:00.000Z' && w.waveTimes('2027-07-15')[5].utc === '2027-07-15T22:15:00.000Z', 'The 01:15 wave is not the night after the wave day');
  // the weeks between the US and EU clock changes, and the EU change day itself (03:00 → 04:00 on 28 Mar 2027)
  ok(w.waveTable('2027-03-20')[0]['America/New_York'] === '03:30 EDT' && w.waveTimes('2027-03-20')[0].utc === '2027-03-20T07:30:00.000Z' && w.waveTimes('2027-03-28')[0].utc === '2027-03-28T06:30:00.000Z', 'The waves are wrong around the daylight-saving changes');
  ok(w.waveTimes('2027-01-15').every((x) => Date.parse(x.courierAt) >= x.ms && x.delayMin === Math.round((Date.parse(x.courierAt) - x.ms) / 6e4) && w.CRON_HOURS.includes(new Date(x.courierAt).getUTCHours()) && new Date(x.courierAt).getUTCMinutes() === 37), 'A wave is not given the first hive wake-up at or after it');
  ok(w.WAVES.length === 6 && w.WAVES.every((x) => ['reel', 'carousel'].includes(x.format)), 'Every wave needs a format');
  // (f) the pace guard: 6 on even days, 5 on odd ones (5.5 a day); empty waves are filled for every connected account
  ok(w.paceTarget('2027-01-15') + w.paceTarget('2027-01-16') === 11 && w.PACE === 5.5, 'The pace guard is not 5.5 posts a day');
  const accounts = ['instagram', 'facebook', 'threads', 'bluesky', 'x'];
  const day = '2027-01-16'; // even day: 6 waves
  const existing = [{ id: 'old', by: 'promoter', wave: 3, waveDay: day, when: w.waveTimes(day)[3].utc, platforms: ['instagram'], status: 'queued', piece: 'clip:faith-1' }, { id: 'band', by: 'band', when: w.waveTimes(day)[1].utc, platforms: ['facebook'], status: 'published' }];
  const fills = w.planFills({ date: day, accounts, list: existing });
  const per = (p) => fills.filter((f) => f.accounts.includes(p)).length;
  ok(per('threads') === 6 && per('bluesky') === 6 && per('instagram') === 5 && per('facebook') === 5 && per('x') === 0, `The pace guard does not fill each account up to 6 (${JSON.stringify(fills)})`);
  ok(!fills.some((f) => f.wave === 3 && f.accounts.includes('instagram')), 'The pace guard fills a wave the account already has');
  // the factory: the next 24 h for every connected account, graded, no piece twice per account, never X
  const health = { songs: ['killer-maze', 'cornucopium', 'gray-gatz-be', 'insurrexion-mania'].map((s) => ({ title: s, url: `/en/music/${s}/` })), carousels: ['faith', 'song', 'feature', 'band', 'community'].map((theme) => ({ theme, says: 'a / b / c / d', variants: [1, 2].map((v) => [1, 2, 3, 4].map((k) => `/slides/${theme}-${v}-${k}.jpg`)) })) };
  const now = Date.parse('2027-01-15T06:00:00Z');
  const history = [{ id: 'h', by: 'promoter', when: new Date(now - 3 * 864e5).toISOString(), platforms: ['instagram'], status: 'published', piece: 'clip:song-killer-maze' }];
  const out = await w.fillWaves(env(), health, 'https://claude-coding.bleedingdebts316.workers.dev', { now, platforms: accounts, list: [...history] });
  const made = out.list.filter((x) => x.factory);
  ok(out.made === made.length && made.length === 5 && out.waiting === 0 && !/left empty/.test(out.summary), `The factory did not fill the 5 waves of an odd day (${out.summary})`);
  ok(made.every((x) => !x.platforms.includes('x') && x.status === 'queued' && x.grade.score >= 85 && x.assets.length && x.autoTargets === false && x.when === x.waveAt && x.courierAt), 'A wave item targets X, misses its grade/assets or its wake-up');
  // (e) no account gets the same piece twice (history included)
  for (const p of accounts.filter((a) => a !== 'x')) {
    const pieces = out.list.filter((x) => x.platforms.includes(p)).map((x) => x.piece);
    ok(new Set(pieces).size === pieces.length, `Account ${p} gets the same piece twice: ${pieces.join(', ')}`);
  }
  ok(!made.some((x) => x.platforms.includes('instagram') && x.piece === 'clip:song-killer-maze'), 'Instagram gets a piece it already had this month');
  const again = await w.fillWaves(env(), health, 'https://claude-coding.bleedingdebts316.workers.dev', { now, platforms: accounts, list: out.list });
  ok(again.made === 0 && /already has its waves/.test(again.summary), `A second fill adds posts beyond the pace (${again.summary})`);
  // the Promoter runs the factory when the band switches waves on (promo.waves); Bluesky only here, X never
  const ew = env(); ew.BSKY_HANDLE = 'bleedingdebts316.bsky.social'; ew.BSKY_APP_PASSWORD = 'app-pass'; ew.X_API_KEY = ew.X_API_SECRET = ew.X_ACCESS_TOKEN = ew.X_ACCESS_SECRET = 'x';
  await ew.WALL.put('promo', JSON.stringify({ waves: true }));
  await ew.WALL.put('bots', JSON.stringify({ results: Object.fromEntries(TEAM.filter(([n]) => n !== 'promoter').map(([n]) => [n, { date: new Date().toISOString(), ok: true, summary: 'x' }])) }));
  const ow = await runBots(ew, 'https://claude-coding.bleedingdebts316.workers.dev', { health });
  const wq = ((await ew.WALL.get('studio', 'json')) ?? []).filter((x) => x.factory);
  ok(/^Waves: \d+ post\(s\) queued/.test(ow.results.promoter?.summary || '') && wq.length >= 4 && wq.every((x) => JSON.stringify(x.platforms) === '["bluesky"]'), `The Promoter does not run the wave factory when waves are on (${ow.results.promoter?.summary})`);
  r.note(`Waves (Bucharest → UTC, winter/summer): ${w.waveTimes('2027-01-15').map((x, i) => `${x.at}→${x.utc.slice(11, 16)}/${w.waveTimes('2027-07-15')[i].utc.slice(11, 16)}`).join(', ')}; Courier delay after the wave (winter) ${w.waveTimes('2027-01-15').map((x) => x.delayMin).join('/')} min.`);
});


// ---------- 🕒 WHEN: the Studio replays the Courier's pick (one post per wake-up) ----------
await t('studio: real posting time, pushed-back and skipped posts', async () => {
  const w = await import(path.join(root, 'worker/waves.js'));
  const now = Date.parse('2026-12-24T12:00:00Z');
  const rows = w.markWakes([
    // the 24 Dec case: a picture at 19:30Z and a reel at 20:30Z both fall in the 20:37Z wake-up: one goes, one waits
    { id: 'pic', status: 'queued', when: '2026-12-25T19:30:00Z', platforms: ['facebook', 'bluesky'] },
    { id: 'reel', status: 'queued', when: '2026-12-25T20:30:00Z', platforms: ['instagram'] },
    { id: 'early', status: 'queued', when: '2026-12-25T16:37:00Z', platforms: ['facebook'] },
    { id: 'done', status: 'published', when: '2026-12-25T20:30:00Z', platforms: ['facebook'] },
    { id: 'late', status: 'queued', when: '2026-12-20T10:00:00Z', platforms: ['bluesky'] },
    { id: 'fbonly', status: 'queued', when: '2026-12-26T09:00:00Z', platforms: ['facebook'], results: { facebook: { ok: true, scheduled: true } } },
    { id: 'prop', status: 'proposed', when: '2026-12-25T20:30:00Z', platforms: ['instagram'] },
    { id: 'flexA', by: 'promoter', slot: 1, status: 'queued', when: '2026-12-26T11:30:00Z', platforms: ['instagram'] },
    { id: 'flexB', by: 'promoter', slot: 5, status: 'queued', when: '2026-12-26T11:31:00Z', platforms: ['facebook'] },
  ], now);
  const by = Object.fromEntries(rows.map((x) => [x.id, x]));
  ok(by.pic.postsAt === '2026-12-25T20:37:00.000Z' && by.reel.postsAt === '2026-12-26T02:37:00.000Z', `Only one of two posts due at one wake-up goes out; the later one waits: ${by.pic.postsAt}, ${by.reel.postsAt}`);
  ok(JSON.stringify(by.reel.pushedBy) === '["pic"]' && !by.pic.pushedBy, `The pushed-back post does not name what pushed it: ${JSON.stringify([by.pic.pushedBy, by.reel.pushedBy])}`);
  ok(by.early.postsAt === '2026-12-25T16:37:00.000Z', 'A post exactly at a wake-up goes out at that wake-up');
  ok(!by.done.postsAt && !by.fbonly.postsAt, 'A published post, or one only waiting on a Facebook post already scheduled at its exact time, got a wake-up');
  ok(!by.late.postsAt && /a day late/.test(by.late.willSkip || ''), `A post 4 days late is shown as going out instead of skipped: ${JSON.stringify(by.late)}`);
  ok(by.prop.ifApproved === '2026-12-25T20:37:00.000Z' && !by.prop.postsAt && !by.reel.pushedBy.includes('prop'), 'A proposal waiting for the band takes or blocks a wake-up');
  ok(by.flexA.postsAt === '2026-12-26T11:37:00.000Z' && by.flexB.postsAt === '2026-12-26T11:37:00.000Z' && !by.flexB.pushedBy, 'The Promoter flex post (slot 5) does not ride along with the wake-up post');
  // a Promoter post that loses its wake-up and is >2 h late next time on another day is dropped by the Courier
  const st = w.markWakes([
    { id: 'p1', by: 'promoter', status: 'queued', when: '2026-12-25T20:30:00Z', platforms: ['instagram'] },
    { id: 'p2', by: 'promoter', status: 'queued', when: '2026-12-25T20:31:00Z', platforms: ['instagram'] },
  ], now);
  ok(st[0].postsAt === '2026-12-25T20:37:00.000Z' && !st[1].postsAt && /2 hours/.test(st[1].willSkip || '') && JSON.stringify(st[1].pushedBy) === '["p1"]', `A Promoter post pushed past its slot into the next day is not shown as dropped: ${JSON.stringify(st[1])}`);
  // the Studio endpoint sends the marks plus the wake-ups for the composer, and never stores them
  const e = env();
  await e.WALL.put('studio', JSON.stringify([{ id: 'a', status: 'queued', when: '2030-01-01T19:30:00Z', platforms: ['facebook'], text: 'x' }, { id: 'b', status: 'queued', when: '2030-01-01T20:00:00Z', platforms: ['instagram'], text: 'y' }]));
  const d = await (await F(e, '/api/fans/admin/studio', 'POST', '{}', admin)).json();
  ok(d.list[0].postsAt === '2030-01-01T20:37:00.000Z' && d.list[1].pushedBy?.[0] === 'a' && JSON.stringify(d.wake) === JSON.stringify({ hours: w.CRON_HOURS, minute: w.CRON_MINUTE }), `The Studio list has no real posting times: ${JSON.stringify(d.list.map((x) => [x.postsAt, x.pushedBy]))} ${JSON.stringify(d.wake)}`);
  ok(!('postsAt' in ((await e.WALL.get('studio', 'json'))[0])), 'postsAt was stored; it must be display only');
});
// ---------- D3: stale drops leave per-platform results; one exhausted account never fails the whole post (2 Dec 2026) ----------
// Live cases (delivery plan section 2, causes 2 and 6): stale posts were dropped with no per-account record, and
// 3 failed tries on ONE platform marked the whole item failed while the other platforms were still waiting.
await t('courier: stale records and per-account failure', async () => {
  const e = env(); e.BSKY_HANDLE = 'bleedingdebts316.bsky.social'; e.BSKY_APP_PASSWORD = 'app-pass';
  const realFetch = globalThis.fetch; let bskyUp = true;
  globalThis.fetch = async (u, o = {}) => {
    u = String(u);
    if (u.includes('bsky.social') || u.includes('bsky.app')) {
      if (!bskyUp) return Response.json({ error: 'InternalServerError', message: 'down' }, { status: 500 });
      return u.endsWith('createSession') ? Response.json({ accessJwt: 'jwt', did: 'did:plc:band', handle: 'bleedingdebts316.bsky.social' }) : Response.json({ uri: 'at://did:plc:band/app.bsky.feed.post/9' });
    }
    return realFetch(u, o);
  };
  try {
    const { courier } = await import(path.join(root, 'worker/meta.js'));
    const old = new Date(Date.now() - 30 * 36e5).toISOString(), now = new Date(Date.now() - 6e4).toISOString(), reachedAt = new Date().toISOString();
    const post = (id, extra) => ({ id, by: 'marketing-series', text: `Regression post ${id} about the band`, platforms: ['threads', 'bluesky'], when: now, status: 'queued', results: {}, ...extra });
    const run = async (items) => { await e.WALL.put('studio', JSON.stringify(items)); await courier(e); return Object.fromEntries((await e.WALL.get('studio', 'json')).map((x) => [x.id, x])); };
    // a) stale autopilot drops: every platform that never went out has its own skipped record with the reason
    let st = await run([
      post('stale-none', { by: 'promoter', when: old }),
      post('stale-part', { by: 'promoter', when: old, results: { bluesky: { ok: true, at: reachedAt } } }),
    ]);
    ok(st['stale-none'].status === 'skipped' && st['stale-none'].platforms.every((p) => st['stale-none'].results[p]?.ok === false && st['stale-none'].results[p].skipped === true && st['stale-none'].results[p].reason === 'stale: more than a day late'), `A stale drop left no per-platform result (${JSON.stringify(st['stale-none'].results)})`);
    ok(st['stale-part'].status === 'published' && st['stale-part'].results.bluesky.ok === true && st['stale-part'].results.threads?.skipped === true && st['stale-part'].results.threads.reason === 'stale: more than a day late', `A stale partly-posted item lost or overwrote a result (${JSON.stringify(st['stale-part'].results)})`);
    // b) threads used its 3 tries; bluesky is still pending and posts now: the exhausted account is not retried and does not block it
    const exhausted = { ok: false, error: 'boom', tries: 3, at: reachedAt };
    st = await run([post('b1', { results: { threads: { ...exhausted } } })]);
    ok(st.b1.results.bluesky?.ok === true && st.b1.results.threads.tries === 3 && st.b1.results.threads.error === 'boom', `An exhausted account was retried or blocked the other platform (${JSON.stringify(st.b1.results)})`);
    ok(st.b1.status === 'published' && st.b1.partial === true && st.b1.exhausted?.join() === 'threads', `An item that reached a platform must be published (partial, exhausted listed), never failed (${st.b1.status} ${JSON.stringify(st.b1.exhausted)})`);
    // c) threads exhausted, bluesky fails once now: the item stays queued (not failed) so bluesky gets its remaining tries
    bskyUp = false;
    st = await run([post('c1', { results: { threads: { ...exhausted } } })]);
    ok(st.c1.status === 'queued' && st.c1.results.bluesky?.tries === 1 && st.c1.results.threads.tries === 3, `Three failed tries on one account marked the whole post failed while another platform still had tries (${st.c1.status}: ${JSON.stringify(st.c1.results)})`);
    // d) bluesky exhausts too: now, and only now, the item is failed
    st = await run([post('d1', { results: { threads: { ...exhausted }, bluesky: { ...exhausted, tries: 2 } } })]);
    ok(st.d1.results.bluesky?.tries === 3 && st.d1.status === 'failed', `An item is not failed once every remaining platform used its tries (${st.d1.status}: ${JSON.stringify(st.d1.results)})`);
  } finally { globalThis.fetch = realFetch; }
});

// ---------- D4: newly connected accounts are added to queued items of EVERY author, with a per-item opt-out (2 Dec 2026) ----------
// Live case: 33 marketing-series videos never targeted TikTok/YouTube (only Promoter posts picked up new accounts).
await t('courier: targets for all authors', async () => {
  const e = env(); e.COMPOSIO_API_KEY = 'cmp-test';
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (u, o = {}) => {
    u = String(u);
    if (!u.includes('backend.composio.dev')) return realFetch(u, o);
    if (u.includes('/connected_accounts')) return Response.json({ items: ['instagram', 'metricool_mcp'].map((s, i) => ({ id: `ca_${i}`, user_id: 'band', status: 'ACTIVE', toolkit: { slug: s } })) });
    const slug = u.split('/tools/execute/')[1];
    return Response.json(slug === 'METRICOOL_MCP_GET_BRAND_SETTINGS' ? { successful: true, data: { data: [{ id: 8106502, label: 'Bleeding debts 316', timezone: 'Europe/Bucharest', networksData: { tiktokData: 'band', youtubeData: 'UCA4' } }] } } : { successful: false, error: 'unused' });
  };
  try {
    const { courier } = await import(path.join(root, 'worker/meta.js'));
    const soon = new Date(Date.now() + 5 * 36e5).toISOString(); // not due: only the targeting step runs
    const mk = (id, by, media, extra = {}) => ({ id, by, text: `Targeting test ${id} about the band`, platforms: ['instagram'], when: soon, status: 'queued', results: {}, media, ...extra });
    const video = { url: 'https://claude-coding.bleedingdebts316.workers.dev/reels/a.mp4', type: 'video' }, photo = { url: 'https://claude-coding.bleedingdebts316.workers.dev/posts/a.jpg', type: 'image' };
    await e.WALL.put('studio', JSON.stringify([
      mk('series-video', 'marketing-series', video),
      mk('series-photo', 'marketing-series', photo),
      mk('opted-out', 'marketing-series', video, { noAuto: ['tiktok'] }),
      mk('promo-video', 'promoter', video),
      mk('band-video', undefined, video, { autoTargets: true }), // composed in the Studio (no `by`), composer box ticked
      mk('studio-optout', undefined, video, { autoTargets: true, noAuto: ['tiktok'] }),
      mk('studio-manual', undefined, video, { autoTargets: false }),
      mk('band-by', 'band', video), // written by the band by hand: keeps exactly its platforms unless autoTargets is true
      mk('studio-legacy', undefined, video), // a Studio item queued before this feature: keeps exactly its platforms
      mk('studio-legacy-text', undefined, null, { platforms: ['bluesky'], text: 'A text-only legacy item about the band' }),
      mk('studio-text', undefined, null, { autoTargets: true, platforms: ['bluesky'], text: 'A text-only Studio item about the band' }),
      mk('studio-done', undefined, video, { autoTargets: true, results: { tiktok: { ok: false, skipped: true, error: 'earlier skip' } } }),
    ]));
    await courier(e);
    const st = Object.fromEntries((await e.WALL.get('studio', 'json')).map((x) => [x.id, x.platforms]));
    ok(['tiktok', 'youtube'].every((p) => st['series-video'].includes(p)), `A marketing-series video did not get TikTok/YouTube (${st['series-video']})`);
    ok(st['series-photo'].includes('tiktok') && !st['series-photo'].includes('youtube'), `A photo post got YouTube (needs video) or missed TikTok (${st['series-photo']})`);
    ok(!st['opted-out'].includes('tiktok') && st['opted-out'].includes('youtube'), `An opted-out platform (noAuto) was added, or the other one missed (${st['opted-out']})`);
    ok(['tiktok', 'youtube'].every((p) => st['promo-video'].includes(p)), `Promoter posts lost the new accounts (${st['promo-video']})`);
    ok(['tiktok', 'youtube'].every((p) => st['band-video'].includes(p)), `A Studio video (no author) did not get TikTok/YouTube (${st['band-video']})`);
    ok(!st['studio-optout'].includes('tiktok') && st['studio-optout'].includes('youtube'), `A Studio opt-out was ignored (${st['studio-optout']})`);
    ok(st['studio-legacy'].join() === 'instagram' && st['studio-legacy-text'].join() === 'bluesky', `A legacy Studio item (no autoTargets) gained platforms (${st['studio-legacy']} / ${st['studio-legacy-text']})`);
    ok(!st['studio-text'].some((p) => ['instagram', 'tiktok', 'youtube'].includes(p)), `A text-only Studio item was sent to a platform that needs media (${st['studio-text']})`);
    ok(st['band-by'].join() === 'instagram', `A post the band wrote by hand (by: 'band') gained platforms (${st['band-by']})`);
    ok(st['studio-manual'].join() === 'instagram', `autoTargets: false did not keep the ticked list (${st['studio-manual']})`);
    ok(!st['studio-done'].includes('tiktok') && st['studio-done'].includes('youtube'), `A platform that already has a result was added again (${st['studio-done']})`);
    // the admin API stores the targeting fields (validated against the known platforms) on add and on a later edit
    const add = (extra) => F(e, '/api/fans/admin/studio', 'POST', JSON.stringify({ add: { text: 'API targeting test about the band', media: video, platforms: ['instagram'], when: soon, allowRepeat: true, ...extra } }), admin);
    await add({ noAuto: ['tiktok', 'bogus', 'x'], autoTargets: false });
    await add({});
    let stored = (await e.WALL.get('studio', 'json')).filter((x) => x.text === 'API targeting test about the band');
    ok(stored.length === 2 && stored[0].autoTargets === false && stored[0].noAuto?.join() === 'tiktok,x' && stored[1].autoTargets === undefined && stored[1].noAuto === undefined, `Studio add does not store/validate noAuto and autoTargets (${JSON.stringify(stored.map((x) => [x.autoTargets, x.noAuto]))})`);
    await F(e, '/api/fans/admin/studio', 'POST', JSON.stringify({ targets: { id: stored[1].id, autoTargets: true, noAuto: ['youtube'] } }), admin);
    await F(e, '/api/fans/admin/studio', 'POST', JSON.stringify({ targets: { id: stored[0].id, noAuto: [] } }), admin);
    stored = (await e.WALL.get('studio', 'json')).filter((x) => x.text === 'API targeting test about the band');
    ok(stored[1].noAuto?.join() === 'youtube' && stored[1].autoTargets === true && stored[0].noAuto === undefined && stored[0].autoTargets === undefined, `Editing a queued item's targets does not work (${JSON.stringify(stored.map((x) => [x.autoTargets, x.noAuto]))})`);
  } finally { globalThis.fetch = realFetch; }
});

// ---------- 📣 Socials Phase A (docs/plans/socials-phase1.md) ----------
// A1 a read-only Meta key never publishes (auth wait, no tries, Composio when connected); A2 one Threads token source,
// stale refreshed keys dropped, refresh outcomes logged, token shape never leaks a value; A3 Bluesky's real image is
// preflighted (cover first, own custom domain, studio media by KV), a missing image is a skip not a try; A4 every
// Connection doctor run stores its report; A5 Metricool post ids are read back and failures shown. Stubbed APIs only;
// every time is relative to now (no test depends on the hour).
await t('socials phase A', async () => {
  const realFetch = globalThis.fetch;
  const calls = [];
  let fbScopes = ['pages_show_list', 'instagram_basic'], mcRows = [], mcDown = false;
  const sse = (obj) => new Response(`event: message\ndata: ${JSON.stringify({ jsonrpc: '2.0', id: 1, result: { content: [{ type: 'text', text: JSON.stringify(obj) }] } })}\n\n`, { headers: { 'Content-Type': 'text/event-stream' } });
  globalThis.fetch = async (u, o = {}) => {
    u = String(u); calls.push({ u: u.split('?')[0], body: o.body });
    if (u.includes('graph.facebook.com')) {
      if (u.includes('debug_token')) return Response.json({ data: { scopes: fbScopes, expires_at: 0 } });
      if (u.includes('/me?')) return Response.json({ id: 'PAGE9', name: 'Bleeding debts 316', instagram_business_account: { id: 'IG9', username: 'd.i.p.8one.official' } });
      return Response.json({ id: 'SHOULD-NOT-POST' });
    }
    if (u.includes('graph.threads.net')) return u.includes('refresh_access_token') ? Response.json({ access_token: 'THrenewedKEY0000000000', expires_in: 5184000 }) : Response.json({ id: 'TH1' });
    if (u.includes('bsky.social')) return u.endsWith('createSession') ? Response.json({ accessJwt: 'jwt', did: 'did:plc:band', handle: 'band.bsky.social' }) : u.endsWith('uploadBlob') ? Response.json({ blob: { ref: 'b' } }) : Response.json({ uri: 'at://did:plc:band/app.bsky.feed.post/1' });
    if (u.includes('cdn.example/gone')) return new Response('', { status: 404 });
    if (u.startsWith('https://backend.composio.dev')) {
      const slug = u.split('/tools/execute/')[1];
      const data = { INSTAGRAM_GET_USER_INFO: { id: 'IGC' }, INSTAGRAM_POST_IG_USER_MEDIA: { id: 'CONTC' }, INSTAGRAM_POST_IG_USER_MEDIA_PUBLISH: { id: 'IGPOSTC' }, FACEBOOK_LIST_MANAGED_PAGES: { data: [{ id: 'P1', name: 'Bleeding Debts 316' }] }, FACEBOOK_CREATE_PHOTO_POST: { id: 'FBC' }, INSTAGRAM_GET_IG_USER_MEDIA: { data: [] } }[slug];
      return Response.json(data ? { successful: true, data } : { successful: false, error: 'unknown tool' });
    }
    if (u.startsWith('https://connect.composio.dev/mcp')) {
      const b = JSON.parse(o.body);
      if (b.params.name === 'COMPOSIO_MANAGE_CONNECTIONS') return sse({ successful: true, data: { results: { metricool_mcp: { accounts: [{ id: 'mc_a', status: 'ACTIVE', is_default: true }] } } } });
      const tool = b.params.arguments.tools[0];
      // the live GET_SCHEDULED_POSTS schema (Dec 2026): brandId string, fromDate/toDate ISO datetimes with offset, timezone; no blogId/start/end
      if (tool.tool_slug === 'METRICOOL_MCP_GET_SCHEDULED_POSTS') {
        const a = tool.arguments || {}, isoOff = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d[+-]\d\d:\d\d$/;
        if (mcDown || typeof a.brandId !== 'string' || !isoOff.test(a.fromDate || '') || !isoOff.test(a.toDate || '') || !a.timezone || 'blogId' in a || 'start' in a || 'end' in a) return sse({ successful: true, data: { results: [{ tool_slug: tool.tool_slug, response: { successful: false, error: 'Invalid request data: brandId, fromDate, toDate required' } }] } });
      }
      const data = { METRICOOL_MCP_GET_BRAND_SETTINGS: { data: [{ id: 8106502, label: 'Bleeding debts 316', timezone: 'Europe/Bucharest', networksData: { tiktokData: 'band', youtubeData: 'UCA4' } }] }, METRICOOL_MCP_CREATE_SCHEDULED_POST: { data: { id: 'MCX1' } }, METRICOOL_MCP_GET_SCHEDULED_POSTS: { data: mcRows } }[tool.tool_slug];
      return sse({ successful: true, data: { results: [{ tool_slug: tool.tool_slug, response: data ? { successful: true, data } : { successful: false, error: 'unknown' } }] } });
    }
    return realFetch(u, o);
  };
  const meta = await import(path.join(root, 'worker/meta.js'));
  const th = await import(path.join(root, 'worker/threads.js'));
  const { withKeys } = await import(path.join(root, 'worker/keys.js'));
  const igf = await import(path.join(root, 'worker/igfeatures.js'));
  const past = () => new Date(Date.now() - 6e4).toISOString();
  const graphPosts = () => calls.filter((c) => /graph\.facebook\.com\/.*\/(feed|photos|videos|media|media_publish)$/.test(c.u));
  try {
    // ---- A1: Meta key that can read but not post ----
    ok(meta.META_SCOPES.split(',').includes('publish_video') && ['(#100) No permission to publish the video', '(#200) Permissions error', '(#10) Application does not have permission for this action', 'Meta key cannot post: missing pages_manage_posts', 'missing publish_video'].every((m) => meta.AUTH_ERROR.test(m)), 'publish_video is not asked for, or Meta permission errors are not treated as auth problems');
    ok(!['(#100) Invalid parameter', '(#100) The aspect ratio is not supported.', '(#100) Param message must be at most 63206 characters', '(#10) This content is not available'].some((m) => meta.AUTH_ERROR.test(m)), 'A plain Meta (#100)/(#10) content error is treated as an auth wait (it would end skipped and the item marked published)');
    const e1 = env(); Object.assign(e1, { META_PAGE_TOKEN: 'readonly-page-key-A1', META_APP_ID: '1', META_APP_SECRET: 's' });
    const info = await meta.metaInfo(e1); // the key check (cached for the hour, as in production)
    ok(info.canPost === false && info.missing.includes('pages_manage_posts'), `The key check does not see the missing posting permission (${JSON.stringify(info)})`);
    await e1.WALL.put('studio', JSON.stringify([{ id: 'a1', text: 'A plain update from the band.', media: { url: 'https://claude-coding.bleedingdebts316.workers.dev/_astro/x.jpg', type: 'image' }, platforms: ['facebook', 'instagram'], when: past(), status: 'queued', results: {} }]));
    calls.length = 0;
    for (let i = 0; i < 3; i++) await meta.courier(e1);
    let it = (await e1.WALL.get('studio', 'json'))[0];
    ok(!calls.some((c) => c.u.includes('graph.facebook.com')), `A key that cannot post still called the Graph API (${calls.map((c) => c.u).join(' ')})`);
    ok(it.status === 'queued' && ['facebook', 'instagram'].every((p) => it.results[p]?.auth && it.results[p].tries === 0 && new RegExp(`Meta key cannot post: missing ${meta.PLATFORM_SCOPE[p]}`).test(it.results[p].error)), `A read-only Meta key burned tries or was not marked auth (${JSON.stringify(it.results)})`);
    // per platform: a key with only pages_manage_posts posts on Facebook, Instagram waits (and the other way round)
    fbScopes = ['pages_manage_posts'];
    const e1f = env(); Object.assign(e1f, { META_PAGE_TOKEN: 'fbonly-page-key-A1', META_APP_ID: '1', META_APP_SECRET: 's' });
    await meta.metaInfo(e1f);
    await e1f.WALL.put('studio', JSON.stringify([{ id: 'a1f', text: 'A plain update from the band.', media: { url: 'https://claude-coding.bleedingdebts316.workers.dev/_astro/x.jpg', type: 'image' }, platforms: ['facebook', 'instagram'], when: past(), status: 'queued', results: {} }]));
    calls.length = 0; await meta.courier(e1f);
    it = (await e1f.WALL.get('studio', 'json'))[0];
    ok(it.results.facebook?.ok && it.results.instagram?.auth && it.results.instagram.tries === 0 && /instagram_content_publish/.test(it.results.instagram.error) && !calls.some((c) => /IG9\/media/.test(c.u)) && calls.some((c) => /PAGE9\/photos$/.test(c.u)), `A Facebook-only key did not post on Facebook while Instagram waits (${JSON.stringify(it.results)})`);
    fbScopes = ['instagram_content_publish'];
    const e1i = env(); Object.assign(e1i, { META_PAGE_TOKEN: 'igonly-page-key-A1', META_APP_ID: '1', META_APP_SECRET: 's' });
    await meta.metaInfo(e1i);
    await e1i.WALL.put('studio', JSON.stringify([{ id: 'a1i', text: 'A plain update from the band.', media: { url: 'https://claude-coding.bleedingdebts316.workers.dev/_astro/x.jpg', type: 'image' }, platforms: ['facebook', 'instagram'], when: past(), status: 'queued', results: {} }]));
    calls.length = 0; await meta.courier(e1i);
    it = (await e1i.WALL.get('studio', 'json'))[0];
    ok(it.results.instagram?.ok && it.results.facebook?.auth && it.results.facebook.tries === 0 && /pages_manage_posts/.test(it.results.facebook.error) && calls.some((c) => /IG9\/media_publish$/.test(c.u)) && !calls.some((c) => /PAGE9\/(photos|feed|videos)$/.test(c.u)), `An Instagram-only key did not post on Instagram while Facebook waits (${JSON.stringify(it.results)})`);
    // an Instagram-only key with Composio connected for Instagram: Instagram stays direct (it can post there)
    const e1c = env(); Object.assign(e1c, { META_PAGE_TOKEN: 'igonly-page-key-A1', META_APP_ID: '1', META_APP_SECRET: 's', COMPOSIO_API_KEY: 'ak_test' });
    await e1c.WALL.put('composio-accounts', JSON.stringify({ t: Date.now(), byToolkit: { instagram: { id: 'ca1' } } }));
    await e1c.WALL.put('studio', JSON.stringify([{ id: 'a1c', text: 'A plain update from the band.', media: { url: 'https://claude-coding.bleedingdebts316.workers.dev/_astro/x.jpg', type: 'image' }, ig: { alt: ['The band on stage'], firstComment: 'Which line hit you first?' }, platforms: ['instagram'], when: past(), status: 'queued', results: {} }]));
    calls.length = 0; await meta.courier(e1c);
    it = (await e1c.WALL.get('studio', 'json'))[0];
    ok(it.results.instagram?.ok && calls.some((c) => /IG9\/media_publish$/.test(c.u)) && !calls.some((c) => c.u.endsWith('INSTAGRAM_POST_IG_USER_MEDIA')), `An Instagram-capable key was routed to Composio because Facebook rights are missing (${JSON.stringify(it.results)})`);
    // a key without publish_video is ACCEPTED (Keys box and one-tap connect); photos go, a Facebook video waits (auth) without a request
    fbScopes = ['pages_show_list', 'pages_manage_posts', 'pages_read_engagement', 'instagram_basic', 'instagram_content_publish'];
    const up = await meta.upgradeMeta({ META_APP_ID: '1', META_APP_SECRET: 's' }, 'novideo-user-key');
    ok(up.canVideo === false && up.notes.some((n) => /Facebook videos will wait until the key has publish_video/.test(n)), `A key without publish_video was refused or not warned about (${JSON.stringify({ ...up, token: '…' })})`);
    const ekb = env(); Object.assign(ekb, { META_APP_ID: '1', META_APP_SECRET: 's' });
    const kbr = await (await F(ekb, '/api/fans/admin/keys', 'POST', JSON.stringify({ platform: 'meta', value: 'novideo-user-key' }), admin)).json();
    ok(!kbr.error && /publish_video/.test(kbr.status || '') && (await ekb.WALL.get('keys', 'json'))?.metaCanVideo === false, `The Keys box refuses a key without publish_video or does not keep canVideo=false (${JSON.stringify(kbr)})`);
    const e1v = env(); Object.assign(e1v, { META_PAGE_TOKEN: 'novideo-page-key-A1', META_APP_ID: '1', META_APP_SECRET: 's' });
    await meta.metaInfo(e1v);
    await e1v.WALL.put('studio', JSON.stringify([{ id: 'a1v', text: 'The riff, in motion.', media: { url: 'https://cdn.example/r.mp4', type: 'video' }, platforms: ['facebook'], when: past(), status: 'queued', results: {} }, { id: 'a1p', text: 'A plain update from the band.', media: { url: 'https://claude-coding.bleedingdebts316.workers.dev/_astro/x.jpg', type: 'image' }, platforms: ['facebook'], when: past(), status: 'queued', results: {} }]));
    calls.length = 0; await meta.courier(e1v); await meta.courier(e1v);
    const lv = await e1v.WALL.get('studio', 'json'); it = lv[0];
    ok(!calls.some((c) => /\/videos$/.test(c.u)) && it.results.facebook?.auth && it.results.facebook.tries === 0 && /publish_video/.test(it.results.facebook.error), `A Facebook video was sent without publish_video (${JSON.stringify(it.results)})`);
    ok(lv[1].results.facebook?.ok && calls.some((c) => /PAGE9\/photos$/.test(c.u)), `A Facebook photo did not go out with a key that only lacks publish_video (${JSON.stringify(lv[1].results)})`);
    // Composio has Facebook + Instagram: both go there, even with Instagram features that normally need the direct key
    fbScopes = ['pages_show_list', 'instagram_basic'];
    const e2 = env(); Object.assign(e2, { META_PAGE_TOKEN: 'readonly-page-key-A1', META_APP_ID: '1', META_APP_SECRET: 's', COMPOSIO_API_KEY: 'ak_test' });
    await e2.WALL.put('composio-accounts', JSON.stringify({ t: Date.now(), byToolkit: { instagram: { id: 'ca1' }, facebook: { id: 'ca2' } } }));
    await e2.WALL.put('studio', JSON.stringify([{ id: 'a2', text: 'A plain update from the band.', media: { url: 'https://claude-coding.bleedingdebts316.workers.dev/_astro/x.jpg', type: 'image' }, ig: { alt: ['The band on stage'], firstComment: 'Which line hit you first?' }, platforms: ['instagram', 'facebook'], when: past(), status: 'queued', results: {} }]));
    calls.length = 0; await meta.courier(e2);
    it = (await e2.WALL.get('studio', 'json'))[0];
    ok(it.status === 'published' && it.results.instagram?.ok && it.results.facebook?.ok && !graphPosts().length && calls.some((c) => c.u.endsWith('INSTAGRAM_POST_IG_USER_MEDIA')) && calls.some((c) => c.u.endsWith('FACEBOOK_CREATE_PHOTO_POST')), `With a read-only key the Courier did not use Composio (${JSON.stringify(it.results)})`);
    ok(it.results.instagram.features?.dropped?.some((d) => /cannot post/.test(d)), 'The Studio does not say why Instagram features were dropped (read-only direct key)');
    // GROW-11: Composio's Instagram tool takes alt text, reel covers, collaborators and stories (schema checked 23 Dec):
    // they go through it typed; only the first comment (and trial reels, carousel-slide alt) stay direct-only
    const czArgs = (slug) => calls.filter((c) => c.u.endsWith(slug)).map((c) => JSON.parse(c.body).arguments);
    ok(czArgs('INSTAGRAM_POST_IG_USER_MEDIA')[0]?.alt_text === 'The band on stage' && !it.results.instagram.features.dropped.some((d) => /^alt text/.test(d)) && it.results.instagram.features.dropped.some((d) => /^first comment/.test(d)), `Alt text was not sent through Composio, or the first comment was not named as dropped (${JSON.stringify(it.results.instagram.features)})`);
    await e2.WALL.put('studio', JSON.stringify([{ id: 'a2s', text: 'New reel from the band.', media: { url: 'https://claude-coding.bleedingdebts316.workers.dev/media/r.mp4', type: 'video' }, ig: { story: true, cover: 'https://claude-coding.bleedingdebts316.workers.dev/media/c.jpg', collaborators: ['@Rush.Drums', 'not a name!'] }, platforms: ['instagram'], when: past(), status: 'queued', results: {} }]));
    calls.length = 0; await meta.courier(e2);
    it = (await e2.WALL.get('studio', 'json'))[0];
    const boxes = czArgs('INSTAGRAM_POST_IG_USER_MEDIA'), reelBox = boxes.find((a) => a.media_type === 'REELS'), storyBox = boxes.find((a) => a.media_type === 'STORIES');
    ok(it.results.instagram?.ok && reelBox?.cover_url?.endsWith('/c.jpg') && reelBox.share_to_feed === true && JSON.stringify(reelBox.collaborators) === '["rush.drums"]', `A reel's cover, feed share or collaborators did not go through Composio typed (${JSON.stringify(reelBox)})`);
    ok(storyBox?.video_url?.endsWith('/r.mp4') && !('caption' in storyBox) && czArgs('INSTAGRAM_POST_IG_USER_MEDIA_PUBLISH').length === 2 && it.results.instagram.features?.used?.includes('story') && !it.results.instagram.features.dropped.some((d) => /story/.test(d)), `An Instagram story was not posted through Composio (${JSON.stringify(it.results.instagram)})`);
    // a story is an extra: with no room left in the wake-up it is named as waiting budget, never sent half-way
    const igf2 = await import(path.join(root, 'worker/igfeatures.js')), cz2 = await import(path.join(root, 'worker/composio.js'));
    const tight = igf2.meter(0); tight.used = 0; calls.length = 0;
    const rs = await cz2.publishVia(e2, 'instagram', { id: 's2', text: 'x', media: { url: 'https://claude-coding.bleedingdebts316.workers.dev/_astro/x.jpg', type: 'image' }, ig: { story: true } }, { meter: tight });
    ok(rs.id && !czArgs('INSTAGRAM_POST_IG_USER_MEDIA').some((a) => a.media_type === 'STORIES') && rs.dropped?.some((d) => /^story \(request budget/.test(d)), `A story went out without room in the request budget, or was not named (${JSON.stringify(rs)})`);
    const trialCz = await cz2.publishVia(e2, 'instagram', { id: 's3', text: 'x', media: { url: 'https://claude-coding.bleedingdebts316.workers.dev/media/r.mp4', type: 'video' }, ig: { trial: { graduation_strategy: 'MANUAL' } } }, { meter: igf2.meter(40) }).then(() => 'sent', (e) => String(e.message));
    ok(/direct Instagram route/.test(trialCz), `publishVia sent a trial reel through Composio (${trialCz})`);
    calls.length = 0;
    const rn = await cz2.publishVia(e2, 'instagram', { id: 's4', text: 'x', media: { url: 'https://claude-coding.bleedingdebts316.workers.dev/_astro/x.jpg', type: 'image' }, ig: { story: true } });
    ok(!czArgs('INSTAGRAM_POST_IG_USER_MEDIA').some((a) => a.media_type === 'STORIES') && rn.dropped?.length, 'A story went out with no request meter at all');
    ok(igf2.directOnly({ media: { type: 'image' }, ig: { alt: ['a'], story: true, cover: 'c', collaborators: ['x'] } }).length === 0 && igf2.directOnly({ media: { type: 'carousel', urls: ['a', 'b'] }, ig: { alt: ['a'] } }).includes('alt text') && igf2.directOnly({ ig: { trial: { graduation_strategy: 'MANUAL' } } }).includes('trial reel'), 'directOnly() still sends Composio-capable features to the direct route, or lost a direct-only one');

    // ---- A2: one Threads token source ----
    const e3 = env(); e3.THREADS_TOKEN = 'THenvSECRET00000000000';
    let s = await th.threadsSource(e3);
    ok(s.source === 'env' && s.token === 'THenvSECRET00000000000', `The Threads secret alone is not used (${s.source})`);
    await e3.WALL.put('keys', JSON.stringify({ threads: 'THsavedKEY000000000000', threadsAt: new Date(Date.now() - 2 * 864e5).toISOString() }));
    s = await th.threadsSource(await withKeys(e3));
    ok(s.source === 'keys' && s.token === 'THsavedKEY000000000000', `A saved Threads key does not beat the undated secret (${s.source})`);
    s = await th.threadsSource({ ...(await withKeys(e3)), THREADS_TOKEN_AT: new Date(Date.now() - 864e5).toISOString() });
    ok(s.source === 'env' && s.token === 'THenvSECRET00000000000', `A newer (dated) secret does not beat an older saved key (${s.source})`);
    const mark = await th.tokenMark('THsavedKEY000000000000');
    await e3.WALL.put('threads-token', JSON.stringify({ token: 'THrefreshedKEY00000000', at: new Date(Date.now() - 864e5).toISOString(), src: mark }));
    s = await th.threadsSource(await withKeys(e3));
    ok(s.source === 'kv-refreshed' && s.token === 'THrefreshedKEY00000000', `A key refreshed from the saved key is not used (${s.source})`);
    await e3.WALL.put('threads-token', JSON.stringify({ token: 'THoldREFRESHED00000000', at: new Date().toISOString(), src: await th.tokenMark('THanOLDkey000000000000') }));
    const ek = await withKeys(e3);
    s = await th.threadsSource(ek);
    ok(s.source === 'keys' && s.token === 'THsavedKEY000000000000' && /different key/.test(s.stale || ''), `A refreshed key from an older key still overrides the saved one (${s.source})`);
    calls.length = 0;
    const lr = await th.refreshThreadsLogged(ek);
    ok(lr.outcome === 'skipped (fresh)' && (await e3.WALL.get('threads-refresh', 'json'))?.outcome === 'skipped (fresh)' && !(await e3.WALL.get('threads-token', 'json')) && !calls.some((c) => c.u.includes('threads.net')), `A fresh key is renewed, the stale refreshed key kept, or "skipped (fresh)" not recorded (${JSON.stringify(lr)})`);
    await e3.WALL.put('keys', JSON.stringify({ threads: 'THsavedKEY000000000000', threadsAt: new Date(Date.now() - 40 * 864e5).toISOString() }));
    const lr2 = await th.refreshThreadsLogged(await withKeys(e3));
    const kvt = await e3.WALL.get('threads-token', 'json');
    ok(lr2.outcome === 'renewed' && kvt?.token === 'THrenewedKEY0000000000' && kvt.src === mark && /^[0-9a-f]{12}$/.test(kvt.src) && !JSON.stringify(kvt).includes('THsavedKEY') && (await e3.WALL.get('threads-refresh', 'json'))?.outcome === 'renewed', `The renewal does not record its source mark (or stores the source key) (${JSON.stringify(kvt && { ...kvt, token: '…' })})`);
    s = await th.threadsSource(await withKeys(e3));
    ok(s.source === 'kv-refreshed' && s.token === 'THrenewedKEY0000000000', 'The renewed key is not used next');
    // an old unmarked refreshed key does not beat a secret rotated after it (THREADS_TOKEN_AT newer)
    const e3l = env(); e3l.THREADS_TOKEN = 'THrotatedSECRET0000000'; e3l.THREADS_TOKEN_AT = new Date(Date.now() - 864e5).toISOString();
    await e3l.WALL.put('keys', JSON.stringify({ threads: 'THoldSAVED000000000000' }));
    await e3l.WALL.put('threads-token', JSON.stringify({ token: 'THlegacyREFRESHED00000', at: new Date(Date.now() - 5 * 864e5).toISOString() }));
    s = await th.threadsSource(await withKeys(e3l));
    ok(s.source === 'env' && s.token === 'THrotatedSECRET0000000' && s.stale, `An old unmarked refreshed key beats a rotated secret (${s.source})`);
    delete e3l.THREADS_TOKEN_AT; await e3l.WALL.put('keys', JSON.stringify({ threads: 'THresavedKEY0000000000', threadsAt: new Date(Date.now() - 864e5).toISOString() }));
    s = await th.threadsSource(await withKeys(e3l));
    ok(s.source === 'keys' && s.token === 'THresavedKEY0000000000' && s.stale, `An old unmarked refreshed key beats a re-saved key (${s.source})`);
    // 🔎 token shape: source, length, prefix class, whitespace; never the value; admin only
    e3.META_PAGE_TOKEN = 'EAAmetaPAGEkey0000000';
    await e3.WALL.put('keys', JSON.stringify({ threads: 'THsavedKEY000000000000 \n', threadsAt: new Date(Date.now() - 40 * 864e5).toISOString() }));
    const tsr = await F(e3, '/api/fans/admin/token-shape', 'POST', '{}', admin);
    const tsb = await tsr.text(); const ts = JSON.parse(tsb);
    ok(tsr.status === 200 && ts.meta?.source === 'env' && ts.meta.prefixClass === 'EAA' && ts.meta.length === 21 && ts.threads?.source === 'kv-refreshed' && ts.threads.prefixClass === 'TH' && ts.threads.candidates?.keys?.hasWhitespace === true && ts.threads.candidates.env?.source === 'env' && ts.bluesky?.source === 'none', `The token shape report is wrong (${tsb.slice(0, 300)})`);
    ok(!['THsavedKEY', 'THrenewedKEY', 'THenvSECRET', 'EAAmetaPAGEkey', mark].some((v) => tsb.includes(v)) && !/"(token|value|raw|src)"/.test(tsb), 'The token shape report leaks a key, a part of it or its mark');
    ok((await F(e3, '/api/fans/admin/token-shape', 'POST', '{}', {})).status === 401, 'The token shape report is open without the admin key');
    // Courier: no Threads key and no X keys → both skipped with the auth reason, no request, not a failure
    const e4 = env(); Object.assign(e4, { BSKY_HANDLE: 'band.bsky.social', BSKY_APP_PASSWORD: 'pw' });
    await e4.WALL.put('studio', JSON.stringify([{ id: 'a4', text: 'A plain update from the band.', media: null, platforms: ['threads', 'x', 'bluesky'], when: past(), status: 'queued', results: {} }]));
    calls.length = 0; const c4 = await meta.courier(e4);
    it = (await e4.WALL.get('studio', 'json'))[0];
    ok(c4.ok && ['threads', 'x'].every((p) => it.results[p]?.skipped && it.results[p].auth && /not connected/.test(it.results[p].error) && !it.results[p].tries) && it.results.bluesky?.ok && !calls.some((c) => /threads\.net|api\.x\.com|api\.twitter\.com/.test(c.u)), `Threads/X without keys were not skipped cleanly with an auth reason (${c4.summary}: ${JSON.stringify(it.results)})`);

    // ---- A3: Bluesky image preflight ----
    ok(igf.isOwnHost({ SITE_URL: 'https://bleedingdebts316.com' }, 'www.bleedingdebts316.com') && igf.isOwnHost({}, 'claude-coding.bleedingdebts316.workers.dev') && !igf.isOwnHost({ SITE_URL: 'https://bleedingdebts316.com' }, 'evil.example'), 'The site\'s own custom domain (and www.) is not recognised as its own host');
    const e6 = env(); Object.assign(e6, { BSKY_HANDLE: 'band.bsky.social', BSKY_APP_PASSWORD: 'pw', SITE_URL: 'https://bleedingdebts316.com' });
    const reelA3 = { text: 'the riff hits at 0:03.\n#bleedingdebts316', media: { type: 'video', url: 'https://cdn.example/r.mp4' }, platforms: ['bluesky'], status: 'queued', results: {} };
    // the poster exists but Bluesky loads the cover first, and the cover is missing → held for the COVER
    await e6.WALL.put('studio', JSON.stringify([{ ...reelA3, id: 'b1', when: past(), poster: 'https://claude-coding.bleedingdebts316.workers.dev/reels/motlab-launch.jpg', ig: { cover: 'https://claude-coding.bleedingdebts316.workers.dev/reels/no-such-cover.jpg' } }]));
    calls.length = 0; await meta.courier(e6);
    it = (await e6.WALL.get('studio', 'json'))[0];
    ok(it.status === 'held' && /no-such-cover\.jpg/.test(it.held?.issues?.[0] || '') && !calls.some((c) => c.u.includes('bsky.social')), `The preflight checked the poster instead of the cover Bluesky uses (${it.status} ${JSON.stringify(it.held)})`);
    // the custom domain (www.) is read from the site's own files: no outside request, a missing file holds the post
    await e6.WALL.put('studio', JSON.stringify([{ ...reelA3, id: 'b2', when: past(), poster: 'https://www.bleedingdebts316.com/reels/no-such-poster2.jpg' }]));
    calls.length = 0; await meta.courier(e6);
    it = (await e6.WALL.get('studio', 'json'))[0];
    ok(it.status === 'held' && /no-such-poster2\.jpg/.test(it.held?.issues?.[0] || '') && !calls.some((c) => c.u.includes('bleedingdebts316.com')), `A poster on the custom domain was fetched from outside or not checked (${it.status}; ${calls.map((c) => c.u).join(' ')})`);
    await e6.WALL.put('studio', JSON.stringify([{ ...reelA3, id: 'b3', when: past(), poster: 'https://www.bleedingdebts316.com/reels/motlab-launch.jpg' }]));
    calls.length = 0; await meta.courier(e6);
    it = (await e6.WALL.get('studio', 'json'))[0];
    ok(it.results.bluesky?.ok && !calls.some((c) => c.u.includes('bleedingdebts316.com')), `A poster that exists on the custom domain did not go to Bluesky from the site's own files (${JSON.stringify(it.results)})`);
    // studio media covers are checked by their KV entry
    await e6.WALL.put('studio', JSON.stringify([{ ...reelA3, id: 'b4', when: past(), poster: 'https://claude-coding.bleedingdebts316.workers.dev/api/studio-media/nocover1' }]));
    await meta.courier(e6);
    ok((await e6.WALL.get('studio', 'json'))[0].status === 'held', 'A missing Studio upload used as the Bluesky image did not hold the post');
    await e6.WALL.put('smedia:okcover1', new Uint8Array([0xff, 0xd8, 0xff, 0xe0]), { metadata: { type: 'image/jpeg', size: 4 } });
    await e6.WALL.put('studio', JSON.stringify([{ ...reelA3, id: 'b5', when: past(), poster: 'https://claude-coding.bleedingdebts316.workers.dev/api/studio-media/okcover1' }]));
    await meta.courier(e6);
    it = (await e6.WALL.get('studio', 'json'))[0];
    ok(it.status !== 'held' && it.results.bluesky?.ok, `A Studio upload that exists was held as missing (${it.status} ${JSON.stringify(it.held || it.results)})`);
    // a missing EXTRA slide is dropped (named in the Studio), the post still goes with the others
    await e6.WALL.put('studio', JSON.stringify([{ id: 'b7', text: 'A plain update from the band.', media: { type: 'carousel', urls: ['https://claude-coding.bleedingdebts316.workers.dev/reels/motlab-launch.jpg', 'https://cdn.example/gone2.jpg'] }, platforms: ['bluesky'], when: past(), status: 'queued', results: {} }]));
    await meta.courier(e6);
    it = (await e6.WALL.get('studio', 'json'))[0];
    ok(it.results.bluesky?.ok && it.results.bluesky.features?.dropped?.some((d) => /slide 2 \(image missing\)/.test(d)), `A missing extra Bluesky slide skipped the whole post (${JSON.stringify(it.results)})`);
    // a photo that is gone when Bluesky loads it: Bluesky skipped with the reason, not a try, not a failure
    await e6.WALL.put('studio', JSON.stringify([{ id: 'b6', text: 'A plain update from the band.', media: { url: 'https://cdn.example/gone.jpg', type: 'image' }, platforms: ['bluesky'], when: past(), status: 'queued', results: {} }]));
    const c6 = await meta.courier(e6);
    it = (await e6.WALL.get('studio', 'json'))[0];
    ok(c6.ok && it.results.bluesky?.skipped && !it.results.bluesky.tries && /image missing \(404\)/.test(it.results.bluesky.error), `A 404 Bluesky image counted as a try (${c6.summary}: ${JSON.stringify(it.results)})`);

    // ---- A4: every Connection doctor run stores its report (first shift: every bot due, the budget full) ----
    const e7 = env(); Object.assign(e7, { BSKY_HANDLE: 'band.bsky.social', BSKY_APP_PASSWORD: 'pw', COMPOSIO_API_KEY: 'ak_broken' });
    const realF7 = globalThis.fetch; globalThis.fetch = async (u, o) => (String(u).startsWith('https://backend.composio.dev') ? Response.json({ error: { message: 'invalid key' } }, { status: 401 }) : realF7(u, o));
    let out7; try { out7 = await runBots(e7, 'https://x', {}); } finally { globalThis.fetch = realF7; }
    const conn7 = await e7.WALL.get('connections', 'json');
    ok(out7.results.connector?.date && out7.spent <= BUDGET && conn7?.date && conn7.report?.bluesky?.ok && conn7.report.composio?.ok === false, `A Connection doctor run did not store its report (${out7.results.connector?.summary}; ${JSON.stringify(conn7)})`);
    // a crash recorded by the doctor is its own Support card, never "… is disconnected / Reconnect"
    const e7c = env(); await e7c.WALL.put('connections', JSON.stringify({ date: new Date().toISOString(), report: {}, crash: 'The connection check crashed midway: boom' }));
    await e7c.WALL.put('bots', JSON.stringify({ results: Object.fromEntries(TEAM.filter(([n]) => n !== 'supportDesk').map(([n]) => [n, { date: new Date().toISOString(), ok: true, summary: 'x' }])) }));
    const o7c = await runBots(e7c, 'https://x', {});
    const cards7 = o7c.results.supportDesk?.cards ?? [];
    ok(cards7.some((c) => c.title === 'Connection check crashed') && !cards7.some((c) => /disconnected|doctor/i.test(c.title)), `A doctor crash became a "disconnected" card (${JSON.stringify(cards7.map((c) => c.title))})`);
    const e7b = env(); await runBots(e7b, 'https://x', {});
    ok((await e7b.WALL.get('connections', 'json'))?.date, 'The Connection doctor stores nothing when no account is connected (the Studio then shows no health at all)');

    // ---- A5: Metricool read-back (Composio Connect / MCP, mocked) ----
    const e8 = env(); e8.COMPOSIO_API_KEY = 'ck_test';
    const cz = await import(path.join(root, 'worker/composio.js'));
    const sent = await cz.publishVia(e8, 'tiktok', { text: 'The riff, in motion.\n#bleedingdebts316', media: { url: 'https://claude-coding.bleedingdebts316.workers.dev/reels/band-1.mp4', type: 'video' }, captions: {} });
    ok(sent.metricool?.id === 'MCX1' && sent.metricool.network === 'tiktok', `The Metricool post id is not kept (${JSON.stringify(sent)})`);
    const longAgo = new Date(Date.now() - 2 * 36e5).toISOString();
    const mcItem = (id, net) => ({ id, by: 'studio', text: 'The riff, in motion.', media: { url: 'https://claude-coding.bleedingdebts316.workers.dev/reels/band-1.mp4', type: 'video' }, platforms: [net], when: longAgo, status: 'published', results: { [net]: { ok: true, id: `MC-${id}`, via: 'metricool', at: longAgo, metricool: { id: `MC-${id}`, network: net, at: longAgo, status: 'scheduled' } } } });
    await e8.WALL.put('studio', JSON.stringify([mcItem('m1', 'tiktok'), mcItem('m2', 'youtube'), mcItem('m3', 'tiktok')]));
    mcRows = [{ id: 'MC-m1', providers: [{ network: 'tiktok', status: 'ERROR', detailedStatus: 'Video too short for TikTok' }] }, { id: 'MC-m2', providers: [{ network: 'youtube', status: 'PUBLISHED', publicUrl: 'https://youtube.com/shorts/abc' }] }];
    calls.length = 0;
    const c8 = await meta.courier(e8);
    const l8 = await e8.WALL.get('studio', 'json');
    const reads = calls.filter((c) => c.body && /METRICOOL_MCP_GET_SCHEDULED_POSTS/.test(c.body)).length;
    ok(reads === 1 && l8[0].results.tiktok?.ok === false && /Video too short/.test(l8[0].results.tiktok.error) && l8[0].results.tiktok.metricool?.final && l8[1].results.youtube?.ok && l8[1].results.youtube.metricool?.status === 'published' && l8[2].results.tiktok?.ok && !l8[2].results.tiktok.metricool?.final, `Metricool results are not read back with one call (${reads} reads; ${JSON.stringify(l8.map((x) => x.results))})`);
    ok(c8.ok === false && /Metricool could not publish/.test(c8.summary), `The Courier summary does not name the Metricool failure (${c8.summary})`);
    calls.length = 0; await meta.courier(e8);
    ok(calls.filter((c) => c.body && /METRICOOL_MCP_GET_SCHEDULED_POSTS/.test(c.body)).length === 1 && (await e8.WALL.get('studio', 'json'))[0].results.tiktok.ok === false, 'Final Metricool results are read again, or a failure is re-sent');
    // 23 Dec: Threads hand-offs are read back too; Metricool's account limit marks them failed and pauses the hub
    const e9 = env(); e9.COMPOSIO_API_KEY = 'ck_test';
    await e9.WALL.put('studio', JSON.stringify([mcItem('t1', 'threads')]));
    mcRows = [{ id: 'MC-t1', providers: [{ network: 'threads', status: 'ERROR', detailedStatus: 'You have reached your Metricool account limit.' }] }];
    const c9 = await meta.courier(e9);
    const l9 = await e9.WALL.get('studio', 'json');
    ok(l9[0].results.threads?.ok === false && /account limit/.test(l9[0].results.threads.error) && c9.ok === false, `A Threads hand-off Metricool refused still counts as reached (${JSON.stringify(l9[0].results)}; ${c9.summary})`);
    const paused = await cz.publishVia(e9, 'tiktok', { text: 'The riff, in motion.', media: { url: 'https://claude-coding.bleedingdebts316.workers.dev/reels/band-1.mp4', type: 'video' }, captions: {} });
    ok(/Metricool paused: the Metricool account limit/.test(paused.skipped || '') && !paused.metricool, `Hand-offs keep going to Metricool while its account limit lasts (${JSON.stringify(paused)})`);
    ok((await e9.WALL.get(cz.MC_PAUSE_KEY, 'json'))?.until === cz.nextMonthStart() && /^\d{4}-\d\d-01T00:00:00/.test(cz.nextMonthStart()), `Metricool's account limit pauses for a day instead of until the 1st (${JSON.stringify(await e9.WALL.get(cz.MC_PAUSE_KEY, 'json'))})`);
    // GROW-12: ONE Metricool post per Studio item carries every pending Metricool network (it counts once), and the
    // monthly budget (18, at most 5 a week) holds the rest back with the reason
    const e11 = env(); e11.COMPOSIO_API_KEY = 'ck_test';
    const reel = (id) => ({ id, text: 'The riff, in motion.', media: { url: 'https://claude-coding.bleedingdebts316.workers.dev/reels/band-1.mp4', type: 'video' }, platforms: ['tiktok', 'youtube'], captions: {}, results: {} });
    const r1 = reel('g1'); calls.length = 0;
    const t1 = await cz.publishVia(e11, 'tiktok', r1); r1.results.tiktok = { ok: true, ...t1 };
    const y1 = await cz.publishVia(e11, 'youtube', r1);
    const hand = calls.filter((c) => c.body && /METRICOOL_MCP_CREATE_SCHEDULED_POST/.test(c.body));
    const info0 = hand.length ? JSON.parse(JSON.parse(hand[0].body).params.arguments.tools[0].arguments.info) : {};
    const provs = (info0.providers ?? []).map((x) => x.network);
    ok(info0.autoPublish === true && info0.media?.length === 1, `The Metricool hand-off is not auto-published with the reel attached (${JSON.stringify(info0).slice(0, 160)})`);
    ok(hand.length === 1 && provs.join() === 'tiktok,youtube' && t1.metricool?.id === y1.metricool?.id && y1.metricool.network === 'youtube' && (await cz.metricoolBudget(e11)).used === 1, `One reel to TikTok + YouTube used ${hand.length} Metricool posts (${provs.join()}; ${JSON.stringify(y1)})`);
    // a network with its own caption, or one the Courier would not send to now, never rides along
    calls.length = 0;
    const own = { ...reel('g1b'), platforms: ['tiktok', 'threads'], captions: { threads: 'Short Threads line.' } };
    await cz.metricoolPost(e11, 'tiktok', own, own.text, ['tiktok', 'threads']);
    const notAllowed = reel('g1c');
    await cz.metricoolPost(e11, 'tiktok', notAllowed, notAllowed.text, ['tiktok', 'youtube'], ['tiktok']);
    const nets2 = calls.filter((c) => c.body && /METRICOOL_MCP_CREATE_SCHEDULED_POST/.test(c.body)).map((c) => JSON.parse(JSON.parse(c.body).params.arguments.tools[0].arguments.info).providers.map((x) => x.network).join());
    ok(nets2.join('|') === 'tiktok|tiktok', `A network with its own caption or outside the Courier's list rode along on the Metricool post (${nets2.join('|')})`);
    // the Courier: a horizontal reel never reaches YouTube Shorts through the combined post, and a later wake-up reuses
    // the saved hand-off instead of posting again
    await e11.WALL.put(cz.MC_MONTH_KEY, JSON.stringify({}));
    await e11.WALL.put('studio', JSON.stringify([{ ...reel('h1'), media: { ...reel('h1').media, vertical: false }, by: 'studio', when: new Date(Date.now() - 6e4).toISOString(), status: 'queued' }, { ...reel('h2'), text: 'Second riff, another angle.', by: 'studio', when: new Date(Date.now() - 6e4).toISOString(), status: 'queued' }]));
    calls.length = 0; await meta.courier(e11); await meta.courier(e11);
    let lh = await e11.WALL.get('studio', 'json');
    const posts = calls.filter((c) => c.body && /METRICOOL_MCP_CREATE_SCHEDULED_POST/.test(c.body)).map((c) => JSON.parse(JSON.parse(c.body).params.arguments.tools[0].arguments.info).providers.map((x) => x.network).join());
    ok(posts.length === 2 && posts.includes('tiktok') && posts.includes('tiktok,youtube') && lh[0].results.youtube?.skipped && lh[1].results.youtube?.ok, `Courier hand-offs: ${posts.join('|')} (${JSON.stringify(lh.map((x) => x.results))})`);
    delete lh[1].results.youtube; lh[1].status = 'queued'; await e11.WALL.put('studio', JSON.stringify(lh));
    calls.length = 0; await meta.courier(e11);
    lh = await e11.WALL.get('studio', 'json');
    ok(lh[1].results.youtube?.ok && !calls.some((c) => c.body && /METRICOOL_MCP_CREATE_SCHEDULED_POST/.test(c.body)), 'A later wake-up posted to Metricool again instead of reusing the item\'s hand-off');
    await e11.WALL.put(cz.MC_MONTH_KEY, JSON.stringify({ month: new Date().toISOString().slice(0, 7), used: 1, weeks: { [(await cz.metricoolBudget(e11)).week]: 1 } }));
    for (let k = 2; k <= 5; k++) await cz.publishVia(e11, 'tiktok', reel(`g${k}`));
    const over = await cz.publishVia(e11, 'tiktok', reel('g6'));
    ok(/Metricool budget used \(5\/18 this month, 5\/5 this week\)/.test(over.skipped || '') && (await cz.metricoolBudget(e11)).used === 5, `The weekly Metricool budget did not hold the 6th reel back (${JSON.stringify(over)})`);
    await e11.WALL.put(cz.MC_MONTH_KEY, JSON.stringify({ month: new Date().toISOString().slice(0, 7), used: 18, weeks: {} }));
    ok(/18\/18 this month/.test((await cz.publishVia(e11, 'tiktok', reel('g7'))).skipped || ''), 'The monthly Metricool budget (18) does not hold reels back');
    const e12 = env(); e12.COMPOSIO_API_KEY = 'ck_test'; const put12 = e12.WALL.put.bind(e12.WALL);
    e12.WALL.put = async (k, v, o) => { if (k === cz.MC_MONTH_KEY) throw new Error('KV down'); return put12(k, v, o); };
    const rk = reel('k1'), sk = await cz.publishVia(e12, 'tiktok', rk);
    ok(sk.metricool?.id && rk.mcHandoff?.id === sk.metricool.id, `A failed budget write threw away the Metricool hand-off (a retry would post again) (${JSON.stringify(sk)})`);
    await e11.WALL.put(cz.MC_MONTH_KEY, JSON.stringify({ month: '2000-01', used: 18, weeks: {} }));
    ok((await cz.metricoolBudget(e11)).left === 5, 'The Metricool budget does not start again in a new month');
    // a read-back that fails is named in the summary, never swallowed
    const e10 = env(); e10.COMPOSIO_API_KEY = 'ck_test';
    await e10.WALL.put('studio', JSON.stringify([mcItem('y1', 'youtube')]));
    mcDown = true; const c10 = await meta.courier(e10); mcDown = false;
    ok(/Metricool read-back failed/.test(c10.summary), `A failed Metricool read-back is swallowed (${c10.summary})`);
  } finally { globalThis.fetch = realFetch; }
});

// ---------- HG-5 git-host mesh: signed webhooks, replay, hop limit, breakers, drift watch (fixed clock) ----------
await t('git-host mesh', async () => {
  const ms = await import(path.join(root, 'worker/mesh.js'));
  const { createHmac } = await import('node:crypto');
  const NOW = Date.parse('2026-12-04T12:00:00Z'); // fixed clock: never depends on the time of day
  const A = 'a'.repeat(40), B = 'b'.repeat(40), C = 'c'.repeat(40);
  const me = (extra = {}) => ({ ...env(), MESH_GITLAB_TOKEN: 'gl-hook-token', MESH_CODEBERG_SECRET: 'cb-hook-secret', ...extra });
  const H = (e, host, body, headers = {}, method = 'POST') => ms.mesh(new Request(`https://x/api/mesh/hook/${host}`, { method, body: method === 'POST' ? body : undefined, headers }), e, `/api/mesh/hook/${host}`, { now: NOW });
  const push = (sha, ref = 'refs/heads/main') => JSON.stringify({ ref, after: sha, checkout_sha: sha });
  const sig = (body, secret = 'cb-hook-secret') => createHmac('sha256', secret).update(body).digest('hex');
  const gl = (id, token = 'gl-hook-token', more = {}) => ({ 'X-Gitlab-Token': token, 'X-Gitlab-Event': 'Push Hook', 'X-Gitlab-Event-UUID': id, ...more });
  const cb = (body, id, more = {}) => ({ 'X-Forgejo-Signature': sig(body), 'X-Forgejo-Event': 'push', 'X-Forgejo-Delivery': id, ...more });

  // 503 without secrets; unknown host never falls back; POST only
  const bare = env();
  ok((await H(bare, 'gitlab', push(A), gl('11111111-aaaa'))).status === 503, 'GitLab webhook without MESH_GITLAB_TOKEN does not answer 503');
  ok((await H(bare, 'codeberg', push(A), cb(push(A), '22222222-bbbb'))).status === 503, 'Codeberg webhook without MESH_CODEBERG_SECRET does not answer 503');
  ok((await H(me(), 'github', push(A), gl('33333333-cccc'))).status === 404, 'An unknown git host is not refused (it must never fall back to another route)');
  ok((await H(me(), 'gitlab', undefined, gl('33333333-dddd'), 'GET')).status === 405, 'The webhook accepts GET');

  // signatures
  const e1 = me();
  ok((await H(e1, 'gitlab', push(A), gl('44444444-0001', 'gl-hook-tokem'))).status === 401, 'A wrong GitLab token is accepted');
  ok((await H(e1, 'gitlab', push(A), gl('44444444-0002', 'gl-hook-token-longer'))).status === 401, 'A longer GitLab token is accepted');
  const body = push(B);
  ok((await H(e1, 'codeberg', body, { ...cb(body, '55555555-0001'), 'X-Forgejo-Signature': sig(body, 'other-secret') })).status === 401, 'A Forgejo signature made with another secret is accepted');
  ok((await H(e1, 'codeberg', push(C), cb(body, '55555555-0002'))).status === 401, 'A Forgejo signature for another body is accepted');
  ok((await H(e1, 'codeberg', body, { ...cb(body, '55555555-0003'), 'X-Forgejo-Signature': 'zz' })).status === 401, 'A malformed Forgejo signature is accepted');
  let res = await H(e1, 'codeberg', body, { 'X-Gitea-Signature': sig(body), 'X-Gitea-Event': 'push', 'X-Gitea-Delivery': '55555555-0004' });
  ok(res.status === 200 && (await res.json()).recorded === B.slice(0, 7), 'A valid Gitea-signed Codeberg push to main is not recorded');
  res = await H(e1, 'gitlab', push(A), gl('66666666-0001'));
  ok(res.status === 200 && (await res.json()).verifyNextRun === true, 'A valid GitLab push to main is not recorded');
  ok((await H(e1, 'gitlab', push(C, 'refs/heads/feature'), gl('66666666-0002'))).status === 202, 'A push to another branch is not ignored');
  // replay rejected (same delivery id, valid signature)
  ok((await H(e1, 'gitlab', push(A), gl('66666666-0001'))).status === 409, 'A replayed GitLab delivery is accepted');
  ok((await H(e1, 'codeberg', body, cb(body, '55555555-0004'))).status === 409, 'A replayed Forgejo delivery is accepted');
  ok((await H(e1, 'gitlab', push(A), { 'X-Gitlab-Token': 'gl-hook-token', 'X-Gitlab-Event': 'Push Hook' })).status === 400, 'A delivery without an id is accepted (replay guard bypass)');
  // timestamp window ±300 s
  ok((await H(e1, 'gitlab', push(A), gl('77777777-0001', 'gl-hook-token', { 'X-Webhook-Timestamp': String(NOW / 1000 - 301) }))).status === 401, 'A delivery older than 300 s is accepted');
  ok((await H(e1, 'gitlab', push(A), gl('77777777-0002', 'gl-hook-token', { 'X-Webhook-Timestamp': String(NOW / 1000 - 120) }))).status === 200, 'A delivery 120 s old is refused');
  // hop limit ≤ 2
  ok((await H(e1, 'gitlab', push(A), gl('88888888-0001', 'gl-hook-token', { 'x-supervisor-hop': '3' }))).status === 508, 'A third hop is accepted (loop guard)');
  ok((await H(e1, 'gitlab', push(A), gl('88888888-0002', 'gl-hook-token', { 'x-supervisor-hop': 'x' }))).status === 508, 'A malformed hop header is accepted');
  ok((await H(e1, 'gitlab', push(A), gl('88888888-0003', 'gl-hook-token', { 'x-supervisor-hop': '2' }))).status === 200, 'Two hops are refused');
  // the memory layer of the storage adapter keeps the replay guard too
  const e0 = { MESH_GITLAB_TOKEN: 'gl-hook-token' };
  ok((await H(e0, 'gitlab', push(A), gl('99999999-mem1'))).status === 200 && (await H(e0, 'gitlab', push(A), gl('99999999-mem1'))).status === 409, 'Replay guard fails on the memory storage layer');
  ok(ms.meshStore(e0).kind === 'memory' && ms.meshStore({ WALL: makeKV() }).kind === 'kv', 'The storage adapter does not fall back D1 → KV → memory');

  // admin status
  ok((await ms.mesh(new Request('https://x/api/mesh/status'), e1, '/api/mesh/status')).status === 401, 'Mesh status is readable without the admin key');
  const s1 = await (await ms.mesh(new Request('https://x/api/mesh/status', { headers: admin }), e1, '/api/mesh/status', { now: NOW })).json();
  ok(s1.pending?.sha === A && s1.lastWebhook?.host === 'gitlab' && s1.webhooks.gitlab && s1.hosts.gitlab.status === 'not configured' && s1.hosts.codeberg.breaker.state === 'closed', `Mesh status shape is wrong (${JSON.stringify(s1).slice(0, 200)})`);

  // breaker closed → open → half-open (unit)
  let b = ms.newBreaker();
  b = ms.breakerRecord(b, false, NOW); b = ms.breakerRecord(b, false, NOW);
  ok(b.state === 'closed' && ms.breakerAllow(b, NOW).allow, 'The breaker opens before 3 failures');
  b = ms.breakerRecord(b, false, NOW);
  ok(b.state === 'open' && !ms.breakerAllow(b, NOW + 59 * 6e4).allow, 'The breaker does not open after 3 failures');
  const half = ms.breakerAllow(b, NOW + 61 * 6e4);
  ok(half.allow && half.b.state === 'half-open', 'The breaker does not turn half-open after 1 h');
  ok(ms.breakerRecord(half.b, false, NOW + 61 * 6e4).state === 'open' && ms.breakerRecord(half.b, true, NOW).state === 'closed', 'A half-open probe does not reopen or close the breaker');

  // drift watch (TEAM bot)
  const team = TEAM.find(([n]) => n === 'meshWatch');
  ok(team && team[1] >= 8 && team[2] <= 3, 'meshWatch is not in TEAM with a cooldown ≥ 8 h and ≤ 3 requests');
  const realF = globalThis.fetch;
  const hits = [];
  let cbAnswer = () => Response.json({ commit: { id: B, timestamp: new Date(NOW - 60 * 6e4).toISOString() } });
  const glAnswer = () => Response.json({ commit: { id: B, committed_date: new Date(NOW - 60 * 6e4).toISOString() } });
  globalThis.fetch = async (u, o = {}) => {
    u = String(u); hits.push({ u, h: o.headers ?? {} });
    if (u.includes('codeberg.org')) return cbAnswer();
    if (u.includes('gitlab.com')) return glAnswer();
    return Response.json({});
  };
  const ver = (commit) => ({ fetch: async (rq) => (new URL(rq.url).pathname === '/version.json' ? Response.json({ commit, short: commit.slice(0, 7), built: '2026-12-04T10:00:00Z' }) : new Response('', { status: 404 })) });
  try {
    // GitLab "not configured" without a read token: no call, no breaker count, Codeberg stands in
    // an old commit (dated 60 min ago) seen for the first time: drift counts from now, no instant alert
    const e2 = me({ ASSETS: ver(A) });
    let o = await ms.meshWatch(e2, { now: NOW - 60 * 6e4 });
    ok(!o.drift.alert && o.drift.minutes === 0, `An old commit seen for the first time raises a drift alert (${JSON.stringify(o.drift)})`);
    hits.length = 0;
    o = await ms.meshWatch(e2, { now: NOW });
    ok(!hits.some((x) => x.u.includes('gitlab.com')) && o.hosts.gitlab.status === 'not configured', 'GitLab is called or not reported "not configured" without MESH_GITLAB_READ_TOKEN');
    ok(hits.filter((x) => x.u.includes('codeberg.org')).length === 1, 'The drift watch makes more than one Codeberg call');
    // drift: live A ≠ main B for 60 min > 40 → alert on the desk
    ok(o.ok === false && o.drift.alert && o.drift.minutes === 60 && /mirror lag/.test(((await e2.WALL.get('claude-desk', 'json')) ?? []).map((j) => j.text).join(' ')), `Drift alert missing when live ≠ main for 60 min (${JSON.stringify(o.drift)})`);
    ok(((await e2.WALL.get('claude-desk', 'json')) ?? []).some((j) => j.id === `mesh-drift-${B.slice(0, 7)}`), 'The drift alert is not filed on the Claude desk');
    const sb = await ms.meshStatus(e2, NOW);
    ok(sb.hosts.gitlab.breaker.fails === 0 && sb.hosts.gitlab.status === 'not configured', 'GitLab "not configured" counts in the breaker');
    // under 40 min: no alert
    cbAnswer = () => Response.json({ commit: { id: C, timestamp: new Date(NOW - 10 * 6e4).toISOString() } });
    const e10 = me({ ASSETS: ver(A) });
    await ms.meshWatch(e10, { now: NOW - 10 * 6e4 });
    o = await ms.meshWatch(e10, { now: NOW });
    ok(o.ok && !o.drift.alert && o.drift.minutes === 10, 'A 10-minute drift raises an alert (grace is 40 min)');
    // live = main: calm
    o = await ms.meshWatch(me({ ASSETS: ver(C) }), { now: NOW });
    ok(o.ok && !o.drift.alert && o.drift.minutes === 0, 'live = main reports drift');
    // with a read token: GitLab is read with PRIVATE-TOKEN; mirror lag > 40 min alerts
    hits.length = 0;
    cbAnswer = () => Response.json({ commit: { id: C, timestamp: new Date(NOW - 90 * 6e4).toISOString() } });
    const eM = me({ ASSETS: ver(B), MESH_GITLAB_READ_TOKEN: 'read-only' });
    await ms.meshWatch(eM, { now: NOW - 90 * 6e4 });
    hits.length = 0;
    o = await ms.meshWatch(eM, { now: NOW });
    const glCall = hits.find((x) => x.u.includes('gitlab.com'));
    ok(glCall && glCall.h['PRIVATE-TOKEN'] === 'read-only' && hits.length === 2, 'GitLab is not read with the PRIVATE-TOKEN header, or the run makes more than 2 outside calls');
    ok(o.mirror.alert && !o.drift.alert && o.ok === false, `Mirror lag over 40 min is not reported (${JSON.stringify(o.mirror)})`);
    // breaker integration: Codeberg down 3 times → open → skipped → half-open probe after 1 h closes it
    hits.length = 0;
    cbAnswer = () => new Response('down', { status: 502 });
    const e4 = me({ ASSETS: ver(B) });
    for (let i = 0; i < 3; i++) await ms.meshWatch(e4, { now: NOW + i * 6e4 });
    ok((await ms.meshStatus(e4, NOW)).hosts.codeberg.breaker.state === 'open' && hits.length === 3, 'Three Codeberg failures do not open its breaker');
    o = await ms.meshWatch(e4, { now: NOW + 10 * 6e4 });
    ok(hits.length === 3 && o.hosts.codeberg.status === 'skipped (breaker open)', 'An open breaker still spends a request');
    cbAnswer = () => Response.json({ commit: { id: B, timestamp: new Date(NOW).toISOString() } });
    o = await ms.meshWatch(e4, { now: NOW + 2 * 36e5 });
    ok(hits.length === 4 && o.hosts.codeberg.status === 'ok' && (await ms.meshStatus(e4, NOW)).hosts.codeberg.breaker.state === 'closed', 'The half-open probe does not close the breaker');
    // a main push webhook flags the post-deploy verification, filed once that commit is live
    const e5 = me({ ASSETS: ver(B) });
    await H(e5, 'gitlab', push(B), gl('abcdef01-0001'));
    o = await ms.meshWatch(e5, { now: NOW + 5 * 6e4 });
    const s5 = await ms.meshStatus(e5, NOW);
    ok(o.ok && s5.pending === null && s5.verified?.sha === B && ((await e5.WALL.get('claude-desk', 'json')) ?? []).some((j) => j.id === `mesh-verify-${B.slice(0, 7)}`), 'A live main push does not file its post-deploy verification');
  } finally { globalThis.fetch = realF; }
});
// ---------- 🔟 10/10 hive: scorecard, senses, signature logo, hunter, merch (docs/plans/ten-out-of-ten-hive.md) ----------
const assetsWith = (files) => ({ fetch: async (rq) => { const p = new URL(rq.url).pathname; return p in files ? (files[p] == null ? new Response('', { status: 404 }) : new Response(files[p], { headers: { 'Content-Type': 'application/json' } })) : ASSETS.fetch(rq); } });
const view = (side, p, vp, o = {}) => ({ side, path: p, viewport: vp, overflow: { px: 0, offenders: [] }, targets: 20, smallTargets: [], overlaps: [], cls: 0, images: { total: 2, broken: [] }, pageErrors: [], states: { api: false }, ...o });
await t('10/10 scorecard', async () => {
  const tt = await import(path.join(root, 'worker/tenten.js'));
  const clean = tt.scoreAudit({ pages: [view('site', '/', 'phone'), view('site', '/', 'desktop'), view('admin', '/admin/', 'phone')] });
  ok(clean.scores.site.layout.score === 100 && clean.scores.site.touch.ten === 10 && clean.findings.length === 0, `A clean audit does not score 10/10 (${JSON.stringify(clean.scores.site)})`);
  ok(clean.scores.site.states.score === null && clean.scores.site.states.note === 'insufficient data', 'An area with no measurement gets a made-up score instead of "insufficient data"');
  const bad = tt.scoreAudit({ pages: [view('site', '/en/', 'phone', { overflow: { px: 37, offenders: ['div.hero'] }, smallTargets: Array.from({ length: 6 }, () => ({ sel: 'a.chip', w: 30, h: 30 })), cls: 0.3, images: { total: 3, broken: ['/x.jpg'] }, states: { api: true, loading: false, error: true, empty: true } })] });
  const areas = bad.findings.map((f) => f.area).sort().join(',');
  ok(areas === 'layout,stability,states,touch' && bad.findings.every((f) => f.fix && f.examples.length), `Areas under 90 are not all findings with a fix and examples (${areas})`);
  ok(bad.findings.find((f) => f.area === 'layout').examples.some((x) => /37px overflow \(div\.hero\)/.test(x)), 'A finding does not name the overflowing element');
  const e = env();
  let res = await F(e, '/api/fans/admin/tenten', 'GET', undefined, {});
  ok(res.status === 401, 'The scorecard is readable without the admin key');
  res = await (await F(e, '/api/fans/admin/tenten', 'GET', undefined, admin)).json();
  ok(res.state === 'no data yet' && res.latest === null && res.log.length === 0, `No audit stored still shows a score (${JSON.stringify(res).slice(0, 120)})`);
  ok((await F(e, '/api/fans/admin/tenten', 'POST', JSON.stringify({ audit: { pages: [{ side: 'moon', path: '/' }] } }), admin)).status === 400, 'A malformed audit is stored');
  res = await (await F(e, '/api/fans/admin/tenten', 'POST', JSON.stringify({ audit: { at: '2026-12-04T00:00:00Z', commit: 'aaa1111', pages: [view('site', '/en/', 'phone', { overflow: { px: 37, offenders: ['div.hero'] } }), view('admin', '/admin/', 'phone')] } }), admin)).json();
  ok(res.ok && res.filed === 1 && res.logEntry.before === null, `Storing an audit does not file the finding (${JSON.stringify(res).slice(0, 160)})`);
  const { deskList } = await import(path.join(root, 'worker/desk.js'));
  ok((await deskList(e)).some((j) => j.id === 'tenten-site-layout' && j.by === 'tenten' && /div\.hero/.test(j.text)), 'The 10/10 finding is not on the Claude desk');
  await F(e, '/api/fans/admin/tenten', 'POST', JSON.stringify({ audit: { commit: 'bbb2222', pages: [view('site', '/en/', 'phone'), view('admin', '/admin/', 'phone')] } }), admin);
  res = await (await F(e, '/api/fans/admin/tenten', 'GET', undefined, admin)).json();
  ok(res.log.length === 2 && res.log[0].commit === 'bbb2222' && res.log[0].beforeCommit === 'aaa1111' && res.log[0].delta['site.layout'] === 30 && res.latest.scores.site.layout.score === 100, `The Before → After log is wrong (${JSON.stringify(res.log[0])})`);
  ok((await deskList(e)).filter((j) => j.id === 'tenten-site-layout').length === 1, 'The same finding is filed twice while still open');
});
await t('senses (real data only)', async () => {
  const { senses, moodOf, themeMoods } = await import(path.join(root, 'worker/senses.js'));
  const e = env();
  const s0 = await senses(e);
  const leaves = [s0.see.layout, s0.see.media, s0.hear.tracks, s0.hear.comments, s0.hear.mentions, s0.feel.siteCheck, s0.feel.delivery, s0.feel.reactions, s0.feel.survey, s0.feel.mood];
  ok(leaves.every((l) => l.state === 'no data yet' && l.why), `An empty hive shows sense values instead of "no data yet" (${JSON.stringify(leaves.filter((l) => l.state !== 'no data yet'))})`);
  ok(moodOf(['great song', 'love it']).state === 'insufficient data', 'A mood is computed from fewer than 3 texts');
  ok(moodOf(['love this, God bless', 'amazing faith song 🔥', 'thank you, powerful']).mood === 'warm', 'Warm fan text does not read as warm');
  ok(themeMoods(['so tired after work', 'love the faith']).romania.state === 'insufficient data', 'A theme with no texts gets a mood');
  await e.WALL.put('studio', JSON.stringify([{ id: 's1', text: 'x', platforms: ['instagram'], when: new Date().toISOString(), status: 'published', results: { instagram: { ok: true, tries: 2 } }, metrics: { comments: 4, reach: 50 } }]));
  await e.WALL.put('index', JSON.stringify(['p1']));
  await e.WALL.put('post:p1', JSON.stringify({ id: 'p1', title: 'Killer Maze', text: 'out now', reactions: { '🔥': 2 }, comments: [{ text: 'love this, God bless' }, { text: 'amazing faith song' }, { text: 'faith and fire, thank you' }] }));
  const s1 = await senses(e);
  ok(s1.hear.comments.state === 'ok' && s1.hear.comments.comments === 4 && s1.feel.delivery.retried === 1 && s1.feel.reactions.total === 2, `Real signals are not reported (${JSON.stringify({ c: s1.hear.comments, d: s1.feel.delivery, r: s1.feel.reactions })})`);
  ok(s1.feel.mood.themes.faith.state === 'ok' && s1.feel.mood.themes.faith.mood === 'warm' && s1.feel.mood.themes.romania.state === 'insufficient data', `Theme moods do not follow the real comments (${JSON.stringify(s1.feel.mood.themes)})`);
  ok(s1.hear.mentions.state === 'no data yet', 'Mentions show data without the comments permission');
  const { THEMES } = await import(path.join(root, 'worker/senses.js'));
  ok(THEMES.doubt.test('o mare îndoială') && THEMES.romania.test('din România') && !THEMES.grace.test('chart'), 'Theme words starting with a Romanian letter are missed (or matched inside other words)');
  const eD = env(); const realPrep = eD.DB.prepare.bind(eD.DB); eD.DB.prepare = (q) => { if (/FROM heal/i.test(q)) throw new Error('d1 down'); return realPrep(q); };
  const sD = await senses(eD);
  ok(sD.feel.visitorProblems.state === 'no data yet' && /unreadable/.test(sD.feel.visitorProblems.why), `Unreadable heal storage shows a measured 0 (${JSON.stringify(sD.feel.visitorProblems)})`);
  ok((await (await F(e, '/api/fans/admin/senses', 'GET', undefined, admin)).json()).hear.comments.comments === 4 && (await F(e, '/api/fans/admin/senses', 'GET', undefined, {})).status === 401, 'The senses endpoint is missing or open without the admin key');
});
await t('signature logo gate', async () => {
  const brand = await import(path.join(root, 'worker/brand.js'));
  const cfg = JSON.parse(fs.readFileSync(path.join(root, 'src/content/settings/brand-signature.json'), 'utf8'));
  const hash = await brand.sigHash(cfg);
  ok(/^[0-9a-f]{16}$/.test(hash) && hash === await brand.sigHash({ ...cfg, _note: 'changed', hash: 'x' }), 'The signature hash is not stable (notes and the hash field must not change it)');
  ok(hash !== await brand.sigHash({ ...cfg, sizePct: cfg.sizePct + 1 }), 'Changing the logo size does not change the signature hash');
  ok(fs.existsSync(path.join(root, 'public', cfg.mark)) && fs.readFileSync(path.join(root, 'public', cfg.mark), 'utf8').includes(`id="${cfg.symbol}"`), 'The signature mark is not the band logo file in public/');
  // the admin compositor computes the same hash in the browser
  const vm = await import('node:vm');
  const win = {};
  vm.runInNewContext(fs.readFileSync(path.join(root, 'public/admin/brand.js'), 'utf8'), { window: win, crypto: globalThis.crypto, TextEncoder, Uint8Array });
  ok(await win.BrandSig.sigHash(cfg) === hash, 'The admin compositor and the Courier disagree on the signature hash');
  ok(!/\.style\b|style=|innerHTML/.test(fs.readFileSync(path.join(root, 'public/admin/brand.js'), 'utf8')), 'The compositor builds inline styles or HTML strings (CSP hash-safe means canvas only)');
  const builtSig = path.join(dist, 'brand-signature.json');
  if (fs.existsSync(builtSig)) ok(JSON.parse(fs.readFileSync(builtSig, 'utf8')).hash === hash, 'The built /brand-signature.json carries a different hash than the worker computes');
  const served = JSON.stringify({ ...cfg, hash });
  const e = env(); e.BRAND_GATE = 'on'; e.ASSETS = assetsWith({ '/brand-signature.json': served });
  e.BSKY_HANDLE = 'bleedingdebts316.bsky.social'; e.BSKY_APP_PASSWORD = 'app-pass';
  brand.resetSignatureCache();
  const due = new Date(Date.now() - 6e4).toISOString();
  const img = { url: 'https://claude-coding.bleedingdebts316.workers.dev/a.jpg', type: 'image' };
  await e.WALL.put('studio', JSON.stringify([
    { id: 'u1', text: 'Unsigned photo', media: img, platforms: ['bluesky'], when: due, status: 'queued', results: {}, approved: true },
    { id: 's1', text: 'Signed photo', media: img, brand: { sig: hash }, platforms: ['bluesky'], when: due, status: 'queued', results: {} },
    { id: 'o1', text: 'Old signature', media: img, brand: { sig: '0000000000000000' }, platforms: ['bluesky'], when: due, status: 'queued', results: {} },
    { id: 't1', text: 'Text only', platforms: ['bluesky'], when: due, status: 'queued', results: {} },
  ]));
  await (await import(path.join(root, 'worker/meta.js'))).courier(e);
  const [u1, s1, o1, t1] = await e.WALL.get('studio', 'json');
  ok(u1.status === 'held' && u1.held?.brand && /no signature logo/.test(u1.held.issues[0]), `Unsigned (even band-approved) media is not held by the signature gate (${u1.status} ${JSON.stringify(u1.held)})`);
  ok(o1.status === 'held' && /older config/.test(o1.held.issues[0]), 'Media signed with an older config is not held');
  ok(!s1.held?.brand && !t1.held?.brand, `Signed media or a text-only post is held by the signature gate (${JSON.stringify([s1.held, t1.held])})`);
  const { deskList } = await import(path.join(root, 'worker/desk.js'));
  ok((await deskList(e)).filter((j) => /^brand-(u1|o1)$/.test(j.id) && j.by === 'courier' && /Reason:/.test(j.text)).length === 2, 'A held post has no desk alert with its reason');
  // the admin applies the logo: stamp with the right hash → back in the queue; a wrong hash is refused
  ok((await F(e, '/api/fans/admin/brand', 'POST', JSON.stringify({ id: 'u1', sig: 'ffffffffffffffff' }), admin)).status === 400, 'A wrong signature hash is accepted');
  const st = await (await F(e, '/api/fans/admin/brand', 'POST', JSON.stringify({ id: 'u1', sig: hash, media: { url: 'https://claude-coding.bleedingdebts316.workers.dev/api/studio-media/abc123', type: 'image' } }), admin)).json();
  ok(st.ok && st.item.status === 'queued' && st.item.brand.sig === hash && /studio-media\/abc123/.test(st.item.media.url), `Stamping a signed item does not put it back in the queue (${JSON.stringify(st).slice(0, 160)})`);
  const g = await (await F(e, '/api/fans/admin/brand', 'GET', undefined, admin)).json();
  ok(g.hash === hash && g.unsigned.some((x) => x.id === 'o1') && !g.unsigned.some((x) => x.id === 'u1' || x.id === 't1'), `The brand endpoint does not list unsigned media (${JSON.stringify(g.unsigned)})`);
  // the Studio composer can send the signature with a new post
  const add = await (await F(e, '/api/fans/admin/studio', 'POST', JSON.stringify({ add: { platforms: ['bluesky'], text: 'Signed from the composer', when: new Date(Date.now() + 864e5).toISOString(), media: img, brand: { sig: hash } } }), admin)).json();
  ok(add.item?.brand?.sig === hash, 'The Studio drops the signature sent by the composer');
  // unreadable config: media is held, never posted unsigned
  const e2 = env(); e2.BRAND_GATE = 'on'; e2.ASSETS = assetsWith({ '/brand-signature.json': null });
  brand.resetSignatureCache();
  const l2 = [{ id: 'x', text: 'y', media: img, brand: { sig: hash }, platforms: ['bluesky'], when: due, status: 'queued', results: {} }];
  { const off = env(); delete off.BRAND_GATE; const lo = [{ id: 'o1', status: 'queued', when: new Date().toISOString(), media: { type: 'image', url: 'https://cdn.example/p.jpg' }, platforms: ['facebook'] }]; ok(await brand.brandGate(off, lo) === 0 && lo[0].status === 'queued', 'The logo gate holds posts while it is not switched on (BRAND_GATE unset)'); }
  ok(await brand.brandGate(e2, l2) === 1 && /unreadable/.test(l2[0].held.issues[0]), 'Media goes out when the signature config cannot be read');
  brand.resetSignatureCache();
});
await t('hunter (public references to the desk)', async () => {
  const h = await import(path.join(root, 'worker/hunter.js'));
  const row = TEAM.find(([n]) => n === 'hunter');
  ok(row && row[1] >= 168 && row[2] === h.PER_RUN && row[3] === true, `The hunter bot does not respect the hive rules (${JSON.stringify(row)})`);
  const e = env(), seen = [], realFetch = globalThis.fetch;
  let pushed = '2026-11-01T00:00:00Z';
  globalThis.fetch = async (u, o = {}) => { seen.push({ u: String(u), ua: o.headers?.['User-Agent'] }); return Response.json({ pushed_at: pushed, license: { spdx_id: 'MIT' }, archived: false }); };
  try {
    const r1 = await h.hunter(e);
    ok(r1.ok && seen.length === h.PER_RUN && seen.every((s) => s.u.startsWith('https://api.github.com/repos/') && /BleedingDebts316-site-bot/.test(s.ua || '')), `The hunter makes more requests than its cost, or without the bot User-Agent (${JSON.stringify(seen)})`);
    ok(!seen.some((s) => /arcuspantheon|viryl/.test(s.u)), 'The hunter visits a site that asked AI agents to stay out');
    const { deskList } = await import(path.join(root, 'worker/desk.js'));
    ok((await deskList(e)).filter((j) => j.by === 'hunter').length === h.SEED_PER_RUN, 'Pattern findings are not filed on the desk (or flood it)');
    for (let k = 0; k < 6; k++) await h.hunter(e); // every reference looked at once more
    pushed = '2026-12-01T00:00:00Z';
    seen.length = 0;
    const r2 = await h.hunter(e);
    ok(/new activity/.test(r2.summary) && (await deskList(e)).some((j) => /^hunter-.+-2026-12-01$/.test(j.id)), `New activity on a reference is not filed (${r2.summary})`);
    const g = await (await F(e, '/api/fans/admin/hunter', 'GET', undefined, admin)).json();
    ok(g.refs.length === h.REFS.length && g.refs.every((x) => x.licence && x.patterns.length) && g.lastRun?.summary, 'The hunter endpoint does not show references with licences');
  } finally { globalThis.fetch = realFetch; }
});
await t('merch forecaster', async () => {
  const m = await import(path.join(root, 'worker/merch.js'));
  const hooks = JSON.parse(fs.readFileSync(path.join(root, 'public/tools/clipper/hooks.json'), 'utf8'));
  const thin = m.forecast({ hooks, studio: [], survey: { total: 1, song: { 'Killer Maze': 1 }, more: {} } });
  ok(thin.state === 'insufficient data' && thin.why && thin.concepts.length > 0 && thin.concepts.every((c) => c.score === null && c.state === 'insufficient data'), `Thin data gives scores instead of "insufficient data" (${thin.state})`);
  const line = hooks.cornucopium.lines[0].replace(/[,.]+$/, '');
  const studio = Array.from({ length: 4 }, (_, i) => ({ id: `c${i}`, text: `${line}\nNew reel #metal`, score: 6 + i, status: 'published' }));
  const rich = m.forecast({ hooks, studio, survey: { total: 12, song: { cornucopium: 8, 'Killer Maze': 3 }, more: { merch: 5 } }, wall: { posts: [{ id: 'w1', title: 'Killer Maze video', text: '' }], reactions: { w1: { '🔥': 2 } } } });
  ok(rich.state === 'ok' && rich.concepts[0].song === 'cornucopium' && rich.concepts[0].score === 100, `The ranking does not follow the signals (${JSON.stringify(rich.concepts.slice(0, 2))})`);
  ok(rich.concepts[0].because.includes('used in 4 post(s)') && rich.concepts[0].because.includes('8 survey vote(s)'), 'A score is shown without the signal behind it');
  const km = rich.concepts.find((c) => c.song === 'Killer Maze' && c.kind === 'line');
  ok(km.signals.surveyVotes === 3 && km.signals.wallReactions === 2 && km.score < 100, `Survey votes and wall reactions are not counted per song (${JSON.stringify(km)})`);
  ok(!/[$€£]\s?\d|\d+\s?(lei|ron|eur|usd)\b|\bsold\b/i.test(JSON.stringify(rich)), 'The forecast invents prices or sales');
  ok(rich.route.name.includes('free') && rich.checklist.some((c) => c.done === null) && rich.checklist.find((c) => /survey/.test(c.item)).done === true, 'The route or the readiness checklist is missing');
  const e = env(); e.ASSETS = assetsWith({ '/tools/clipper/hooks.json': JSON.stringify(hooks) });
  const g = await (await F(e, '/api/fans/admin/merch', 'GET', undefined, admin)).json();
  ok(g.state === 'insufficient data' && g.concepts.length > 0, `The merch endpoint shows a ranking without data (${g.state})`);
});
if (fs.existsSync(path.join(dist, 'rss.xml'))) {
  await t('/feed.xml alias', async () => {
    ok(fs.existsSync(path.join(dist, 'feed.xml')) && fs.readFileSync(path.join(dist, 'feed.xml'), 'utf8') === fs.readFileSync(path.join(dist, 'rss.xml'), 'utf8'), '/feed.xml is not the same feed as /rss.xml');
  });
}

await t('VID timeline v1 validator (docs/plans/timeline-schema.md)', async () => {
  const { validate } = await import(path.join(root, 'worker/timeline.js'));
  const RT = (v) => ({ OTIO_SCHEMA: 'RationalTime.1', rate: 25, value: v });
  const R = (s, d) => ({ OTIO_SCHEMA: 'TimeRange.1', start_time: RT(s), duration: RT(d) });
  const clip = (url, kind, extra = {}, meta = {}) => ({ OTIO_SCHEMA: 'Clip.1', name: 'c', source_range: R(0, 50), media_reference: { OTIO_SCHEMA: 'ExternalReference.1', target_url: url, metadata: { bd316: { kind, ...extra } } }, metadata: { bd316: meta } });
  const doc = () => ({ OTIO_SCHEMA: 'Timeline.1', name: 'killer-maze-mv', metadata: { bd316: { schema: 1, song: 'killer-maze', canvas: { w: 1350, h: 1080, fps: 25 }, beats: [0.4, 0.8], credits: [{ source: 'pexels', id: '123', licence: 'Pexels License', author: 'x', url: 'https://www.pexels.com/video/123/' }] } },
    tracks: { OTIO_SCHEMA: 'Stack.1', children: [
      { OTIO_SCHEMA: 'Track.1', kind: 'Video', name: 'V1 performance', children: [clip('drive://1ZFxoqLo1-X6pbw1WS93mCAjp7Prh5zfc', 'raw', { syncOffset: 1.284 }), { OTIO_SCHEMA: 'Transition.1', transition_type: 'SMPTE_Dissolve', in_offset: RT(5), out_offset: RT(5) }, { OTIO_SCHEMA: 'Gap.1', source_range: R(0, 25) }] },
      { OTIO_SCHEMA: 'Track.1', kind: 'Video', name: 'V2 b-roll', children: [clip('stock://pexels/123', 'broll')] },
      { OTIO_SCHEMA: 'Track.1', kind: 'Video', name: 'T1 lyrics', children: [clip('', 'title', {}, { text: 'run, the maze is closing' })] },
      { OTIO_SCHEMA: 'Track.1', kind: 'Audio', name: 'A1 master', children: [clip('drive://1ZFxoqLo1-X6pbw1WS93mCAjp7Prh5zfc', 'raw')] },
    ] } });
  const good = validate(doc());
  ok(good.ok, `A valid BD316 timeline is refused: ${good.errors.join(' | ')}`);
  const bad = (mut, want, label) => { const d = doc(); mut(d); const v = validate(d); ok(!v.ok && v.errors.some((e) => want.test(e)), `Timeline validator lets through ${label} (${v.errors.join(' | ') || 'no error'})`); };
  bad((d) => { delete d.tracks.children[0].children[0].media_reference.metadata.bd316.syncOffset; }, /syncOffset/, 'a performance take without lip-sync offset');
  bad((d) => { d.metadata.bd316.credits = []; }, /credits/, 'stock b-roll without a licence credit');
  bad((d) => { d.tracks.children[1].children[0].media_reference.target_url = 'https://evil.example/x.mp4'; }, /target_url/, 'a media link outside drive/stock/local');
  bad((d) => { d.tracks.children[1].children[0].media_reference.target_url = 'local://../../etc/passwd'; }, /target_url/, 'a local path that climbs out of the media folder');
  bad((d) => { d.tracks.children[0].children[1].transition_type = 'Custom_Wipe'; }, /SMPTE_Dissolve/, 'a transition the EDL export cannot carry');
  bad((d) => { d.tracks.children[3].name = 'A2 extra'; }, /A1 master/, 'a timeline without its master audio');
  bad((d) => { d.tracks.children[0].children[0].source_range.duration.rate = 30; }, /rate/, 'a clip timed at another fps');
  bad((d) => { d.tracks.children[2].children[0].metadata.bd316.text = ' '; }, /no text/, 'an empty lyric title');
  bad((d) => { d.tracks.children[0].children.push({ OTIO_SCHEMA: 'Effect.1' }); }, /outside the BD316 subset/, 'an OTIO type outside the subset');
  bad((d) => { d.metadata.bd316.beats = [1, 0.5]; }, /ascending/, 'beats out of order');
  ok(!validate(null).ok && !validate({ OTIO_SCHEMA: 'Timeline.1' }).ok, 'Timeline validator accepts an empty document');
  // the admin endpoint: validate + save, reopen by id, newest-20 list, refusals never stored, admin key required
  const e = env();
  const save = async (b, h = admin) => F(e, '/api/fans/admin/timeline', 'POST', JSON.stringify(b), h);
  const s1 = await save({ doc: doc() }); const j1 = await s1.json();
  ok(s1.status === 200 && j1.ok && /^[a-z0-9]{6,32}$/.test(j1.id), `Saving a valid edit fails (${s1.status} ${JSON.stringify(j1).slice(0, 120)})`);
  const got = await (await F(e, `/api/fans/admin/timeline?id=${j1.id}`, 'GET', undefined, admin)).json();
  ok(got.doc?.metadata?.bd316?.song === 'killer-maze', 'A saved edit does not reopen by id');
  const d2 = doc(); delete d2.tracks.children[0].children[0].media_reference.metadata.bd316.syncOffset;
  const s2 = await save({ doc: d2 }); const j2 = await s2.json();
  ok(s2.status === 422 && !j2.ok && j2.errors.some((x) => /syncOffset/.test(x)), 'An invalid edit is not refused with its reasons');
  const lst = await (await F(e, '/api/fans/admin/timeline', 'GET', undefined, admin)).json();
  ok(lst.list?.length === 1 && lst.list[0].id === j1.id, `The edit list holds ${lst.list?.length} items (a refused edit was stored, or the saved one is missing)`);
  await save({ doc: doc(), id: j1.id });
  ok((await (await F(e, '/api/fans/admin/timeline', 'GET', undefined, admin)).json()).list.length === 1, 'Re-saving an edit under its id duplicates it in the list');
  ok((await F(e, '/api/fans/admin/timeline?id=../../x', 'GET', undefined, admin)).status === 404, 'A malformed edit id is not refused');
  ok([401, 403].includes((await save({ doc: doc() }, {})).status), 'The edit endpoint works without the admin key');
});

await t('SITE humaniser gate + Curator (DIP 9 Dec: human text, no AI dashes, tidy site)', async () => {
  const { humanise, slopFindings } = await import(path.join(root, 'worker/humaniser.js'));
  ok(humanise('Killer Maze — out now') === 'Killer Maze, out now', 'Humaniser: an em dash pause is not turned into a comma');
  ok(humanise('Done. — 3 days left') === 'Done. 3 days left', 'Humaniser: a dash after a full stop is not dropped');
  ok(humanise('Mr. D.I.P. - guitar') === 'Mr. D.I.P., guitar', 'Humaniser treats an abbreviation as the end of a sentence');
  ok(humanise('Setlist:\n— Rust\n— Debts\nword —\nNext') === 'Setlist:\n— Rust\n— Debts\nword —\nNext', 'Humaniser joined lines or broke a dash list');
  ok(humanise('Dec 10 - Dec 12, 9am - 5pm') === 'Dec 10 - Dec 12, 9am - 5pm', 'Humaniser broke a date or time range');
  ok(humanise('Новая песня — Привет') === 'Новая песня, Привет' && humanise('أغنية جديدة — مرحبا') === 'أغنية جديدة، مرحبا', 'Humaniser: wrong comma in Cyrillic or Arabic text');
  ok(humanise('We played - then we slept') === 'We played, then we slept', 'Humaniser: a spaced hyphen pause stays');
  ok(humanise('Nu-metal, 10–12 songs, https://a.com/x-y #nu-metal') === 'Nu-metal, 10–12 songs, https://a.com/x-y #nu-metal', 'Humaniser changed a hyphenated word, a number range, a link or a hashtag');
  ok(humanise('zero​width﻿') === 'zerowidth', 'Humaniser: hidden watermark characters are not removed');
  ok(humanise('می‌خواهم') === 'می‌خواهم', 'Humaniser removed the Persian ZWNJ (a real letter joiner)');
  ok(humanise('Wow! — what a night') === 'Wow! what a night', 'Humaniser: a dash after "!" is not dropped');
  const slop = slopFindings('We are thrilled to announce a game-changer, it\'s not just music, it\'s a journey');
  ok(slop.length >= 3, `Humaniser: stock AI phrases are not found (${slop.join(', ')})`);
  ok(!slopFindings('Day job until 5. Mic at 7. 10–12 songs.').length, 'Humaniser flags clean band text');
  ok(!slopFindings('the refreshment of the soul.\n— Johann Sebastian Bach\n').length && slopFindings('Loud band — quiet lives').length === 1, 'A signature under a quote must not count as a pause dash (and a real pause dash must)');
  // the viral exam's safe fix humanises hive text, never a post the band approved
  const { examAndFix } = await import(path.join(root, 'worker/viral.js'));
  const hive = { text: 'Why we never stop — even at 3am\nChristian groove metal from Romania.\nSend this to a friend.\nWhat keeps you going?\n#a #b #c', media: { drive: 'abcdefghij12', type: 'video' } };
  examAndFix(hive);
  ok(!/—/.test(hive.text) && /humanised/.test(hive.examFixed || ''), 'Viral exam does not humanise hive-written captions');
  const band = { approved: true, text: 'Our words — exactly as written' };
  examAndFix(band);
  ok(band.text === 'Our words — exactly as written', 'Viral exam changed a caption the band approved');
  // Curator: reads posts and pages, reports on the desk, never changes a post
  const { curatePosts, curatePage } = await import(path.join(root, 'worker/curator.js'));
  const now = Date.parse('2026-12-20T00:00:00Z');
  const f = curatePosts([{ id: 'a', title: 'Live', text: 'We are thrilled to announce — the show', date: '2026-12-01T00:00:00Z' }, { id: 'b', title: 'live', text: 'again', date: '2026-11-01T00:00:00Z' }], now);
  ok(f.some((x) => /two blog posts/.test(x)), 'Curator misses duplicate blog titles');
  ok(f.some((x) => /dashes|thrilled/.test(x)), 'Curator misses AI-looking blog text');
  ok(f.some((x) => /no blog post for 19 days/.test(x)), 'Curator misses a quiet blog');
  ok(curatePosts([], now).some((x) => /no posts/.test(x)), 'Curator misses an empty blog');
  ok(curatePage('Home', '<section></section>'.repeat(15) + '<p>fine</p><aside data-blogpop></aside><div data-xpop></div>').length === 2, 'Curator misses a crowded page with pop-ups');
  const e = env();
  await W(e, '/api/wall/admin/post', 'POST', JSON.stringify({ title: 'Tour', text: 'Big news — tour dates' }), admin);
  const before = JSON.stringify((await (await W(e, '/api/wall/news')).json()).posts.map((p) => [p.title, p.text]));
  const { curator } = await import(path.join(root, 'worker/curator.js'));
  const res = await curator(e, 'https://x');
  const after = JSON.stringify((await (await W(e, '/api/wall/news')).json()).posts.map((p) => [p.title, p.text]));
  ok(res.ok && before === after, 'Curator changed a blog post (it must only report)');
  const desk = (await e.WALL.get('claude-desk', 'json')) ?? [];
  ok(desk.some((j) => j.by === 'curator' && /dashes/.test(j.text)), 'Curator does not put its tidy-up card on the Claude desk');
  ok(((await e.WALL.get('curator', 'json'))?.findings ?? []).length > 0, 'Curator does not store its report for the admin');
  const { TEAM } = await import(path.join(root, 'worker/bots.js'));
  const row = TEAM.find(([n]) => n === 'curator');
  ok(row && row[1] >= 8 && row[3] === false, 'Curator is not in the hive TEAM with a cooldown of 8 h or more');
});

r.note(`${passed} feature groups simulated; ${outside.length} simulated outside requests.`);
r.finish();
