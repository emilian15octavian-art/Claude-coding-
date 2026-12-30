import { examAndFix } from './viral.js';
import { gradeContent, GRADE_BAR } from './grader.js';
import { repairPost, usedBank } from './fixer.js';
import { leaksIn } from './leaks.js';
import { cleanToken } from './threads.js';
import { GRAPH_VERSION, igParams, crossPlan, directOnly, trialRefusal, meter, SITE_HOST, isOwnHost } from './igfeatures.js';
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
const infoCache = new Map(); // per key (the band's other Pages have their own keys: one never evicts the other)
export const metaInfo = async (env) => {
  if (!env.META_PAGE_TOKEN) return null;
  const hit = infoCache.get(env.META_PAGE_TOKEN);
  if (hit && Date.now() - hit.t < 36e5) return hit.info; // a new key is checked fresh
  const d = await call(env, 'me', { fields: 'id,name,instagram_business_account{id,username}' });
  const info = { pageId: d.id, pageName: d.name, igId: d.instagram_business_account?.id || null, igUser: d.instagram_business_account?.username || null };
  // Safety: a key can read a Page but still lack posting rights. Check the real scopes so "connected" never lies.
  if (env.META_APP_ID && env.META_APP_SECRET) {
    try {
      const dbg = (await graph('debug_token', { input_token: cleanToken(env.META_PAGE_TOKEN), access_token: `${env.META_APP_ID}|${env.META_APP_SECRET}` })).data;
      const need = ['pages_manage_posts', 'instagram_content_publish'];
      info.missing = (dbg?.scopes ? need.filter((x) => !dbg.scopes.includes(x)) : []);
      info.canPost = info.missing.length === 0;
      // per platform: Facebook needs pages_manage_posts, Instagram needs instagram_content_publish
      info.canFacebook = !info.missing.includes('pages_manage_posts');
      info.canInstagram = !info.missing.includes('instagram_content_publish');
      // Facebook videos need publish_video too (27 Nov: "(#100) No permission to publish the video" burned 3 tries)
      info.canVideo = !dbg?.scopes || dbg.scopes.includes('publish_video');
      // the first comment needs instagram_manage_comments (not in META_SCOPES: adding it is the band's decision)
      info.canComment = !!dbg?.scopes?.includes('instagram_manage_comments');
      // expiry (0 = never) and the 90-day data-access window, for the Connection doctor's "Reconnect" warning
      info.expires = dbg?.expires_at ? new Date(dbg.expires_at * 1000).toISOString() : dbg?.expires_at === 0 ? 'never' : null;
      info.dataExpires = dbg?.data_access_expires_at ? new Date(dbg.data_access_expires_at * 1000).toISOString() : null;
    } catch { info.canPost = undefined; }
  }
  if (infoCache.size > 20) infoCache.clear();
  infoCache.set(env.META_PAGE_TOKEN, { t: Date.now(), info });
  return info;
};

const isVideo = (m) => m?.type === 'video';
// 🔒 No request with a key that cannot post: the cached key check (metaInfo) already knows the missing permissions, so
// the post waits as an auth problem (no tries burned) instead of Meta refusing it. The message matches AUTH_ERROR.
export const cannotPost = (missing) => Object.assign(new Error(`Meta key cannot post: missing ${(missing ?? []).join(', ') || 'posting permissions'}`), { auth: true });
export const PLATFORM_SCOPE = { facebook: 'pages_manage_posts', instagram: 'instagram_content_publish' };
export const canPostOn = (info, p) => (Array.isArray(info?.missing) && info.canPost !== undefined ? !info.missing.includes(PLATFORM_SCOPE[p]) : undefined); // undefined = not known (no app secret / check failed)
const assertCanPost = (info, p, video = false) => {
  if (canPostOn(info, p) === false) throw cannotPost([PLATFORM_SCOPE[p]]);
  if (p === 'facebook' && video && info?.canVideo === false) throw cannotPost(['publish_video']);
};

// Facebook Page: text (+ link), photo(s) with alt text or video; scheduled natively when the time is at least 12 minutes
// away. A carousel becomes a multi-photo post (each photo uploaded unpublished with its alt text, then one post with
// attached_media) when it fits the Courier's request budget, else its first photo.
export const publishFacebook = async (env, item, opts = {}) => {
  const info = await metaInfo(env);
  if (!info?.pageId) throw new Error('Facebook is not connected');
  const plan = crossPlan(item, 'facebook'), m = opts.meter;
  assertCanPost(info, 'facebook', !!plan.video);
  const text = item.captions?.facebook || item.text;
  const when = Math.floor(Date.parse(item.when) / 1000);
  const sched = when - Date.now() / 1000 > 720 ? { published: 'false', scheduled_publish_time: String(when) } : {};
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

// Wait until Instagram has processed a container (videos, reels, carousels with video): at most IG_POLLS status checks
// (about 50 s), each one only while it fits the Courier's request meter. Not ready yet: the container id stays on the
// item and the next wake-up publishes it (no second upload, no lost post).
export const IG_POLLS = 5;
export const deferred = (msg) => Object.assign(new Error(msg), { defer: true });
const ready = async (env, id, m) => {
  for (let i = 0; i < IG_POLLS; i++) {
    if (m && !m.base(1)) throw deferred('Instagram is still processing the video (request budget used up): it publishes at the next wake-up');
    const s = await call(env, id, { fields: 'status_code' });
    if (s.status_code === 'FINISHED') return;
    if (s.status_code === 'ERROR' || s.status_code === 'EXPIRED') throw new Error('Instagram could not process the video');
    if (i < IG_POLLS - 1) await new Promise((res) => setTimeout(res, 10000));
  }
  throw deferred('Instagram is still processing the video: it publishes at the next wake-up');
};

// Instagram (official Content Publishing API): photo with alt text, carousel (2-10, alt text per slide), Reel with cover,
// trial reel (trial_params), collaborators; then the first comment and an optional story. The features come from the
// Studio item's `ig` (chosen by the Promoter, editable in the Studio; map in worker/igfeatures.js). Instagram has no
// native scheduling in the API, so this runs when due. A trial reel Instagram refuses throws (the Courier HOLDS it).
export const publishInstagram = async (env, item, opts = {}) => {
  const info = await metaInfo(env);
  if (!info) throw new Error('Instagram is not connected (no Meta key)');
  if (!info.igId) throw new Error('No Instagram professional account is linked to the Facebook Page');
  assertCanPost(info, 'instagram');
  if (!item.media?.url) throw new Error('Instagram needs a photo or a video');
  const caption = item.captions?.instagram || item.text;
  const m = opts.meter;
  const { children, main } = igParams(item, caption);
  let creation = item.igContainer; // a retry publishes the same container instead of making a second post
  if (!creation) {
    if (children) {
      const ids = [];
      if (m && !m.base(children.length)) throw deferred('Not enough requests left this wake-up for the carousel: it goes at the next one');
      for (const c of children) ids.push((await call(env, `${info.igId}/media`, c, 'POST')).id);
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
    if (info.canComment !== true) out.firstComment = { ok: false, skipped: true, error: FIRST_COMMENT_NEEDS }; // no request without the permission
    else if (!m || m.take(1)) {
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

export const FIRST_COMMENT_NEEDS = 'First comment needs the comments permission (reconnect after approval)';
// Worst-case BASE requests of one platform post (no optional extras): the Courier checks it against its meter before
// starting a platform, and a whole second item only starts when all of its platforms fit.
export const platformCost = (item, p, route = 'direct', env = {}) => {
  const plan = crossPlan(item, p);
  if (plan.skip) return 0;
  if (p === 'instagram') {
    if (route === 'composio') return 3; // container + publish + the live check
    const n = item.media?.type === 'carousel' ? Math.min(10, (item.media.urls ?? []).length) : 0;
    return (n >= 2 ? n : 0) + 1 + (isVideo(item.media) ? IG_POLLS : 0) + 1;
  }
  if (route === 'composio' && item.mcHandoff?.networks?.includes(p)) return 0; // already on this item's Metricool post: no request
  if (p === 'threads' && route === 'direct') return 2 + (plan.video ? 4 : plan.images.length ? 2 : 0); // create + status checks + publish
  if (p === 'bluesky') return 2 + (plan.images.length ? 1 : 0) + (plan.images.some((im) => !ownUrl(env, im.url)) ? 1 : 0);
  return 1;
};

// 📮 Courier (hive bot, every shift): publishes Studio items that are due (Instagram, and Facebook items that were
// too close to schedule natively). Max 1 item per shift (an Instagram video can need a dozen status checks). Results are written back into the Studio list.
export const AUTH_ERROR = /no instagram professional account is linked|access token|oauth|session has expired|expired|unauthori[sz]ed|invalid.*(token|password|identifier)|authentication|permission|\b401\b|\b403\b|bot was kicked|not enough rights|unknown webhook|not connected|meta key cannot post|\(#200\)|publish_video/i; // a bare (#100)/(#10) is NOT auth (invalid parameter, aspect ratio, text too long): "No permission…" matches via "permission"
// Cross-post a Facebook item to the band's other Pages (saved with the key). A failing extra Page never blocks anything.
// Each extra Page costs its key check (2) + one post, and only goes while that fits the meter (else the next wake-up).
const crossPages = async (env, item, m) => {
  const pages = (await env.WALL.get('keys', 'json'))?.metaPages ?? [];
  item.pages ??= {};
  for (const pg of pages) {
    if (pg.off || item.pages[pg.id]?.ok) continue;
    if (m && !m.take(3)) { item.pages[pg.id] = { ok: false, name: pg.name, deferred: true, error: 'waiting for the next wake-up (request budget)' }; continue; }
    try { const r = await publishFacebook({ ...env, META_PAGE_TOKEN: pg.token }, item, { meter: meter(0) }); item.pages[pg.id] = { ok: true, name: pg.name, id: r.id || r.post_id || null }; } // meter(0): a single photo, no multi-photo extras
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
// 📵 Instagram daily cap (DIP, 26 Dec: "max 3 posts a day", his own Meta Business Suite posts included). Counts what is
// already on the account today (Romania calendar day; igRecent = the account's latest posts, whoever made them) plus the
// Studio's own Instagram posts of today that the read-back does not list yet. Pure, so check:worker tests it.
export const IG_DAY_CAP = 3;
export const roDay = (t) => new Date(t).toLocaleDateString('en-CA', { timeZone: 'Europe/Bucharest' });
export const igPostsToday = (list, igRecent = [], now = Date.now()) => {
  const today = roDay(now), seen = new Set();
  for (const c of igRecent) if (c.at && roDay(c.at) === today) seen.add(String(c.id));
  let n = seen.size;
  // a result without an id cannot be matched to the account list: counted only while the list has none of today's posts after it
  for (const x of list) { const r = x.results?.instagram; if (r?.ok && !r.scheduled && r.at && roDay(r.at) === today && (r.id ? !seen.has(String(r.id)) : !igRecent.some((c) => c.at && Date.parse(c.at) >= Date.parse(r.at) - 6e4))) n++; }
  return n;
};
// the next calendar day (Romania) at the same clock time: where a capped post moves to
export const nextIgDay = (when, now = Date.now()) => {
  let t = Date.parse(when) || now; const today = roDay(now);
  while (roDay(t) <= today) t += 864e5;
  return new Date(t).toISOString();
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
const RO_WORD = /(?<!\p{L})\p{L}*[ăâîșşțţ]\p{L}*(?!\p{L})/giu, EN_LINE = /\b(?:the|and|you|our|we|this|with|for|is|are)\b/i;
export const mixesLanguages = (text) => {
  const lines = String(text || '').split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#'));
  const ro = lines.filter((l) => (l.match(RO_WORD) || []).length >= 2).length, en = lines.filter((l) => EN_LINE.test(l) && !(l.match(RO_WORD) || []).length).length;
  return ro >= 1 && en >= 1;
};
export const editorCheck = (item, now = Date.now()) => {
  if (item.approved) return [];
  const t = [item.text, ...Object.values(item.captions ?? {}), item.ig?.firstComment].filter(Boolean).join('\n');
  const issues = INVENTED.filter(([re]) => re.test(t)).map(([, why]) => why);
  issues.push(...leaksIn(t)); // text about a post instead of the post (the Fixer repairs these first; this catches what it could not)
  // one language per caption (DIP 23 Dec): an English caption with a Romanian line block reads as a mix (band names
  // like "Implant Pentru Refuz" have no diacritics and pass); the band's own approved posts are never touched
  if ([item.text, ...Object.values(item.captions ?? {})].some(mixesLanguages)) issues.push('mixes English and Romanian in one caption: keep one language per post');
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
// The site's own hosts (workers.dev, the custom domain from SITE_URL/SITE_ORIGIN and its www.) count as our files.
const ownUrl = (env, raw) => { try { return isOwnHost(env, new URL(raw, `https://${SITE_HOST}`).hostname); } catch { return false; } };
const posterOk = async (env, raw, m) => {
  let u; try { u = new URL(raw, `https://${SITE_HOST}`); } catch { return false; }
  try {
    if (isOwnHost(env, u.hostname)) {
      const mid = u.pathname.match(/^\/api\/studio-media\/([a-z0-9]+)$/)?.[1];
      if (mid) return ((await env.WALL.list({ prefix: `smedia:${mid}`, limit: 1 })).keys ?? []).some((k) => k.name === `smedia:${mid}`); // a metadata-only listing (the file itself is not read)
      return (await env.ASSETS.fetch(new Request(new URL(u.pathname, `https://${SITE_HOST}`).toString(), { method: 'HEAD' }))).ok;
    }
    m?.spend(1);
    const r = await fetch(u.toString(), { method: 'HEAD', signal: AbortSignal.timeout(10000) });
    return ![404, 410].includes(r.status);
  } catch { return true; } // not reachable from here: the platform will tell
};
const STALE_REASON = 'stale: more than a day late';
export const MAX_TRIES = 3; // tries on ONE platform; an exhausted platform never stops the item's other platforms
const exhausted = (r) => !r?.ok && !r?.skipped && (r?.tries ?? 0) >= MAX_TRIES;
const blocked = (x) => x.platforms.every((p) => x.results?.[p]?.ok || x.results?.[p]?.skipped || x.results?.[p]?.auth);
export const courier = async (env) => {
  const { bskyConnected, publishBluesky } = await import('./bluesky.js');
  const { threadsConnected, publishThreads, refreshThreadsLogged } = await import('./threads.js');
  const rf = threadsConnected(env) ? await refreshThreadsLogged(env) : null; // a failed renewal is recorded for the Connection doctor (the old key still works for weeks)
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
    // wave items (CF-3) count lateness from their planned wake-up (courierAt), not from the wave time between two wake-ups
    const late = Date.now() - Date.parse(x.courierAt ?? x.when), reached = x.platforms.some((p) => x.results?.[p]?.ok);
    if (late <= 2 * 36e5) continue;
    if (!reached && late <= 12 * 36e5 && new Date(x.when).getUTCDate() === new Date().getUTCDate()) { x.missed = true; continue; }
    // every platform that never went out gets its own record (2 Dec 2026: stale posts were dropped with no per-account trace)
    x.results ??= {};
    for (const p of x.platforms) if (!x.results[p]?.ok && !x.results[p]?.skipped) x.results[p] = { ...(x.results[p] ?? {}), ok: false, skipped: true, reason: STALE_REASON, error: STALE_REASON, at: new Date().toISOString() };
    x.status = reached ? 'published' : 'skipped'; x.stale = true;
  }
  // Autopilot posts pick up accounts connected after they were written (e.g. the Composio key saved later): the
  // Promoter's platform list is "everything the band has connected", resolved again at publish time.
  const { xConnected, publishX } = await import('./x.js');
  const allowed = new Set([...viaComposio, ...(bskyConnected(env) ? ['bluesky'] : []), ...(xConnected(env) ? ['x'] : [])]);
  const { PROMO_SLOTS, TEAM } = await import('./bots.js');
  // 🧮 the Courier's request meter = its TEAM cost. Every outside request is counted (conservatively: cached lookups
  // count as if they were fetched): the start-up lookups, each platform's base cost before it starts, and optional
  // extras only while they fit. What does not fit waits for the next wake-up (never dropped).
  const m = meter(TEAM.find(([n]) => n === 'courier')?.[2] ?? 15);
  if (rf?.renewed || rf?.ok === false) m.spend(1); // a "skipped (fresh)" renewal made no request
  if (cz.composioOn(env)) m.spend(1); // the Composio connection list (cached 6 h)
  for (const x of list) if (x.by === 'promoter' && x.status === 'queued' && !x.missed && Number.isInteger(x.slot) && PROMO_SLOTS[x.slot] != null) { const d = new Date(x.when); d.setUTCHours(PROMO_SLOTS[x.slot], 30, 0, 0); x.when = d.toISOString(); }
  // 🎯 targets for ALL authors (2 Dec 2026: 33 marketing-series videos never targeted TikTok/YouTube, only Promoter posts got new accounts):
  // a queued item picks up every connected account its media fits (crossPlan's skip rules), unless the item opts out with
  // noAuto: ['tiktok', ...] (the Studio's unticked platforms) or autoTargets: false. A platform the item already carries (or already has a result for) is left alone.
  for (const x of list) {
    // bot items (they have an author) default to auto-targets; Studio items and anything the band wrote by hand (by: 'band')
    // only when the composer sent autoTargets: true (older Studio items in the queue keep exactly their platforms)
    if (x.status !== 'queued' || x.autoTargets === false || ((!x.by || x.by === 'band') && x.autoTargets !== true)) continue;
    const optOut = new Set(Array.isArray(x.noAuto) ? x.noAuto : []);
    for (const p of allowed) if (!x.platforms.includes(p) && !optOut.has(p) && !x.results?.[p] && (x.by === 'promoter' || !crossPlan(x, p).skip)) x.platforms.push(p); // (Promoter items keep the old rule: a non-fitting platform is recorded as skipped at publish time)
  }
  // Duplicate guard (see findDuplicate): repeats are skipped before anything is published, and two identical queued
  // items can never both go out (the first one published becomes history for the second).
  let igRecent = [], igKnown = false; // igKnown: the account's posts were really read (the daily cap only acts on a real count)
  if (viaComposio.has('instagram')) { m.spend(1); try { igRecent = await cz.recentInstagram(env); igKnown = true; } catch { /* guard still checks the Studio history */ } }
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
    // 💯 the content-quality grade (worker/grader.js) runs WITH the exam on every graded item (the Promoter's and the wave
    // factory's): below 85 it is held with its grade card, never posted; the band's approval skips it, as with the exam
    if (!reached && !issues.length && env.VIRAL_EXAM !== 'off' && x.grade && !x.approved && !x.scripted) { const g = gradeContent(x); x.grade = { ...x.grade, score: g.score, pillars: g.pillars, passed: g.passed, checked: new Date().toISOString() }; if (!g.passed) issues.push(`content-quality grade ${g.score}/100 is below the bar of ${GRADE_BAR}${g.rejected ? `: ${g.rejected}` : `: ${g.deductions.slice(0, 3).map((d) => d.fix).join('; ')}`}`); }
    if (issues.length) { x.status = 'held'; x.held = { issues, at: new Date().toISOString() }; held++; }
  }
  // 🏷️ Signature-logo gate (worker/brand.js): due media without the current brand.sig is held with a desk alert, approved or not; text-only posts are exempt
  held += await (await import('./brand.js')).brandGate(env, list);
  // Retries never starve fresh posts: a post more than a day late that already went out somewhere (or keeps failing)
  // is closed with what it reached; never-tried posts go before retries (old retries were eating every wake-up).
  for (const x of list) {
    if (x.status !== 'queued' || Date.now() - Date.parse(x.when) < 24 * 36e5) continue;
    const tried = x.platforms.some((p) => x.results?.[p] && !x.results[p].scheduled);
    if (!tried) continue;
    for (const p of x.platforms) if (!x.results?.[p]?.ok) x.results[p] = { ...(x.results[p] ?? {}), ok: false, skipped: true, error: `${x.results?.[p]?.error ?? 'not reached'} (gave up after a day)` };
    x.status = x.platforms.some((p) => x.results[p]?.ok) ? 'published' : 'failed';
  }
  // 📊 Metricool read-back: TikTok/YouTube posts handed to Metricool on an earlier wake-up are checked with ONE call
  // (plus the brand lookup when its 1-hour cache is cold), inside this wake-up's meter and only after the posting work.
  // A post Metricool could not publish is marked on the Studio item (shown in the Studio), never re-sent by itself.
  let mcFailed = 0, mcReadErr = '';
  const readBack = async () => {
    if (!cz.composioOn(env) || !viaComposio.size) return;
    const pend = [];
    for (const x of list) for (const p of cz.METRICOOL_READBACK) {
      const r = x.results?.[p], age = Date.now() - (Date.parse(r?.metricool?.at || r?.at) || 0);
      if (r?.ok && r.metricool?.id && !r.metricool.final && age > 5 * 60e3 && age < 7 * 864e5) pend.push({ x, p, r, age });
    }
    if (!pend.length) return;
    const cold = !(await env.WALL.get('metricool-brand', 'json'));
    if (!m.base(cold ? 2 : 1)) return; // over this wake-up's requests: the next one reads it
    let st;
    try { st = await cz.metricoolStatus(env, pend.map(({ r }) => ({ id: r.metricool.id, at: r.metricool.at || r.at }))); }
    catch (e) { mcReadErr = String(e?.message || e).slice(0, 120); return; } // shown in the summary; read again next time (23 Dec: a schema change failed silently for days)
    const now = new Date().toISOString();
    for (const { x, p, r, age } of pend) {
      const s = st[String(r.metricool.id)]?.[p];
      r.metricool = { ...r.metricool, checked: now };
      if (!s) { if (age > 3 * 864e5) Object.assign(r.metricool, { status: 'unknown', final: true }); continue; }
      r.metricool.status = s.status;
      if (s.status === 'published') { r.metricool.final = true; if (s.url) r.metricool.url = s.url; }
      if (s.status === 'failed' && /account limit/i.test(s.error || s.raw || '')) await env.WALL.put(cz.MC_PAUSE_KEY, JSON.stringify({ reason: 'the Metricool account limit was reached (its monthly count starts again on the 1st)', at: now, until: cz.nextMonthStart() }));
      if (s.status === 'failed') { x.results[p] = { ok: false, skipped: true, error: `Metricool could not publish it on ${p}: ${s.error || s.raw || 'error'} (not re-sent: repost from the Studio if needed)`, at: r.at, metricool: { ...r.metricool, final: true } }; mcFailed++; }
    }
  };
  const mcNote = () => `${mcFailed ? `; ${mcFailed} TikTok/YouTube/Threads post(s) Metricool could not publish (see the Studio)` : ''}${mcReadErr ? `; Metricool read-back failed (${mcReadErr})` : ''}`;
  const reachedSome = (x) => (x.platforms.some((p) => x.results?.[p]?.ok && !x.results[p].scheduled) ? 1 : 0); // a Facebook post only scheduled ahead has not gone out yet
  const triedBefore = (x) => (x.platforms.some((p) => x.results?.[p] && x.results[p].ok === false && !x.results[p].skipped && !x.results[p].pre) ? 1 : 0); // failed at posting time before (a failed pre-schedule at queue time is not a retry: 26 Nov, the Killer Maze reel waited behind every newer post)
  const due = list.filter((x) => x.status === 'queued' && Date.parse(x.when) <= Date.now() && x.platforms.some((p) => !x.results?.[p]?.ok && !x.results?.[p]?.skipped))
    // a post that already went out somewhere only retries the rest AFTER posts that reached nobody yet (26 Nov: yesterday's
    // reel waiting on Facebook took every wake-up and today's reel never went out); fresh posts go in schedule order
    .sort((a, b) => blocked(a) - blocked(b) || (b.missed ? 1 : 0) - (a.missed ? 1 : 0) || reachedSome(a) - reachedSome(b) || triedBefore(a) - triedBefore(b) || Date.parse(a.when) - Date.parse(b.when))
    // one post per wake-up, plus the Promoter's 6th "flex" post (slot 5) when it shares the wake-up with another
    // (6 wake-ups a day is the band's limit; two posts of ~6-7 requests each still fit the Courier's 15)
    .filter((x, k, all) => k === 0 || (x !== all[0] && ((x.by === 'promoter' && (x.slot === 5 || x.missed)) || all[0].missed || (x.wave != null && x.wave === all[0].wave && x.waveDay === all[0].waveDay)))).slice(0, 2); // + the flex post or a missed one (a rescued post never takes a regular post's place)
  // posts only waiting on a disconnected account never block the next one
  const dupNote = `${dupes ? `; ${dupes} repeat(s) not posted (duplicate guard)` : ''}${held ? `; ${held} post(s) held by the editor for the band to check` : ''}`;
  // (the guards above may have changed items, so the list is saved even when nothing is due: 6 writes a day)
  if (!due.length) { await readBack(); await env.WALL.put('studio', JSON.stringify(list.slice(-150))); return { ok: !mcFailed, summary: `Nothing due (${list.filter((x) => x.status === 'queued').length} queued)${dupNote}${mcNote()}` }; }
  let fails = 0, deferredN = 0, capped = 0;
  const { b: barrier, rel } = await barrierState(env);
  // the Page/Instagram lookup + key check (cached 1 h): a key that can read but not post sends Facebook/Instagram
  // through Composio when Composio has them, and never makes a direct publish request (see assertCanPost)
  let metaKey; // the cached key check: who may post where (per platform)
  const metaDue = due.some((x) => x.platforms.some((p) => ['facebook', 'instagram'].includes(p) && !x.results?.[p]?.ok && !x.results?.[p]?.skipped));
  if (env.META_PAGE_TOKEN) m.spend(2);
  if (env.META_PAGE_TOKEN && metaDue) { try { metaKey = await metaInfo(env); } catch { /* a broken key: the publish call says why */ } }
  // Which route a platform takes. Instagram goes direct only when it must (a trial reel), or when a direct-only feature
  // (first comment, carousel-slide alt text; see directOnly) still fits this run's meter; otherwise through Composio.
  const routeOf = (item, p, rest = 0) => {
    if (p !== 'instagram') return viaComposio.has(p) ? 'composio' : 'direct';
    if (!env.META_PAGE_TOKEN) return viaComposio.has(p) ? 'composio' : 'direct';
    if (item.ig?.trial || !viaComposio.has(p)) return 'direct';
    if (canPostOn(metaKey, p) === false) return 'composio'; // the direct key cannot post on Instagram: the features are named as dropped
    if (!directOnly(item).length) return 'composio';
    return m.used + platformCost(item, p, 'direct', env) + rest <= m.limit ? 'direct' : 'composio';
  };
  const pending = (item) => item.platforms.filter((p) => !item.results?.[p]?.ok && !item.results?.[p]?.skipped && !exhausted(item.results?.[p]) && !barrier[p]);
  const itemCost = (item) => pending(item).reduce((sum, p) => sum + platformCost(item, p, routeOf(item, p), env), 0);
  for (const [k, item] of due.entries()) {
    item.results ??= {};
    let holdNow = null;
    // a second item only starts when ALL its base requests fit; otherwise it waits whole for the next wake-up
    if (k > 0 && m.used + itemCost(item) > m.limit) { item.deferred = { at: new Date().toISOString(), why: 'request budget of this wake-up used up: goes at the next one' }; deferredN++; continue; }
    delete item.deferred;
    // 📵 the daily cap: Instagram already has 3 posts today → a post that reached nobody yet moves whole to tomorrow,
    // same time (its other platforms stay with it); one that already went out elsewhere skips only Instagram
    if (igKnown && item.platforms.includes('instagram') && !item.results.instagram?.ok && !item.results.instagram?.skipped && igPostsToday(list, igRecent) >= IG_DAY_CAP) {
      const why = `Instagram already has ${IG_DAY_CAP} posts today (the band's daily limit, Meta Business Suite posts included)`;
      if (item.platforms.some((p) => item.results[p]?.ok)) item.results.instagram = { ok: false, skipped: true, capped: true, error: `${why}: not posted there`, at: new Date().toISOString() };
      else {
        const to = nextIgDay(item.when), shift = Date.parse(to) - Date.parse(item.when);
        item.capMoved = { from: item.when, at: new Date().toISOString(), why }; item.when = to;
        // wave posts measure lateness from courierAt: it moves too, or the next wake-up would drop the post as stale
        if (item.courierAt) item.courierAt = new Date(Date.parse(item.courierAt) + shift).toISOString();
        delete item.missed; capped++; continue;
      }
    }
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
    const own = [item.media?.url, ...(item.media?.urls ?? [])].filter((u) => ownUrl(env, String(u || '')) && /^\/(reels|posts|slides|comics)\//.test(new URL(String(u), `https://${SITE_HOST}`).pathname));
    let missing = null;
    for (const u of own) { try { const r0 = await env.ASSETS.fetch(new Request(new URL(new URL(u, `https://${SITE_HOST}`).pathname, `https://${SITE_HOST}`).toString(), { method: 'HEAD' })); if (!r0.ok) { missing = u; break; } } catch { /* assets not reachable here: the platform will tell */ } }
    if (missing) { item.status = 'held'; item.held = { issues: [`media missing on the site: ${missing.split('/').pop()}`], at: new Date().toISOString() }; continue; }
    // 🖼️ the reel's poster photo (Bluesky shows it in place of the video, Instagram uses it as the reel cover): checked
    // too (27 Nov 2026: a poster 404 failed Bluesky). Missing → HELD with the reason; once the band approves, the post
    // goes out without it (no cover on Instagram, Bluesky skipped).
    // Only checked while Bluesky still needs it; it never holds a post that is not going to Bluesky.
    // The image checked is the one Bluesky really loads (crossPlan's first image: ig.cover || poster for a reel, 27 Nov:
    // the old check looked at the poster while Bluesky loaded the cover). Photo posts are checked only on the site's own
    // hosts (no request); a missing image is never a try.
    const bskyPending = item.platforms.includes('bluesky') && !item.results.bluesky?.ok && !item.results.bluesky?.skipped && !barrier.bluesky;
    const bskyImg = bskyPending ? crossPlan(item, 'bluesky').images[0]?.url : null;
    const checkImg = bskyImg && (isVideo(item.media) || ownUrl(env, bskyImg));
    if (checkImg && !(await posterOk(env, bskyImg, m))) {
      const name = String(bskyImg).split('/').pop();
      const why = isVideo(item.media) ? `poster image missing: ${name} (Bluesky shows it in place of the video; Instagram uses it as the reel cover)` : `photo missing: ${name} (Bluesky loads it first)`;
      if (!item.approved) { item.status = 'held'; item.held = { issues: [why], at: new Date().toISOString() }; held++; continue; }
      if (item.ig?.cover && item.ig.cover === bskyImg) item.ig = { ...item.ig, cover: undefined };
      item.results.bluesky = { ok: false, skipped: true, error: why, at: new Date().toISOString() };
    }
    const mid = String(item.media?.url || '').match(/\/api\/studio-media\/([a-z0-9]+)$/)?.[1];
    if (mid && !(await env.WALL.getWithMetadata(`smedia:${mid}`)).metadata) {
      for (const p of item.platforms) if (!item.results[p]?.ok) item.results[p] = { ok: false, error: 'Media not found yet: waiting', at: new Date().toISOString(), auth: true };
      item.status = 'queued'; continue;
    }
    for (const p of item.platforms) {
      if (item.results[p]?.ok || item.results[p]?.skipped || exhausted(item.results[p])) continue; // an exhausted platform is not retried; the others carry on
      if (barrier[p]) { item.results[p] = { ok: false, auth: true, error: `🚧 Barrier closed for ${p}: ${barrier[p].reason} (waiting for the fix)`, at: new Date().toISOString() }; continue; }
      const plan = crossPlan(item, p);
      if (plan.skip) { item.results[p] = { ok: false, skipped: true, error: plan.skip, at: new Date().toISOString() }; continue; }
      // no key at all for Threads / X (and no Composio/Metricool route): skipped cleanly with the auth reason, no request,
      // no try, not counted as a failure (X gets the band's own developer app later; Threads needs its key)
      const noKey = !viaComposio.has(p) && ((p === 'threads' && !threadsConnected(env)) || (p === 'x' && !xConnected(env)));
      if (noKey) { item.results[p] = { ok: false, skipped: true, auth: true, error: p === 'x' ? 'X is not connected (auth): no X keys saved yet, nothing was sent' : 'Threads is not connected (auth): no Threads key saved, nothing was sent', at: new Date().toISOString() }; continue; }
      // the rest of this item's platforms after this one (so Instagram's optional extras never push them out)
      const later = item.platforms.slice(item.platforms.indexOf(p) + 1).filter((q) => pending(item).includes(q)).reduce((sum, q) => sum + platformCost(item, q, routeOf(item, q), env), 0);
      const route = routeOf(item, p, later);
      const cost = platformCost(item, p, route, env);
      if (m.used > 0 && m.used + cost > m.limit) { item.results[p] = { ...(item.results[p] ?? {}), ok: false, deferred: true, error: 'waiting for the next wake-up (request budget of this one used up)', at: new Date().toISOString() }; deferredN++; continue; }
      if (route === 'composio') m.spend(cost);
      m.reserve = later; // optional extras (multi-photo, first comment, story, extra Pages) never eat the later platforms' share
      try {
        let r;
        if (p === 'instagram') {
          // the direct Graph route carries every feature; Composio carries all but the first comment, carousel-slide alt text
          // and trial reels (directOnly). A trial reel never falls back to a route that would post it as a normal reel.
          const need = directOnly(item);
          const direct = route === 'direct' && env.META_PAGE_TOKEN;
          if (!direct && item.ig?.trial) { holdNow = `Trial reel not posted: only the direct Instagram connection can send trial reels (🔗 Connect Facebook + Instagram), or untick "Trial reel" in the Studio to post it as a normal reel`; item.results[p] = { ok: false, held: true, error: holdNow, at: new Date().toISOString() }; continue; }
          if (direct) {
            try { r = await publishInstagram(env, item, { meter: m }); }
            catch (e) {
              if (e.defer) throw e;
              if (item.ig?.trial) {
                // HOLD: a trial reel is never posted as a normal reel, whatever went wrong (a known refusal, an unknown
                // error, a processing ERROR, a broken key). Refusals and unknown errors and a broken key pause trials (7 days for "not
                // eligible", else 1 day) so the Promoter stops choosing them; a broken key also asks to reconnect.
                const refusal = trialRefusal(e), msg = String(e?.message || e).slice(0, 120), auth = !refusal && AUTH_ERROR.test(msg);
                holdNow = refusal ? `Trial reel not posted: ${refusal.reason} (Instagram error ${refusal.code}). Untick "Trial reel" in the Studio and approve to post it as a normal reel, or wait.`
                  : auth ? `Trial reel not posted: the direct Instagram key does not work (${msg}). Reconnect Facebook + Instagram, or untick "Trial reel" to post it as a normal reel.`
                    : `Trial reel not posted: Instagram answered "${msg}". Untick "Trial reel" in the Studio to post it as a normal reel, or approve to try the trial again.`;
                delete item.igContainer;
                // a broken direct key pauses trials for a day too: otherwise the Promoter plans a trial every day and each one is held (21-22 Dec)
                await env.WALL.put('ig-trial-block', JSON.stringify({ code: refusal?.code ?? (auth ? 'auth' : null), reason: refusal?.reason ?? msg, at: new Date().toISOString(), until: new Date(Date.now() + (refusal?.code === 2207081 ? 7 : 1) * 864e5).toISOString() }));
                item.results[p] = { ok: false, held: true, error: holdNow, ...(refusal ? { code: refusal.code } : {}), at: new Date().toISOString() };
                continue;
              }
              // the direct key broke but Composio is connected: post there. Features already inside a container the
              // direct route made are kept; only the ones it could not carry are named.
              if (!viaComposio.has(p) || !AUTH_ERROR.test(String(e?.message || e))) throw e;
              const carried = !!item.igContainer;
              m.spend(platformCost(item, p, 'composio', env));
              const v = await cz.publishVia(env, p, item, { meter: m }); r = { ...v, dropped: [...(v.dropped ?? []), ...need.filter((f) => !carried || f === 'first comment').map((f) => `${f} (direct Instagram key broken: posted through Composio)`)] };
            }
          } else { const v = await cz.publishVia(env, p, item, { meter: m }); r = { ...v, dropped: [...(v.dropped ?? []), ...need.map((f) => (canPostOn(metaKey, p) === false ? `${f} (the direct Meta key cannot post: posted through Composio)` : env.META_PAGE_TOKEN ? `${f} (request budget: posted through Composio)` : `${f} (needs the direct Instagram connection)`))] }; }
        } else if (viaComposio.has(p)) { r = await cz.publishVia(env, p, item, { allow: pending(item).filter((q) => !crossPlan(item, q).skip) }); if (plan.kind !== 'text' && ['facebook', 'threads'].includes(p)) plan.dropped.push('alt text (the Composio tool sends media only)'); }
        else r = p === 'x' ? (xConnected(env) ? (m.spend(), await publishX(env, item)) : (() => { throw new Error('X is not connected: paste the 4 X keys in the admin Keys box'); })()) : p === 'bluesky' ? await publishBluesky(env, item, { meter: m }) : p === 'threads' ? await publishThreads(env, item, { meter: m }) : p === 'telegram' ? (m.spend(), await ch.publishTelegram(env, item)) : p === 'discord' ? (m.spend(), await ch.publishDiscord(env, item)) : p === 'facebook' ? await publishFacebook(env, item, { meter: m }) : (() => { throw new Error(`${p} has no posting route right now (not connected): nothing was sent`); })(); // never fall back to Facebook for an unknown platform (25 Nov 2026: TikTok/YouTube went to the Facebook route)
        if (r?.skipped) { item.results[p] = { ok: false, skipped: true, error: r.skipped, at: new Date().toISOString() }; continue; } // e.g. YouTube on a photo post
        const used = [...(p === 'instagram' ? [] : plan.used), ...(r.used ?? [])], dropped = [...plan.dropped, ...(r.dropped ?? [])];
        item.results[p] = { ok: true, id: r.id || r.post_id || null, at: new Date().toISOString(), ...(r.via ? { via: r.via } : {}), ...(r.metricool ? { metricool: r.metricool } : {}), ...(used.length || dropped.length ? { features: { used, dropped } } : {}), ...(r.firstComment ? { firstComment: r.firstComment } : {}), ...(r.story ? { story: r.story } : {}) };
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
        if (p === 'facebook' && !viaComposio.has(p)) await crossPages(env, item, m);
      } catch (e) {
        if (e.defer) { item.results[p] = { ...(item.results[p] ?? {}), ok: false, deferred: true, error: String(e.message).slice(0, 160), at: new Date().toISOString() }; deferredN++; continue; } // not a try: the next wake-up finishes it
        if (e.missingImage) { item.results[p] = { ok: false, skipped: true, error: `${String(e.message).slice(0, 140)}: skipped here, not a try`, at: new Date().toISOString() }; continue; } // Bluesky's photo is gone: the rest of the post is unaffected
        fails++;
        const error = String(e?.message || e).slice(0, 160);
        // A disconnected account (expired/invalid key) is not the post's fault: wait for the fix without using up tries,
        // but never post a countdown more than a day late (then that platform is skipped for this item).
        const auth = AUTH_ERROR.test(error);
        const late = Date.now() - Date.parse(item.when) > 24 * 36e5;
        item.results[p] = { ok: false, error, at: new Date().toISOString(), tries: (item.results[p]?.tries ?? 0) + (auth ? 0 : 1), ...(auth ? { auth: true } : {}), ...(auth && late ? { skipped: true } : {}) };
      }
    }
    m.reserve = 0;
    // the item's status derives from ALL platforms: published when every target is ok or skipped; failed only when every
    // platform that is still missing has used up its tries (one failing account never stops the rest, 2 Dec 2026)
    const allDone = item.platforms.every((p) => item.results[p]?.ok || item.results[p]?.skipped);
    const gaveUp = !allDone && item.platforms.every((p) => item.results[p]?.ok || item.results[p]?.skipped || exhausted(item.results[p]));
    // an item that reached at least one platform is never "failed": published, partial, with the exhausted platforms listed
    const reachedAny = item.platforms.some((p) => item.results[p]?.ok);
    item.status = holdNow ? 'held' : allDone ? 'published' : gaveUp ? (reachedAny ? 'published' : 'failed') : 'queued';
    if (gaveUp && reachedAny && !holdNow) { item.partial = true; item.exhausted = item.platforms.filter((p) => exhausted(item.results[p])); }
    if (holdNow) { item.held = { issues: [holdNow], at: new Date().toISOString() }; delete item.approved; held++; }
  }
  // extra Facebook Pages that waited for budget on an earlier wake-up (the main Page already has the post)
  for (const x of list) if (x.pages && x.results?.facebook?.ok && Object.values(x.pages).some((v) => v.deferred) && Date.now() - Date.parse(x.when) < 864e5 && env.META_PAGE_TOKEN) await crossPages(env, x, m);
  await readBack();
  await env.WALL.put('studio', JSON.stringify(list.slice(-150)));
  const heldNote = held ? `; ${held} post(s) held for the band to check (see the Studio)` : '';
  return { ok: !fails && !mcFailed, summary: (fails ? `${fails} platform post(s) failed: see the Studio on the admin page` : `Published ${due.filter((x) => x.status !== 'held' && !x.deferred && !(x.capMoved && Date.parse(x.when) > Date.now())).length} Studio post(s)`) + dupNote.replace(/; \d+ post\(s\) held by the editor for the band to check/, '') + heldNote + (deferredN ? `; ${deferredN} waiting for the next wake-up (request budget)` : '') + (capped ? `; ${capped} moved to tomorrow (Instagram already has ${IG_DAY_CAP} posts today)` : '') + (!igKnown && due.some((x) => x.platforms.includes('instagram')) ? '; Instagram daily cap not checked (the account could not be read)' : '') + mcNote() + ` (~${m.used} of ${m.limit} requests)` };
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
  let expires = 'unknown', canVideo;
  if (env.META_APP_ID && env.META_APP_SECRET) {
    try {
      const d = (await graph('debug_token', { input_token: token, access_token: `${env.META_APP_ID}|${env.META_APP_SECRET}` })).data;
      expires = d?.expires_at === 0 ? 'never' : d?.expires_at ? new Date(d.expires_at * 1000).toISOString() : 'unknown';
      // Safety: a key without the posting permissions looks "connected" but cannot publish. Refuse it, say what to tick.
      // publish_video is asked for but never a reason to refuse: without it only Facebook videos wait (photos/text go)
      const missing = META_SCOPES.split(',').filter((p) => p !== 'publish_video' && !(d?.scopes ?? []).includes(p));
      if (d?.scopes) { canVideo = d.scopes.includes('publish_video'); if (!canVideo) notes.push('⚠️ Facebook videos will wait until the key has publish_video (photos and text posts go out)'); }
      if (d?.scopes && missing.length) throw Object.assign(new Error(`This key is missing permissions: ${missing.join(', ')}. In Graph API Explorer add them under Permissions, then Generate Access Token again.`), { missing });
    } catch (e) { if (e.missing) throw e; }
  }
  if (!me.instagram_business_account) throw new Error('This key cannot see Instagram. In Graph API Explorer add instagram_basic and instagram_content_publish, tick the Instagram account when Facebook asks, then generate again.');
  return { token, others, who: `${me.name}${me.instagram_business_account?.username ? ` + Instagram @${me.instagram_business_account.username}` : ' (⚠️ no Instagram linked)'}`, expires, notes, ...(canVideo !== undefined ? { canVideo } : {}) };
};


// 🔗 One-tap "Connect Facebook + Instagram" (admin page): Facebook's own login dialog, then the hive turns the code
// into the band Page's PERMANENT key (long-lived user key → Page key). Needs META_APP_ID + META_APP_SECRET and the
// redirect address added in the Meta app (Facebook Login → Settings → Valid OAuth Redirect URIs).
export const META_SCOPES = 'pages_show_list,pages_manage_posts,pages_read_engagement,instagram_basic,instagram_content_publish,publish_video';
// Business-type apps can use a "Facebook Login for Business" configuration (META_LOGIN_CONFIG) instead of scopes
export const metaAuthUrl = (env, redirect, state) => `https://www.facebook.com/${GRAPH_VERSION}/dialog/oauth?${new URLSearchParams({ client_id: env.META_APP_ID, redirect_uri: redirect, state, response_type: 'code', ...(env.META_LOGIN_CONFIG ? { config_id: env.META_LOGIN_CONFIG, override_default_response_type: 'true' } : { scope: META_SCOPES }) })}`;
export const metaFromCode = async (env, redirect, code) => {
  const t = await graph('oauth/access_token', { client_id: env.META_APP_ID, client_secret: env.META_APP_SECRET, redirect_uri: redirect, code });
  return upgradeMeta(env, t.access_token);
};
