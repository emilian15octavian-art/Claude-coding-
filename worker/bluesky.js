// Cross ✝️ 316: Bluesky publisher (open AT Protocol, free, no review). Uses the band's handle and an *app password*
// (Bluesky → Settings → Privacy and security → App passwords) stored as Cloudflare secrets BSKY_HANDLE and
// BSKY_APP_PASSWORD. Posts only Studio items the band queued or approved. Text up to 300 characters, one photo.
import { SITE_HOST, isOwnHost } from './igfeatures.js';
const PDS = 'https://bsky.social/xrpc';

const xrpc = async (method, body, jwt, raw) => {
  const r = await fetch(`${PDS}/${method}`, {
    method: 'POST',
    headers: { ...(raw ? { 'Content-Type': raw.type } : { 'Content-Type': 'application/json' }), ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}) },
    body: raw ? raw.bytes : JSON.stringify(body), signal: AbortSignal.timeout(20000),
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.message || d.error || `Bluesky answered ${r.status}`);
  return d;
};

export const bskyConnected = (env) => !!(env.BSKY_HANDLE && env.BSKY_APP_PASSWORD);

export const bskyInfo = async (env) => {
  const s = await xrpc('com.atproto.server.createSession', { identifier: env.BSKY_HANDLE, password: env.BSKY_APP_PASSWORD });
  return { handle: s.handle, did: s.did };
};
// 🔌 Daily health check (read-only): log in with the app password, then com.atproto.server.getSession confirms the
// account is active. App passwords do not expire, so there is no expiry date to keep. 2 requests.
export const bskyHealth = async (env) => {
  const s = await xrpc('com.atproto.server.createSession', { identifier: env.BSKY_HANDLE, password: env.BSKY_APP_PASSWORD });
  const r = await fetch(`${PDS}/com.atproto.server.getSession`, { headers: { Authorization: `Bearer ${s.accessJwt}` }, signal: AbortSignal.timeout(20000) });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.message || d.error || `Bluesky answered ${r.status}`);
  if (d.active === false) throw new Error(`The Bluesky account is not active (${d.status || 'deactivated'})`);
  return { who: `@${d.handle || s.handle}`, expires: null };
};

// Bluesky counts graphemes; keep it safe by trimming characters and adding the link facet when the site URL fits.
const shorten = (t, n = 300) => { const a = [...t]; return a.length <= n ? t : `${a.slice(0, n - 1).join('').trimEnd()}…`; };

// One photo as bytes. A Worker cannot fetch its own address: our own files (workers.dev, the custom domain and its www.)
// come from the assets/KV instead. A photo that is not there (404/410) is a missing image: the Courier skips Bluesky
// for that post with the reason (not a try).
const SITE = SITE_HOST;
export const missingImage = (msg) => Object.assign(new Error(msg), { missingImage: true });
const loadImage = async (env, raw) => {
  const photoUrl = new URL(raw, `https://${SITE}`).toString(); // relative links work too
  const u = new URL(photoUrl);
  let img;
  if (isOwnHost(env, u.hostname)) {
    const own = new URL(u.pathname + u.search, `https://${SITE}`).toString(); // the assets answer on any host name
    const mid = u.pathname.match(/^\/api\/studio-media\/([a-z0-9]+)$/)?.[1];
    if (mid) { const { value, metadata } = await env.WALL.getWithMetadata(`smedia:${mid}`, 'arrayBuffer'); img = new Response(value, { status: value ? 200 : 404, headers: { 'Content-Type': metadata?.type || 'image/jpeg' } }); }
    else img = await env.ASSETS.fetch(new Request(own));
  } else img = await fetch(photoUrl, { signal: AbortSignal.timeout(20000) });
  if ([404, 410].includes(img.status)) throw missingImage(`Bluesky image missing (${img.status}): ${u.pathname.split('/').pop()}`);
  // our own files: the type follows from the file name when the assets send none
  const type = img.headers.get('Content-Type') || (isOwnHost(env, u.hostname) ? ({ jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif' }[u.pathname.split('.').pop().toLowerCase()] || '') : '');
  if (!img.ok || !/^image\//.test(type)) throw new Error(`The photo could not be loaded (${img.status} ${type})`);
  const bytes = new Uint8Array(await img.arrayBuffer());
  if (bytes.length > 950000) throw new Error('Photo too large for Bluesky (max ~1 MB)');
  return { bytes, type };
};

export const publishBluesky = async (env, item, opts = {}) => {
  opts.meter?.spend(2); // session + post
  const s = await xrpc('com.atproto.server.createSession', { identifier: env.BSKY_HANDLE, password: env.BSKY_APP_PASSWORD });
  const text = shorten((item.captions?.bluesky || item.text).replace(/link in bio/gi, 'claude-coding.bleedingdebts316.workers.dev'));
  const record = { $type: 'app.bsky.feed.post', text, createdAt: new Date().toISOString(), langs: ['en'] };
  // Clickable links (facets use UTF-8 byte offsets)
  const enc = new TextEncoder();
  const facets = [];
  for (const m of text.matchAll(/(https?:\/\/)?claude-coding\.bleedingdebts316\.workers\.dev[^\s]*/g)) {
    const start = enc.encode(text.slice(0, m.index)).length;
    facets.push({ index: { byteStart: start, byteEnd: start + enc.encode(m[0]).length }, features: [{ $type: 'app.bsky.richtext.facet#link', uri: m[0].startsWith('http') ? m[0] : `https://${m[0]}` }] });
  }
  if (facets.length) record.facets = facets;
  // Bluesky gets photos with alt text (up to 4 slides of a carousel, while they fit the Courier's request budget), or
  // the reel's poster photo for video posts (Bluesky's video service needs its own upload service and job polling)
  const { crossPlan } = await import('./igfeatures.js');
  const plan = crossPlan(item, 'bluesky'), m = opts.meter;
  const images = [], dropped = [];
  for (const [k, im] of plan.images.entries()) {
    const outside = !isOwnHost(env, new URL(im.url, `https://${SITE}`).hostname); // an outside photo costs one more request
    if (k > 0 && m && !m.take(outside ? 2 : 1)) break; // extra slides only while they fit
    if (k === 0) m?.spend(outside ? 2 : 1);
    let loaded;
    try { loaded = await loadImage(env, im.url); } catch (e) { if (k > 0 && e.missingImage) { dropped.push(`slide ${k + 1} (image missing)`); continue; } throw e; } // a missing extra slide is dropped; a missing first image skips Bluesky
    const { bytes, type } = loaded;
    const up = await xrpc('com.atproto.repo.uploadBlob', null, s.accessJwt, { bytes, type });
    images.push({ image: up.blob, alt: String(im.alt || item.alt || 'Bleeding Debts 316').slice(0, 1000) });
  }
  if (images.length) record.embed = { $type: 'app.bsky.embed.images', images };
  const res = await xrpc('com.atproto.repo.createRecord', { repo: s.did, collection: 'app.bsky.feed.post', record }, s.accessJwt);
  return { id: res.uri, ...(dropped.length ? { dropped } : {}) };
};
