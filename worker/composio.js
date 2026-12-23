// 🔌 Composio: one connection layer for the band's social accounts. The band connects each platform ONCE in Composio
// (dashboard.composio.dev → Connect apps); Composio keeps the logins alive and renews them, so nobody re-pastes keys.
// The worker only needs ONE Composio key (admin page → 🔑 key box → "Composio"): a ck_ Composio Connect key
// (Connect → Settings → Sessions & API Key) or an ak_ project key (project → Settings → API Keys). Posting goes through Composio's
// tool API with public media links (the site's own photos and Studio uploads).
//
// Verified tool names and inputs (Composio catalogue, Nov 2026): INSTAGRAM_GET_USER_INFO, INSTAGRAM_POST_IG_USER_MEDIA
// (+ _PUBLISH), FACEBOOK_LIST_MANAGED_PAGES, FACEBOOK_CREATE_PHOTO_POST, FACEBOOK_CREATE_VIDEO_POST, FACEBOOK_CREATE_POST,
// THREADS_CREATE_POST (not _AND_SHARE_: that one also re-shares every Threads post as an Instagram story), TWITTER_CREATION_OF_A_POST, INSTAGRAM_CREATE_CAROUSEL_CONTAINER,
// INSTAGRAM_GET_IG_MEDIA_INSIGHTS (the 🧠 Learner). TikTok and YouTube need files uploaded into Composio's own
// storage (and TikTok only allows private posts from unaudited apps), so they are not posted to from here yet.
import { czIgArgs } from './igfeatures.js';
const BASE = 'https://backend.composio.dev/api/v3.1';
const CONNECT = 'https://connect.composio.dev/mcp';
// Two key types: an ak_ project key uses the REST API; a ck_ Composio Connect consumer key uses Composio Connect (MCP)
export const isConnectKey = (env) => /^ck_/.test(String(env.COMPOSIO_API_KEY || '').trim());
// metricool_mcp: the cross-posting hub (TikTok, YouTube); googledrive: the band's reels. Connect mode only sees what is
// listed here (missing metricool_mcp meant TikTok/YouTube were never offered to the Promoter, found 25 Nov 2026).
export const CONNECT_TOOLKITS = ['instagram', 'facebook', 'threads', 'twitter', 'youtube', 'notion', 'googledrive', 'metricool_mcp'];
const mcp = async (env, name, args) => {
  const r = await fetch(CONNECT, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', 'x-consumer-api-key': String(env.COMPOSIO_API_KEY).trim() }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }), signal: AbortSignal.timeout(90000) });
  const raw = await r.text();
  if (!r.ok) throw new Error(`Composio Connect ${r.status}: ${raw.replace(/\s+/g, ' ').slice(0, 140)}`);
  const line = raw.trim().startsWith('{') ? raw : (raw.split('\n').filter((l) => l.startsWith('data:')).pop() || '').slice(5);
  let msg; try { msg = JSON.parse(line); } catch { throw new Error('Composio Connect sent an unreadable answer'); }
  if (msg.error) throw new Error(`Composio Connect: ${String(msg.error.message || msg.error).slice(0, 160)}`);
  const text = msg.result?.content?.find?.((c) => c.type === 'text')?.text ?? '';
  let out; try { out = JSON.parse(text); } catch { out = { successful: !msg.result?.isError, data: text }; }
  if (msg.result?.isError || out.successful === false) {
    // multi-execute wraps each tool's own error: surface it (e.g. "quota exceeded", "not connected") so the Doctor can
    // tell a passing hiccup from a real break
    const inner = out.data?.results?.find?.((x) => x?.error || x?.response?.error);
    const why = inner ? (inner.error || inner.response?.error) : (out.error || text);
    throw new Error(`Composio Connect: ${String(typeof why === 'string' ? why : JSON.stringify(why)).slice(0, 160)}`);
  }
  return out.data ?? out;
};
export const COMPOSIO_PLATFORMS = { instagram: 'instagram', facebook: 'facebook', threads: 'threads', x: 'twitter' };
export const CONNECT_URL = (toolkit) => `https://dashboard.composio.dev/~/org/connect/apps/${toolkit}`;
export const composioOn = (env) => !!env.COMPOSIO_API_KEY;

const call = async (env, method, path, body) => {
  const r = await fetch(`${BASE}${path}`, { method, headers: { 'x-api-key': env.COMPOSIO_API_KEY, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(90000) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`Composio ${r.status}: ${String(j?.error?.message || j?.message || j?.error || '').slice(0, 140) || 'request failed'}`);
  return j;
};

// Active connected accounts per toolkit, cached 6 hours in KV (one request per few shifts)
export const accounts = async (env, fresh = false) => {
  if (!fresh) { const c = await env.WALL?.get('composio-accounts', 'json'); if (c && Date.now() - c.t < 6 * 36e5) return c.byToolkit; }
  const byToolkit = {};
  if (isConnectKey(env)) {
    const d = await mcp(env, 'COMPOSIO_MANAGE_CONNECTIONS', { toolkits: CONNECT_TOOLKITS.map((name) => ({ name, action: 'list' })) });
    for (const [slug, v] of Object.entries(d?.results ?? {})) {
      const a = (v?.accounts ?? []).find((x) => /^active$/i.test(x.status || '') && x.is_default !== false) ?? (v?.accounts ?? []).find((x) => /^active$/i.test(x.status || ''));
      if (a) byToolkit[slug] = { id: a.id, user_id: null, connect: true };
    }
    await env.WALL?.put('composio-accounts', JSON.stringify({ t: Date.now(), byToolkit }));
    return byToolkit;
  }
  const j = await call(env, 'GET', '/connected_accounts?statuses=ACTIVE&limit=100');
  for (const a of j.items ?? j.data ?? []) {
    const slug = String(a.toolkit?.slug || a.toolkit_slug || a.appName || '').toLowerCase();
    if (slug && (a.status ?? 'ACTIVE') === 'ACTIVE' && !byToolkit[slug]) byToolkit[slug] = { id: a.id, user_id: a.user_id ?? a.userId ?? null };
  }
  await env.WALL?.put('composio-accounts', JSON.stringify({ t: Date.now(), byToolkit }));
  return byToolkit;
};
export const connectedPlatforms = async (env) => {
  if (!composioOn(env)) return [];
  try {
    const acc = await accounts(env);
    const direct = Object.entries(COMPOSIO_PLATFORMS).filter(([, tk]) => acc[tk]).map(([p]) => p);
    const viaMetricool = acc.metricool_mcp ? (await metricoolBrand(env).catch(() => null))?.networks ?? [] : [];
    return [...new Set([...direct, ...viaMetricool.filter((p) => !direct.includes(p))])];
  } catch { return []; }
};

// 🔁 Cross-posting hub: Metricool (connected once through Composio). Every network the band connected in its Metricool
// brand with Metricool's own one-click login (TikTok, YouTube, X, Threads, LinkedIn, Pinterest…) is posted through
// Metricool; Instagram and Facebook keep their direct route (never twice), Bluesky its own. A network connected in
// Metricool later is picked up by itself (brand read every hour).
export const METRICOOL_NETWORKS = { tiktokData: 'tiktok', youtubeData: 'youtube', twitterData: 'x', threadsData: 'threads', linkedinData: 'linkedin', linkedInData: 'linkedin', pinterestData: 'pinterest' };
export const metricoolBrand = async (env) => {
  const c = await env.WALL?.get('metricool-brand', 'json'); if (c) return c;
  const d = await run(env, 'METRICOOL_MCP_GET_BRAND_SETTINGS', {}, 'metricool_mcp');
  const brands = pick(d, 'data', 'data.data') ?? [];
  const b = (Array.isArray(brands) ? brands : []).find((x) => /bleeding|debts|316/i.test(x.label || '')) ?? (Array.isArray(brands) ? brands[0] : null);
  if (!b) throw new Error('No Metricool brand found');
  const networks = Object.entries(b.networksData ?? {}).filter(([k, v]) => v && METRICOOL_NETWORKS[k]).map(([k]) => METRICOOL_NETWORKS[k]);
  const out = { blogId: String(b.id), timezone: b.timezone || 'Europe/Bucharest', networks: [...new Set(networks)] };
  await env.WALL?.put('metricool-brand', JSON.stringify(out), { expirationTtl: 3600 }); // a network connected in Metricool shows up within the hour
  return out;
};
const localTime = (ms, tz) => { const f = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }); const p = Object.fromEntries(f.formatToParts(new Date(ms)).map((x) => [x.type, x.value])); return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}:${p.second}`; };
// Metricool's free plan publishes about 20 POSTS a month (its own records, Nov and Dec 2026: errors from the 21st post
// until the 1st); a post that names several networks counts ONCE. So one hand-off per Studio item carries every pending
// Metricool network (TikTok, YouTube, Threads; never Instagram or Facebook, which have their own routes), and the hive
// keeps a monthly budget: 18 hand-offs, reels only, at most 5 a week.
export const MC_MONTH_KEY = 'metricool-month', MC_MONTH_CAP = 18, MC_WEEK_CAP = 5;
const MC_GROUP = ['tiktok', 'youtube', 'threads'];
const isoWeek = (ms) => { const d = new Date(ms); d.setUTCHours(0, 0, 0, 0); d.setUTCDate(d.getUTCDate() + 3 - ((d.getUTCDay() + 6) % 7)); const y = new Date(Date.UTC(d.getUTCFullYear(), 0, 4)); return `${d.getUTCFullYear()}-W${1 + Math.round(((d - y) / 864e5 - 3 + ((y.getUTCDay() + 6) % 7)) / 7)}`; };
export const metricoolBudget = async (env, now = Date.now()) => {
  const month = new Date(now).toISOString().slice(0, 7), week = isoWeek(now);
  const b = (await env.WALL.get(MC_MONTH_KEY, 'json')) ?? {};
  const cur = b.month === month ? b : { month, used: 0, weeks: b.weeks?.[week] ? { [week]: b.weeks[week] } : {} }; // a week across two months keeps its count
  return { ...cur, week, weekUsed: cur.weeks?.[week] ?? 0, left: Math.max(0, Math.min(MC_MONTH_CAP - cur.used, MC_WEEK_CAP - (cur.weeks?.[week] ?? 0))) };
};
// "account limit": paused until the 1st of next month (UTC), when Metricool's monthly count starts again
export const nextMonthStart = (now = Date.now()) => { const d = new Date(now); return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1)).toISOString(); };

// allow: the platforms the Courier would send this item to right now (not skipped by its plan, not blocked, tries left);
// only those ride along on the combined post.
export const metricoolPost = async (env, platform, item, text, viaMc = [], allow = null) => {
  const network = platform === 'x' ? 'twitter' : platform;
  // this item's hand-off already carried this network: same Metricool post, no second request, no second count
  const h = item.mcHandoff;
  if (h?.networks?.includes(network)) return { id: h.id, via: 'metricool', ...(h.noId ? {} : { metricool: { id: h.id, network, at: h.at, status: 'scheduled' } }) };
  const pause = await metricoolPaused(env);
  if (pause) return { skipped: `Metricool paused: ${pause.reason} (until ${pause.until.slice(0, 16).replace('T', ' ')} UTC)` };
  const media = item.media?.type === 'carousel' ? (item.media.urls ?? []).slice(0, 10) : item.media?.url ? [item.media.url] : [];
  const video = isVideo(item);
  if (platform === 'youtube' && !video) return { skipped: 'YouTube takes videos only' };
  if (platform === 'pinterest') return { skipped: 'Pinterest needs a board: not set up yet' };
  if (platform === 'tiktok' && !media.length) return { skipped: 'TikTok needs a photo or a video' };
  if (!video) return { skipped: `Metricool posts are kept for reels (about 20 a month on its free plan): ${platform} gets the next reel` };
  const budget = await metricoolBudget(env);
  if (!budget.left) return { skipped: `Metricool budget used (${budget.used}/${MC_MONTH_CAP} this month, ${budget.weekUsed}/${MC_WEEK_CAP} this week): ${platform} gets a later reel` };
  const brand = await metricoolBrand(env);
  // every Metricool network this item still needs, in one post (Instagram and Facebook never: they have their own routes)
  const pendingNet = (p) => !item.results?.[p]?.ok && !item.results?.[p]?.skipped && (!allow || allow.includes(p));
  const sameText = (p) => textFor(item, p) === textFor(item, network); // one post has one caption: a network with its own caption goes on its own
  const nets = MC_GROUP.includes(network)
    ? [...new Set([network, ...(item.platforms ?? []).filter((p) => MC_GROUP.includes(p) && p !== network && pendingNet(p) && sameText(p) && (viaMc.includes(p) || !viaMc.length))])]
    : [network];
  let t = text;
  if (network === 'twitter') { const link = 'bleedingdebts316.com'; t = t.replace(/\n{2,}/g, '\n').replace(/link in bio/gi, link); if (!t.includes(link)) t = `${t}\n${link}`; if (t.length > 280) t = `${t.slice(0, 280 - link.length - 3).trim()}…\n${link}`; }
  if (nets.includes('threads')) { const enc = new TextEncoder(); while (enc.encode(t).length > 500) t = t.slice(0, -2); }
  const when = Date.now() + 3 * 60e3; // Metricool publishes it 3 minutes from now (it refuses times in the past)
  const title = String(item.text || '').split('\n')[0].replace(/#\S+/g, '').trim().slice(0, 95) || 'Bleeding Debts 316';
  const info = {
    autoPublish: true, draft: false, descendants: [], firstCommentText: '', hasNotReadNotes: false, shortener: false, smartLinkData: { ids: [] },
    text: t, media, mediaAltText: [], providers: nets.map((n) => ({ network: n })), publicationDate: { dateTime: localTime(when, brand.timezone), timezone: brand.timezone },
    ...(nets.includes('tiktok') ? { tiktokData: { disableComment: false, disableDuet: false, disableStitch: false, privacyOption: 'PUBLIC_TO_EVERYONE', commercialContentThirdParty: false, commercialContentOwnBrand: false, title, autoAddMusic: false, photoCoverIndex: 0, isAigc: false } } : {}),
    ...(nets.includes('youtube') ? { youtubeData: { title, type: 'short', privacy: 'public', tags: ['bleedingdebts316', 'christianmetal', 'metal'], madeForKids: false, isAiGeneratedContent: false } } : {}),
    ...(nets.includes('twitter') ? { twitterData: { tags: [] } } : {}),
    ...(nets.includes('threads') ? { threadsData: { allowedCountryCodes: [] } } : {}),
    ...(nets.includes('linkedin') ? { linkedinData: { type: 'post', previewIncluded: true, publishImagesAsPDF: false } } : {}),
  };
  const r = await run(env, 'METRICOOL_MCP_CREATE_SCHEDULED_POST', { blogId: brand.blogId, date: new Date(when).toISOString().replace(/\.\d+Z$/, '+00:00'), info: JSON.stringify(info) }, 'metricool_mcp');
  const mid = pick(r, 'id', 'data.id', 'data.0.id');
  const at = new Date(when).toISOString();
  const ref = mid ?? pick(r, 'plannerUrl', 'data.plannerUrl') ?? `metricool-${when}`;
  item.mcHandoff = { id: String(ref), networks: nets, at, ...(mid == null ? { noId: true } : {}) }; // saved even without an id: the next network never posts (and counts) again
  // the budget is counted after the hand-off is saved on the item: a failed write never makes the retry post again
  try { await env.WALL.put(MC_MONTH_KEY, JSON.stringify({ month: budget.month, used: budget.used + 1, weeks: { ...(budget.weeks ?? {}), [budget.week]: budget.weekUsed + 1 } })); }
  catch (e) { console.warn('Metricool budget not counted:', String(e?.message || e).slice(0, 120)); }
  // the Metricool post id is kept on the Studio result: the next Courier wake-up reads back whether it really went out
  return { id: ref, via: 'metricool', ...(mid != null ? { metricool: { id: String(mid), network, at, status: 'scheduled' } } : {}) };
};

// 📊 Read-back (Courier, one request): Metricool's own list of the brand's scheduled posts around the given times →
// { [metricoolId]: { [network]: { status: 'published'|'failed'|'pending', error?, url? } } }. TikTok and YouTube posts
// that Metricool could not publish are then marked on the Studio item (27 Nov: results were never read back).
export const METRICOOL_READBACK = ['tiktok', 'youtube', 'threads'];
// Metricool's "account limit" pauses the hub (23 Dec: every Threads/TikTok/YouTube hand-off 17-22 Dec ended in ERROR
// while the Studio said ok). While paused, hand-offs are skipped with the reason instead of counting as reached.
export const MC_PAUSE_KEY = 'metricool-pause';
export const metricoolPaused = async (env) => { const p = await env.WALL.get(MC_PAUSE_KEY, 'json'); return p && Date.parse(p.until) > Date.now() ? p : null; };
const mcState = (s) => (/error|fail|reject|cancel/i.test(s) ? 'failed' : /publish|success|done|sent/i.test(s) ? 'published' : 'pending');
export const metricoolStatus = async (env, posts) => {
  const brand = await metricoolBrand(env);
  const times = posts.map((p) => Date.parse(p.at)).filter(Number.isFinite);
  if (!times.length) return {};
  // the tool's schema (Dec 2026): brandId as a string, fromDate/toDate as full ISO datetimes with an offset, timezone
  const iso = (ms) => new Date(ms).toISOString().replace(/\.\d+Z$/, '+00:00');
  const d = await run(env, 'METRICOOL_MCP_GET_SCHEDULED_POSTS', { brandId: String(brand.blogId), fromDate: iso(Math.min(...times) - 864e5), toDate: iso(Math.max(...times) + 864e5), timezone: brand.timezone, extendedRange: true }, 'metricool_mcp');
  const rows = pick(d, 'data', 'data.data', 'posts', 'data.posts') ?? [];
  const out = {};
  for (const row of Array.isArray(rows) ? rows : []) {
    if (row?.id == null) continue;
    const byNet = {};
    for (const pv of Array.isArray(row.providers) ? row.providers : []) {
      const net = String(pv?.network || '').toLowerCase();
      if (!net) continue;
      const raw = String(pv.status || pv.publicationStatus || row.status || '');
      byNet[net] = { status: mcState(raw), raw: raw.slice(0, 40), ...(pv.detailedStatus || pv.error || pv.errorMessage ? { error: String(pv.detailedStatus || pv.error || pv.errorMessage).slice(0, 140) } : {}), ...(pv.publicUrl ? { url: String(pv.publicUrl).slice(0, 300) } : {}) };
    }
    out[String(row.id)] = byNet;
  }
  return out;
};

export const run = async (env, slug, args, toolkit) => {
  // a toolkit missing from the 6-hour cache (e.g. connected after the last refresh): look again once before failing
  const acc = (await accounts(env))[toolkit] ?? (await accounts(env, true))[toolkit];
  if (!acc) throw new Error(`${toolkit} is not connected in Composio (connect it once: ${CONNECT_URL(toolkit)})`);
  if (isConnectKey(env)) {
    const d = await mcp(env, 'COMPOSIO_MULTI_EXECUTE_TOOL', { tools: [{ tool_slug: slug, arguments: args, ...(acc.id ? { account: acc.id } : {}) }], sync_response_to_workbench: false, thought: 'Bleeding Debts 316 hive' });
    const res = d?.results?.[0]?.response ?? d?.results?.[0];
    if (!res || res.successful === false) throw new Error(`${slug}: ${String(res?.error || d?.results?.[0]?.error || 'failed').slice(0, 160)}`);
    return res.data ?? res;
  }
  const j = await call(env, 'POST', `/tools/execute/${slug}`, { connected_account_id: acc.id, ...(acc.user_id ? { user_id: acc.user_id } : {}), arguments: args });
  if (j.successful === false || (j.error && !j.data)) throw new Error(`${slug}: ${String(j.error?.message || j.error || 'failed').slice(0, 160)}`);
  return j.data ?? j;
};

// 📁 A reel the band keeps in Google Drive: a fresh one-hour download link from Composio, fetched just before posting
// (nothing is made public and nothing is copied to the site). The platforms fetch the video from that link.
export const driveUrl = async (env, fileId) => {
  if (!/^[A-Za-z0-9_-]{10,80}$/.test(String(fileId || ''))) throw new Error('Not a Google Drive file id');
  const d = await run(env, 'GOOGLEDRIVE_DOWNLOAD_FILE', { fileId: String(fileId) }, 'googledrive');
  const u = pick(d, 'downloaded_file_content.s3url', 'data.downloaded_file_content.s3url');
  if (!u || !/^https:\/\//.test(u)) throw new Error('Google Drive did not give a download link (temporary): retry next shift');
  return u;
};

// IDs that rarely change (Instagram account, Facebook Page), cached 1 week
const cachedId = async (env, key, fetchId) => {
  const c = await env.WALL?.get(`composio-id:${key}`); if (c) return c;
  const id = await fetchId(); if (!id) throw new Error(`Could not find the ${key} ID in Composio`);
  await env.WALL?.put(`composio-id:${key}`, String(id), { expirationTtl: 7 * 864e5 / 1000 }); return String(id);
};
const pick = (o, ...paths) => { for (const p of paths) { const v = p.split('.').reduce((x, k) => x?.[k], o); if (v != null && v !== '') return v; } return null; };

const igUser = (env) => cachedId(env, 'instagram', async () => pick(await run(env, 'INSTAGRAM_GET_USER_INFO', { ig_user_id: 'me', fields: 'id,username' }, 'instagram'), 'id', 'data.id', 'response_data.id'));
const fbPage = (env) => cachedId(env, 'facebook-page', async () => {
  const d = await run(env, 'FACEBOOK_LIST_MANAGED_PAGES', { fields: 'id,name' }, 'facebook');
  const pages = pick(d, 'data', 'data.data', 'response_data.data') ?? [];
  const list = Array.isArray(pages) ? pages : [];
  return (list.find((p) => /bleeding|debts|316/i.test(p.name || '')) ?? list[0])?.id;
});

const isVideo = (item) => item.media?.type !== 'carousel' && (item.media?.type === 'video' || /\.(mp4|mov|webm)(\?|$)/i.test(item.media?.url || ''));
const textFor = (item, p) => String(item.captions?.[p] || item.text || '').trim();

// 🔁 The Courier's duplicate guard: the account's latest Instagram captions (whatever posted them: the hive, Metricool,
// the band by hand), cached 30 min in KV so one run costs at most one Composio call. Fails soft (empty list).
export const recentInstagram = async (env, fresh = false) => {
  const c = fresh ? null : await env.WALL?.get('ig-recent', 'json'); if (c) return c;
  const d = await run(env, 'INSTAGRAM_GET_IG_USER_MEDIA', { ig_user_id: 'me', limit: 30, fields: 'id,caption,permalink,timestamp,media_type,media_product_type' }, 'instagram');
  const rows = pick(d, 'data', 'data.data', 'response_data.data') ?? [];
  const list = (Array.isArray(rows) ? rows : []).map((m) => ({ id: String(m.id), caption: String(m.caption || ''), permalink: m.permalink || '', at: m.timestamp || '', type: m.media_type || '', product: m.media_product_type || '' }));
  await env.WALL?.put('ig-recent', JSON.stringify(list), { expirationTtl: 1800 });
  return list;
};

// Publish one Studio item to one platform through Composio. Returns { id } of the created post.
export const publishVia = async (env, platform, item, { meter: m, allow } = {}) => {
  const media = item.media?.url || '', video = isVideo(item), text = textFor(item, platform);
  if (platform === 'instagram') {
    if (!media) throw new Error('Instagram needs a photo or a video');
    if (item.ig?.trial) throw new Error('Trial reels only go through the direct Instagram route (here it would post as a normal reel)');
    const ig = await igUser(env);
    // Caption + media plus the features this tool takes (alt text, reel cover, collaborators, location; czIgArgs). Trial
    // reels and the first comment need the direct Graph route (worker/meta.js); the Courier names what this route drops
    // on the Studio item and never sends a trial reel here (it would go out as a normal reel).
    // Captions go as plain text (the request is JSON). Encoding # as %23 put a literal "%23" on Instagram (20 Nov 2026).
    const extra = czIgArgs(item);
    let creation = item.igContainer; // a retry publishes the same container instead of making a second post
    if (!creation && item.media?.type === 'carousel' && (item.media.urls ?? []).length >= 2) {
      const car = await run(env, 'INSTAGRAM_CREATE_CAROUSEL_CONTAINER', { ig_user_id: ig, caption: text, child_image_urls: item.media.urls.slice(0, 10), ...extra.carousel }, 'instagram');
      creation = pick(car, 'id', 'data.id', 'response_data.id');
      if (!creation) throw new Error('Instagram did not return a carousel container');
      item.igContainer = String(creation);
    }
    if (!creation) {
      const box = await run(env, 'INSTAGRAM_POST_IG_USER_MEDIA', { ig_user_id: ig, caption: text, ...(video ? { media_type: 'REELS', video_url: media } : { image_url: media }), ...extra.single }, 'instagram');
      creation = pick(box, 'id', 'data.id', 'response_data.id');
      if (!creation) throw new Error('Instagram did not return a media container');
      item.igContainer = String(creation);
    }
    const pub = await run(env, 'INSTAGRAM_POST_IG_USER_MEDIA_PUBLISH', { ig_user_id: ig, creation_id: String(creation), max_wait_seconds: video ? 180 : 30 }, 'instagram');
    const out = { id: pick(pub, 'id', 'data.id', 'response_data.id'), used: [...extra.used] };
    // 📲 a story with the same photo/video, only when the band ticked it and the 2 extra requests fit this run's meter.
    // Stories take no caption and no stickers. A failed story never fails the post itself.
    const storyUrl = item.media?.type === 'carousel' ? item.media.urls?.[0] : media;
    if (item.ig?.story && storyUrl && m && m.take(2)) {
      try {
        const sv = /\.(mp4|mov|webm)(\?|$)/i.test(storyUrl) || (video && storyUrl === media);
        const st = await run(env, 'INSTAGRAM_POST_IG_USER_MEDIA', { ig_user_id: ig, media_type: 'STORIES', ...(sv ? { video_url: storyUrl } : { image_url: storyUrl }) }, 'instagram');
        const sid = pick(st, 'id', 'data.id', 'response_data.id');
        if (!sid) throw new Error('Instagram did not return a story container');
        await run(env, 'INSTAGRAM_POST_IG_USER_MEDIA_PUBLISH', { ig_user_id: ig, creation_id: String(sid), max_wait_seconds: sv ? 180 : 30 }, 'instagram');
        out.story = { ok: true }; out.used.push('story');
      } catch (e) { out.story = { ok: false, error: String(e?.message || e).slice(0, 120) }; console.warn('Composio story failed:', out.story.error); }
    } else if (item.ig?.story) out.dropped = [!storyUrl ? 'story (no photo or video for the story)' : 'story (request budget of this wake-up used up)'];
    return out;
  }
  if (platform === 'facebook') {
    const page = await fbPage(env);
    const r = video ? await run(env, 'FACEBOOK_CREATE_VIDEO_POST', { page_id: page, file_url: media, description: text, published: true }, 'facebook')
      : media ? await run(env, 'FACEBOOK_CREATE_PHOTO_POST', { page_id: page, url: media, message: text, published: true }, 'facebook')
        : await run(env, 'FACEBOOK_CREATE_POST', { page_id: page, message: text }, 'facebook');
    return { id: pick(r, 'id', 'post_id', 'data.id', 'data.post_id') };
  }
  if (platform === 'threads' && (await accounts(env)).threads) {
    const enc = new TextEncoder(); let t = text; while (enc.encode(t).length > 500) t = t.slice(0, -2); // 500-byte limit
    const r = await run(env, 'THREADS_CREATE_POST', { user_id: 'me', text: t, media_type: video ? 'VIDEO' : media ? 'IMAGE' : 'TEXT', ...(video ? { video_url: media } : media ? { image_url: media } : {}) }, 'threads');
    return { id: pick(r, 'id', 'data.id') };
  }
  if (platform === 'x' && (await accounts(env)).twitter) {
    // X: text with the site link (media uploads need files in Composio's storage: not used here)
    const link = 'bleedingdebts316.com';
    let t = text.replace(/\n{2,}/g, '\n').replace(/link in bio/gi, link);
    if (!t.includes(link)) t = `${t}\n${link}`;
    if (t.length > 280) t = `${t.slice(0, 280 - link.length - 3).trim()}…\n${link}`;
    const r = await run(env, 'TWITTER_CREATION_OF_A_POST', { text: t }, 'twitter');
    return { id: pick(r, 'id', 'data.id') };
  }
  // everything else the band connected in Metricool (TikTok, YouTube, LinkedIn…; X and Threads when not connected directly)
  const viaMc = (await accounts(env)).metricool_mcp ? (await metricoolBrand(env).catch(() => null))?.networks ?? [] : [];
  if (viaMc.includes(platform)) {
    // a network with its own direct route here (Threads connected in Composio) never rides along: it would post twice
    const direct = (await accounts(env)).threads ? ['threads'] : [];
    return metricoolPost(env, platform, item, text, viaMc.filter((n) => !direct.includes(n) || n === platform), allow);
  }
  throw new Error(`${platform} is not posted through Composio`);
};

// Status for the admin page: key present, which platforms are connected, links to connect the rest
export const composioStatus = async (env) => {
  if (!composioOn(env)) return { key: false, platforms: Object.keys(COMPOSIO_PLATFORMS).map((p) => ({ platform: p, connected: false, connect: CONNECT_URL(COMPOSIO_PLATFORMS[p]) })) };
  let acc = {}, error = null;
  try { acc = await accounts(env, true); } catch (e) { error = String(e?.message || e).slice(0, 160); }
  let hub = null;
  if (acc.metricool_mcp) { try { const b = await metricoolBrand(env); hub = { networks: b.networks, connect: 'https://app.metricool.com/' }; } catch (e) { hub = { networks: [], error: String(e?.message || e).slice(0, 120), connect: 'https://app.metricool.com/' }; } }
  return { key: true, route: isConnectKey(env) ? 'Composio Connect (ck_ key)' : 'Composio project API (ak_ key)', error, hub, platforms: Object.entries(COMPOSIO_PLATFORMS).map(([p, tk]) => ({ platform: p, connected: !!acc[tk], connect: CONNECT_URL(tk) })), later: [{ platform: 'tiktok', note: 'TikTok only allows private posts from apps it has not audited, and needs files uploaded to Composio first' }, { platform: 'youtube', note: 'YouTube needs the video uploaded to Composio\'s storage first: next step' }] };
};
