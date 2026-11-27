import { examAndFix } from './viral.js';
import { repairPost, usedBank } from './fixer.js';
import { leaksIn } from './leaks.js';
import { cleanToken } from './threads.js';
import { GRAPH_VERSION, igParams, crossPlan, directOnly, trialRefusal, meter } from './igfeatures.js';
// Cross ✝️ 316 (phase 1): the band's own publisher for its Facebook Page and Instagram professional account, through
// Meta's official Graph API with the Page key in the META_PAGE_TOKEN secret (never in code or chat).
// Rules: only posts the band created or approved in the Studio (admin page) are published, only to the band's own
// accounts. Facebook is scheduled natively at the exact time; Instagram is published by the Courier bot at the first
// shift after the chosen time. Media must be public URLs (photos/videos hosted on this site, or https links).
const GRAPH = `https://graph.facebook.com/${GRAPH_VERSION}`; // the version lives in worker/igfeatures.js (one constant)

const call = async (env, path, params = {}, method = 'GET') => {
  const body = new URLSearchParams({ ...params, access_token: cleanToken(env.META_PAGE_TOKEN) });
  const url = method === 'GET' ? `${GRAPH}/${path}?${body}` : `${GRAPH}/${path}`;
  const r = await fetch(url, { method, body: method === 'GET' ? undefined : body, signal: AbortSignal.timeout(20000) });
  const d = await r.json().catch(() => ({}));
  // the Graph error code/subcode travel with the error (e.g. 2207081: not eligible for trial reels)
  if (!r.ok || d.error) throw Object.assign(new Error(d.error?.message || `Meta answered ${r.status}`), { code: d.error?.code, subcode: d.error?.error_subcode });
  return d;
};

// Who the key belongs to: the Page and its linked Instagram account (cached per server for an hour).
let infoCache = { t: 0, info: null, key: '' };
export const metaInfo = async (env) => {
  if (!env.META_PAGE_TOKEN) return null;
  if (infoCache.info && infoCache.key === env.META_PAGE_TOKEN && Date.now() - infoCache.t < 36e5) return infoCache.info; // a new key is checked fresh
  const d = await call(env, 'me', { fields: 'id,name,instagram_business_account{id,username}' });
  const info = { pageId: d.id, pageName: d.name, igId: d.instagram_business_account?.id || null, igUser: d.instagram_business_account?.username || null };
  // Safety: a key can read a Page but still lack posting rights. Check the real scopes so "connected" never lies.
  if (env.META_APP_ID && env.META_APP_SECRET) {
    try {
      const dbg = (await graph('debug_token', { input_token: cleanToken(env.META_PAGE_TOKEN), access_token: `${env.META_APP_ID}|${env.META_APP_SECRET}` })).data;
      const need = ['pages_manage_posts', 'instagram_content_publish'];
      info.missing = (dbg?.scopes ? need.filter((x) => !dbg.scopes.includes(x)) : []);
      info.canPost = info.missing.length === 0;
      // expiry (0 = never) and the 90-day data-access window, for the Connection doctor's "Reconnect" warning
      info.expires = dbg?.expires_at ? new Date(dbg.expires_at * 1000).toISOString() : dbg?.expires_at === 0 ? 'never' : null;
      info.dataExpires = dbg?.data_access_expires_at ? new Date(dbg.data_access_expires_at * 1000).toISOString() : null;
    } catch { info.canPost = undefined; }
  }
  infoCache = { t: Date.now(), info, key: env.META_PAGE_TOKEN };
  return info;
};

const isVideo = (m) => m?.type === 'video';

// Facebook Page: text (+ link), photo(s) with alt text or video; scheduled natively when the time is at least 12 minutes
// away. A carousel becomes a multi-photo post (each photo uploaded unpublished with its alt text, then one post with
// attached_media) when it fits the Courier's request budget, else its first photo.
export const publishFacebook = async (env, item, opts = {}) => {
  const info = await metaInfo(env);
  if (!info?.pageId) throw new Error('Facebook is not connected');
  const text = item.captions?.facebook || item.text;
  const when = Math.floor(Date.parse(item.when) / 1000);
  const sched = when - Date.now() / 1000 > 720 ? { published: 'false', scheduled_publish_time: String(when) } : {};
  const plan = crossPlan(item, 'facebook'), m = opts.meter;
  if (plan.video) { m?.spend(); return call(env, `${info.pageId}/videos`, { file_url: plan.video.url, description: text, ...sched }, 'POST'); }
  if (plan.images.length > 1 && (!m || m.take(plan.images.length + 1))) {
    const ids = [];
    for (const im of plan.images) ids.push((await call(env, `${info.pageId}/photos`, { url: im.url, published: 'false', ...(sched.published ? { temporary: 'true' } : {}), alt_text_custom: im.alt }, 'POST')).id);
    return call(env, `${info.pageId}/feed`, { message: text, ...Object.fromEntries(ids.map((id, i) => [`attached_media[${i}]`, JSON.stringify({ media_fbid: id })])), ...sched }, 'POST');
  }
  m?.spend();
  if (plan.images.length) return call(env, `${info.pageId}/photos`, { url: plan.images[0].url, caption: text, alt_text_custom: plan.images[0].alt, ...sched }, 'POST');
  return call(env, `${info.pageId}/feed`, { message: text, ...(item.link ? { link: item.link } : {}), ...sched }, 'POST');
};

// Wait until Instagram has processed a container (videos, reels, carousels with video): up to about 2 minutes
const ready = async (env, id, m) => {
  for (let i = 0; i < 12; i++) {
    m?.spend();
    const s = await call(env, id, { fields: 'status_code' });
    if (s.status_code === 'FINISHED') return;
    if (s.status_code === 'ERROR' || s.status_code === 'EXPIRED') throw new Error('Instagram could not process the video');
    await new Promise((res) => setTimeout(res, 10000));
  }
};

// Instagram (official Content Publishing API): photo with alt text, carousel (2-10, alt text per slide), Reel with cover,
// trial reel (trial_params), collaborators; then the first comment and an optional story. The features come from the
// Studio item's `ig` (chosen by the Promoter, editable in the Studio; map in worker/igfeatures.js). Instagram has no
// native scheduling in the API, so this runs when due. A trial reel Instagram refuses throws (the Courier HOLDS it).
export const publishInstagram = async (env, item, opts = {}) => {
  const info = await metaInfo(env);
  if (!info) throw new Error('Instagram is not connected (no Meta key)');
  if (!info.igId) throw new Error('No Instagram professional account is linked to the Facebook Page');
  if (!item.media?.url) throw new Error('Instagram needs a photo or a video');
  const caption = item.captions?.instagram || item.text;
  const m = opts.meter;
  const { children, main } = igParams(item, caption);
  let creation = item.igContainer; // a retry publishes the same container instead of making a second post
  if (!creation) {
    if (children) {
      const ids = [];
      for (const c of children) { m?.spend(); ids.push((await call(env, `${info.igId}/media`, c, 'POST')).id); }
      main.children = ids.join(',');
    }
    m?.spend();
    creation = (await call(env, `${info.igId}/media`, main, 'POST')).id;
    item.igContainer = String(creation);
  }
  if (main.media_type === 'REELS' || (children ?? []).some((c) => c.media_type === 'VIDEO')) await ready(env, creation, m);
  m?.spend();
  const pub = await call(env, `${info.igId}/media_publish`, { creation_id: creation }, 'POST');
  const out = { id: pub.id, used: [main.trial_params ? `trial reel (${item.ig.trial.graduation_strategy})` : null, main.cover_url ? 'reel cover' : null, main.alt_text || children?.some((c) => c.alt_text) ? 'alt text' : null, main.collaborators ? 'collaborators' : null].filter(Boolean) };
  // 💬 the first comment (the band's own account on its own post): the call to action + extra hashtags. A failing
  // comment never undoes the post; it is recorded on the result.
  if (item.ig?.firstComment && pub.id) {
    if (!m || m.take(1)) {
      try { await call(env, `${pub.id}/comments`, { message: item.ig.firstComment.slice(0, 2200) }, 'POST'); out.firstComment = { ok: true }; out.used.push('first comment'); }
      catch (e) { out.firstComment = { ok: false, error: String(e?.message || e).slice(0, 120) }; }
    } else out.firstComment = { ok: false, error: 'over the request budget this run' };
  }
  // 📲 a story with the same photo/video, only when the band ticked it (stories have no caption and no stickers in the API)
  if (item.ig?.story && (!m || m.take(2))) {
    try {
      const st = await call(env, `${info.igId}/media`, { media_type: 'STORIES', ...(item.media.type === 'video' ? { video_url: item.media.url } : { image_url: item.media.url }) }, 'POST');
      if (item.media.type === 'video') await ready(env, st.id, m);
      await call(env, `${info.igId}/media_publish`, { creation_id: st.id }, 'POST'); out.story = { ok: true }; out.used.push('story');
    } catch (e) { out.story = { ok: false, error: String(e?.message || e).slice(0, 120) }; }
  }
  return out;
};

// 📮 Courier (hive bot, every shift): publishes Studio items that are due (Instagram, and Facebook items that were
// too close to schedule natively). Max 1 item per shift (an Instagram video can need a dozen status checks). Results are written back into the Studio list.
export const AUTH_ERROR = /no instagram professional account is linked|access token|oauth|session has expired|expired|unauthori[sz]ed|invalid.*(token|password|identifier)|authentication|permission|\b401\b|\b403\b|bot was kicked|not enough rights|unknown webhook|not connected/i;
// Cross-post a Facebook item to the band's other Pages (saved with the key). A failing extra Page never blocks anything.
const crossPages = async (env, item) => {
  const pages = (await env.WALL.get('keys', 'json'))?.metaPages ?? [];
  item.pages ??= {};
  for (const pg of pages) {
    if (pg.off || item.pages[pg.id]?.ok) continue;
    try { const r = await publishFacebook({ ...env, META_PAGE_TOKEN: pg.token }, item); item.pages[pg.id] = { ok: true, name: pg.name, id: r.id || r.post_id || null }; }
    catch (e) { item.pages[pg.id] = { ok: false, name: pg.name, error: String(e?.message || e).slice(0, 120) }; }
  }
};
// 🔁 Duplicate guard: the same text must never go out twice on the same platform (20 Nov 2026: a post Metricool
// published at 10:31 was also waiting in the hive queue). Two texts are "the same post" when, ignoring links, hashtags,
// mentions, emoji and punctuation: they carry the same numbers (so countdowns, episodes and dates stay different posts)
// AND most of their words match (75%), or their opening line is identical and at least half the words match.
// Checked per platform, before anything is published: against the last 30 days of Studio posts on that platform and,
// for Instagram, the account's latest captions (whatever posted them). A match skips only that platform.
// `allowRepeat: true` on an item (Studio checkbox) opts out.
export const normPost = (t) => String(t || '').toLowerCase().replace(/\blinks?(?:'s| is)? in (?:the |my |our )?(?:bio|profile)\b|\bon our site\b/g, ' ') /* the Fixer turns one into the other: same post */.replace(/https?:\/\/\S+/g, ' ').replace(/[#@][\p{L}\p{N}_.]+/gu, ' ').replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();
let preps = new Map(); // each text is normalised once per Courier run (CPU budget)
const prep = (t) => {
  let r = preps.get(t); if (r) return r;
  const n = normPost(t);
  r = { all: n, first: normPost(String(t || '').trim().split(/\n/)[0]), words: new Set(n.split(' ').filter((w) => w.length > 2 || /\d/.test(w))), nums: (n.match(/\d+/g) ?? []).join(' ') };
  preps.set(t, r); return r;
};
export const samePost = (a, b) => {
  const A = prep(a), B = prep(b);
  if (!A.all || !B.all || A.nums !== B.nums) return false;
  if (A.all === B.all) return true;
  if (A.words.size < 6 || B.words.size < 6) return false;
  let both = 0; for (const w of A.words) if (B.words.has(w)) both++;
  const j = both / (A.words.size + B.words.size - both);
  return j >= 0.75 || (A.first.length >= 20 && A.first === B.first && j >= 0.5);
};
const textOn = (x, p) => String(x.captions?.[p] || x.text || '');
// → { platform: { of, where } } for the item's platforms that would repeat a post already out there
export const findDuplicate = (item, list, igRecent = []) => {
  const hits = {};
  if (item.allowRepeat) return hits;
  const since = Date.now() - 30 * 864e5;
  for (const p of item.platforms) {
    if (item.results?.[p]?.ok || item.results?.[p]?.skipped) continue;
    const mine = textOn(item, p);
    if (!mine.trim()) continue;
    for (const x of list) {
      const r = x.results?.[p];
      if (x === item || x.id === item.id || !r?.ok || (Date.parse(r.at) || 0) < since) continue;
      if (samePost(mine, textOn(x, p))) { hits[p] = { of: x.id, where: 'studio' }; break; }
    }
    if (p === 'instagram' && !hits[p]) {
      const m = igRecent.find((c) => (Date.parse(c.at) || Date.now()) >= since && samePost(mine, c.caption));
      if (m) hits[p] = { of: m.permalink || m.id, where: 'instagram' };
    }
  }
  return hits;
};
// ✍️ Editor gate (the band: "verify posts yourself, always"): before a post goes out, it must not invent band facts,
// misquote a verse, carry a wrong countdown, promise video on a photo, or use off-brand hashtags. A post that fails is
// HELD (status 'held', reasons listed in the Studio) for the band to fix or approve, never posted as it is.
// `approved: true` on an item (the band OK'd it in the Studio) skips the gate.
export const LAUNCH = Date.UTC(2026, 11, 10);
const INVENTED = [
  [/\b(carpenter|electrician|plumber|mechanic|car repair|repair shop|fix(es|ing)? cars|accountant|nurse|teacher|programmer|truck driver|warehouse)\b/i, 'invents a day job for a band member'],
  [/\b(mr\.? d\.?i\.?p\.?|rush) and i\b/i, 'speaks as one band member ("… and I"): the band speaks as "we"'],
  [/church services?|our (tour|label|manager|record deal|album sales|million|grammy)/i, 'states something the band never said (church services, tour, label, sales…)'],
  [/latest blog post|new blog post/i, 'points to a blog post that may not exist'],
  [/#(thedebtcollectors|debtcollectors|bleedingdebts)\b/i, 'off-brand hashtag (use #bleedingdebts316)'],
  // band decision 25 Nov 2026: the songs are on every store through RouteNote except Spotify, on purpose; posts may
  // say so (the band disagrees with how Spotify treats small independent artists) but never send people there
  [/open\.spotify\.com|spotify\.link|spoti\.fi|pre-?save|(listen|stream|find|follow|add) (us |it |this )?on spotify|on spotify now|spotify (link|playlist)/i, 'sends people to Spotify (band rule: no Spotify links or calls to listen there)'],
];
export const editorCheck = (item, now = Date.now()) => {
  if (item.approved) return [];
  const t = [item.text, ...Object.values(item.captions ?? {}), item.ig?.firstComment].filter(Boolean).join('\n');
  const issues = INVENTED.filter(([re]) => re.test(t)).map(([, why]) => why);
  issues.push(...leaksIn(t)); // text about a post instead of the post (the Fixer repairs these first; this catches what it could not)
  if (/%2[0-9a-f]|%3[a-f]|&amp;|&#\d+;|\\u[0-9a-f]{4}/i.test(t)) issues.push('encoding junk in the caption (%23, &amp;…): it would show literally');
  if (/matthew 11:28/i.test(t) && /all who are weary/i.test(t)) issues.push('misquotes Matthew 11:28 (NIV: "all you who are weary")');
  if (/(watch|wait) (till|until|to) the end/i.test(t) && item.media?.type !== 'video') issues.push('says "watch till the end" but the post is not a video');
  // countdowns must match the real days left to the 10 December launch on the day it goes out
  const day = Date.UTC(new Date(now).getUTCFullYear(), new Date(now).getUTCMonth(), new Date(now).getUTCDate());
  const left = Math.round((LAUNCH - day) / 864e5);
  for (const m of t.matchAll(/\(?(\d{1,3}) days?\)?(?= until| to go| left|\))/gi)) if (+m[1] !== left && left >= 0) { issues.push(`countdown says ${m[1]} days but ${left} are left`); break; }
  return [...new Set(issues)];
};
// 🚧 Barrier: a platform where a published post failed the live check is CLOSED: nothing more posts there until the
// fix is live (it reopens by itself when a new release is deployed) or the band reopens it in the Studio.
const releaseOf = async (env) => { try { return (await (await env.ASSETS.fetch(new Request('https://x/version.json'))).json()).commit || ''; } catch { return ''; } };
export const barrierState = async (env) => {
  const b = (await env.WALL.get('barrier', 'json')) ?? {};
  const rel = await releaseOf(env);
  let changed = false;
  for (const [p, v] of Object.entries(b)) if (v?.release && rel && v.release !== rel) { delete b[p]; changed = true; } // a new release: the fix is live
  if (changed) await env.WALL.put('barrier', JSON.stringify(b));
  return { b, rel };
};
// What went live must match what was sent: real hashtags (no "%23"), the caption's first line, and a reel for videos.
export const verifyLive = (item, live) => {
  const sent = String(item.captions?.instagram || item.text || ''), got = String(live.caption || '');
  const issues = [];
  if (/%23/.test(got)) issues.push('hashtags arrived as "%23" (not clickable)');
  if (/#\w/.test(sent) && !/#\w/.test(got)) issues.push('hashtags missing');
  const first = sent.trim().split('\n')[0].slice(0, 30).toLowerCase();
  if (first && !got.toLowerCase().includes(first)) issues.push('caption does not match what was sent');
  if (item.media?.type === 'video' && live.type && live.type !== 'VIDEO') issues.push(`posted as ${live.type}, not as a video/reel`);
  return issues;
};
// Does the poster photo exist? Our own files are read from the assets/KV (a Worker cannot fetch its own workers.dev
// address); an outside link gets one HEAD request. Only a clear "not there" (404/410) counts as missing.
const posterOk = async (env, raw) => {
  let u; try { u = new URL(raw, 'https://claude-coding.bleedingdebts316.workers.dev'); } catch { return false; }
  try {
    if (u.hostname === 'claude-coding.bleedingdebts316.workers.dev') {
      const mid = u.pathname.match(/^\/api\/studio-media\/([a-z0-9]+)$/)?.[1];
      if (mid) return !!(await env.WALL.getWithMetadata(`smedia:${mid}`)).metadata;
      return (await env.ASSETS.fetch(new Request(u.toString(), { method: 'HEAD' }))).ok;
    }
    const r = await fetch(u.toString(), { method: 'HEAD', signal: AbortSignal.timeout(10000) });
    return ![404, 410].includes(r.status);
  } catch { return true; } // not reachable from here: the platform will tell
};
const blocked = (x) => x.platforms.every((p) => x.results?.[p]?.ok || x.results?.[p]?.skipped || x.results?.[p]?.auth);
export const courier = async (env) => {
  const { bskyConnected, publishBluesky } = await import('./bluesky.js');
  const { threadsConnected, publishThreads, refreshThreadsLogged } = await import('./threads.js');
  if (threadsConnected(env)) await refreshThreadsLogged(env); // a failed renewal is recorded for the Connection doctor (the old key still works for weeks)
  const ch = await import('./channels.js');
  const cz = await import('./composio.js');
  const viaComposio = new Set(await cz.connectedPlatforms(env)); // platforms Composio keeps connected (no keys to re-paste)
  if (!viaComposio.size && !env.META_PAGE_TOKEN && !bskyConnected(env) && !threadsConnected(env) && !ch.telegramConnected(env) && !ch.discordConnected(env)) return { ok: true, summary: 'No social account connected: skipped' };
  const list = (await env.WALL.get('studio', 'json')) ?? [];
  // An autopilot post more than 2 hours past its peak slot is dropped (the next slot has its own post): no backlog,
  // no 4 a.m. posts. Platforms it already reached keep their result.
  // ⏰ Missed = priority (the band's rule): an autopilot post that missed its slot TODAY (up to 12 h late, never reached
  // any platform) is rescued and goes first; it may also ride along as a second post. Older than that: dropped.
  for (const x of list) {
    if (x.by !== 'promoter' || x.status !== 'queued') continue;
    const late = Date.now() - Date.parse(x.when), reached = x.platforms.some((p) => x.results?.[p]?.ok);
    if (late <= 2 * 36e5) continue;
    if (!reached && late <= 12 * 36e5 && new Date(x.when).getUTCDate() === new Date().getUTCDate()) { x.missed = true; continue; }
    x.status = reached ? 'published' : 'skipped'; x.stale = true;
  }
  // Autopilot posts pick up accounts connected after they were written (e.g. the Composio key saved later): the
  // Promoter's platform list is "everything the band has connected", resolved again at publish time.
  const { xConnected, publishX } = await import('./x.js');
  const allowed = new Set([...viaComposio, ...(bskyConnected(env) ? ['bluesky'] : []), ...(xConnected(env) ? ['x'] : [])]);
  const { PROMO_SLOTS, TEAM } = await import('./bots.js');
  const m = meter(TEAM.find(([n]) => n === 'courier')?.[2] ?? 15); // optional extras only while they fit the Courier's share
  for (const x of list) if (x.by === 'promoter' && x.status === 'queued' && !x.missed && Number.isInteger(x.slot) && PROMO_SLOTS[x.slot] != null) { const d = new Date(x.when); d.setUTCHours(PROMO_SLOTS[x.slot], 30, 0, 0); x.when = d.toISOString(); }
  for (const x of list) if (x.by === 'promoter' && x.status === 'queued') for (const p of allowed) if (!x.platforms.includes(p)) x.platforms.push(p);
  // Duplicate guard (see findDuplicate): repeats are skipped before anything is published, and two identical queued
  // items can never both go out (the first one published becomes history for the second).
  let igRecent = [];
  if (viaComposio.has('instagram')) { try { igRecent = await cz.recentInstagram(env); } catch { /* guard still checks the Studio history */ } }
  // 🧯 the Fixer first (before the duplicate guard, so a repaired caption is checked too): bot posts with broken words
  // get one of the band's unused caption blocks; time, platforms and media never change
  { const used = usedBank(list); list.forEach((x, k) => { if (x.status === 'queued' && Date.parse(x.when) <= Date.now() + 36e5) repairPost(x, k, used); }); }
  let dupes = 0; preps = new Map();
  for (const x of list) {
    if (x.status !== 'queued' || Date.parse(x.when) > Date.now() + 36e5) continue;
    const hits = Object.entries(findDuplicate(x, list, igRecent));
    if (!hits.length) continue;
    x.results ??= {};
    for (const [p, d] of hits) x.results[p] = { ok: false, skipped: true, duplicate: d, error: `Already posted (${d.where}: ${d.of}): not repeated`, at: new Date().toISOString() };
    x.duplicate = { ...hits[0][1], platforms: hits.map(([p]) => p), at: new Date().toISOString() };
    dupes += hits.length;
    if (x.platforms.every((p) => x.results[p]?.ok || x.results[p]?.skipped)) x.status = x.platforms.some((p) => x.results[p]?.ok) ? 'published' : 'skipped';
  }
  // Editor gate + no late posts: anything more than a day late that never went out is dropped (its moment passed);
  // posts that fail the editor are held for the band.
  let held = 0;
  for (const x of list) {
    if (x.status !== 'queued' || Date.parse(x.when) > Date.now() + 36e5) continue;
    const reached = x.platforms.some((p) => x.results?.[p]?.ok);
    if (!reached && x.by !== 'promoter' && Date.now() - Date.parse(x.when) > 24 * 36e5) { x.results ??= {}; for (const p of x.platforms) x.results[p] = { ...(x.results[p] ?? {}), ok: false, skipped: true, error: 'More than a day late: not posted (its moment passed)' }; x.status = 'skipped'; x.stale = true; continue; }
    const issues = reached ? [] : editorCheck(x);
    // 🔥 the viral exam (visual, audio, text hook, description, captions): a post that fails is held, not posted
    // (VIRAL_EXAM=off exists only for the mechanics tests; production always runs the exam)
    if (!reached && !issues.length && env.VIRAL_EXAM !== 'off') { const ex = examAndFix(x, list.indexOf(x)); if (!ex.passed) issues.push(...ex.issues); }
    if (issues.length) { x.status = 'held'; x.held = { issues, at: new Date().toISOString() }; held++; }
  }
  // Retries never starve fresh posts: a post more than a day late that already went out somewhere (or keeps failing)
  // is closed with what it reached; never-tried posts go before retries (old retries were eating every wake-up).
  for (const x of list) {
    if (x.status !== 'queued' || Date.now() - Date.parse(x.when) < 24 * 36e5) continue;
    const tried = x.platforms.some((p) => x.results?.[p] && !x.results[p].scheduled);
    if (!tried) continue;
    for (const p of x.platforms) if (!x.results?.[p]?.ok) x.results[p] = { ...(x.results[p] ?? {}), ok: false, skipped: true, error: `${x.results?.[p]?.error ?? 'not reached'} (gave up after a day)` };
    x.status = x.platforms.some((p) => x.results[p]?.ok) ? 'published' : 'failed';
  }
  const reachedSome = (x) => (x.platforms.some((p) => x.results?.[p]?.ok && !x.results[p].scheduled) ? 1 : 0); // a Facebook post only scheduled ahead has not gone out yet
  const triedBefore = (x) => (x.platforms.some((p) => x.results?.[p] && x.results[p].ok === false && !x.results[p].skipped && !x.results[p].pre) ? 1 : 0); // failed at posting time before (a failed pre-schedule at queue time is not a retry: 26 Nov, the Killer Maze reel waited behind every newer post)
  const due = list.filter((x) => x.status === 'queued' && Date.parse(x.when) <= Date.now() && x.platforms.some((p) => !x.results?.[p]?.ok && !x.results?.[p]?.skipped))
    // a post that already went out somewhere only retries the rest AFTER posts that reached nobody yet (26 Nov: yesterday's
    // reel waiting on Facebook took every wake-up and today's reel never went out); fresh posts go in schedule order
    .sort((a, b) => blocked(a) - blocked(b) || (b.missed ? 1 : 0) - (a.missed ? 1 : 0) || reachedSome(a) - reachedSome(b) || triedBefore(a) - triedBefore(b) || Date.parse(a.when) - Date.parse(b.when))
    // one post per wake-up, plus the Promoter's 6th "flex" post (slot 5) when it shares the wake-up with another
    // (6 wake-ups a day is the band's limit; two posts of ~6-7 requests each still fit the Courier's 15)
    .filter((x, k, all) => k === 0 || (x !== all[0] && ((x.by === 'promoter' && (x.slot === 5 || x.missed)) || all[0].missed))).slice(0, 2); // + the flex post or a missed one (a rescued post never takes a regular post's place)
  // posts only waiting on a disconnected account never block the next one
  const dupNote = `${dupes ? `; ${dupes} repeat(s) not posted (duplicate guard)` : ''}${held ? `; ${held} post(s) held by the editor for the band to check` : ''}`;
  // (the guards above may have changed items, so the list is saved even when nothing is due: 6 writes a day)
  if (!due.length) { await env.WALL.put('studio', JSON.stringify(list.slice(-150))); return { ok: true, summary: `Nothing due (${list.filter((x) => x.status === 'queued').length} queued)${dupNote}` }; }
  let fails = 0;
  const { b: barrier, rel } = await barrierState(env);
  for (const item of due) {
    item.results ??= {};
    let holdNow = null;
    // 📁 Reels kept in the band's Google Drive: get a fresh link right before posting (links last one hour)
    if (item.media?.drive) {
      try { item.media.url = await cz.driveUrl(env, item.media.drive); item.media.type = 'video'; }
      catch (e) {
        for (const p of item.platforms) if (!item.results[p]?.ok) item.results[p] = { ok: false, error: `Drive: ${String(e?.message || e).slice(0, 120)}`, at: new Date().toISOString(), temporary: true };
        continue;
      }
    }
    // Preflight: a video/photo post needs its media really reachable, or we wait instead of half-posting.
    // our own files (reels, text cards, slides, comics) must really exist before anything is posted
    const own = [item.media?.url, ...(item.media?.urls ?? [])].filter((u) => /^https:\/\/claude-coding\.bleedingdebts316\.workers\.dev\/(reels|posts|slides|comics)\//.test(String(u || '')));
    let missing = null;
    for (const u of own) { try { const r0 = await env.ASSETS.fetch(new Request(u, { method: 'HEAD' })); if (!r0.ok) { missing = u; break; } } catch { /* assets not reachable here: the platform will tell */ } }
    if (missing) { item.status = 'held'; item.held = { issues: [`media missing on the site: ${missing.split('/').pop()}`], at: new Date().toISOString() }; continue; }
    // 🖼️ the reel's poster photo (Bluesky shows it in place of the video, Instagram uses it as the reel cover): checked
    // too (27 Nov 2026: a poster 404 failed Bluesky). Missing → HELD with the reason; once the band approves, the post
    // goes out without it (no cover on Instagram, Bluesky skipped).
    if (item.poster && isVideo(item.media) && !(await posterOk(env, item.poster))) {
      const why = `poster image missing: ${String(item.poster).split('/').pop()} (Bluesky shows it in place of the video; Instagram uses it as the reel cover)`;
      if (!item.approved) { item.status = 'held'; item.held = { issues: [why], at: new Date().toISOString() }; held++; continue; }
      if (item.ig?.cover) item.ig = { ...item.ig, cover: undefined };
      if (item.platforms.includes('bluesky') && !item.results.bluesky?.ok) item.results.bluesky = { ok: false, skipped: true, error: why, at: new Date().toISOString() };
    }
    const mid = String(item.media?.url || '').match(/\/api\/studio-media\/([a-z0-9]+)$/)?.[1];
    if (mid && !(await env.WALL.getWithMetadata(`smedia:${mid}`)).metadata) {
      for (const p of item.platforms) if (!item.results[p]?.ok) item.results[p] = { ok: false, error: 'Media not found yet: waiting', at: new Date().toISOString(), auth: true };
      item.status = 'queued'; continue;
    }
    for (const p of item.platforms) {
      if (item.results[p]?.ok || item.results[p]?.skipped) continue;
      if (barrier[p]) { item.results[p] = { ok: false, auth: true, error: `🚧 Barrier closed for ${p}: ${barrier[p].reason} (waiting for the fix)`, at: new Date().toISOString() }; continue; }
      try {
        const plan = crossPlan(item, p);
        if (plan.skip) { item.results[p] = { ok: false, skipped: true, error: plan.skip, at: new Date().toISOString() }; continue; }
        let r;
        if (p === 'instagram') {
          // the direct Graph route carries the features (trial reel, alt text, cover, collaborators, first comment); Composio
          // carries caption + media only. A trial reel never falls back to a route that would post it as a normal reel.
          const need = directOnly(item);
          const direct = env.META_PAGE_TOKEN && (need.length || !viaComposio.has(p));
          if (!direct && item.ig?.trial) { holdNow = `Trial reel not posted: only the direct Instagram connection can send trial reels (🔗 Connect Facebook + Instagram), or untick "Trial reel" in the Studio to post it as a normal reel`; item.results[p] = { ok: false, held: true, error: holdNow, at: new Date().toISOString() }; continue; }
          if (direct) {
            try { r = await publishInstagram(env, item, { meter: m }); }
            catch (e) {
              const refusal = item.ig?.trial ? trialRefusal(e) : null;
              if (refusal) {
                // HOLD: never silently posted as a normal reel. Trials pause for a while so the Promoter stops choosing them.
                holdNow = `Trial reel not posted: ${refusal.reason} (Instagram error ${refusal.code}). Untick "Trial reel" in the Studio and approve to post it as a normal reel, or wait.`;
                delete item.igContainer;
                await env.WALL.put('ig-trial-block', JSON.stringify({ code: refusal.code, reason: refusal.reason, at: new Date().toISOString(), until: new Date(Date.now() + (refusal.code === 2207081 ? 7 : 1) * 864e5).toISOString() }));
                item.results[p] = { ok: false, held: true, error: holdNow, code: refusal.code, at: new Date().toISOString() };
                continue;
              }
              // the direct key broke but Composio is connected: post there (the features it cannot carry are named)
              if (!viaComposio.has(p) || item.ig?.trial || !AUTH_ERROR.test(String(e?.message || e))) throw e;
              m.spend(2); r = { ...(await cz.publishVia(env, p, item)), dropped: need.map((f) => `${f} (direct Instagram key broken: posted through Composio)`) };
            }
          } else { m.spend(2); r = { ...(await cz.publishVia(env, p, item)), dropped: need.map((f) => `${f} (needs the direct Instagram connection)`) }; }
        } else if (viaComposio.has(p)) { m.spend(2); r = await cz.publishVia(env, p, item); if (plan.kind !== 'text' && ['facebook', 'threads'].includes(p)) plan.dropped.push('alt text (the Composio tool sends media only)'); }
        else r = p === 'x' ? (xConnected(env) ? (m.spend(), await publishX(env, item)) : (() => { throw new Error('X is not connected: paste the 4 X keys in the admin Keys box'); })()) : p === 'bluesky' ? await publishBluesky(env, item, { meter: m }) : p === 'threads' ? await publishThreads(env, item, { meter: m }) : p === 'telegram' ? await ch.publishTelegram(env, item) : p === 'discord' ? await ch.publishDiscord(env, item) : p === 'facebook' ? await publishFacebook(env, item, { meter: m }) : (() => { throw new Error(`${p} has no posting route right now (not connected): nothing was sent`); })(); // never fall back to Facebook for an unknown platform (25 Nov 2026: TikTok/YouTube went to the Facebook route)
        if (r?.skipped) { item.results[p] = { ok: false, skipped: true, error: r.skipped, at: new Date().toISOString() }; continue; } // e.g. YouTube on a photo post
        const used = [...(p === 'instagram' ? [] : plan.used), ...(r.used ?? [])], dropped = [...plan.dropped, ...(r.dropped ?? [])];
        item.results[p] = { ok: true, id: r.id || r.post_id || null, at: new Date().toISOString(), ...(r.via ? { via: r.via } : {}), ...(used.length || dropped.length ? { features: { used, dropped } } : {}), ...(r.firstComment ? { firstComment: r.firstComment } : {}), ...(r.story ? { story: r.story } : {}) };
        // ✅ verify what actually went live (the band: "you didn't verify"): read the Instagram post back
        if (p === 'instagram' && viaComposio.has(p) && r.id) {
          try {
            const live = (await cz.recentInstagram(env, true)).find((x) => x.id === String(r.id));
            const issues = live ? verifyLive(item, live) : [];
            if (issues.length) {
              item.results[p].verify = { ok: false, issues };
              barrier[p] = { reason: issues.join('; '), at: new Date().toISOString(), post: live.permalink, release: rel };
              await env.WALL.put('barrier', JSON.stringify(barrier));
              const { deskAdd } = await import('./desk.js');
              await deskAdd(env, `✅ Post check: the Instagram post "${String(item.text).split('\n')[0].slice(0, 60)}" went live with problems: ${issues.join('; ')}. Link: ${live.permalink}. Fix the cause, then repost (and delete the bad one in the app).`, 'courier', `verify-${r.id}`);
            } else if (live) item.results[p].verify = { ok: true };
          } catch { /* the post itself is out; the check runs again on the next post */ }
        }
        if (p === 'facebook' && !viaComposio.has(p)) await crossPages(env, item);
      } catch (e) {
        fails++;
        const error = String(e?.message || e).slice(0, 160);
        // A disconnected account (expired/invalid key) is not the post's fault: wait for the fix without using up tries,
        // but never post a countdown more than a day late (then that platform is skipped for this item).
        const auth = AUTH_ERROR.test(error);
        const late = Date.now() - Date.parse(item.when) > 24 * 36e5;
        item.results[p] = { ok: false, error, at: new Date().toISOString(), tries: (item.results[p]?.tries ?? 0) + (auth ? 0 : 1), ...(auth ? { auth: true } : {}), ...(auth && late ? { skipped: true } : {}) };
      }
    }
    const allDone = item.platforms.every((p) => item.results[p]?.ok || item.results[p]?.skipped);
    const gaveUp = item.platforms.some((p) => (item.results[p]?.tries ?? 0) >= 3);
    item.status = holdNow ? 'held' : allDone ? 'published' : gaveUp ? 'failed' : 'queued';
    if (holdNow) { item.held = { issues: [holdNow], at: new Date().toISOString() }; delete item.approved; held++; }
  }
  await env.WALL.put('studio', JSON.stringify(list.slice(-150)));
  const heldNote = held ? `; ${held} post(s) held for the band to check (see the Studio)` : '';
  return { ok: !fails, summary: (fails ? `${fails} platform post(s) failed: see the Studio on the admin page` : `Published ${due.filter((x) => x.status !== 'held').length} Studio post(s)`) + dupNote.replace(/; \d+ post\(s\) held by the editor for the band to check/, '') + heldNote + ` (~${m.used} requests)` };
};

// 🔑 Keys box helper (worker/keys.js): only this file talks to Meta
const graph = async (path, params) => {
  const r = await fetch(`${GRAPH}/${path}?${new URLSearchParams(params)}`, { signal: AbortSignal.timeout(20000) });
  const d = await r.json().catch(() => ({}));
  if (!r.ok || d.error) throw new Error(d.error?.message || `Meta answered ${r.status}`);
  return d;
};

// Any Meta key (user or Page, short or long) → the band Page's key, permanent when the app ID/secret are set
export const upgradeMeta = async (env, raw) => {
  let token = cleanToken(raw);
  const notes = [];
  if (env.META_APP_ID && env.META_APP_SECRET) {
    try {
      const x = await graph('oauth/access_token', { grant_type: 'fb_exchange_token', client_id: env.META_APP_ID, client_secret: env.META_APP_SECRET, fb_exchange_token: token });
      if (x.access_token) { token = x.access_token; notes.push('upgraded to a long-lived key'); }
    } catch (e) { notes.push(`upgrade skipped (${String(e.message).slice(0, 60)})`); }
  }
  // A user key lists the Pages it manages: take the band's Page key from there (permanent if the user key is long-lived)
  let others = [];
  try {
    const pages = (await graph('me/accounts', { fields: 'id,name,access_token,instagram_business_account{username}', access_token: token, limit: '50' })).data ?? [];
    const page = pages.find((p) => /bleeding/i.test(p.name)) || pages[0];
    if (page?.access_token) { token = page.access_token; notes.push(`Page key for “${page.name}”`); }
    // Every other Page the band manages gets the same posts (cross-posting)
    others = pages.filter((p) => p !== page && p.access_token).map((p) => ({ id: p.id, name: p.name, token: p.access_token }));
    if (others.length) notes.push(`also posting to ${others.map((p) => `“${p.name}”`).join(', ')}`);
  } catch { /* it already is a Page key */ }
  const me = await graph('me', { fields: 'id,name,instagram_business_account{username}', access_token: token });
  let expires = 'unknown';
  if (env.META_APP_ID && env.META_APP_SECRET) {
    try {
      const d = (await graph('debug_token', { input_token: token, access_token: `${env.META_APP_ID}|${env.META_APP_SECRET}` })).data;
      expires = d?.expires_at === 0 ? 'never' : d?.expires_at ? new Date(d.expires_at * 1000).toISOString() : 'unknown';
      // Safety: a key without the posting permissions looks "connected" but cannot publish. Refuse it, say what to tick.
      const missing = META_SCOPES.split(',').filter((p) => !(d?.scopes ?? []).includes(p));
      if (d?.scopes && missing.length) throw Object.assign(new Error(`This key is missing permissions: ${missing.join(', ')}. In Graph API Explorer add them under Permissions, then Generate Access Token again.`), { missing });
    } catch (e) { if (e.missing) throw e; }
  }
  if (!me.instagram_business_account) throw new Error('This key cannot see Instagram. In Graph API Explorer add instagram_basic and instagram_content_publish, tick the Instagram account when Facebook asks, then generate again.');
  return { token, others, who: `${me.name}${me.instagram_business_account?.username ? ` + Instagram @${me.instagram_business_account.username}` : ' (⚠️ no Instagram linked)'}`, expires, notes };
};


// 🔗 One-tap "Connect Facebook + Instagram" (admin page): Facebook's own login dialog, then the hive turns the code
// into the band Page's PERMANENT key (long-lived user key → Page key). Needs META_APP_ID + META_APP_SECRET and the
// redirect address added in the Meta app (Facebook Login → Settings → Valid OAuth Redirect URIs).
export const META_SCOPES = 'pages_show_list,pages_manage_posts,pages_read_engagement,instagram_basic,instagram_content_publish';
// Business-type apps can use a "Facebook Login for Business" configuration (META_LOGIN_CONFIG) instead of scopes
export const metaAuthUrl = (env, redirect, state) => `https://www.facebook.com/${GRAPH_VERSION}/dialog/oauth?${new URLSearchParams({ client_id: env.META_APP_ID, redirect_uri: redirect, state, response_type: 'code', ...(env.META_LOGIN_CONFIG ? { config_id: env.META_LOGIN_CONFIG, override_default_response_type: 'true' } : { scope: META_SCOPES }) })}`;
export const metaFromCode = async (env, redirect, code) => {
  const t = await graph('oauth/access_token', { client_id: env.META_APP_ID, client_secret: env.META_APP_SECRET, redirect_uri: redirect, code });
  return upgradeMeta(env, t.access_token);
};
