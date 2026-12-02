// 🔑 Keys box (admin page): the band pastes a new social key once; the hive checks it, upgrades a Meta key to a
// PERMANENT Page key when the app ID/secret are available, and keeps it in KV "keys" (never shown again, never sent
// to visitors, not in backups). Keys saved here take priority over the Cloudflare secrets of the same name.
import { cleanToken } from './threads.js';
import { AI_KEY_SLOTS, testAIKey } from './airouter.js';

export const KEY_ENV = { meta: 'META_PAGE_TOKEN', threads: 'THREADS_TOKEN', bsky: 'BSKY_APP_PASSWORD', bskyHandle: 'BSKY_HANDLE', telegram: 'TELEGRAM_BOT_TOKEN', telegramChat: 'TELEGRAM_CHAT', discord: 'DISCORD_WEBHOOK', metaAppId: 'META_APP_ID', metaAppSecret: 'META_APP_SECRET', threadsAppId: 'THREADS_APP_ID', threadsAppSecret: 'THREADS_APP_SECRET', metaLoginConfig: 'META_LOGIN_CONFIG', composio: 'COMPOSIO_API_KEY', xApiKey: 'X_API_KEY', xApiSecret: 'X_API_SECRET', xAccessToken: 'X_ACCESS_TOKEN', xAccessSecret: 'X_ACCESS_SECRET', pixabay: 'PIXABAY_KEY', ...AI_KEY_SLOTS };

// Returns env with the saved keys filled in (bindings are kept as they are)
export const withKeys = async (env) => {
  const saved = env.WALL ? ((await env.WALL.get('keys', 'json').catch(() => null)) ?? {}) : {};
  const out = { ...env };
  // the Cloudflare secret stays visible as THREADS_TOKEN_ENV: worker/threads.js picks the newest of the saved key, the
  // secret and the refreshed key by date (one explicit source), instead of the saved key silently hiding the secret
  if (!('THREADS_TOKEN_ENV' in out)) out.THREADS_TOKEN_ENV = env.THREADS_TOKEN;
  for (const [k, name] of Object.entries(KEY_ENV)) if (saved[k]) out[name] = saved[k];
  return out;
};

// 🔎 Token shape (read-only diagnostic, admin only): per platform where the key in use comes from, its length, what it
// starts like (TH = Threads, EAA = Facebook/Meta, IG = Instagram Login) and whether it carries spaces or line breaks.
// NEVER the value, a hash or any part of it.
const prefixClass = (t) => (/^TH/.test(t) ? 'TH' : /^EAA/.test(t) ? 'EAA' : /^IG/.test(t) ? 'IG' : 'other');
export const tokenShape = (raw, source) => {
  const v = String(raw ?? '');
  if (!v) return { source: 'none', length: 0, prefixClass: null, hasWhitespace: false };
  const c = cleanToken(v);
  return { source, length: v.length, prefixClass: prefixClass(c), hasWhitespace: /\s/.test(v), ...(c.length !== v.length ? { cleanedLength: c.length } : {}) };
};
export const tokenShapes = async (env) => {
  const saved = (await env.WALL.get('keys', 'json').catch(() => null)) ?? {};
  const one = (k) => tokenShape(saved[k] || env[KEY_ENV[k]], saved[k] ? 'keys' : 'env');
  const { threadsSource } = await import('./threads.js');
  const s = await threadsSource(env);
  const envTok = 'THREADS_TOKEN_ENV' in env ? env.THREADS_TOKEN_ENV : env.THREADS_TOKEN;
  const kv = await env.WALL.get('threads-token', 'json').catch(() => null);
  return {
    meta: one('meta'),
    threads: { ...tokenShape(s.raw, s.source), candidates: { keys: tokenShape(saved.threads, 'keys'), env: tokenShape(envTok, 'env'), refreshed: { ...tokenShape(kv?.token, 'kv-refreshed'), ...(kv?.at ? { at: kv.at } : {}), ...(s.stale ? { stale: s.stale } : {}) } } },
    bluesky: one('bsky'), x: one('xAccessToken'), telegram: one('telegram'),
  };
};

// Checks a pasted key against the platform before saving it; returns a plain status (never the key)
export const saveKey = async (env, platform, value, extra = '') => {
  const v = String(value || '').trim();
  if (!v || v.length > 2000) throw new Error('Paste the key first');
  const saved = (await env.WALL.get('keys', 'json')) ?? {};
  const test = { ...(await withKeys(env)) };
  let status;
  if (platform === 'meta') {
    const { upgradeMeta } = await import('./meta.js');
    const m = await upgradeMeta(env, v);
    saved.meta = m.token; saved.metaPages = m.others; saved.metaCanVideo = m.canVideo ?? null;
    status = `✅ ${m.who} · expires: ${m.expires}${m.notes.length ? ` · ${m.notes.join(', ')}` : ''}`;
  } else if (platform === 'composio') {
    const { accounts, COMPOSIO_PLATFORMS } = await import('./composio.js');
    const acc = await accounts({ ...test, COMPOSIO_API_KEY: v }, true);
    const on = Object.entries(COMPOSIO_PLATFORMS).filter(([, tk]) => acc[tk]).map(([p]) => p);
    saved.composio = v; status = `✅ Composio · connected: ${on.join(', ') || 'none yet (connect the apps once in Composio)'}`;
  } else if (platform === 'x') {
    // 𝕏 the 4 keys from developer.x.com → the app → Keys and tokens, pasted together (any spaces/new lines between them),
    // in the order X shows them: API Key, API Key Secret, Access Token, Access Token Secret
    const parts = v.split(/[\s,;]+/).filter(Boolean);
    if (parts.length !== 4) throw new Error(`Paste all 4 X keys together (API Key, API Key Secret, Access Token, Access Token Secret): got ${parts.length}`);
    const [xApiKey, xApiSecret, xAccessToken, xAccessSecret] = parts;
    if (!/^\d+-/.test(xAccessToken)) throw new Error('The 3rd value should be the Access Token (it starts with digits and a dash). Order: API Key, API Key Secret, Access Token, Access Token Secret');
    const { xInfo } = await import('./x.js');
    const i = await xInfo({ X_API_KEY: xApiKey, X_API_SECRET: xApiSecret, X_ACCESS_TOKEN: xAccessToken, X_ACCESS_SECRET: xAccessSecret });
    Object.assign(saved, { xApiKey, xApiSecret, xAccessToken, xAccessSecret });
    status = `✅ X @${i.username}: the hive now posts there (text + site link)`;
  } else if (platform === 'threads') {
    test.THREADS_TOKEN = cleanToken(v);
    const { threadsInfo } = await import('./threads.js');
    await env.WALL.delete('threads-token'); // start the renewal cycle from the new key
    const i = await threadsInfo({ ...test, THREADS_TOKEN_ENV: test.THREADS_TOKEN, WALL: { get: async () => null } }); // only the pasted key is tested
    saved.threads = cleanToken(v); saved.threadsAt = new Date().toISOString(); status = `✅ Threads @${i.username}`;
  } else if (platform === 'bsky') {
    test.BSKY_APP_PASSWORD = v; if (extra) test.BSKY_HANDLE = extra.replace(/^@/, '');
    const { bskyInfo } = await import('./bluesky.js');
    const i = await bskyInfo(test);
    saved.bsky = v; if (extra) saved.bskyHandle = test.BSKY_HANDLE; status = `✅ Bluesky @${i.handle}`;
  } else if (platform === 'telegram') {
    test.TELEGRAM_BOT_TOKEN = cleanToken(v); if (extra) test.TELEGRAM_CHAT = extra.trim();
    const { telegramInfo } = await import('./channels.js');
    const i = await telegramInfo(test);
    saved.telegram = test.TELEGRAM_BOT_TOKEN; if (extra) saved.telegramChat = test.TELEGRAM_CHAT; status = `✅ Telegram “${i.channel}” via @${i.bot}`;
  } else if (platform === 'pixabay') {
    // 🎞️ free-use stock videos for lyric reels (Pixabay licence: commercial use, no attribution). One test search.
    const r = await fetch(`https://pixabay.com/api/videos/?key=${encodeURIComponent(v)}&q=storm&per_page=3`, { signal: AbortSignal.timeout(15000) });
    if (!r.ok) throw new Error(`Pixabay refused the key (${r.status}): copy it from pixabay.com/api/docs while logged in`);
    const d = await r.json().catch(() => ({}));
    saved.pixabay = v; status = `✅ Pixabay · ${d.totalHits ?? 0} free storm videos found in the test search`;
  } else if (platform === 'discord') {
    test.DISCORD_WEBHOOK = v;
    const { discordConnected, discordInfo } = await import('./channels.js');
    if (!discordConnected(test)) throw new Error('That is not a Discord webhook link (https://discord.com/api/webhooks/…)');
    const i = await discordInfo(test);
    saved.discord = v; status = `✅ Discord webhook “${i.name}”`;
  } else if (AI_KEY_SLOTS[platform]) {
    // 🧠 AI provider key (Groq, Gemini, OpenRouter, DeepSeek, Grok): one tiny test question, then saved.
    const k = v.replace(/\s+/g, '');
    const model = extra.trim() || undefined;
    status = await testAIKey(platform, k, model);
    saved[platform] = k;
    if (model) { const c = (await env.WALL.get('ai-config', 'json')) ?? {}; c.model = { ...(c.model || {}), [platform]: model }; await env.WALL.put('ai-config', JSON.stringify(c)); }
  } else if (platform === 'metaLoginConfig') {
    const c = v.replace(/[^0-9]/g, '');
    if (!/^\d{8,25}$/.test(c)) throw new Error(`That does not look like a Login Configuration ID (digits only): got ${c.length} characters`);
    saved.metaLoginConfig = c; status = '✅ Saved. The 🔗 Connect Facebook button will now use it for one-tap connect.';
  } else if (['metaAppId', 'metaAppSecret', 'threadsAppId', 'threadsAppSecret'].includes(platform)) {
    const c = v.replace(/[^A-Za-z0-9]/g, ''); // phones add invisible characters, spaces or quotes when copying
    // Pick the right slot by its shape: an app ID is only digits, an app secret is 32 letters/numbers
    if (platform !== 'metaLoginConfig') {
      const fam = platform.startsWith('meta') ? 'meta' : 'threads';
      if (/^\d{8,20}$/.test(c)) platform = `${fam}AppId`; else if (/^[a-f0-9]{32}$/i.test(c)) platform = `${fam}AppSecret`;
    }
    if (!/^[A-Za-z0-9]{6,64}$/.test(c)) throw new Error(`That does not look like an app ${/Id$/.test(platform) ? 'ID (digits only)' : 'secret (32 letters and numbers)'}: got ${c.length} characters`);
    saved[platform] = c; status = `✅ Saved as the ${/Id$/.test(platform) ? 'App ID' : 'App secret'}. When the ID and the secret are both saved, the 🔗 Connect button works.`;
  } else throw new Error('Unknown platform');
  await env.WALL.put('keys', JSON.stringify(saved));
  return status;
};

// 🔗 Connect buttons: the admin page asks for a login link (one-time state, 10 minutes); the platform sends the band
// back to /api/fans/oauth/<platform>, where the code becomes a saved key.
export const OAUTH_REDIRECT = (origin, p) => `${origin}/api/fans/oauth/${p}`;
export const startConnect = async (env, origin, platform) => {
  const e = await withKeys(env);
  const state = [...crypto.getRandomValues(new Uint8Array(18))].map((b) => b.toString(16).padStart(2, '0')).join('');
  await env.WALL.put(`oauth:${state}`, platform, { expirationTtl: 600 });
  if (platform === 'meta') {
    if (!e.META_APP_ID || !e.META_APP_SECRET) throw new Error('First save the Meta App ID and App secret (Meta app → App settings → Basic) in the 🔑 box');
    return (await import('./meta.js')).metaAuthUrl(e, OAUTH_REDIRECT(origin, 'meta'), state);
  }
  if (platform === 'threads') {
    if (!e.THREADS_APP_ID || !e.THREADS_APP_SECRET) throw new Error('First save the Threads App ID and secret (Meta app → Use cases → Threads API → Settings) in the 🔑 box');
    return (await import('./threads.js')).threadsAuthUrl(e, OAUTH_REDIRECT(origin, 'threads'), state);
  }
  throw new Error('Unknown platform');
};
export const finishConnect = async (env, origin, platform, code, state) => {
  if (!/^[a-f0-9]{36}$/.test(state || '') || (await env.WALL.get(`oauth:${state}`)) !== platform) throw new Error('This login link expired. Tap 🔗 Connect again.');
  await env.WALL.delete(`oauth:${state}`);
  const e = await withKeys(env);
  const saved = (await env.WALL.get('keys', 'json')) ?? {};
  let msg;
  if (platform === 'meta') { const m = await (await import('./meta.js')).metaFromCode(e, OAUTH_REDIRECT(origin, 'meta'), code); saved.meta = m.token; saved.metaPages = m.others; saved.metaCanVideo = m.canVideo ?? null; msg = `Facebook + Instagram connected: ${m.who} (expires: ${m.expires})${m.canVideo === false ? ' · ⚠️ Facebook videos will wait until the key has publish_video' : ''}`; }
  else { const t = await (await import('./threads.js')).threadsFromCode(e, OAUTH_REDIRECT(origin, 'threads'), code); saved.threads = t.token; saved.threadsAt = new Date().toISOString(); await env.WALL.delete('threads-token'); msg = `Threads connected: ${t.who}`; }
  await env.WALL.put('keys', JSON.stringify(saved));
  return msg;
};
