// Fan wall 🐒: the band posts messages (and photos); fans react and comment.
// Storage: Cloudflare KV (binding WALL, free plan). Moderation: Mr. D.O.M. checks every comment
// (word filter in 8 languages + Llama Guard safety model + a toxicity check) and drops bad ones.
// Admin actions need the secret ADMIN_KEY (Cloudflare → Worker → Settings → Variables and Secrets).

const json = (body, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' },
});
const REACTIONS = ['🤘', '🔥', '🖤', '😂'];
const MAX_POSTS = 30;
const MAX_COMMENTS = 200;
const MAX_VIDEO = 24 * 1024 * 1024; // KV allows 25 MiB per value
// Weekly counters (comments accepted / blocked by Mr. D.O.M.), shown in the admin site-health box.
export const bump = async (env, field) => {
  const s = (await env.WALL.get('stats', 'json')) ?? { comments: 0, blocked: 0 };
  s[field] = (s[field] ?? 0) + 1;
  await env.WALL.put('stats', JSON.stringify(s));
};

// Reels and videos from the band's socials: only these link shapes are accepted, and the player
// URL is built here (never taken from the request), so nothing else can be embedded.
export const parseEmbed = (raw) => {
  let u;
  try { u = new URL(String(raw ?? '').trim()); } catch { return null; }
  if (u.protocol !== 'https:') return null;
  const host = u.hostname.replace(/^(www|m|vm)\./, '');
  let m;
  if ((host === 'youtube.com' || host === 'youtu.be')) {
    const id = host === 'youtu.be' ? u.pathname.slice(1) : (u.searchParams.get('v') || (u.pathname.match(/^\/(?:shorts|live|embed)\/([\w-]{11})/) || [])[1]);
    if (/^[\w-]{11}$/.test(id || '')) return { service: 'YouTube', url: `https://www.youtube.com/watch?v=${id}`, src: `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0`, vertical: u.pathname.startsWith('/shorts/') };
  }
  if (host === 'instagram.com' && (m = u.pathname.match(/^\/(?:[\w.]+\/)?(reel|reels|p|tv)\/([\w-]{5,40})/))) {
    const kind = m[1] === 'p' ? 'p' : 'reel';
    return { service: 'Instagram', url: `https://www.instagram.com/${kind}/${m[2]}/`, src: `https://www.instagram.com/${kind}/${m[2]}/embed/`, vertical: true };
  }
  if (host === 'tiktok.com' && (m = u.pathname.match(/\/video\/(\d{8,25})/))) {
    return { service: 'TikTok', url: `https://www.tiktok.com${u.pathname}`, src: `https://www.tiktok.com/embed/v2/${m[1]}`, vertical: true };
  }
  if ((host === 'facebook.com' || host === 'fb.watch') && /\/(videos|reel|watch|share\/[rv])\b|^\/[\w-]+\/?$/.test(u.pathname)) {
    const clean = `https://www.facebook.com${u.pathname}${u.searchParams.get('v') ? `?v=${encodeURIComponent(u.searchParams.get('v'))}` : ''}`;
    return { service: 'Facebook', url: clean, src: `https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(clean)}&show_text=false&autoplay=true`, vertical: /\/reel/.test(u.pathname) };
  }
  return null;
};

const id = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

// ---------- moderation ----------
// Roots of slurs and strong insults in the site's 8 languages (matched after normalising
// accents, leetspeak and repeated letters). Kept short on purpose; the AI checks catch the rest.
// ROOTS are matched anywhere (they never occur inside innocent words); WORDS only as whole words
// (plus up to 3 extra letters for plurals/endings), so "spicy", "putere" or "future" stay allowed.
const ROOTS = [
  'nigg', 'faggot', 'motherfuck', 'fuck', 'cunt', 'killyourself', 'sugipula', 'pizda', 'labagiu', 'poponar', 'futut', 'futel',
  'vaffanculo', 'gilipollas', 'хуй', 'пизд', 'бляд', 'ебат', 'μαλακ', 'πουστ', 'شرموط', 'منيوك',
];
const WORDS = [
  'fag', 'kike', 'tranny', 'whore', 'slut', 'bitch', 'dickhead', 'asshole', 'retard', 'kys',
  'muie', 'pula', 'curva', 'tarfa', 'bozgor', 'jidan', 'connard', 'salope', 'encule', 'stronzo', 'puttana', 'frocio', 'cabron', 'maricon', 'sudaca',
  'blyat', 'bljad', 'suka', 'pidor', 'pidar', 'сука', 'пидор', 'malaka', 'γαμω',
];
const normalise = (s) => s.toLowerCase().normalize('NFKD').replace(/\p{M}/gu, '')
  .replace(/[0@]/g, (c) => (c === '0' ? 'o' : 'a')).replace(/1|!|\|/g, 'i').replace(/3/g, 'e').replace(/4/g, 'a').replace(/5|\$/g, 's').replace(/7/g, 't').replace(/\*/g, 'u')
  .replace(/(.)\1{2,}/g, '$1$1');
const squash = (s) => normalise(s).replace(/[^\p{L}\p{N}]+/gu, '');
const wordRes = WORDS.map((w) => new RegExp(`(^|[^\\p{L}])${normalise(w)}\\p{L}{0,3}([^\\p{L}]|$)`, 'u'));

export const wordFilter = (text) => {
  const plain = normalise(text);
  const tight = squash(text);
  return ROOTS.some((r) => tight.includes(squash(r))) || wordRes.some((re) => re.test(plain));
};

const aiCheck = async (env, text) => {
  if (!env.AI) return { ok: true, why: 'no-ai' };
  // 1) Llama Guard: hate, harassment, threats, sexual content, self-harm…
  try {
    const g = await env.AI.run('@cf/meta/llama-guard-3-8b', { messages: [{ role: 'user', content: text }] });
    const out = String(g?.response ?? g?.result?.response ?? '').toLowerCase();
    if (out.includes('unsafe')) return { ok: false, why: 'unsafe' };
  } catch { /* model unavailable: continue with the next check */ }
  // 2) Toxicity / trolling: insults, mocking, hostile negativity aimed at the band or other fans
  try {
    const r = await env.AI.run('@cf/meta/llama-3.1-8b-instruct-fast', {
      messages: [
        { role: 'system', content: 'You moderate comments on a metal band\'s website, in any language. Reply with exactly one word: TOXIC or OK. TOXIC means: insults, slurs, harassment, hate, threats, mocking or demeaning the band or other people, trolling meant to provoke, spam or scams. Honest criticism said politely, dark song themes and metal slang like "brutal" or "heavy as hell" are OK.' },
        { role: 'user', content: text },
      ],
      max_tokens: 3, temperature: 0,
    });
    const out = String(r?.response ?? r?.choices?.[0]?.message?.content ?? '').toUpperCase();
    if (out.includes('TOXIC')) return { ok: false, why: 'toxic' };
  } catch { /* fall through */ }
  return { ok: true, why: 'clean' };
};

export const moderate = async (env, text) => {
  if (/https?:\/\/|www\.|\.(com|ru|xyz|top|ro)\b/i.test(text)) return { ok: false, why: 'link' };
  if (wordFilter(text)) return { ok: false, why: 'words' };
  return aiCheck(env, text);
};

// ---------- helpers ----------
// Visitor key for rate limits: a daily-salted hash of the IP (the IP itself is never stored).
const ipKey = async (request, scope) => {
  const ip = request.headers.get('CF-Connecting-IP') || 'local';
  const day = new Date().toISOString().slice(0, 10);
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${ip}|${day}|bd316`));
  return `${scope}:${[...new Uint8Array(hash)].slice(0, 12).map((b) => b.toString(16).padStart(2, '0')).join('')}`;
};
// Rate limits live in the free D1 database (100,000 writes a day; the Cache API does nothing on workers.dev).
// One atomic statement: it only "wins" when there is no unexpired entry. Without D1 nothing is limited.
// Creates the D1 tables the first time (once per Cloudflare server), so a fresh database sets itself up.
const schemaReady = new WeakSet(); // per database binding, so a new or replaced database is always set up
const ensureSchema = async (env) => {
  if (!env.DB || schemaReady.has(env.DB)) return;
  await env.DB.batch([
    env.DB.prepare('CREATE TABLE IF NOT EXISTS hits (k TEXT PRIMARY KEY, until INTEGER NOT NULL)'),
    env.DB.prepare('CREATE TABLE IF NOT EXISTS reactions (post TEXT NOT NULL, emoji TEXT NOT NULL, n INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (post, emoji))'),
    env.DB.prepare('CREATE TABLE IF NOT EXISTS fails (k TEXT PRIMARY KEY, n INTEGER NOT NULL, until INTEGER NOT NULL)'),
  ]);
  schemaReady.add(env.DB);
};
export const limited = async (env, request, scope, seconds) => {
  if (!env.DB) return false;
  try {
    await ensureSchema(env);
    const now = Math.floor(Date.now() / 1000);
    const r = await env.DB.prepare('INSERT INTO hits (k, until) VALUES (?1, ?2) ON CONFLICT(k) DO UPDATE SET until = excluded.until WHERE hits.until <= ?3')
      .bind(await ipKey(request, scope), now + seconds, now).run();
    return (r.meta?.changes ?? 1) === 0;
  } catch { return false; } // database busy: let the request through rather than block fans
};

// Reactions are counters in D1 (cheap writes); older counts saved inside the post (KV) are added on top.
const d1Reactions = async (env, postId = null) => {
  if (!env.DB) return {};
  try {
    await ensureSchema(env);
    const q = postId ? env.DB.prepare('SELECT post, emoji, n FROM reactions WHERE post = ?1').bind(postId) : env.DB.prepare('SELECT post, emoji, n FROM reactions');
    const out = {};
    for (const row of (await q.all()).results ?? []) (out[row.post] ??= {})[row.emoji] = row.n;
    return out;
  } catch { return {}; }
};
const withReactions = (p, extra = {}) => ({ ...p, reactions: Object.fromEntries(REACTIONS.map((e) => [e, (p.reactions?.[e] ?? 0) + (extra[e] ?? 0)])) });

// In-memory cache of the post list (per Cloudflare server, 20 s): with many visitors the fan wall costs a few
// storage reads per server instead of ~30 per visit. Every write on this server clears it.
let listCache = { t: 0, posts: null };
export const allPosts = async (env) => {
  if (listCache.posts && Date.now() - listCache.t < 20000) return listCache.posts;
  const ids = (await readIndex(env)).slice(0, 30);
  const posts = (await Promise.all(ids.map((i) => env.WALL.get(`post:${i}`, 'json')))).filter(Boolean);
  listCache = { t: Date.now(), posts };
  return posts;
};
const dropCache = () => { listCache = { t: 0, posts: null }; };

export const isAdmin = (request, env) => {
  const key = env.ADMIN_KEY;
  const got = (request.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
  if (!key || got.length !== key.length) return false;
  let diff = 0;
  for (let i = 0; i < key.length; i++) diff |= key.charCodeAt(i) ^ got.charCodeAt(i);
  return diff === 0;
};
// Admin lock against password guessing: 10 wrong keys in an hour from one visitor locks them out for the rest of that
// hour (D1; without D1 the constant-time check still applies). Returns a Response to send back, or null when allowed.
export const adminGate = async (request, env) => {
  const deny = (msg, status) => new Response(JSON.stringify({ error: msg }), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } });
  if (!env.ADMIN_KEY) return deny('ADMIN_KEY is not set yet', 503);
  let k = null;
  const now = Math.floor(Date.now() / 1000);
  if (env.DB) {
    try {
      await ensureSchema(env);
      k = await ipKey(request, 'adminfail');
      const row = await env.DB.prepare('SELECT n, until FROM fails WHERE k = ?1').bind(k).first();
      if (row && row.until > now && row.n >= 10) return deny('Too many wrong keys. Try again in an hour.', 429);
    } catch { k = null; }
  }
  if (isAdmin(request, env)) return null;
  if (k) {
    try {
      await env.DB.prepare('INSERT INTO fails (k, n, until) VALUES (?1, 1, ?2) ON CONFLICT(k) DO UPDATE SET n = CASE WHEN fails.until <= ?3 THEN 1 ELSE fails.n + 1 END, until = CASE WHEN fails.until <= ?3 THEN ?2 ELSE fails.until END')
        .bind(k, now + 3600, now).run();
    } catch { /* best effort */ }
  }
  return deny('Wrong admin key', 401);
};

export const readIndex = async (env) => (await env.WALL.get('index', 'json')) ?? [];
export const publicPost = (p) => ({
  id: p.id, date: p.date, title: p.title || '', text: p.text, image: p.image ? `/api/wall/img/${p.id}` : null,
  video: p.video ? { src: `/api/wall/vid/${p.id}`, type: p.videoType, vertical: !!p.videoVertical } : null,
  embed: p.embed ?? null, onVideos: !!p.onVideos, onWall: p.onWall !== false,
  reactions: p.reactions, comments: (p.comments ?? []).map(({ id: cid, name, text, date }) => ({ id: cid, name, text, date })),
});

// ---------- routes ----------
export const wall = async (request, env, pathname, deps = {}) => {
  if (!env.WALL) return json({ posts: [], disabled: true });
  const method = request.method;

  if ((pathname === '/api/wall' || pathname === '/api/wall/videos' || pathname === '/api/wall/news') && method === 'GET') {
    const [all, counts] = await Promise.all([allPosts(env), d1Reactions(env)]);
    const posts = pathname === '/api/wall' ? all.filter((p) => p.onWall !== false).slice(0, 10)
      : pathname === '/api/wall/news' ? all.slice(0, 30) // News page: every post, newest first
        : all.filter((p) => p.onVideos && (p.video || p.embed)).slice(0, 12);
    return new Response(JSON.stringify({ posts: posts.map((p) => publicPost(withReactions(p, counts[p.id]))) }), {
      headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'public, max-age=15', 'X-Content-Type-Options': 'nosniff' },
    });
  }

  // Uploaded videos, streamed with HTTP ranges (iPhones only play videos served this way).
  const vid = pathname.match(/^\/api\/wall\/vid\/([a-z0-9]+)$/);
  if (vid && (method === 'GET' || method === 'HEAD')) {
    const { value: data, metadata } = await env.WALL.getWithMetadata(`vid:${vid[1]}`, 'arrayBuffer');
    if (!data) return new Response('Not found', { status: 404 });
    const type = metadata?.type || 'video/mp4';
    const size = data.byteLength;
    const base = { 'Content-Type': type, 'Accept-Ranges': 'bytes', 'Cache-Control': 'public, max-age=86400', 'X-Content-Type-Options': 'nosniff' };
    const range = (request.headers.get('Range') || '').match(/^bytes=(\d*)-(\d*)$/);
    if (range && (range[1] || range[2])) {
      let start = range[1] ? Number(range[1]) : size - Number(range[2]);
      let end = range[1] && range[2] ? Number(range[2]) : size - 1;
      start = Math.max(0, start); end = Math.min(end, size - 1);
      if (start > end) return new Response(null, { status: 416, headers: { ...base, 'Content-Range': `bytes */${size}` } });
      return new Response(method === 'HEAD' ? null : data.slice(start, end + 1), { status: 206, headers: { ...base, 'Content-Range': `bytes ${start}-${end}/${size}`, 'Content-Length': String(end - start + 1) } });
    }
    return new Response(method === 'HEAD' ? null : data, { headers: { ...base, 'Content-Length': String(size) } });
  }

  const img = pathname.match(/^\/api\/wall\/img\/([a-z0-9]+)$/);
  if (img && method === 'GET') {
    const data = await env.WALL.get(`img:${img[1]}`, 'arrayBuffer');
    if (!data) return new Response('Not found', { status: 404 });
    return new Response(data, { headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': 'public, max-age=31536000, immutable', 'X-Content-Type-Options': 'nosniff' } });
  }

  // Admin: upload the video of a post as raw bytes (no base64: keeps the Worker within its free CPU time)
  const media = pathname.match(/^\/api\/wall\/admin\/media\/([a-z0-9]+)$/);
  if (media && method === 'PUT') {
    { const gate = await adminGate(request, env); if (gate) return gate; }
    const type = (request.headers.get('Content-Type') || '').split(';')[0];
    if (!['video/mp4', 'video/webm', 'video/quicktime'].includes(type)) return json({ error: 'MP4 or WebM video only' }, 415);
    const post = await env.WALL.get(`post:${media[1]}`, 'json');
    if (!post) return json({ error: 'Not found' }, 404);
    const bin = await request.arrayBuffer();
    // Content scan: the bytes must really be an MP4/MOV ("ftyp") or WebM (EBML) video, whatever the label says
    const head = new Uint8Array(bin.slice(0, 12));
    const isMp4 = head[4] === 0x66 && head[5] === 0x74 && head[6] === 0x79 && head[7] === 0x70;
    const isWebm = head[0] === 0x1a && head[1] === 0x45 && head[2] === 0xdf && head[3] === 0xa3;
    if (!isMp4 && !isWebm) return json({ error: 'That file is not a real video (MP4, MOV or WebM)' }, 415);
    if (bin.byteLength > MAX_VIDEO) return json({ error: 'Video too large (max 24 MB): make it shorter or choose a lower quality' }, 413);
    await env.WALL.put(`vid:${post.id}`, bin, { metadata: { type, size: bin.byteLength } });
    post.video = true; post.videoType = type;
    await env.WALL.put(`post:${post.id}`, JSON.stringify(post));
    dropCache();
    return json({ ok: true, post: publicPost(post) });
  }

  if (method !== 'POST' && method !== 'DELETE') return json({ error: 'Method not allowed' }, 405);
  if (method === 'POST' && (request.headers.get('Content-Type') || '').indexOf('application/json') !== 0) return json({ error: 'JSON only' }, 415);
  let body = {};
  if (method === 'POST') { try { body = await request.json(); } catch { return json({ error: 'Bad JSON' }, 400); } }

  // Fans: react
  if (pathname === '/api/wall/react') {
    if (!REACTIONS.includes(body.emoji)) return json({ error: 'Unknown reaction' }, 400);
    const post = await env.WALL.get(`post:${body.postId}`, 'json');
    if (!post) return json({ error: 'Not found' }, 404);
    const scope = `react-${post.id}-${REACTIONS.indexOf(body.emoji)}`;
    // Taking a reaction back: only the visitor who added it (same day, same device/network) can remove it
    if (body.undo === true) {
      if (env.DB) {
        try {
          await ensureSchema(env);
          const k = await ipKey(request, scope), now = Math.floor(Date.now() / 1000);
          const row = await env.DB.prepare('SELECT until FROM hits WHERE k = ?1').bind(k).first();
          if (row && row.until > now) {
            await env.DB.batch([env.DB.prepare('DELETE FROM hits WHERE k = ?1').bind(k), env.DB.prepare('UPDATE reactions SET n = MAX(n - 1, 0) WHERE post = ?1 AND emoji = ?2').bind(post.id, body.emoji)]);
            return json({ ok: true, undone: true, reactions: withReactions(post, (await d1Reactions(env, post.id))[post.id]).reactions });
          }
        } catch { return json({ error: 'busy' }, 503); }
      }
      return json({ ok: true, undone: false, reactions: withReactions(post, (await d1Reactions(env, post.id))[post.id]).reactions });
    }
    if (await limited(env, request, scope, 86400)) return json({ ok: true, reactions: withReactions(post, (await d1Reactions(env, post.id))[post.id]).reactions, already: true });
    if (env.DB) {
      try { await ensureSchema(env); await env.DB.prepare('INSERT INTO reactions (post, emoji, n) VALUES (?1, ?2, 1) ON CONFLICT(post, emoji) DO UPDATE SET n = n + 1').bind(post.id, body.emoji).run(); }
      catch { return json({ error: 'busy' }, 503); }
    } else {
      post.reactions[body.emoji] = (post.reactions[body.emoji] ?? 0) + 1;
      try { await env.WALL.put(`post:${post.id}`, JSON.stringify(post)); } catch { return json({ error: 'busy' }, 503); }
      dropCache();
    }
    return json({ ok: true, reactions: withReactions(post, (await d1Reactions(env, post.id))[post.id]).reactions });
  }

  // Fans: comment (checked by Mr. D.O.M. before it is saved)
  if (pathname === '/api/wall/comment') {
    const name = String(body.name ?? '').trim().slice(0, 40);
    const text = String(body.text ?? '').trim().slice(0, 400);
    if (body.website) return json({ ok: true }); // honeypot: bots fill hidden fields
    if (name.length < 2 || text.length < 2) return json({ error: 'empty' }, 400);
    const post = await env.WALL.get(`post:${body.postId}`, 'json');
    if (!post) return json({ error: 'Not found' }, 404);
    if (post.onWall === false) return json({ error: 'Not found' }, 404);
    if (await limited(env, request, 'comment', 30)) return json({ error: 'slow' }, 429);
    const verdict = await moderate(env, `${name}: ${text}`);
    if (!verdict.ok) { try { await bump(env, 'blocked'); } catch { /* best effort */ } return json({ error: 'rejected', why: verdict.why }, 422); }
    const comment = { id: id(), name, text, date: new Date().toISOString() };
    post.comments = [...(post.comments ?? []), comment].slice(-MAX_COMMENTS);
    try { await env.WALL.put(`post:${post.id}`, JSON.stringify(post)); } catch { return json({ error: 'busy' }, 503); } // daily free write quota used up
    dropCache();
    try { await bump(env, 'comments'); } catch { /* counters are best effort */ }
    return json({ ok: true, comment });
  }

  // Admin
  if (pathname.startsWith('/api/wall/admin/')) {
    { const gate = await adminGate(request, env); if (gate) return gate; }
    if (pathname === '/api/wall/admin/check') return json({ ok: true });
    if (pathname === '/api/wall/admin/list') {
      const ids = await readIndex(env);
      const posts = (await Promise.all(ids.map((i) => env.WALL.get(`post:${i}`, 'json')))).filter(Boolean);
      const counts = await d1Reactions(env);
      return json({ posts: posts.map((p) => ({ ...publicPost(withReactions(p, counts[p.id])), caption: p.caption || '' })) });
    }
    // Admin to-do list (e.g. Ko-fi setup reminder), ticked off on the admin page
    if (pathname === '/api/wall/admin/todo' && method === 'POST') {
      const todo = (await env.WALL.get('todo', 'json')) ?? {};
      if (typeof body.key === 'string' && /^[a-z]{2,20}$/.test(body.key)) { todo[body.key] = !!body.done; await env.WALL.put('todo', JSON.stringify(todo)); }
      return json({ todo });
    }
    // Site health report (written by the weekly self-check in health.js)
    if (pathname === '/api/wall/admin/report' && method === 'POST') {
      if (body.run) {
        if (await limited(env, request, 'health-run', 600)) return json({ error: 'Wait 10 minutes between manual checks' }, 429);
        const origin = new URL(request.url).origin;
        const { runChecks } = await import('./health.js');
        const { runBots } = await import('./bots.js');
        let health = {};
        try { health = await (await env.ASSETS.fetch(new Request(`${origin}/health.json`))).json(); } catch { /* bots cope */ }
        const bots = await runBots(env, origin, { domChat: deps.domChat, health, runChecks, force: true, deps: { wall, fans: deps.fans, qrRedirect: deps.qrRedirect } });
        return json({ report: await env.WALL.get('report', 'json'), bots });
      }
      return json({ report: await env.WALL.get('report', 'json'), history: (await env.WALL.get('report-history', 'json')) ?? [], stats: (await env.WALL.get('stats', 'json')) ?? { comments: 0, blocked: 0 }, bots: await env.WALL.get('bots', 'json') });
    }
    // 🏛️ The band's direction note for the Council, Planner and Copywriter bots
    if (pathname === '/api/wall/admin/council' && method === 'POST') {
      if (typeof body.note === 'string') await env.WALL.put('council-note', body.note.trim().slice(0, 600));
      return json({ note: (await env.WALL.get('council-note')) || '' });
    }
    // 💾 Latest fan wall backup (made weekly by the Backup keeper bot)
    if (pathname === '/api/wall/admin/backup' && method === 'POST') {
      const keys = (await env.WALL.list({ prefix: 'backup:' })).keys.map((k) => k.name).sort().reverse();
      return json({ backup: keys.length ? await env.WALL.get(keys[0], 'json') : null, copies: keys });
    }
    // ✍️ Copywriter bot: social captions for a post (on demand)
    if (pathname === '/api/wall/admin/caption' && method === 'POST') {
      if (await limited(env, request, 'caption', 8)) return json({ error: 'One caption every few seconds' }, 429);
      const { writeCaption } = await import('./bots.js');
      try { return json({ caption: await writeCaption(env, body.text, String(body.kind || 'post').slice(0, 20)) }); }
      catch { return json({ error: 'The AI is busy right now. Try again in a minute.' }, 503); }
    }
    if (pathname === '/api/wall/admin/post' && method === 'POST') {
      const text = String(body.text ?? '').trim().slice(0, 2000);
      let embed = null;
      if (body.link) { embed = parseEmbed(body.link); if (!embed) return json({ error: 'That link is not a video from Instagram, TikTok, YouTube or Facebook' }, 400); }
      if (!text && !body.title && !body.image && !embed && !body.hasVideo) return json({ error: 'empty' }, 400);
      const post = {
        id: id(), date: new Date().toISOString(), title: String(body.title ?? '').trim().slice(0, 120), text, image: false, embed, video: false,
        videoVertical: !!body.vertical, onVideos: !!body.onVideos, onWall: body.onWall !== false,
        caption: String(body.caption ?? '').slice(0, 1200), // social caption (admin only, used by "Share to socials")
        reactions: Object.fromEntries(REACTIONS.map((r) => [r, 0])), comments: [],
      };
      if (typeof body.image === 'string' && body.image.startsWith('data:image/jpeg;base64,')) {
        const bin = Uint8Array.from(atob(body.image.split(',')[1]), (c) => c.charCodeAt(0));
        if (!(bin[0] === 0xff && bin[1] === 0xd8 && bin[2] === 0xff)) return json({ error: 'That file is not a real JPEG photo' }, 415);
        if (bin.length > 3_000_000) return json({ error: 'Photo too large' }, 413);
        await env.WALL.put(`img:${post.id}`, bin, { metadata: { size: bin.length } });
        post.image = true;
      }
      await env.WALL.put(`post:${post.id}`, JSON.stringify(post));
      const ids = [post.id, ...(await readIndex(env))];
      for (const old of ids.slice(MAX_POSTS)) { await env.WALL.delete(`post:${old}`); await env.WALL.delete(`img:${old}`); await env.WALL.delete(`vid:${old}`); }
      await env.WALL.put('index', JSON.stringify(ids.slice(0, MAX_POSTS)));
      dropCache();
      return json({ ok: true, post: publicPost(post) });
    }
    const delPost = pathname.match(/^\/api\/wall\/admin\/post\/([a-z0-9]+)$/);
    if (delPost && method === 'DELETE') {
      await env.WALL.delete(`post:${delPost[1]}`); await env.WALL.delete(`img:${delPost[1]}`); await env.WALL.delete(`vid:${delPost[1]}`);
      await env.WALL.put('index', JSON.stringify((await readIndex(env)).filter((i) => i !== delPost[1])));
      if (env.DB) { try { await env.DB.prepare('DELETE FROM reactions WHERE post = ?1').bind(delPost[1]).run(); } catch { /* janitor tidies later */ } }
      dropCache();
      return json({ ok: true });
    }
    const delComment = pathname.match(/^\/api\/wall\/admin\/comment\/([a-z0-9]+)\/([a-z0-9]+)$/);
    if (delComment && method === 'DELETE') {
      const post = await env.WALL.get(`post:${delComment[1]}`, 'json');
      if (!post) return json({ error: 'Not found' }, 404);
      post.comments = (post.comments ?? []).filter((c) => c.id !== delComment[2]);
      await env.WALL.put(`post:${post.id}`, JSON.stringify(post));
      dropCache();
      return json({ ok: true });
    }
  }
  return json({ error: 'Not found' }, 404);
};
