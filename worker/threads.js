// Cross ✝️ 316: Threads publisher (official Threads API, free, 250 posts a day; no review needed for the band's own
// account as an app tester). Token: Cloudflare secret THREADS_TOKEN (long-lived, 60 days). The Courier refreshes it
// every ~30 days and keeps the fresh one in KV "threads-token", so it never expires while the hive runs.
// Posts only Studio items the band queued or approved. Text up to 500 characters, one photo or video.
const API = 'https://graph.threads.net';

// Pasted keys often carry spaces, quotes, line breaks or an 'access_token=' prefix: keep only the key itself
export const cleanToken = (t) => String(t || '').trim().replace(/^["']|["']$/g, '').replace(/^.*access_token=/, '').replace(/[&\s].*$/s, '');
export const threadsConnected = (env) => !!env.THREADS_TOKEN;
const token = async (env) => cleanToken((await env.WALL?.get('threads-token', 'json'))?.token || env.THREADS_TOKEN);

const call = async (path, params = {}, method = 'GET', tk) => {
  const q = new URLSearchParams({ ...params, access_token: tk });
  const r = await fetch(`${API}${path}${method === 'GET' ? `?${q}` : ''}`, { method, ...(method === 'GET' ? {} : { body: q }), signal: AbortSignal.timeout(20000) });
  const d = await r.json().catch(() => ({}));
  if (!r.ok || d.error) throw new Error(d.error?.message || `Threads answered ${r.status}`);
  return d;
};

// Keeps the 60-day token alive: refreshes once it is older than 30 days (a token must be at least 24 h old)
export const refreshThreads = async (env) => {
  const saved = await env.WALL.get('threads-token', 'json');
  if (saved && Date.now() - Date.parse(saved.at) < 30 * 864e5) return false;
  const d = await call('/refresh_access_token', { grant_type: 'th_refresh_token' }, 'GET', cleanToken(saved?.token || env.THREADS_TOKEN));
  if (d.access_token) await env.WALL.put('threads-token', JSON.stringify({ token: d.access_token, at: new Date().toISOString() }));
  return true;
};

export const threadsInfo = async (env) => {
  const d = await call('/v1.0/me', { fields: 'id,username' }, 'GET', await token(env));
  return { username: d.username, id: d.id };
};

export const publishThreads = async (env, item) => {
  const tk = await token(env);
  const text = String(item.captions?.threads || item.captions?.instagram || item.text || '').slice(0, 500);
  const m = item.media;
  const params = m?.type === 'video' ? { media_type: 'VIDEO', video_url: m.url, text } : m?.url ? { media_type: 'IMAGE', image_url: m.url, text } : { media_type: 'TEXT', text };
  const c = await call('/v1.0/me/threads', params, 'POST', tk);
  if (params.media_type !== 'TEXT') {
    // Media must finish processing on Threads' side before publishing (videos can take a while)
    for (let i = 0; i < 12; i++) {
      const s = await call(`/v1.0/${c.id}`, { fields: 'status,error_message' }, 'GET', tk);
      if (s.status === 'FINISHED') break;
      if (s.status === 'ERROR' || s.status === 'EXPIRED') throw new Error(`Threads could not process the media: ${s.error_message || s.status}`);
      if (i === 11) throw new Error('Threads is still processing the video: will retry next shift');
      await new Promise((ok) => setTimeout(ok, 5000));
    }
  }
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
