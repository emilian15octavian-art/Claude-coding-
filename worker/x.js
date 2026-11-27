// 𝕏 Direct X (Twitter) posting, without Composio: the band's own X app keys (OAuth 1.0a "user context": API Key,
// API Key Secret, Access Token, Access Token Secret, all from developer.x.com → the app → Keys and tokens, with
// "Read and write" permission). Saved once in the admin 🔑 Keys box, never in code or chat. Free X API plan: text posts.
// Requests are signed with HMAC-SHA1 (WebCrypto), as X requires for OAuth 1.0a.
const API = 'https://api.x.com';

export const xConnected = (env) => !!(env.X_API_KEY && env.X_API_SECRET && env.X_ACCESS_TOKEN && env.X_ACCESS_SECRET);

// RFC 3986 percent-encoding (OAuth 1.0a is strict about it)
const pct = (s) => encodeURIComponent(String(s)).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf)));

// The OAuth 1.0a Authorization header for one request. Query (and form) parameters are signed; a JSON body is not.
export const oauthHeader = async (env, method, url, { nonce, timestamp, form = {} } = {}) => {
  const u = new URL(url);
  const oauth = {
    oauth_consumer_key: env.X_API_KEY,
    oauth_nonce: nonce ?? crypto.randomUUID().replace(/-/g, ''),
    oauth_signature_method: 'HMAC-SHA1',
    oauth_timestamp: String(timestamp ?? Math.floor(Date.now() / 1000)),
    oauth_token: env.X_ACCESS_TOKEN,
    oauth_version: '1.0',
  };
  const params = [...Object.entries(oauth), ...u.searchParams.entries(), ...Object.entries(form)].map(([k, v]) => [pct(k), pct(v)]).sort((a, b) => (a[0] === b[0] ? (a[1] < b[1] ? -1 : 1) : a[0] < b[0] ? -1 : 1));
  const base = [method.toUpperCase(), pct(`${u.origin}${u.pathname}`), pct(params.map(([k, v]) => `${k}=${v}`).join('&'))].join('&');
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(`${pct(env.X_API_SECRET)}&${pct(env.X_ACCESS_SECRET)}`), { name: 'HMAC', hash: 'SHA-1' }, false, ['sign']);
  oauth.oauth_signature = b64(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(base)));
  return `OAuth ${Object.entries(oauth).map(([k, v]) => `${pct(k)}="${pct(v)}"`).join(', ')}`;
};

const call = async (env, method, path, body) => {
  const url = `${API}${path}`;
  const r = await fetch(url, { method, headers: { Authorization: await oauthHeader(env, method, url), ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(20000) });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(`X: ${d.detail || d.title || d.errors?.[0]?.message || `answered ${r.status}`}${r.status === 401 ? ' (check the 4 keys and that the app has Read and write; regenerate the Access Token after changing permissions)' : ''}`.slice(0, 200)), { status: r.status });
  return d;
};

// Who the keys belong to (the Keys box test)
export const xInfo = async (env) => (await call(env, 'GET', '/2/users/me')).data ?? {};

// The post text for X: the caption for X (or the main text), "link in bio" → the site address, max 280 characters
export const xText = (item, link = 'claude-coding.bleedingdebts316.workers.dev') => {
  let t = String(item.captions?.x || item.text || '').trim().replace(/\n{2,}/g, '\n').replace(/link in bio/gi, link);
  if (!t.includes(link)) t = `${t}\n${link}`;
  if (t.length > 280) t = `${t.slice(0, 280 - link.length - 2).trim()}…\n${link}`;
  return t;
};

export const publishX = async (env, item) => {
  const d = await call(env, 'POST', '/2/tweets', { text: xText(item) });
  return { id: d.data?.id ?? null };
};
