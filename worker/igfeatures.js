// 📸 Instagram feature map (band request, 27 Nov 2026): what Meta's OFFICIAL Instagram Content Publishing API lets the
// band's Instagram professional account do, with the exact fields, so the hive uses real features and never pretends.
// Official APIs only: no scraping, no unofficial endpoints, no cookie logins, no fake engagement. Every post still goes
// through the editor gate, the viral exam, the Barrier and the Courier's schedule (worker/meta.js).
// The same Studio item is then mapped to the closest official equivalent on every other connected platform
// (crossPlan below); a feature a platform does not have is dropped and named, never faked.

// One constant for the Graph API version (meta.js builds every Graph API and login-dialog URL from it)
export const GRAPH_VERSION = 'v25.0';

// The site's own hosts: the workers.dev address plus any custom domain set as SITE_URL / SITE_ORIGIN (and its www.
// twin). A Worker cannot fetch its own address, so files on these hosts are read from the assets/KV instead.
// The band's own domain (bought 9 Dec 2026, Cloudflare Registrar): the public address in links and captions.
// The workers.dev address stays on and still counts as ours (posts queued with old links keep working).
export const PUBLIC_HOST = 'bleedingdebts316.com';
export const SITE_HOST = PUBLIC_HOST;
const LEGACY_HOST = 'claude-coding' + '.bleedingdebts316.workers.dev';
export const ownHosts = (env = {}) => {
  const set = new Set([PUBLIC_HOST, `www.${PUBLIC_HOST}`, LEGACY_HOST]);
  for (const v of [env.SITE_URL, env.SITE_ORIGIN, ...String(env.SITE_HOSTS || '').split(',')]) {
    try { const h = new URL(/^https?:\/\//.test(String(v || '').trim()) ? String(v).trim() : `https://${String(v || '').trim()}`).hostname.toLowerCase(); if (h && h.includes('.')) { set.add(h); set.add(h.startsWith('www.') ? h.slice(4) : `www.${h}`); } } catch { /* not a host */ }
  }
  return set;
};
export const isOwnHost = (env, host) => ownHosts(env).has(String(host || '').toLowerCase());

// What the API supports. `fields` are the exact parameters of POST /{ig-user-id}/media (or /comments).
export const IG_FEATURES = {
  reel: {
    api: true, media_type: 'REELS',
    fields: ['video_url', 'caption', 'cover_url', 'thumb_offset', 'share_to_feed', 'audio_name', 'collaborators', 'user_tags', 'location_id', 'trial_params'],
    notes: 'cover_url (a public JPEG) or thumb_offset (ms into the video) sets the cover; audio_name only RENAMES the reel\'s original audio; collaborators: up to 3 usernames (JSON array); user_tags: [{"username"}]; location_id: a Facebook Page id with a location.',
  },
  trialReel: {
    api: true, media_type: 'REELS', field: 'trial_params', values: { graduation_strategy: ['MANUAL', 'SS_PERFORMANCE'] },
    notes: 'shown to non-followers first. MANUAL: the band graduates it in the app; SS_PERFORMANCE: Instagram graduates it if it performs. Errors 2207081 (account not eligible) and 2207078 (trial limit reached) HOLD the post: it is never posted as a normal reel instead.',
  },
  carousel: {
    api: true, media_type: 'CAROUSEL', max: 10,
    fields: ['children', 'caption', 'collaborators', 'location_id'],
    child: ['image_url', 'video_url', 'media_type=VIDEO (video children)', 'is_carousel_item=true', 'alt_text (image children)', 'user_tags'],
    notes: '2 to 10 children, each created first with is_carousel_item=true; alt_text on every image child.',
  },
  image: { api: true, fields: ['image_url', 'caption', 'alt_text', 'collaborators', 'user_tags', 'location_id'], notes: 'JPEG only; alt_text for screen readers.' },
  story: { api: true, media_type: 'STORIES', fields: ['image_url', 'video_url'], notes: 'no caption, no stickers; published like any container.' },
  firstComment: { api: true, endpoint: 'POST /{ig-media-id}/comments', fields: ['message'], notes: 'the band\'s own account comments on its own post right after publishing (the call to action and extra hashtags).' },
};

// NOT in the official API: the hive never claims to use these (the Studio shows this list).
export const IG_NOT_IN_API = [
  'Instagram\'s licensed music library (audio_name only renames the reel\'s own sound; add licensed music in the app)',
  'Story stickers: polls, quizzes, questions, links, music, countdowns',
  'Live videos',
  'Notes, broadcast channels and close friends',
  'Native scheduling (the Courier publishes at the first wake-up after the chosen time)',
  'Filters, effects, text overlays and Reels templates (they are baked into the video before upload)',
  'Product tags (need an Instagram Shop: not set up)',
];

export const TRIAL_STRATEGIES = ['MANUAL', 'SS_PERFORMANCE'];
export const TRIAL_ERRORS = { 2207081: 'this Instagram account is not eligible for trial reels yet', 2207078: 'the trial reel limit is reached for now' };
// → a hold reason when a Graph error is one of the trial-reel refusals, else null
export const trialRefusal = (e) => {
  const codes = [e?.subcode, e?.code, ...(String(e?.message || e || '').match(/\b22070(?:81|78)\b/g) ?? [])].map(Number);
  const hit = codes.find((c) => TRIAL_ERRORS[c]);
  return hit ? { code: hit, reason: TRIAL_ERRORS[hit] } : null;
};

const HASHTAG_POOL = ['#christianmetal', '#undergroundmetal', '#heavymetal', '#metalhead', '#indiemetal', '#romanianmetal', '#metalband', '#newmetal'];
const CTAS = ['free songs, 8 free games and the fan pass: link in bio', 'the full song is free on our site: link in bio', 'play the free metal arcade: link in bio', 'join the newsletter, songs land there first: link in bio'];
// The first comment: one call to action + up to 4 hashtags the caption does not already carry (Instagram allows 30)
export const firstCommentFor = (caption, k = 0) => {
  const have = new Set((String(caption).toLowerCase().match(/#[\p{L}\p{N}_]+/gu) ?? []));
  const tags = HASHTAG_POOL.map((_, i) => HASHTAG_POOL[(i + k) % HASHTAG_POOL.length]).filter((h) => !have.has(h)).slice(0, 4);
  return `${CTAS[((k % CTAS.length) + CTAS.length) % CTAS.length]}\n${tags.join(' ')}`.trim();
};

const cleanUser = (u) => String(u || '').trim().replace(/^@/, '').toLowerCase();
export const cleanCollaborators = (list) => [...new Set((Array.isArray(list) ? list : String(list || '').split(/[\s,]+/)).map(cleanUser).filter((u) => /^[a-z0-9._]{1,30}$/.test(u)))].slice(0, 3);

// 🧠 The Promoter's choice of features for one post (stored on the Studio item as `ig`):
// - alt text always (one per slide / photo; the reel's cover gets one too, used by Bluesky and Threads);
// - a trial reel at most once a day, only for a reel with a fresh hook, only when the band left trial reels on,
//   when the direct Instagram route exists (the only route that can send trial_params) and Instagram has not
//   refused trials recently;
// - collaborators only when the band set them; a first comment with the call to action and extra hashtags, only when
//   the Meta key has instagram_manage_comments (`comments`: seen by the Connection doctor's debug_token check).
// Trial reels are OFF unless the band switched them on (promo.trialReels === true); default strategy MANUAL.
export const planIg = (item, { slides = [], trialFree = false, trialOn = false, direct = false, blocked = false, strategy = 'MANUAL', collaborators = [], freshHook = true, comments = false, k = 0 } = {}) => {
  const alt = (slides.length ? slides : [{ alt: item.alt }]).map((s) => String(s?.alt || '').trim().slice(0, 1000)).filter(Boolean);
  const ig = { alt: alt.length ? alt : ['Bleeding Debts 316'], shareToFeed: true };
  if (comments) ig.firstComment = firstCommentFor(item.captions?.instagram || item.text, k);
  const reel = item.kind === 'reel' || item.media?.type === 'video';
  if (reel && item.poster) ig.cover = item.poster;
  if (reel && trialFree && trialOn && direct && !blocked && freshHook && item.platforms?.includes('instagram')) ig.trial = { graduation_strategy: TRIAL_STRATEGIES.includes(strategy) ? strategy : 'MANUAL' };
  const co = cleanCollaborators(collaborators);
  if (co.length) ig.collaborators = co;
  return ig;
};

// Features that only the direct Graph route can send. Composio's INSTAGRAM_POST_IG_USER_MEDIA takes alt_text, cover_url,
// thumb_offset, collaborators, location_id, share_to_feed, audio_name and media_type STORIES (schema checked 23 Dec 2026,
// a STORIES container was created on the band's connection), so those go through Composio too. Left here: the first
// comment (no comment tool on that route), alt text on carousel slides (the carousel tool takes plain URLs) and trial
// reels (kept on the direct route on purpose: a trial must never risk going out as a normal reel).
export const directOnly = (item) => {
  const ig = item.ig ?? {};
  const out = [];
  if (ig.trial) out.push('trial reel');
  if (ig.firstComment) out.push('first comment');
  if (ig.alt?.length && item.media?.type === 'carousel' && (item.media.urls ?? []).length >= 2) out.push('alt text');
  return out;
};

// The same features as Composio arguments (typed: arrays, booleans and integers, not the Graph form strings).
// → { carousel: {…extra args for INSTAGRAM_CREATE_CAROUSEL_CONTAINER}, single: {…for INSTAGRAM_POST_IG_USER_MEDIA}, used: [] }
export const czIgArgs = (item) => {
  const ig = item.ig ?? {};
  const co = cleanCollaborators(ig.collaborators);
  const base = { ...(co.length ? { collaborators: co } : {}), ...(ig.location ? { location_id: String(ig.location) } : {}) };
  const used = co.length ? ['collaborators'] : [];
  const video = item.media?.type === 'video' || /\.(mp4|mov|webm)(\?|$)/i.test(item.media?.url || '');
  if (item.media?.type === 'carousel' && (item.media.urls ?? []).length >= 2) return { carousel: base, single: base, used }; // the same test publishVia uses
  if (video) {
    const cover = ig.cover ? { cover_url: ig.cover } : Number.isFinite(ig.thumbOffset) ? { thumb_offset: Math.max(0, Math.round(ig.thumbOffset)) } : {};
    if (cover.cover_url) used.push('reel cover');
    return { carousel: base, used, single: { ...base, share_to_feed: ig.shareToFeed !== false, ...cover, ...(ig.audioName ? { audio_name: String(ig.audioName).slice(0, 80) } : {}) } };
  }
  const alt = String(ig.alt?.[0] || '').slice(0, 1000);
  if (alt) used.push('alt text');
  return { carousel: base, used, single: { ...base, ...(alt ? { alt_text: alt } : {}) } };
};

// Graph API parameters for the Instagram containers. → { children: [params…] | null, main: params }
export const igParams = (item, caption) => {
  const ig = item.ig ?? {};
  const alt = (i) => ig.alt?.[i] || ig.alt?.[0] || '';
  const co = cleanCollaborators(ig.collaborators);
  const extra = { ...(co.length ? { collaborators: JSON.stringify(co) } : {}), ...(ig.location ? { location_id: String(ig.location) } : {}) };
  const urls = item.media?.type === 'carousel' ? (item.media.urls ?? []).slice(0, IG_FEATURES.carousel.max) : [];
  if (urls.length >= 2) {
    const children = urls.map((u, i) => (/\.(mp4|mov)(\?|$)/i.test(u) ? { media_type: 'VIDEO', video_url: u, is_carousel_item: 'true' } : { image_url: u, is_carousel_item: 'true', ...(alt(i) ? { alt_text: alt(i) } : {}) }));
    return { children, main: { media_type: 'CAROUSEL', caption, ...extra } };
  }
  const video = item.media?.type === 'video' || /\.(mp4|mov|webm)(\?|$)/i.test(item.media?.url || '');
  if (video) {
    return { children: null, main: {
      media_type: 'REELS', video_url: item.media.url, caption, ...extra,
      // a trial reel goes to non-followers first: it is not shared to the band's feed by the same call
      ...(ig.trial ? { trial_params: JSON.stringify({ graduation_strategy: ig.trial.graduation_strategy }) } : { share_to_feed: String(ig.shareToFeed !== false) }),
      ...(ig.cover ? { cover_url: ig.cover } : Number.isFinite(ig.thumbOffset) ? { thumb_offset: String(ig.thumbOffset) } : {}),
      ...(ig.audioName ? { audio_name: String(ig.audioName).slice(0, 80) } : {}),
    } };
  }
  return { children: null, main: { image_url: item.media?.url, caption, ...(alt(0) ? { alt_text: alt(0) } : {}), ...extra } };
};

// 🔁 Cross-post adapters: the same item, mapped to each platform's closest official equivalent.
// → { platform, kind: 'video'|'images'|'text', images: [{ url, alt }], video: { url, cover, alt } | null, used: [], dropped: [], skip }
const LIMITS = { facebook: 10, threads: 20, bluesky: 4, x: 0, youtube: 0, instagram: 10 };
export const crossPlan = (item, platform) => {
  const ig = item.ig ?? {};
  const m = item.media ?? {};
  const video = m.type === 'video' || /\.(mp4|mov|webm)(\?|$)/i.test(m.url || '');
  const urls = m.type === 'carousel' ? (m.urls ?? []) : m.url && !video ? [m.url] : [];
  const altOf = (i) => ig.alt?.[i] || ig.alt?.[0] || item.alt || 'Bleeding Debts 316';
  const out = { platform, kind: video ? 'video' : urls.length ? 'images' : 'text', images: [], video: null, used: [], dropped: [], skip: null };
  if (!video && !urls.length && ['instagram', 'tiktok', 'youtube'].includes(platform)) { out.skip = `${platform} needs a photo or a video: a text-only post is not sent there`; return out; }
  if (ig.trial && platform !== 'instagram') out.dropped.push('trial reel (Instagram only: posted normally here)');
  if (ig.collaborators?.length && platform !== 'instagram') out.dropped.push('collaborators (Instagram only)');
  if (ig.firstComment && platform !== 'instagram') out.dropped.push('first comment (Instagram only)');
  if (platform === 'youtube') {
    if (!video) out.skip = 'YouTube Shorts take vertical videos only';
    else if (m.vertical === false) out.skip = 'YouTube Shorts need a vertical video';
    else { out.video = { url: m.url, cover: ig.cover || item.poster || null, alt: altOf(0) }; out.used.push('Short'); }
    return out;
  }
  if (platform === 'x') {
    if (video || urls.length) out.dropped.push('media (the free X API plan posts text with the site link)');
    out.kind = 'text';
    return out;
  }
  if (video) {
    if (platform === 'bluesky') {
      // Bluesky's video service needs a separate upload service and job polling: the reel's poster photo goes instead
      const cover = ig.cover || item.poster;
      if (cover) { out.kind = 'images'; out.images = [{ url: cover, alt: altOf(0) }]; out.used.push('poster image with alt text'); out.dropped.push('video (poster image instead)'); }
      else { out.kind = 'text'; out.dropped.push('video (no poster image)'); }
      return out;
    }
    out.video = { url: m.url, cover: ig.cover || item.poster || null, alt: altOf(0) };
    out.used.push(platform === 'facebook' ? 'video' : 'video with alt text');
    return out;
  }
  const max = LIMITS[platform] ?? 1;
  out.images = urls.slice(0, Math.max(1, max)).map((url, i) => ({ url, alt: altOf(i) }));
  if (urls.length > out.images.length) out.dropped.push(`${urls.length - out.images.length} slide(s) over the ${max}-image limit`);
  if (out.images.length) out.used.push(out.images.length > 1 ? `${out.images.length} photos with alt text` : 'photo with alt text');
  return out;
};

// A small request meter for one Courier run: base posting calls are counted; optional extras (multi-photo
// cross-posts, the first comment, a story) only happen when they still fit the Courier's share of the shift budget.
// `reserve`: base requests still needed by the item's later platforms, which an optional extra may never eat into.
export const meter = (limit = Infinity) => ({ limit, used: 0, reserve: 0, spend(n = 1) { this.used += n; }, take(n = 1) { if (this.used + n + this.reserve > this.limit) return false; this.used += n; return true; }, base(n = 1) { if (this.used + n > this.limit) return false; this.used += n; return true; } }); // base(): counted base calls (polls, carousel children) up to the limit
