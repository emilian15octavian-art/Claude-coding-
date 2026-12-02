// Cross ✝️ 316: Threads publisher (official Threads API, free, 250 posts a day; no review needed for the band's own
// account as an app tester). Token: Cloudflare secret THREADS_TOKEN (long-lived, 60 days). The Courier refreshes it
// every ~30 days and keeps the fresh one in KV "threads-token", so it never expires while the hive runs.
// Posts only Studio items the band queued or approved. Text up to 500 characters, one photo or video.
const API = 'https://graph.threads.net';

// Pasted keys often carry spaces, quotes, line breaks or an 'access_token=' prefix: keep only the key itself
export const cleanToken = (t) => String(t || '').trim().replace(/^["']|["']$/g, '').replace(/^.*access_token=/, '').replace(/[&\s].*$/s, '');
export const threadsConnected = (env) => !!(env.THREADS_TOKEN || env.THREADS_TOKEN_ENV);

// 🔑 ONE explicit token source (27 Nov 2026: three stores overrode each other and a malformed key won). Candidates:
// the 🔑 Keys-box key (keys.threads, saved at keys.threadsAt), the Cloudflare secret THREADS_TOKEN (optional date in
// THREADS_TOKEN_AT; withKeys keeps the secret as THREADS_TOKEN_ENV) and the Courier's refreshed key (KV "threads-token").
// The newest saved/env key is the base; the refreshed key is used only when it was renewed FROM that base (its `src` is a
// short sha256 mark of the base key, never a key) and is not older than it. A refreshed key from another base is stale:
// dropped. An old entry without a mark counts only while it is newer than the base.
export const tokenMark = async (t) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(cleanToken(t))))].slice(0, 6).map((b) => b.toString(16).padStart(2, '0')).join('');
const looksLikeKey = (t) => /^[A-Za-z0-9._|-]{8,}$/.test(cleanToken(t));
export const threadsSource = async (env) => {
  const keys = (await env.WALL?.get('keys', 'json').catch(() => null)) ?? {};
  const envTok = 'THREADS_TOKEN_ENV' in env ? env.THREADS_TOKEN_ENV : env.THREADS_TOKEN;
  const base = [
    keys.threads ? { raw: keys.threads, source: 'keys', at: Date.parse(keys.threadsAt) || 1 } : null, // any saved key beats an undated secret
    envTok ? { raw: envTok, source: 'env', at: Date.parse(env.THREADS_TOKEN_AT) || 0 } : null,
  ].filter((x) => x && cleanToken(x.raw)).sort((a, b) => b.at - a.at)[0];
  const kv = await env.WALL?.get('threads-token', 'json').catch(() => null);
  if (!base) return { token: '', source: 'none', at: 0, src: null, ...(kv?.token ? { stale: 'no saved or secret key' } : {}) };
  const src = await tokenMark(base.raw);
  const out = { token: cleanToken(base.raw), raw: base.raw, source: base.source, at: base.at, src };
  if (!kv?.token) return out;
  const kvAt = Date.parse(kv.at) || 0;
  const fromBase = kv.src ? kv.src === src : true;
  // base.at is the newest dated key, so an unmarked (old) entry from before a rotated secret (THREADS_TOKEN_AT) or a
  // re-saved key (keys.threadsAt) is stale here; an undated secret cannot be told apart by date (set THREADS_TOKEN_AT)
  if (fromBase && kvAt >= base.at && looksLikeKey(kv.token)) return { token: cleanToken(kv.token), raw: kv.token, source: 'kv-refreshed', at: kvAt, src, expires: kv.expires || null, renewedFrom: kv.from || null };
  return { ...out, stale: !fromBase ? 'renewed from a different key' : !looksLikeKey(kv.token) ? 'not a key' : 'older than the saved key' };
};
const token = async (env) => (await threadsSource(env)).token;

const call = async (path, params = {}, method = 'GET', tk) => {
  const q = new URLSearchParams({ ...params, access_token: tk });
  const r = await fetch(`${API}${path}${method === 'GET' ? `?${q}` : ''}`, { method, ...(method === 'GET' ? {} : { body: q }), signal: AbortSignal.timeout(20000) });
  const d = await r.json().catch(() => ({}));
  if (!r.ok || d.error) throw new Error(d.error?.message || `Threads answered ${r.status}`);
  return d;
};

// Keeps the 60-day token alive: refreshes once the key in use is older than 30 days (a token must be at least 24 h old).
// → 'renewed' | 'fresh' (nothing to do) | 'none' (no key). A stale refreshed key is removed first.
export const refreshThreads = async (env) => {
  const s = await threadsSource(env);
  if (s.stale) await env.WALL.delete('threads-token');
  if (!s.token) return 'none';
  if (s.at > 1 && Date.now() - s.at < 30 * 864e5) return 'fresh';
  const d = await call('/refresh_access_token', { grant_type: 'th_refresh_token' }, 'GET', s.token);
  if (!d.access_token) throw new Error('Threads answered without a new key');
  // expires_in (seconds) is what Threads returns: kept so the Connection doctor can warn before the key runs out.
  // src = the mark of the base key it descends from (never the key itself)
  await env.WALL.put('threads-token', JSON.stringify({ token: d.access_token, at: new Date().toISOString(), src: s.src, from: s.source === 'kv-refreshed' ? s.renewedFrom || 'kv-refreshed' : s.source, ...(d.expires_in ? { expires: new Date(Date.now() + d.expires_in * 1000).toISOString() } : {}) }));
  return 'renewed';
};
// The renewal never fails silently: every outcome is kept in KV "threads-refresh" for the 🔌 Connection doctor and the
// 🛟 Support desk ("renewed", "skipped (fresh)", "skipped (no key)", or the error). The old key keeps working meanwhile.
export const refreshThreadsLogged = async (env) => {
  const before = await env.WALL.get('threads-refresh', 'json').catch(() => null);
  try {
    const r = await refreshThreads(env);
    const outcome = r === 'renewed' ? 'renewed' : r === 'fresh' ? 'skipped (fresh)' : 'skipped (no key)';
    // a repeated "skipped" is written at most every 12 hours (KV writes); a renewal or a change always
    if (r === 'renewed' || before?.outcome !== outcome || before?.ok !== true || Date.now() - (Date.parse(before.at) || 0) > 12 * 36e5) await env.WALL.put('threads-refresh', JSON.stringify({ ok: true, outcome, at: new Date().toISOString() }));
    return { ok: true, renewed: r === 'renewed', outcome };
  } catch (e) {
    const error = String(e?.message || e).slice(0, 160);
    await env.WALL.put('threads-refresh', JSON.stringify({ ok: false, outcome: 'failed', error, at: new Date().toISOString(), since: before?.ok === false ? before.since || before.at : new Date().toISOString() }));
    return { ok: false, error, outcome: 'failed' };
  }
};
// When the key in use runs out: the renewal's expiry, else 60 days after it was renewed/saved (unknown when undated)
export const threadsExpiry = async (env) => {
  const s = await threadsSource(env);
  if (s.source === 'kv-refreshed' && s.expires) return s.expires;
  return s.at > 1 ? new Date(s.at + 60 * 864e5).toISOString() : null;
};

export const threadsInfo = async (env) => {
  const d = await call('/v1.0/me', { fields: 'id,username' }, 'GET', await token(env));
  return { username: d.username, id: d.id };
};

export const publishThreads = async (env, item, opts = {}) => {
  const tk = await token(env);
  if (!tk) throw new Error('Threads is not connected (no key saved): nothing was sent');
  const text = String(item.captions?.threads || item.captions?.instagram || item.text || '').slice(0, 500);
  const { crossPlan } = await import('./igfeatures.js');
  const plan = crossPlan(item, 'threads'), m = opts.meter;
  const one = (im) => ({ media_type: 'IMAGE', image_url: im.url, ...(im.alt ? { alt_text: im.alt.slice(0, 1000) } : {}) });
  let params;
  if (plan.video) params = { media_type: 'VIDEO', video_url: plan.video.url, text, ...(plan.video.alt ? { alt_text: plan.video.alt.slice(0, 1000) } : {}) };
  else if (plan.images.length >= 2 && (!m || m.take(plan.images.length))) {
    // a carousel on Threads too (2-20 items, each with its alt text), when it fits the Courier's request budget
    const ids = [];
    for (const im of plan.images) ids.push((await call('/v1.0/me/threads', { ...one(im), is_carousel_item: 'true' }, 'POST', tk)).id);
    params = { media_type: 'CAROUSEL', children: ids.join(','), text };
  } else if (plan.images.length) params = { ...one(plan.images[0]), text };
  else params = { media_type: 'TEXT', text };
  m?.spend();
  const c = await call('/v1.0/me/threads', params, 'POST', tk);
  if (params.media_type !== 'TEXT') {
    // Media must finish processing on Threads' side before publishing (videos can take a while)
    // capped status checks (4 for a video, 2 for photos: the Courier's request meter counts them as base cost)
    const polls = params.media_type === 'VIDEO' ? 4 : 2;
    for (let i = 0; i < polls; i++) {
      m?.spend();
      const s = await call(`/v1.0/${c.id}`, { fields: 'status,error_message' }, 'GET', tk);
      if (s.status === 'FINISHED') break;
      if (s.status === 'ERROR' || s.status === 'EXPIRED') throw new Error(`Threads could not process the media: ${s.error_message || s.status}`);
      if (i === polls - 1) throw Object.assign(new Error('Threads is still processing the media: it publishes at the next wake-up'), { defer: true });
      await new Promise((ok) => setTimeout(ok, 5000));
    }
  }
  m?.spend();
  return call('/v1.0/me/threads_publish', { creation_id: c.id }, 'POST', tk);
};

// 🔗 One-tap "Connect Threads" (admin page): Threads' own login, then a 60-day key that the Courier renews forever.
// Needs THREADS_APP_ID + THREADS_APP_SECRET (Meta app → Use cases → Threads API → Settings) and the redirect address
// added there under "Redirect callback URLs".
export const threadsAuthUrl = (env, redirect, state) => `https://threads.net/oauth/authorize?${new URLSearchParams({ client_id: env.THREADS_APP_ID, redirect_uri: redirect, scope: 'threads_basic,threads_content_publish', response_type: 'code', state })}`;
export const threadsFromCode = async (env, redirect, code) => {
  const r = await fetch(`${API}/oauth/access_token`, { method: 'POST', body: new URLSearchParams({ client_id: env.THREADS_APP_ID, client_secret: env.THREADS_APP_SECRET, grant_type: 'authorization_code', redirect_uri: redirect, code }), signal: AbortSignal.timeout(20000) });
  const short = await r.json().catch(() => ({}));
  if (!r.ok || !short.access_token) throw new Error(short.error_message || short.error?.message || `Threads answered ${r.status}`);
  const long = await call('/access_token', { grant_type: 'th_exchange_token', client_secret: env.THREADS_APP_SECRET }, 'GET', short.access_token);
  const token = long.access_token || short.access_token;
  const me = await call('/v1.0/me', { fields: 'username' }, 'GET', token);
  return { token, who: `@${me.username}` };
};
