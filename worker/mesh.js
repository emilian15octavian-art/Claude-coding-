// 🔀 Git-host mesh (HG-5): GitLab (deploys to Cloudflare) + Codeberg (mirror) + the live site, watched by the worker.
// No code-host CI of any kind (check:rules bans it): the worker is the hub.
//  - Drift watch (TEAM bot "meshWatch", 8 h cooldown, ≤ 3 requests): live /version.json (the deployed build's own
//    file, read through env.ASSETS: no call to itself), Codeberg main (public API, no token) and GitLab main (private
//    project: only with the optional secret MESH_GITLAB_READ_TOKEN, sent as PRIVATE-TOKEN; without it GitLab is
//    "not configured", which is never an outage and never counts in the breaker). Alerts go to the 🤖 Claude desk
//    when live ≠ main or the mirror lags for more than 40 minutes.
//  - Signed push webhooks: POST /api/mesh/hook/gitlab (X-Gitlab-Token = MESH_GITLAB_TOKEN, constant-time) and
//    POST /api/mesh/hook/codeberg (X-Forgejo-Signature or X-Gitea-Signature = hex HMAC-SHA256 of the raw body with
//    MESH_CODEBERG_SECRET). Replay cache 24 h on X-Gitlab-Event-UUID / X-Forgejo-Delivery (X-Gitea-Delivery), ±300 s
//    when a timestamp header (X-Webhook-Timestamp) is sent, x-supervisor-hop ≤ 2, 503 when the secret is missing.
//    A valid push to main is recorded and flags a post-deploy verification for the next drift watch run (filed on the
//    desk once that commit is live). The webhook never calls any URL. Any other host name answers 404 (no fallback).
//  - Breakers per host (closed → open after 3 failures in a row → half-open after 1 h), persisted.
//  - Storage adapter: D1 (table mesh) → KV (WALL, keys "mesh:*") → memory, per operation.
//
// GET /api/mesh/status (admin key, adminGate) returns, for the Hive Command panel, without any outside call:
// {
//   ok: boolean,                              // false while a drift or mirror alert is active
//   storage: 'd1' | 'kv' | 'memory',
//   checkedAt: ISO | null,                    // last drift watch run
//   live: { commit, short, built } | null,    // deployed version.json
//   hosts: { gitlab|codeberg: { status: 'ok'|'error'|'not configured'|'skipped (breaker open)'|'never checked',
//            sha: string|null, date: ISO|null, error: string|null,
//            breaker: { state: 'closed'|'open'|'half-open', fails: number, openedAt: ISO|null } } },
//   drift:  { main: sha|null, live: sha|null, since: ISO|null, minutes: number, alert: boolean },
//   mirror: { gitlab: sha|null, codeberg: sha|null, since: ISO|null, minutes: number, alert: boolean },
//   webhooks: { gitlab: boolean, codeberg: boolean },   // secret configured?
//   lastWebhook: { host, sha, ref, at, delivery } | null,
//   pending: { sha, host, at } | null,        // main push waiting for its post-deploy verification
//   verified: { sha, at } | null,             // last push whose verification was filed
//   history: [{ at, live, gitlab, codeberg, driftMin, ok }]   // last 20 runs, newest first
// }
import { adminGate } from './wall.js';

const UA = 'BleedingDebts316-site-bot/1.0 (+https://claude-coding.bleedingdebts316.workers.dev/)';
const ORIGIN = 'https://claude-coding.bleedingdebts316.workers.dev';
const GITLAB_MAIN = 'https://gitlab.com/api/v4/projects/bleedingdebts316-group%2Fbleedingdebts316-website/repository/branches/main';
const CODEBERG_MAIN = 'https://codeberg.org/api/v1/repos/d8one096/bleedingdebts316-website/branches/main';
export const DRIFT_MIN = 40, REPLAY_S = 86400, SKEW_S = 300, MAX_HOPS = 2, BREAKER_FAILS = 3, BREAKER_COOL_MS = 36e5;
const HOSTS = ['gitlab', 'codeberg'];
const MAX_BODY = 1024 * 1024;

const json = (body, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' },
});
const iso = (ms) => (ms ? new Date(ms).toISOString() : null);
const enc = new TextEncoder();

// ---------- storage adapter: D1 → KV → memory ----------
const memory = new Map(); // last resort, per Cloudflare server
const schemaReady = new WeakSet();
const d1 = (db) => ({
  kind: 'd1',
  ready: async () => { if (!schemaReady.has(db)) { await db.prepare('CREATE TABLE IF NOT EXISTS mesh (k TEXT PRIMARY KEY, v TEXT NOT NULL, exp INTEGER NOT NULL)').run(); schemaReady.add(db); } },
  async get(k, now) { await this.ready(); const row = await db.prepare('SELECT v, exp FROM mesh WHERE k = ?1').bind(k).first(); return row && (!row.exp || row.exp > now) ? JSON.parse(row.v) : null; },
  async put(k, v, ttl, now) { await this.ready(); await db.prepare('INSERT INTO mesh (k, v, exp) VALUES (?1, ?2, ?3) ON CONFLICT(k) DO UPDATE SET v = excluded.v, exp = excluded.exp').bind(k, JSON.stringify(v), ttl ? now + ttl * 1000 : 0).run(); },
  async claim(k, ttl, now) {
    await this.ready();
    await db.prepare('DELETE FROM mesh WHERE exp > 0 AND exp <= ?1').bind(now).run();
    const r = await db.prepare('INSERT INTO mesh (k, v, exp) VALUES (?1, ?2, ?3) ON CONFLICT(k) DO UPDATE SET v = excluded.v, exp = excluded.exp WHERE mesh.exp > 0 AND mesh.exp <= ?4').bind(k, '1', now + ttl * 1000, now).run();
    return (r.meta?.changes ?? 0) === 1;
  },
});
const kv = (wall) => ({
  kind: 'kv',
  get: async (k) => wall.get(`mesh:${k}`, 'json'),
  put: async (k, v, ttl) => wall.put(`mesh:${k}`, JSON.stringify(v), ttl ? { expirationTtl: Math.max(60, ttl) } : undefined),
  claim: async (k, ttl) => { if (await wall.get(`mesh:${k}`)) return false; await wall.put(`mesh:${k}`, '1', { expirationTtl: Math.max(60, ttl) }); return true; },
});
const mem = {
  kind: 'memory',
  get: async (k, now) => { const e = memory.get(k); return e && (!e.exp || e.exp > now) ? e.v : null; },
  put: async (k, v, ttl, now) => { memory.set(k, { v, exp: ttl ? now + ttl * 1000 : 0 }); },
  claim: async (k, ttl, now) => { const e = memory.get(k); if (e && e.exp > now) return false; memory.set(k, { v: 1, exp: now + ttl * 1000 }); return true; },
};
export const meshStore = (env) => {
  const layers = [env.DB && d1(env.DB), env.WALL && kv(env.WALL), mem].filter(Boolean);
  let used = layers[0].kind;
  const run = async (op, args) => {
    for (const l of layers) {
      try { const out = await l[op](...args); used = l.kind; return out; } catch (e) { console.log(`mesh storage ${l.kind} ${op} failed, next layer`, String(e?.message || e).slice(0, 120)); }
    }
    return null;
  };
  return {
    get kind() { return used; },
    get: (k, now = Date.now()) => run('get', [k, now]),
    put: (k, v, ttl = 0, now = Date.now()) => run('put', [k, v, ttl, now]),
    claim: (k, ttl, now = Date.now()) => run('claim', [k, ttl, now]),
  };
};

// ---------- circuit breaker per host ----------
export const newBreaker = () => ({ state: 'closed', fails: 0, openedAt: 0 });
// May this run call the host? An open breaker turns half-open after an hour and lets one probe through.
export const breakerAllow = (b, now) => {
  if (b.state === 'open' && now - b.openedAt >= BREAKER_COOL_MS) return { allow: true, b: { ...b, state: 'half-open' } };
  return { allow: b.state !== 'open', b };
};
export const breakerRecord = (b, ok, now) => {
  if (ok) return newBreaker();
  if (b.state === 'half-open') return { state: 'open', fails: b.fails + 1, openedAt: now };
  const fails = b.fails + 1;
  return fails >= BREAKER_FAILS ? { state: 'open', fails, openedAt: now } : { ...b, fails };
};

// ---------- signatures ----------
const hexBytes = (hex) => {
  const h = String(hex || '').trim().replace(/^sha256=/i, '');
  if (!/^[0-9a-f]{64}$/i.test(h)) return null;
  return Uint8Array.from(h.match(/../g), (x) => parseInt(x, 16));
};
// Constant-time token check: both sides are hashed first, so neither length nor content leaks through timing.
export const sameToken = async (got, want) => {
  if (!got || !want) return false;
  const [a, b] = await Promise.all([got, want].map(async (s) => new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(String(s))))));
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
};
// HMAC-SHA256 of the raw body; crypto.subtle.verify compares in constant time.
export const forgejoValid = async (raw, sigHeader, secret) => {
  const sig = hexBytes(sigHeader);
  if (!sig || !secret) return false;
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['verify']);
  return crypto.subtle.verify('HMAC', key, sig, raw);
};

// ---------- state ----------
const emptyState = () => ({ checkedAt: null, live: null, hosts: {}, drift: null, mirror: null, lastWebhook: null, pending: null, verified: null, history: [] });
const loadState = async (store, now) => ({ ...emptyState(), ...((await store.get('state', now)) ?? {}) });
const loadBreakers = async (store, now) => Object.fromEntries(await Promise.all(HOSTS.map(async (h) => [h, (await store.get(`breaker:${h}`, now)) ?? newBreaker()])));

// ---------- webhook ----------
const hook = async (request, env, host, now) => {
  if (request.method !== 'POST') return json({ error: 'POST only' }, 405);
  const hops = request.headers.get('x-supervisor-hop');
  if (hops !== null && !(/^\d+$/.test(hops) && Number(hops) <= MAX_HOPS)) return json({ error: `hop limit (${MAX_HOPS}) exceeded` }, 508);
  const secret = host === 'gitlab' ? env.MESH_GITLAB_TOKEN : env.MESH_CODEBERG_SECRET;
  if (!secret) return json({ error: `not configured: the ${host} webhook secret is not set` }, 503);
  if (Number(request.headers.get('Content-Length') || 0) > MAX_BODY) return json({ error: 'too large' }, 413);
  const raw = new Uint8Array(await request.arrayBuffer());
  if (raw.length > MAX_BODY) return json({ error: 'too large' }, 413);
  const h = (n) => request.headers.get(n);
  const valid = host === 'gitlab'
    ? await sameToken(h('X-Gitlab-Token'), secret)
    : await forgejoValid(raw, h('X-Forgejo-Signature') || h('X-Gitea-Signature'), secret);
  if (!valid) return json({ error: 'bad signature' }, 401);
  const delivery = host === 'gitlab' ? h('X-Gitlab-Event-UUID') : h('X-Forgejo-Delivery') || h('X-Gitea-Delivery');
  if (!delivery || !/^[\w-]{8,80}$/.test(delivery)) return json({ error: 'delivery id missing' }, 400);
  const ts = h('X-Webhook-Timestamp');
  if (ts !== null) {
    const ms = /^\d+$/.test(ts) ? Number(ts) * 1000 : Date.parse(ts);
    if (!Number.isFinite(ms) || Math.abs(now - ms) > SKEW_S * 1000) return json({ error: 'timestamp outside ±300 s' }, 401);
  }
  const store = meshStore(env);
  if (!(await store.claim(`nonce:${host}:${delivery}`, REPLAY_S, now))) return json({ error: 'replay' }, 409);
  let body;
  try { body = JSON.parse(new TextDecoder().decode(raw)); } catch { return json({ error: 'bad JSON' }, 400); }
  const event = String(host === 'gitlab' ? h('X-Gitlab-Event') : h('X-Forgejo-Event') || h('X-Gitea-Event') || '').toLowerCase();
  const sha = String(body?.checkout_sha || body?.after || '').toLowerCase();
  const isPush = host === 'gitlab' ? event === 'push hook' : event === 'push';
  if (!isPush || body?.ref !== 'refs/heads/main' || !/^[0-9a-f]{40}$/.test(sha)) return json({ ok: true, ignored: true }, 202);
  const st = await loadState(store, now);
  st.lastWebhook = { host, sha, ref: body.ref, at: iso(now), delivery };
  if (st.pending?.sha !== sha) st.pending = { sha, host, at: iso(now) }; // the earliest push time of this commit is kept
  await store.put('state', st, 0, now);
  return json({ ok: true, recorded: sha.slice(0, 7), verifyNextRun: true });
};

// ---------- drift watch (TEAM bot) ----------
const readHost = async (host, env) => {
  const url = host === 'gitlab' ? GITLAB_MAIN : CODEBERG_MAIN;
  const headers = { 'User-Agent': UA, Accept: 'application/json', ...(host === 'gitlab' ? { 'PRIVATE-TOKEN': env.MESH_GITLAB_READ_TOKEN } : {}) };
  const r = await fetch(url, { headers, signal: AbortSignal.timeout(12000) });
  if (!r.ok) { r.body?.cancel?.(); throw new Error(`answers ${r.status}`); }
  const c = (await r.json())?.commit ?? {};
  const sha = String(c.id || '').toLowerCase();
  if (!/^[0-9a-f]{40}$/.test(sha)) throw new Error('no commit in the answer');
  const date = Date.parse(c.committed_date || c.timestamp || '');
  return { sha, date: Number.isFinite(date) ? date : null };
};
const sameCommit = (a, b) => !!a && !!b && a.length >= 7 && b.length >= 7 && (a.startsWith(b) || b.startsWith(a));
const minutes = (since, now) => (since ? Math.max(0, Math.round((now - Date.parse(since)) / 6e4)) : 0);

export const meshWatch = async (env, { origin = ORIGIN, now = Date.now() } = {}) => {
  const store = meshStore(env);
  const st = await loadState(store, now);
  const breakers = await loadBreakers(store, now);
  const hosts = {}, notes = [], alerts = [];
  // 1 request: the deployed build's own version.json
  let live = null;
  try {
    const r = env.ASSETS ? await env.ASSETS.fetch(new Request(new URL('/version.json', origin))) : null;
    const v = r?.ok ? await r.json() : null;
    if (v?.commit) live = { commit: String(v.commit).toLowerCase(), short: v.short ?? String(v.commit).slice(0, 7), built: v.built ?? null };
  } catch (e) { notes.push(`version.json: ${String(e?.message || e).slice(0, 60)}`); }
  if (!live) notes.push('the deployed version.json could not be read');
  // up to 2 requests: Codeberg (public) and GitLab (only with a read token)
  for (const host of HOSTS) {
    const prev = st.hosts?.[host] ?? {};
    if (host === 'gitlab' && !env.MESH_GITLAB_READ_TOKEN) { hosts[host] = { status: 'not configured', sha: null, date: null, error: null }; continue; }
    const gate = breakerAllow(breakers[host], now);
    if (!gate.allow) { hosts[host] = { ...prev, status: 'skipped (breaker open)' }; continue; }
    try {
      const got = await readHost(host, env);
      hosts[host] = { status: 'ok', sha: got.sha, date: iso(got.date), error: null };
      breakers[host] = breakerRecord(gate.b, true, now);
    } catch (e) {
      hosts[host] = { ...prev, status: 'error', error: String(e?.message || e).slice(0, 80) };
      breakers[host] = breakerRecord(gate.b, false, now);
      notes.push(`${host} ${hosts[host].error}`);
    }
  }
  const fresh = (h) => (hosts[h]?.status === 'ok' ? hosts[h] : null);
  const ref = fresh('gitlab') ?? fresh('codeberg'); // GitLab deploys; Codeberg stands in while GitLab is not readable
  // live ≠ main: since the push (webhook), else the first run that saw it (never the commit's own date: an old commit
  // pushed now would look stuck on its first run)
  let drift = { main: ref?.sha ?? null, live: live?.commit ?? null, since: null, minutes: 0, alert: false };
  if (ref && live && !sameCommit(ref.sha, live.commit)) {
    const pushed = st.pending?.sha === ref.sha ? st.pending.at : st.lastWebhook?.sha === ref.sha ? st.lastWebhook.at : null;
    const since = st.drift?.main === ref.sha && st.drift.since ? st.drift.since : pushed || iso(now);
    drift = { ...drift, since, minutes: minutes(since, now), alert: minutes(since, now) > DRIFT_MIN };
    if (drift.alert) alerts.push({ id: `mesh-drift-${ref.sha.slice(0, 7)}`, text: `🔀 Mesh: live is ${live.short} but main is ${ref.sha.slice(0, 7)} for ${drift.minutes} min (deploy stuck?). Check Cloudflare Workers Builds for the failed or queued build, fix it and redeploy.${ref === fresh('codeberg') && !fresh('gitlab') ? ' (Compared with the Codeberg mirror because GitLab is not readable: this can also be mirror lag.)' : ''}` });
  }
  // mirror lag: Codeberg main ≠ GitLab main (only when both were read)
  const g = fresh('gitlab'), c = fresh('codeberg');
  let mirror = { gitlab: g?.sha ?? null, codeberg: c?.sha ?? null, since: null, minutes: 0, alert: false };
  if (g && c && g.sha !== c.sha) {
    const since = st.mirror?.gitlab === g.sha && st.mirror.since ? st.mirror.since : iso(now);
    mirror = { ...mirror, since, minutes: minutes(since, now), alert: minutes(since, now) > DRIFT_MIN };
    if (mirror.alert) alerts.push({ id: `mesh-mirror-${g.sha.slice(0, 7)}`, text: `🔀 Mesh: the Codeberg mirror is at ${c.sha.slice(0, 7)} but GitLab main is ${g.sha.slice(0, 7)} for ${mirror.minutes} min. Push main to the codeberg remote.` });
  }
  // post-deploy verification flagged by a main push webhook, once that commit is live
  let verified = st.verified, pending = st.pending;
  if (pending && live && sameCommit(pending.sha, live.commit)) {
    alerts.push({ id: `mesh-verify-${pending.sha.slice(0, 7)}`, verify: true, text: `🔀 Mesh: the push ${pending.sha.slice(0, 7)} to main is live. Post-deploy verification: run the Merge watcher (POST /api/fans/admin/merge-watch) and node scripts/tools/live-audit.mjs, then report.` });
    verified = { sha: pending.sha, at: iso(now) };
    pending = null;
  }
  if (alerts.length) {
    try { const { deskAdd } = await import('./desk.js'); for (const a of alerts) await deskAdd(env, a.text, 'mesh watch', a.id); } catch (e) { notes.push(`desk: ${String(e?.message || e).slice(0, 60)}`); }
  }
  const problems = alerts.filter((a) => !a.verify);
  const ok = !problems.length;
  const run = { at: iso(now), live: live?.short ?? null, gitlab: g?.sha.slice(0, 7) ?? hosts.gitlab.status, codeberg: c?.sha.slice(0, 7) ?? hosts.codeberg.status, driftMin: drift.minutes, ok };
  const next = { ...st, checkedAt: iso(now), live, hosts, drift, mirror, pending, verified, history: [run, ...(st.history ?? [])].slice(0, 20) };
  await store.put('state', next, 0, now);
  for (const h of HOSTS) await store.put(`breaker:${h}`, breakers[h], 0, now);
  const summary = problems.length ? problems.map((a) => a.text.replace(/^🔀 Mesh: /, '')).join(' · ')
    : `Live ${live?.short ?? '?'} = main${g ? ` (GitLab ${g.sha.slice(0, 7)})` : ''}${c ? `, Codeberg ${c.sha.slice(0, 7)}` : ''}${env.MESH_GITLAB_READ_TOKEN ? '' : '; GitLab not configured'}${notes.length ? ` · ${notes.join('; ')}` : ''}`;
  return { ok, summary, drift, mirror, hosts, notes };
};

// ---------- status for the admin panel ----------
export const meshStatus = async (env, now = Date.now()) => {
  const store = meshStore(env);
  const st = await loadState(store, now);
  const breakers = await loadBreakers(store, now);
  const hosts = Object.fromEntries(HOSTS.map((h) => {
    const b = breakers[h];
    const base = st.hosts?.[h] ?? { status: h === 'gitlab' && !env.MESH_GITLAB_READ_TOKEN ? 'not configured' : 'never checked', sha: null, date: null, error: null };
    return [h, { status: base.status, sha: base.sha ?? null, date: base.date ?? null, error: base.error ?? null, breaker: { state: b.state, fails: b.fails, openedAt: iso(b.openedAt) } }];
  }));
  const none = { since: null, minutes: 0, alert: false };
  return {
    ok: !(st.drift?.alert || st.mirror?.alert), storage: store.kind, checkedAt: st.checkedAt, live: st.live, hosts,
    drift: st.drift ?? { main: null, live: null, ...none }, mirror: st.mirror ?? { gitlab: null, codeberg: null, ...none },
    webhooks: { gitlab: !!env.MESH_GITLAB_TOKEN, codeberg: !!env.MESH_CODEBERG_SECRET },
    lastWebhook: st.lastWebhook, pending: st.pending, verified: st.verified, history: st.history ?? [],
  };
};

// ---------- router: /api/mesh/* ----------
export const mesh = async (request, env, pathname, { now = Date.now() } = {}) => {
  const m = pathname.match(/^\/api\/mesh\/hook\/([a-z]+)\/?$/);
  if (m) return HOSTS.includes(m[1]) ? hook(request, env, m[1], now) : json({ error: 'unknown host' }, 404);
  if (pathname === '/api/mesh/status') {
    if (request.method !== 'GET') return json({ error: 'GET only' }, 405);
    const gate = await adminGate(request, env);
    if (gate) return gate;
    return json(await meshStatus(env, now));
  }
  return json({ error: 'not found' }, 404);
};
