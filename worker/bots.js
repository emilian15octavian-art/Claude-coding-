// The bot team 🐒: small helpers that share the ONE weekly Cloudflare slot (Mondays, see wrangler.jsonc)
// with the site check in health.js. Rules that keep the accounts safe: no new schedules, a handful of
// requests per run (well under the free plan's 50 per run), nothing on the code host, nothing posted anywhere
// automatically. Results are saved in KV ("bots") and shown on the admin page.
import { leaksIn } from './leaks.js';
import { wordFilter } from './wall.js';
import { playbook, hookRule, DEFAULT_HOOK_RULE } from './fans.js';

const NAME = 'Bleeding Debts 316';
const HANDLE = 'bleedingdebts316';
const UA = 'BleedingDebts316-site-bot/1.0 (+https://bleedingdebts316.com/)';
const norm = (s) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
const same = (s) => norm(s) === norm(NAME) || norm(s) === HANDLE;
const getJson = async (url) => {
  const r = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/json' }, signal: AbortSignal.timeout(12000) });
  return r.ok ? r.json() : null;
};

// 🔎 Scout (first Monday of the month): new profiles with the band's exact name, via official public search APIs.
// Never adds anything by itself: a fan or fake account must not be linked to the band.
const scout = async (health) => {
  const known = (health.profiles ?? []).concat(health.links ?? []).map((u) => u.toLowerCase().replace(/\/+$/, '').replace('://www.', '://'));
  const found = [];
  const add = (platform, url) => {
    const k = url.toLowerCase().replace(/\/+$/, '').replace('://www.', '://');
    if (!known.some((x) => k.startsWith(x) || x.startsWith(k))) found.push({ platform, url });
  };
  const notes = [];
  const jobs = {
    'Apple Music': async () => { for (const a of (await getJson(`https://itunes.apple.com/search?term=${encodeURIComponent(NAME)}&entity=musicArtist&limit=10`))?.results ?? []) if (same(a.artistName)) add('Apple Music', a.artistLinkUrl.split('?')[0]); },
    Deezer: async () => { for (const a of (await getJson(`https://api.deezer.com/search/artist?q=${encodeURIComponent(NAME)}`))?.data ?? []) if (same(a.name)) add('Deezer', a.link); },
    MusicBrainz: async () => { for (const a of (await getJson(`https://musicbrainz.org/ws/2/artist/?query=${encodeURIComponent(`artist:"${NAME}"`)}&fmt=json`))?.artists ?? []) if (same(a.name)) add('MusicBrainz', `https://musicbrainz.org/artist/${a.id}`); },
    Bluesky: async () => { const b = await getJson(`https://public.api.bsky.app/xrpc/app.bsky.actor.getProfile?actor=${HANDLE}.bsky.social`); if (b?.handle) add('Bluesky', `https://bsky.app/profile/${b.handle}`); },
  };
  for (const [p, fn] of Object.entries(jobs)) { try { await fn(); } catch { notes.push(`${p} did not answer`); } }
  return { ok: true, summary: found.length ? `${found.length} possible new profile(s): confirm they are yours, then ask Claude to add them` : 'No new profiles', found, notes };
};

// 📣 Herald: after each update, tells search engines (Bing, Yandex, Seznam, Naver… via IndexNow) which pages changed.
const herald = async (env, asset, health, origin) => {
  if (!health.indexNowKey) return { ok: true, summary: 'No IndexNow key: skipped' };
  let next;
  try { next = await (await asset('/page-hashes.json')).json(); } catch { return { ok: false, summary: 'page-hashes.json missing' }; }
  const prev = (await env.WALL.get('bots-page-hashes', 'json')) ?? {};
  const changed = Object.keys(next).filter((u) => prev[u] !== next[u]).map((u) => origin + u);
  if (!changed.length) return { ok: true, summary: 'No page changed since last time' };
  const body = { host: new URL(origin).host, key: health.indexNowKey, keyLocation: `${origin}/${health.indexNowKey}.txt`, urlList: changed.slice(0, 10000) };
  const r = await fetch('https://api.indexnow.org/indexnow', { method: 'POST', headers: { 'Content-Type': 'application/json; charset=utf-8', 'User-Agent': UA }, body: JSON.stringify(body), signal: AbortSignal.timeout(12000) });
  if (r.status < 400 || r.status === 429) await env.WALL.put('bots-page-hashes', JSON.stringify(next));
  return { ok: r.status < 400 || r.status === 429, summary: `Told search engines about ${changed.length} changed page(s) (answer ${r.status})` };
};

// 🛡️ Guard: re-checks every saved comment with the current word filter (fast, no AI), removes what fails.
const guard = async (env, ids) => {
  let removed = 0;
  for (const id of ids) {
    const post = await env.WALL.get(`post:${id}`, 'json');
    if (!post?.comments?.length) continue;
    const keep = post.comments.filter((c) => !wordFilter(`${c.name}: ${c.text}`));
    if (keep.length !== post.comments.length) { removed += post.comments.length - keep.length; post.comments = keep; await env.WALL.put(`post:${id}`, JSON.stringify(post)); }
  }
  return { ok: true, summary: removed ? `Removed ${removed} old comment(s) that break the rules` : 'All comments are clean' };
};

// 🧹 Janitor: deletes photos/videos whose post is gone and estimates the free storage used (KV: 1 GB free).
const janitor = async (env, ids) => {
  const live = new Set(ids);
  let deleted = 0, bytes = 0, cursor;
  do {
    const page = await env.WALL.list({ cursor, limit: 1000 });
    for (const k of page.keys) {
      const m = k.name.match(/^(img|vid):([a-z0-9]+)$/);
      if (!m) continue;
      if (!live.has(m[2])) { await env.WALL.delete(k.name); deleted++; continue; }
      bytes += Number(k.metadata?.size ?? (m[1] === 'img' ? 400000 : 8000000));
    }
    cursor = page.list_complete ? undefined : page.cursor;
  } while (cursor);
  const mb = Math.round(bytes / 1048576);
  const studio = (await env.WALL.get('studio', 'json')) ?? [];
  const usedMedia = new Set(studio.filter((x) => x.status !== 'published' || Date.now() - Date.parse(x.when) < 30 * 864e5).map((x) => (x.media?.url || '').split('/api/studio-media/')[1]).filter(Boolean));
  for (const k of (await env.WALL.list({ prefix: 'smedia:' })).keys) {
    const mid = k.name.slice(7);
    if (!usedMedia.has(mid) && Date.now() - parseInt(mid.slice(0, 8), 36) > 7 * 864e5) { await env.WALL.delete(k.name); deleted++; }
  }
  const unknown = (await env.WALL.get('dom-unknown', 'json')) ?? [];
  const fresh = unknown.filter((x) => Date.now() - Date.parse(x.date) < 60 * 864e5);
  if (fresh.length !== unknown.length) await env.WALL.put('dom-unknown', JSON.stringify(fresh));
  if (env.DB) { try { const t = Math.floor(Date.now() / 1000); await env.DB.prepare('DELETE FROM hits WHERE until < ?1').bind(t).run(); await env.DB.prepare('DELETE FROM fails WHERE until < ?1').bind(t).run(); } catch { /* next time */ } }
  return { ok: mb < 800, summary: `${deleted ? `Deleted ${deleted} leftover file(s). ` : ''}Storage used: about ${mb} MB of 1024 MB free${mb >= 800 ? ': delete some old video posts' : ''}` };
};

// 🎓 Examiner: three real-visitor questions to Mr. D.O.M. in three languages; checks he answers, stays short,
// gives no Spotify link and no markdown.
const QUESTIONS = [
  { lang: 'en', q: 'Where can I listen to your music?' }, { lang: 'ro', q: 'Când aveți următorul concert?' },
  { lang: 'fr', q: 'Comment réserver le groupe pour un festival ?' }, { lang: 'es', q: '¿Quiénes son los miembros?' },
  { lang: 'it', q: 'Avete del merch?' }, { lang: 'ru', q: 'Где посмотреть ваши клипы?' },
];
// 🧪 Dom Lab (daily): simulates Mr. D.O.M. against a battery of real visitor questions (mixing fixed ones with
// what fans actually asked), scores each answer on modern assistant standards, tracks the daily quality, and when
// something is weak it files a safe improvement job for the hive. Keeps Mr. D.O.M. sharp and up to date on autopilot.
const DOM_BATTERY = [
  { lang: 'en', q: 'Where can I listen to your music?', want: 'link' },
  { lang: 'en', q: 'How do I support the band?', want: 'founders' },
  { lang: 'ro', q: 'Când apare următorul videoclip?', want: 'link' },
  { lang: 'fr', q: 'Comment réserver le groupe pour un festival ?', want: 'link' },
  { lang: 'es', q: '¿Quiénes están en la banda?', want: 'members' },
  { lang: 'de', q: 'Wo kann ich euch hören?', want: 'link' },
  { lang: 'it', q: 'Siete su Spotify?', want: 'nospotify' },
  { lang: 'ru', q: 'Где посмотреть ваши клипы?', want: 'link' },
];
// Ask Mr. D.O.M. like a fan would. His spam guard allows one question per 3 s per visitor, and every test question
// comes from the same worker, so a 429 ("Easy, tiger") means "too fast", not a bad answer: wait and ask again.
export const askDom = async (domChat, origin, lang, q, wait = 3200) => {
  for (let i = 0; i < 3; i++) {
    const r = await domChat(new Request(`${origin}/api/dom`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ lang, messages: [{ role: 'user', content: q }] }) }));
    if (r.status !== 429) return r.json();
    await new Promise((ok) => setTimeout(ok, wait));
  }
  return { reply: '', limited: true };
};

const domLab = async (env, domChat, origin) => {
  if (!domChat) return { ok: true, summary: 'Skipped (no Mr. D.O.M.)' };
  const day = Math.floor(Date.now() / 864e5);
  // Mix fixed questions with up to 2 real ones fans recently asked, so testing follows real demand
  const asked = ((await env.WALL.get('dom-unknown', 'json')) ?? []).slice(0, 2).map((x) => ({ lang: x.lang || 'en', q: x.q, want: 'any' }));
  const picks = [0, 1, 2, 3].map((i) => DOM_BATTERY[(day * 4 + i) % DOM_BATTERY.length]).concat(asked);
  let good = 0, skipped = 0; const notes = [];
  for (const { lang, q, want } of picks) {
    try {
      const d = await askDom(domChat, origin, lang, q);
      if (d.limited) { skipped++; continue; }
      const reply = String(d.reply ?? '');
      const words = reply.split(/\s+/).filter(Boolean).length;
      const problems = [];
      if (!reply) problems.push('no answer');
      if (/open\.spotify\.com/i.test(reply)) problems.push('Spotify link');
      if (/\]\(|\*\*/.test(reply)) problems.push('markdown');
      if (words > 110) problems.push('too long');
      // Modern-assistant standard: an answer should guide somewhere (a path) unless it is a pure info question
      const hasPath = /\/[a-z]{2}\//.test(reply) || /ko-fi|soundcloud|youtube/i.test(reply);
      if (want === 'link' && !hasPath) problems.push('no guiding link');
      if (want === 'founders' && !/founder|ko-?fi/i.test(reply)) problems.push('missed founders/Ko-fi');
      if (want === 'nospotify' && !/soundcloud|youtube/i.test(reply)) problems.push('did not redirect from Spotify');
      if (!problems.length) good++; else notes.push(`${lang} "${q.slice(0, 30)}": ${problems.join(', ')}`);
    } catch { notes.push(`${lang}: error`); }
  }
  const scored = picks.length - skipped;
  if (!scored) return { ok: true, summary: 'Mr. D.O.M. test skipped: his spam guard stayed busy' };
  const score = Math.round((good / scored) * 100);
  // Keep a short rolling history of the daily score (trend on the admin page)
  const hist = ((await env.WALL.get('dom-quality', 'json')) ?? []);
  hist.unshift({ date: new Date().toISOString(), score, tested: scored });
  await env.WALL.put('dom-quality', JSON.stringify(hist.slice(0, 30)));
  // Self-improvement: if the score dips, file ONE safe hive job to sharpen a weak area (drafts only, band approves)
  if (score < 85 && notes.length) {
    const tasks = (await env.WALL.get('hive-tasks', 'json')) ?? [];
    const key = `domlab-${day}`;
    if (!tasks.some((t) => t.id === key)) {
      tasks.push({ id: key, prompt: `Mr. D.O.M. scored ${score}% in today's test. Weak points: ${notes.slice(0, 4).join(' | ')}. Suggest ONE concrete improvement to his Playbook or a better short canned answer for the weakest case, keeping his voice (funny monkey, warm, max 70 words, always guide to one page, never invent facts, never Spotify). Output the suggested wording only.`, lang: 'en', status: 'pending', date: new Date().toISOString(), by: 'domLab' });
      await env.WALL.put('hive-tasks', JSON.stringify(tasks.slice(-60)));
    }
  }
  const avg = hist.length ? Math.round(hist.reduce((a, b) => a + b.score, 0) / hist.length) : score;
  return { ok: score >= 85, summary: `Mr. D.O.M. quality ${score}% today (${good}/${scored} clean, ${avg}% avg)${notes.length ? ` · improving: ${notes[0]}` : ' · on standard'}` };
};

const examiner = async (domChat, origin) => {
  if (!domChat) return { ok: true, summary: 'Skipped' };
  const week = Math.floor(Date.now() / 6048e5);
  const picks = [0, 1, 2].map((i) => QUESTIONS[(week * 3 + i) % QUESTIONS.length]);
  const fails = [];
  for (const { lang, q } of picks) {
    try {
      const d = await askDom(domChat, origin, lang, q);
      if (d.limited) continue; // spam guard still busy: not a bad answer
      const reply = String(d.reply ?? '');
      if (!reply) fails.push(`${lang}: no answer`);
      else if (/open\.spotify\.com/i.test(reply)) fails.push(`${lang}: gave a Spotify link`);
      else if (/\]\(|\*\*/.test(reply)) fails.push(`${lang}: used markdown`);
      else if (reply.split(/\s+/).length > 120) fails.push(`${lang}: answer too long`);
    } catch { fails.push(`${lang}: error`); }
  }
  return { ok: !fails.length, summary: fails.length ? `Needs a lesson: ${fails.join('; ')}` : `Passed (${picks.map((p) => p.lang).join(', ')})` };
};

// Compatible genres whose fans may love the band's sound and message (the Planner rotates one per week).
export const GENRES = ['Christian rock and Christian metal', 'metalcore and post-hardcore', 'alternative metal and nu-metal', 'worship rock', 'gothic rock and darkwave', 'Romanian rock and metal', 'industrial and groove metal', 'emo and alternative rock'];

// Site features the Planner promotes, one per week in rotation. Add new features here when they ship.
export const FEATURES = [
  'Install the app (Install button in the footer; on iPhone: Share → Add to Home Screen)',
  'The blog: react and comment on band posts (Mr. D.O.M. keeps it kind)',
  'Play: three free mini-games with D.I.P., RUSH and Mr. D.O.M., 8-bit music, a weekly leaderboard and band wallpapers to win',
  'Today: a calm clock, weather and verse-of-the-day screen (long-press the app icon)',
  'The press kit: everything in one download, plus a made-up legend of the day',
  'The fan pass: badges, a fan level and a visit streak, plus a 1-minute survey that tells the band what you want next (and wins a bonus puzzle piece)',
  'Mr. D.O.M., the band\'s monkey assistant: ask him anything about the band, in 8 languages',
  'Mr. D.O.M.\'s doom forecast: your local weather with an end-of-the-world joke',
  'Faith & freedom: a daily Bible verse and a daily thought from great thinkers',
  'The News page: the real journey of two guys, with shareable posts',
  'The Debt Collectors community and its milestones: everyone collects a reward',
  'The Hall of Founders: support with €5 on Ko-fi, get a personal thank-you and your name on the wall',
  'The launch countdown with Add to calendar',
  'The Collaborate page: artists, partners and charities can write to the band',
  'The QR code on the Press page: share it, print it, it opens all the band\'s links',
  'The gallery: 51 photos in 4 sessions, swipe through them on the phone',
];

// 📈 Planner (weekly, 1 AI request): a 7-day social media and SEO plan built from the site's real content, using
// current organic-growth practice (short vertical video first, a hook in the first 2 seconds, consistent posting,
// 3-5 focused hashtags, cross-posting the same clip to Reels/TikTok/Shorts, replying to comments in the first hour).
// It only SUGGESTS: the band posts by hand (automatic posting breaks platform rules).
const planner = async (env, health, ids) => {
  if (!env.AI) return { ok: true, summary: 'No AI: skipped' };
  const recent = [];
  for (const id of ids.slice(0, 5)) { const p = await env.WALL.get(`post:${id}`, 'json'); if (p?.text) recent.push(p.text.slice(0, 120)); }
  const facts = [
    `Songs: ${(health.latest?.releases ?? []).join(', ') || 'unknown'}`,
    `Videos: ${(health.latest?.videos ?? []).join(', ') || 'unknown'}`,
    `Photos on the site: ${health.content?.photos ?? '?'}; upcoming shows: ${health.content?.upcomingShows ?? 0}`,
    `Recent fan wall posts: ${recent.join(' | ') || 'none'}`,
    `What fans engaged with: ${(await env.WALL.get('bots', 'json'))?.results?.analyst?.summary ?? 'no data yet'}`,
    `Next launch: ${await (async () => { const l = await env.WALL.get('launch', 'json'); if (!l) return 'none set'; const days = Math.ceil((Date.parse(l.date) - Date.now()) / 864e5); return days >= 0 ? `${l.title} in ${days} day(s) (${l.date.slice(0, 10)}): build the whole week toward it (teasers, behind the scenes, countdown, ask people to install the app / join the newsletter)` : `${l.title} is out: push it`; })()}`,
    `Founders so far: ${((await env.WALL.get('founders', 'json')) ?? []).length}`,
    `Direction from the band (follow it): ${(await env.WALL.get('council-note')) || 'none'}`,
    `GENRE BRIDGE (win fans of compatible genres honestly, with content, hashtags and collabs aimed at them; one genre per week): ${GENRES[Math.floor(Date.now() / 6048e5) % GENRES.length]}`,
    `FEATURE SPOTLIGHT this week (make one post and one newsletter line inviting fans to try it): ${FEATURES[Math.floor(Date.now() / 6048e5) % FEATURES.length]}`,
  ].join('\n');
  const out = await env.AI.run('@cf/meta/llama-3.1-8b-instruct-fast', {
    messages: [
      { role: 'system', content: `PLAYBOOK (always follow):\n${await playbook(env)}\n\n` + 'You are the growth strategist of Bleeding Debts 316: an independent Christian metal band from Romania run by just two guys (Rush The Flow: production; Mr. D.I.P.: vocals), no label, no budget, making music after their day jobs. Their songs are on all the stores through RouteNote (Apple Music, YouTube Music, Amazon Music, Deezer, Tidal and the rest) plus SoundCloud, Bandcamp and the website, but NOT on Spotify, on purpose: the band disagrees with how Spotify treats small independent artists with no label (say it as their honest opinion; never link to Spotify). Fans who support them on Ko-fi are called founders (Hall of Founders). Use the Hormozi playbook honestly: lead with a hook, tell the real struggle story, give value first (free music, behind the scenes), then one clear call to action; show real proof; never fake scarcity, numbers or urgency; never political. Write every caption like a real person talking, not a brand. Use only the FACTS; never invent shows, dates, prices or releases. Plain text, no markdown, format:\nMON..SUN: one line each = platform(s) + idea + the 2-second hook line. At least 3 days are short vertical videos cross-posted to Instagram Reels, TikTok and YouTube Shorts.\nCAPTION: one ready caption (English) for the strongest idea (hook, story, call to action).\nHASHTAGS: 5 focused hashtags.\nBEST TIMES: posting times for Romania (EET).\nSEO: one concrete action for the website or YouTube.\nENGAGE: one community action (reply, collab, duet, shout-out a founder).' },
      { role: 'user', content: `FACTS:\n${facts}` },
    ],
    max_tokens: 520, temperature: 0.7,
  });
  const plan = String(out?.response ?? '').trim();
  return { ok: !!plan, summary: plan ? 'New 7-day plan ready' : 'The AI gave no plan this week', plan };
};

// 🕵️ Sweeper: second opinion from the AI safety model on comments that arrived since its last run (max 5 per shift).
const sweeper = async (env, ids, since) => {
  if (!env.AI) return { ok: true, summary: 'No AI: skipped' };
  let checked = 0, removed = 0;
  for (const id of ids) {
    if (checked >= 5) break;
    const post = await env.WALL.get(`post:${id}`, 'json');
    const fresh = (post?.comments ?? []).filter((c) => c.date > since);
    if (!fresh.length) continue;
    const bad = new Set();
    for (const c of fresh) {
      if (checked >= 5) break;
      checked++;
      try {
        const g = await env.AI.run('@cf/meta/llama-guard-3-8b', { messages: [{ role: 'user', content: `${c.name}: ${c.text}` }] });
        if (String(g?.response ?? '').toLowerCase().includes('unsafe')) bad.add(c.id);
      } catch { /* model busy: next shift */ }
    }
    if (bad.size) { post.comments = post.comments.filter((c) => !bad.has(c.id)); removed += bad.size; await env.WALL.put(`post:${id}`, JSON.stringify(post)); }
  }
  return { ok: true, summary: checked ? `Re-checked ${checked} new comment(s)${removed ? `, removed ${removed}` : ', all fine'}` : 'No new comments' };
};

// 📊 Analyst: fan wall engagement (reactions, comments, best post) and the weekly comment counters.
const analyst = async (env, ids) => {
  let reactions = 0, comments = 0, best = null;
  const d1 = {};
  if (env.DB) { try { for (const row of (await env.DB.prepare('SELECT post, SUM(n) AS n FROM reactions GROUP BY post').all()).results ?? []) d1[row.post] = row.n; } catch { /* skip */ } }
  for (const id of ids) {
    const p = await env.WALL.get(`post:${id}`, 'json');
    if (!p) continue;
    const r = Object.values(p.reactions ?? {}).reduce((a, b) => a + b, 0) + (d1[id] ?? 0), c = (p.comments ?? []).length;
    reactions += r; comments += c;
    if (!best || r + c * 2 > best.score) best = { score: r + c * 2, text: (p.text || (p.video ? 'video' : p.embed ? `${p.embed.service} reel` : 'photo')).slice(0, 60) };
  }
  // Weekly counters: roll over every 7 days
  const stats = (await env.WALL.get('stats', 'json')) ?? { comments: 0, blocked: 0 };
  let last = (await env.WALL.get('stats-last-week', 'json')) ?? null;
  if (!stats.since) { stats.since = new Date().toISOString(); await env.WALL.put('stats', JSON.stringify(stats)); }
  else if (Date.now() - Date.parse(stats.since) > 7 * 864e5) {
    last = { comments: stats.comments, blocked: stats.blocked };
    await env.WALL.put('stats-last-week', JSON.stringify(last));
    await env.WALL.put('stats', JSON.stringify({ comments: 0, blocked: 0, since: new Date().toISOString() }));
  }
  await env.WALL.put('signals', JSON.stringify({ date: new Date().toISOString(), posts: ids.length, reactions, comments, best: best?.text || null }));
  return { ok: true, summary: `${ids.length} posts · ${reactions} reactions · ${comments} comments${best ? ` · best: “${best.text}”` : ''}${last ? ` · last week: ${last.comments} comments, ${last.blocked} blocked` : ''}` };
};

// 🎟️ Show watcher: reminds you to promote shows coming up in the next 14 days.
const showWatcher = async (health) => {
  const soon = (health.upcoming ?? []).filter((s) => s.status === 'scheduled' || s.status === 'soldout')
    .map((s) => ({ ...s, days: Math.ceil((Date.parse(s.start) - Date.now()) / 864e5) })).filter((s) => s.days >= 0 && s.days <= 14);
  return { ok: true, summary: soon.length ? soon.map((s) => `${s.name} (${s.city}) in ${s.days} day(s): post a reminder${s.days <= 2 ? ' + a story today' : ''}`).join(' · ') : 'No show in the next 14 days' };
};

// 🎂 Anniversary bot: release birthdays in the next 7 days are a free reason to post.
const anniversary = async (health) => {
  const now = new Date();
  const hits = [];
  for (const r of health.releaseDates ?? []) {
    const d = new Date(`${r.date}T00:00:00Z`);
    const years = now.getUTCFullYear() - d.getUTCFullYear();
    const next = new Date(Date.UTC(now.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
    const days = Math.round((next - Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())) / 864e5);
    const months = (now.getUTCFullYear() - d.getUTCFullYear()) * 12 + now.getUTCMonth() - d.getUTCMonth();
    if (years >= 1 && days >= 0 && days <= 7) hits.push(`${r.title}: ${years} year(s) in ${days} day(s)`);
    else if (years < 1 && [3, 6, 9].includes(months) && now.getUTCDate() === d.getUTCDate()) hits.push(`${r.title}: ${months} months today`);
  }
  return { ok: true, summary: hits.length ? `Post idea: ${hits.join(' · ')}` : 'No release anniversary this week' };
};

// 🧠 Trainer: questions Mr. D.O.M. could not answer (logged anonymously by logUnknown) → add them to the FAQ.
export const logUnknown = async (env, question, lang) => {
  if (!env.WALL) return;
  const clean = String(question).replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, '[email]').replace(/\+?\d[\d\s().-]{6,}\d/g, '[number]').slice(0, 140);
  const list = (await env.WALL.get('dom-unknown', 'json')) ?? [];
  list.unshift({ q: clean, lang, date: new Date().toISOString().slice(0, 10) });
  await env.WALL.put('dom-unknown', JSON.stringify(list.slice(0, 30)));
};
const trainer = async (env) => {
  const list = (await env.WALL.get('dom-unknown', 'json')) ?? [];
  // 24/7: don't just report unknown questions — queue each new one so the Worker bee drafts a safe FAQ answer.
  const tasks = (await env.WALL.get('hive-tasks', 'json')) ?? [];
  const already = new Set(tasks.filter((t) => t.faq).map((t) => t.faq));
  let queued = 0;
  for (const x of list.slice(0, 5)) {
    const q = String(x.q || '').trim();
    if (!q || already.has(q.toLowerCase())) continue;
    const prompt = 'A fan asked Mr. D.O.M.: "' + q + '". Draft a short, honest answer in his voice for the FAQ. Use ONLY facts from the Playbook and the website (music, links, the site that went live on 10 December, the band story, Ko-fi founders). If the real answer is not known, such as a concert date or a personal detail, write a warm reply that says we do not have that yet and points to the newsletter and community. Never invent a fact.';
    tasks.push({ id: Date.now().toString(36) + 't' + queued, prompt, lang: x.lang || 'en', status: 'pending', date: new Date().toISOString(), by: 'trainer', faq: q.toLowerCase() });
    already.add(q.toLowerCase());
    queued += 1;
  }
  if (queued) await env.WALL.put('hive-tasks', JSON.stringify(tasks.slice(-60)));
  const names = list.slice(0, 6).map((x) => '"' + x.q + '"').join(', ');
  return { ok: true, summary: list.length ? ('Fans asked ' + list.length + ' question(s) Mr. D.O.M. did not know - queued ' + queued + ' for the Worker bee to draft answers (see Hive jobs): ' + names) : 'Mr. D.O.M. knew every answer' };
};

// 🔐 Sentry: the live security headers are in place and the admin page stays out of search engines.
const sentry = async (asset) => {
  const fails = [];
  const home = await asset('/en/');
  for (const h of ['content-security-policy', 'strict-transport-security', 'x-content-type-options', 'referrer-policy']) if (!home.headers.get(h)) fails.push(`missing ${h}`);
  const admin = await (await asset('/admin/')).text();
  if (!/noindex/.test(admin)) fails.push('admin page is not noindex');
  return { ok: !fails.length, summary: fails.length ? `Security: ${fails.join(', ')}` : 'Security headers OK, admin hidden from search engines' };
};

// 🗺️ SEO auditor: sitemap, robots.txt and the home page's search/social tags.
const seoAuditor = async (asset, health) => {
  const fails = [];
  const sm = await (await asset('/sitemap.xml')).text();
  const urls = (sm.match(/<loc>/g) || []).length;
  if (urls < 50) fails.push(`sitemap has only ${urls} pages`);
  const robots = await (await asset('/robots.txt')).text();
  if (!/Sitemap:/i.test(robots)) fails.push('robots.txt has no Sitemap line');
  const home = await (await asset('/en/')).text();
  for (const [name, re] of [['title', /<title[^>]*>[^<]{10,70}<\/title>/], ['description', /name="description" content="[^"]{50,170}"/], ['og:image', /property="og:image"/], ['canonical', /rel="canonical"/], ['hreflang', /hreflang="x-default"/], ['JSON-LD', /application\/ld\+json/]]) if (!re.test(home)) fails.push(`home page ${name}`);
  return { ok: !fails.length, summary: fails.length ? `SEO: check ${fails.join(', ')}` : `SEO OK: ${urls} pages in the sitemap, titles, descriptions, social images, hreflang, structured data` };
};

// 💾 Backup keeper: weekly copy of the fan wall texts (not photos/videos) inside KV; the last 4 are kept.
const backup = async (env, ids) => {
  const posts = (await Promise.all(ids.map((i) => env.WALL.get(`post:${i}`, 'json')))).filter(Boolean);
  const key = `backup:${new Date().toISOString().slice(0, 10)}`;
  await env.WALL.put(key, JSON.stringify({ date: new Date().toISOString(), posts }));
  const all = (await env.WALL.list({ prefix: 'backup:' })).keys.map((k) => k.name).sort().reverse();
  for (const old of all.slice(4)) await env.WALL.delete(old);
  return { ok: true, summary: `Saved ${posts.length} post(s) (${Math.min(all.length, 4)} weekly copies kept). Download from the admin page.` };
};

// 🆙 Updater (weekly): newer versions of the site's main tools (npm) and known security holes in ANY dependency
// (OSV, Google's free open-source vulnerability database: one request for all of them). Code changes stay human:
// the report tells you (or Claude) what to update; nothing is changed automatically.
const updater = async (health) => {
  const deps = health.deps ?? {};
  const names = Object.keys(deps);
  if (!names.length) return { ok: true, summary: 'No dependency list: skipped' };
  const notes = [];
  let vulns = [];
  try {
    const r = await fetch('https://api.osv.dev/v1/querybatch', { method: 'POST', headers: { 'Content-Type': 'application/json', 'User-Agent': UA }, body: JSON.stringify({ queries: names.map((n) => ({ package: { name: n, ecosystem: 'npm' }, version: deps[n] })) }), signal: AbortSignal.timeout(15000) });
    const d = await r.json();
    vulns = (d.results ?? []).map((x, i) => (x.vulns?.length ? `${names[i]}@${deps[names[i]]} (${x.vulns.length})` : null)).filter(Boolean);
  } catch { notes.push('OSV did not answer'); }
  const outdated = [];
  for (const n of ['astro', 'wrangler', 'sharp'].filter((x) => deps[x])) {
    try {
      const latest = (await getJson(`https://registry.npmjs.org/${n}/latest`))?.version;
      const newer = (a, b) => { const x = a.split('.').map(Number), y = b.split('.').map(Number); for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); return false; };
      if (latest && /^\d+\.\d+\.\d+$/.test(latest) && newer(latest, deps[n])) outdated.push(`${n} ${deps[n]} → ${latest}`);
    } catch { notes.push(`${n}: npm did not answer`); }
  }
  return {
    ok: !vulns.length,
    summary: [vulns.length ? `Security advisories: ${vulns.join(', ')}` : 'No known vulnerabilities',
      outdated.length ? `Updates available: ${outdated.join(', ')} (ask Claude for the monthly update)` : 'Main tools up to date', ...notes].join(' · '),
  };
};

// 🧿 Sentinel (daily): scans key live pages for scripts, iframes or forms pointing anywhere not on the allowlist
// (a sign of injected or third-party code). Uses the site's own files only.
const ALLOWED = ['challenges.cloudflare.com', 'static.cloudflareinsights.com', 'www.youtube-nocookie.com', 'w.soundcloud.com', 'bandcamp.com', 'www.instagram.com', 'www.tiktok.com', 'www.facebook.com', 'api.web3forms.com', 'sibforms.com'];
const sentinel = async (asset) => {
  const pages = ['/en/', '/ro/', '/en/music/', '/en/videos/', '/en/contact/', '/en/newsletter/', '/en/press/', '/admin/'];
  const bad = new Set();
  for (const p of pages) {
    const html = await (await asset(p)).text();
    for (const m of html.matchAll(/<(script|iframe|form|embed|object)\b[^>]*?\s(?:src|action|data)="(https?:)?\/\/([^/"]+)/gi)) {
      const host = m[3].toLowerCase();
      if (!ALLOWED.some((a) => host === a || host.endsWith(`.${a}`))) bad.add(`${m[1]} → ${host} (${p})`);
    }
  }
  return { ok: !bad.size, summary: bad.size ? `Unexpected third-party code: ${[...bad].slice(0, 6).join(', ')}: tell Claude` : `Scanned ${pages.length} pages: no unknown third-party scripts, frames or forms` };
};

// 🏛️ The Council (weekly, 1 AI request): a board of five that reads every bot's report plus the band's own direction
// note (set on the admin page) and decides the top 3 moves for the week. The band has the final word.
export const COUNCIL = [
  ['📣 Marketer', 'organic growth: hooks, short vertical video, consistency, SEO, collaborations'],
  ['🤝 Closer', 'turning fans into founders with honest offers (Ko-fi €5 = personal thank-you + Hall of Founders), one clear call to action'],
  ['🎬 Showrunner', 'entertainment: story, characters (Mr. D.O.M.), series, behind the scenes, launch hype'],
  ['✝️ Shepherd', 'heart and faith: hope, grace, honesty, kindness to the community, never preachy, never political'],
  ['🛡️ Guardian', 'safety and rules: no fake urgency or numbers, platform rules, privacy, the band\'s wellbeing (two guys with day jobs)'],
];
const council = async (env, results) => {
  if (!env.AI) return { ok: true, summary: 'No AI: skipped' };
  const lines = Object.entries(results).filter(([k]) => k !== 'consul').map(([k, v]) => `${k}: ${v.ok ? 'ok' : 'ATTENTION'}: ${String(v.summary).slice(0, 200)}`).join('\n');
  const direction = (await env.WALL.get('council-note')) || 'none';
  const out = await env.AI.run('@cf/meta/llama-3.1-8b-instruct-fast', {
    messages: [
      { role: 'system', content: `PLAYBOOK (always follow):\n${await playbook(env)}\n\nYou chair the board of Bleeding Debts 316, an independent Christian metal band from Romania run by two guys with day jobs. Board members: ${COUNCIL.map(([n, r]) => `${n} (${r})`).join('; ')}. Today is ${new Date().toISOString().slice(0, 10)}; the site and app have been live since 10 December 2026 (never plan a launch countdown for it). Read the bot reports and the band's direction, then decide the 3 most valuable moves for this week (fix problems first, then growth). For each move write one line: the move, who on the board owns it, and why, in plain human words (max 30 words). Then one line "BOARD NOTE:" with a short encouraging word for the two guys. No markdown, no invented facts.` },
      { role: 'user', content: `DIRECTION FROM THE BAND: ${direction}\n\nBOT REPORTS:\n${lines}` },
    ],
    max_tokens: 280, temperature: 0.5,
  });
  const plan = String(out?.response ?? '').trim();
  return { ok: true, summary: plan ? 'The Council decided this week\'s 3 moves (tell Claude: "apply the bots\' suggestions")' : 'No decision this week', plan };
};

// 🤝 Allies scout (weekly, 2 requests): like-minded artists from MusicBrainz's public database (Christian metal and
// Romanian metal), a few new names each week, for collaborations and cross-promotion. You decide whom to contact.
const allies = async (env, health) => {
  const week = Math.floor(Date.now() / 6048e5);
  const queries = [`tag:"christian metal"`, `tag:metal AND country:RO`];
  const seen = new Set(((await env.WALL.get('allies-seen', 'json')) ?? []));
  const found = [];
  for (const q of queries) {
    try {
      const d = await getJson(`https://musicbrainz.org/ws/2/artist/?query=${encodeURIComponent(q)}&fmt=json&limit=25&offset=${(week * 5) % 100}`);
      for (const a of d?.artists ?? []) {
        if (same(a.name) || seen.has(a.id)) continue;
        seen.add(a.id);
        found.push({ platform: `${a.name}${a.country ? ` (${a.country})` : ''}`, url: `https://musicbrainz.org/artist/${a.id}` });
        if (found.length >= 8) break;
      }
    } catch { /* next week */ }
  }
  await env.WALL.put('allies-seen', JSON.stringify([...seen].slice(-1000)));
  return { ok: true, summary: found.length ? `${found.length} like-minded artist(s) to check out. Use ✍️ Outreach on the admin page to write to the ones you like.` : 'No new names this week', found };
};

// 🧪 Tester (daily): exercises the site's own live features end to end, without any outside request: the fan wall
// feeds, news, videos, launch, founders, milestones, share pages, the QR redirect and the admin lock. Anything that
// stops answering correctly shows up in the red banner on the admin page.
const tester = async (env, origin, deps) => {
  const { wall, fans, qrRedirect } = deps;
  if (!wall || !fans) return { ok: true, summary: 'Skipped' };
  const fails = [];
  const get = async (fn, path) => fn(new Request(`${origin}${path}`), env, path);
  const expect = async (name, fn, path, check) => {
    try {
      const r = await get(fn, path);
      const ok = await check(r);
      if (!ok) fails.push(`${name} (${r.status})`);
    } catch (e) { fails.push(`${name}: ${String(e?.message || e).slice(0, 60)}`); }
  };
  const isJson = (key) => async (r) => r.ok && key in (await r.clone().json());
  await expect('fan wall', wall, '/api/wall', isJson('posts'));
  await expect('news feed', wall, '/api/wall/news', isJson('posts'));
  await expect('videos feed', wall, '/api/wall/videos', isJson('posts'));
  await expect('launch', fans, '/api/launch', isJson('launch'));
  await expect('founders', fans, '/api/founders', isJson('founders'));
  await expect('milestones', fans, '/api/milestones', isJson('milestones'));
  await expect('admin lock', wall, '/api/wall/admin/check', async (r) => r.status === 401 || r.status === 405 || r.status === 503);
  const ids = (await env.WALL.get('index', 'json')) ?? [];
  if (ids[0]) await expect('news share page', fans, `/n/${ids[0]}`, async (r) => r.ok && (await r.clone().text()).includes('og:title'));
  if (qrRedirect) { const r = qrRedirect(new Request(`${origin}/qr`, { headers: { 'Accept-Language': 'ro' } })); if (!(r.status === 302 && r.headers.get('Location')?.includes('/ro/'))) fails.push('QR redirect'); }
  // The tools and the admin page: every file they need is really in the deployed site
  const asset = async (name, path, check = async (r) => r.ok) => { try { const r = await env.ASSETS.fetch(new Request(`${origin}${path}`)); if (!(await check(r))) fails.push(`${name} (${r.status})`); } catch (e) { fails.push(`${name}: ${String(e?.message || e).slice(0, 60)}`); } };
  if (env.ASSETS) {
    await asset('version stamp', '/version.json', async (r) => r.ok && !!(await r.clone().json()).built);
    await asset('admin page', '/admin/', async (r) => r.ok && (await r.clone().text()).includes('cd-list'));
    await asset('Clipper page', '/tools/clipper/', async (r) => r.ok && (await r.clone().text()).includes('clipper.js'));
    await asset('Clipper video engine', '/tools/clipper/vendor/ffmpeg-core.wasm.gz');
  }
  // The AI switchboard and the Claude desk answer with sane data
  try { const { makeRouter } = await import('./airouter.js'); const st = await (env.AI?.status ? env.AI : makeRouter(env)).status(); if (!st.providers?.length || st.providers.some((p) => !(p.percent >= 0 && p.percent <= 100))) fails.push('AI switchboard status'); if (!st.active) fails.push('AI switchboard: no provider available right now'); } catch (e) { fails.push(`AI switchboard: ${String(e?.message || e).slice(0, 60)}`); }
  try { const { deskList, deskAdd } = await import('./desk.js'); if (!Array.isArray(await deskList(env))) fails.push('Claude desk'); else if (fails.length) await deskAdd(env, `The hive's Tester found live features not working: ${fails.join(', ')}. Reproduce, fix and ship.`, 'tester', `tester-${new Date().toISOString().slice(0, 10)}`); } catch (e) { fails.push(`Claude desk: ${String(e?.message || e).slice(0, 60)}`); }
  return { ok: !fails.length, summary: fails.length ? `Not working: ${fails.join(', ')}. Filed on the 🤖 Claude desk.` : 'All live features answered correctly (fan wall, news, videos, launch, founders, milestones, share pages, QR, admin lock, admin page, Clipper files, AI switchboard, Claude desk, version stamp)' };
};

// 🔭 Merge watcher (every shift): notices when a new version goes live (version.json changes) and checks that
// release right away: every page answers, every script, style and image it links to is really deployed, the game
// scoreboards answer, and the pages pass quick comfort and accessibility rules taken from open-source checkers
// (axe-core and html-validate: images need alt text, buttons need a name, pages need a language, title and viewport,
// no oversized pages). Problems go to the 🤖 Claude desk; the hive's open AI model adds up to 3 quality-of-life ideas.
export const MERGE_PAGES = ['/', '/en/', '/ro/', '/en/music/', '/en/news/', '/en/press/', '/en/gallery/', '/play/', '/today/', '/tools/clipper/', '/admin/'];
export const qolRules = (html, page) => {
  const out = [];
  const tags = (re) => html.match(re) ?? [];
  if (!/<html[^>]*\slang="[a-z]/i.test(html)) out.push(`${page}: no page language (lang)`);
  if (!/<title[^>]*>[^<]{3,}<\/title>/i.test(html)) out.push(`${page}: no title`);
  if (!/name="viewport"/i.test(html)) out.push(`${page}: no phone viewport`);
  const noAlt = tags(/<img\b[^>]*>/gi).filter((t) => !/\salt(=|[\s/>])/i.test(t)).length; // a bare alt means decorative: fine
  if (noAlt) out.push(`${page}: ${noAlt} image(s) without alt text`);
  const noName = tags(/<button\b[^>]*>\s*<\/button>/gi).filter((t) => !/aria-label(ledby)?=|\sdata-[a-z-]+/i.test(t)).length; // data-* buttons get their text from the page script
  if (noName) out.push(`${page}: ${noName} empty button(s) without a name`);
  const kb = Math.round(html.length / 1024);
  if (kb > 400) out.push(`${page}: page HTML is heavy (${kb} KB)`);
  const ids = tags(/\sid="([^"]+)"/g).map((t) => t.slice(5, -1)); const dup = ids.filter((x, i) => ids.indexOf(x) !== i);
  if (dup.length) out.push(`${page}: duplicate id(s) ${[...new Set(dup)].slice(0, 3).join(', ')}`);
  return out;
};
export const mergeWatch = async (env, origin, { force = false, lite = false } = {}) => {
  if (!env.ASSETS) return { ok: true, summary: 'Skipped' };
  const asset = (p) => env.ASSETS.fetch(new Request(new URL(p, origin)));
  const ver = await asset('/version.json').then((r) => (r.ok ? r.json() : null)).catch(() => null);
  if (!ver?.commit) return { ok: false, summary: 'version.json is missing from the deployed site' };
  const seen = (await env.WALL.get('mergewatch', 'json')) ?? {};
  if (seen.commit === ver.commit && !force) return { ok: seen.ok !== false, summary: `No new release since ${ver.short}${seen.summary ? ` · ${seen.summary}` : ''}`, ideas: seen.ideas };
  // Cloudflare's free plan allows 50 internal fetches per run: 1 version + the pages + FILE_BUDGET files. Build-hashed
  // /_astro/ files are guaranteed by the build, so only hand-made files are checked, a different slice each run.
  const FILE_BUDGET = lite ? 4 : 30, PAGES = lite ? ['/', '/en/', '/play/'] : MERGE_PAGES, refsAll = new Map();
  const problems = [], comfort = [], checked = new Set();
  for (const page of PAGES) {
    let html = '';
    try { const r = await asset(page); if (!r.ok) { r.body?.cancel?.(); problems.push(`${page} answers ${r.status}`); continue; } html = await r.text(); } catch (e) { problems.push(`${page}: ${String(e?.message || e).slice(0, 60)}`); continue; }
    comfort.push(...qolRules(html, page));
    // every same-site file the page links to is deployed
    const base = new URL(page, origin);
    const refs = [...html.matchAll(/\s(?:src|href)="([^"#]+)"/g)].map((m) => m[1]).filter((u) => !/^(https?:|mailto:|tel:|data:|\/\/|javascript:)/i.test(u) && /\.(m?js|css|svg|png|jpe?g|webp|avif|woff2|json|webmanifest|zip|gz|wasm)(\?|$)/i.test(u));
    for (const ref of refs) { const u = new URL(ref, base); if (!u.pathname.startsWith('/_astro/') && !refsAll.has(u.pathname)) refsAll.set(u.pathname, page); }
  }
  const all = [...refsAll.keys()].sort(), start = all.length ? (seen.offset ?? 0) % all.length : 0;
  const slice = all.length <= FILE_BUDGET ? all : [...all, ...all].slice(start, start + FILE_BUDGET);
  for (const file of slice) {
    checked.add(file);
    try { const r = await env.ASSETS.fetch(new Request(new URL(file, origin), { method: 'HEAD' })); r.body?.cancel?.(); if (!r.ok) problems.push(`${refsAll.get(file)} links to a missing file ${file} (${r.status})`); }
    catch (e) { if (/subrequests/i.test(String(e?.message))) break; problems.push(`${refsAll.get(file)}: could not load ${file}`); }
  }
  const nextOffset = all.length ? (start + slice.length) % all.length : 0;
  try {
    const { games, GAMES } = await import('./games.js');
    for (const g of Object.keys(GAMES)) { const r = await games(new Request(`${origin}/api/games?game=${g}`), env); if (!r.ok) problems.push(`scoreboard for ${g} answers ${r.status}`); } // runs in this worker: no fetch
  } catch (e) { problems.push(`scoreboards: ${String(e?.message || e).slice(0, 60)}`); }
  // quality-of-life ideas from the hive's open model (Workers AI), based on what changed and what the rules found
  let ideas = [];
  try {
    const ask = async (ai) => ai.run('@cf/meta/llama-3.1-8b-instruct-fast', { messages: [
      { role: 'system', content: 'You review a small band website after each release. Give at most 3 short, concrete quality-of-life improvements for fans (speed, clarity, phone comfort, accessibility), one per line, starting with "- ". No praise, no generic advice, never suggest tracking, fake engagement or paid tools.' },
      { role: 'user', content: `Release: ${ver.subject || ver.short}. Comfort findings: ${comfort.slice(0, 12).join('; ') || 'none'}. Problems: ${problems.slice(0, 8).join('; ') || 'none'}.` },
    ], max_tokens: 180, temperature: 0.4 });
    const out = env.AI ? await ask(env.AI) : null; // env.AI is already the hive's switchboard here
    ideas = String(out?.response ?? '').split('\n').map((l) => l.replace(/^[-*•\d.\s]+/, '').trim()).filter((l) => l.length > 8).slice(0, 3);
  } catch { ideas = []; }
  const ok = !problems.length;
  const summary = ok ? `Release ${ver.short} checked: ${PAGES.length} pages and ${checked.size} of ${refsAll.size} files OK${comfort.length ? `, ${comfort.length} comfort note(s)` : ''}` : `Release ${ver.short}: ${problems.length} problem(s), filed on the Claude desk`;
  if (!ok || comfort.length) {
    try {
      const { deskAdd } = await import('./desk.js');
      await deskAdd(env, `🔭 Merge watcher, release ${ver.short}${ver.subject ? ` ("${ver.subject.slice(0, 90)}")` : ''}.${problems.length ? ` Problems: ${problems.slice(0, 10).join('; ')}.` : ''}${comfort.length ? ` Comfort/accessibility: ${comfort.slice(0, 10).join('; ')}.` : ''}${ideas.length ? ` Ideas: ${ideas.join(' | ')}` : ''} Reproduce, fix and ship.`, 'merge watcher', `merge-${ver.short}`);
    } catch { /* desk unavailable: the summary still shows on the admin page */ }
  }
  await env.WALL.put('mergewatch', JSON.stringify({ commit: ver.commit, offset: nextOffset, ok, summary, ideas, problems, comfort, date: new Date().toISOString() }));
  return { ok, summary, problems, comfort, ideas };
};

// 💡 Improver (daily): goes through every feature of the site in turn, one a day, and looks for the next thing that
// would make it better for fans. It reads the page as the visitor sees it, applies the same comfort rules as the Merge
// watcher, and asks the hive's open AI model for ONE concrete improvement. It files that on the 🤖 Claude desk, where
// Claude builds it, runs every check and ships it. The hive proposes; nothing changes on the site without the checks.
export const IMPROVE = [
  ['Home page', '/en/'], ['Music and songs', '/en/music/'], ['Videos', '/en/videos/'], ['Gallery', '/en/gallery/'], ['Blog and fan wall', '/en/news/'],
  ['Games (D.O.M.\'s Climb, Riff Runner, Debt Blocks, library)', '/play/'], ['Today widget page', '/today/'], ['Press kit and legend of the day', '/en/press/'],
  ['Shows', '/en/shows/'], ['Shop', '/en/shop/'], ['About the band', '/en/about/'], ['Newsletter', '/en/newsletter/'], ['Collaborate', '/en/collaborate/'],
  ['Contact', '/en/contact/'], ['Links page', '/en/links/'], ['Clipper Studio tool', '/tools/clipper/'], ['Romanian home page', '/ro/'], ['Arabic home page (right-to-left)', '/ar/'],
];
const improver = async (env, origin) => {
  if (!env.ASSETS) return { ok: true, summary: 'Skipped' };
  const st = (await env.WALL.get('improver', 'json')) ?? { i: 0, log: [] };
  const [name, page] = IMPROVE[st.i % IMPROVE.length];
  let html = '';
  try { const r = await env.ASSETS.fetch(new Request(new URL(page, origin))); if (!r.ok) { r.body?.cancel?.(); throw new Error(`answers ${r.status}`); } html = await r.text(); } catch (e) { return { ok: false, summary: `${name}: ${String(e?.message || e).slice(0, 80)}` }; }
  const notes = qolRules(html, page);
  const text = html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&[a-z#0-9]+;/gi, ' ').replace(/\s+/g, ' ').trim().slice(0, 1400);
  const stats = `${Math.round(html.length / 1024)} KB HTML, ${(html.match(/<img\b/gi) ?? []).length} images, ${(html.match(/<button\b/gi) ?? []).length} buttons, ${(html.match(/<a\b/gi) ?? []).length} links`;
  let idea = '';
  if (env.AI) {
    try {
      const out = await env.AI.run('@cf/meta/llama-3.1-8b-instruct-fast', { messages: [
        { role: 'system', content: 'You improve one feature of a small independent Christian metal band website (Bleeding Debts 316, Romania, free site, phones first). Reply with ONE concrete improvement a developer can build in a day that makes this feature nicer for fans: clearer, faster, more fun, easier on a phone, or more accessible. One or two sentences, no praise, no generic advice. Never suggest tracking, ads, paid tools, fake engagement, automatic messages, or Spotify links.' },
        { role: 'user', content: `Feature: ${name} (${page}). Page stats: ${stats}. Comfort findings: ${notes.join('; ') || 'none'}. What a visitor sees: ${text}` },
      ], max_tokens: 140, temperature: 0.5 });
      idea = String(out?.response ?? '').replace(/\s+/g, ' ').trim().slice(0, 400);
    } catch { idea = ''; }
  }
  const job = [notes.length ? `Comfort: ${notes.join('; ')}.` : '', idea ? `Idea: ${idea}` : ''].filter(Boolean).join(' ');
  if (job) {
    try { const { deskAdd } = await import('./desk.js'); await deskAdd(env, `💡 Improver, ${name} (${page}): ${job} Check it fits the band and the rules, build it, run the checks, ship.`, 'improver', `improve-${st.i % IMPROVE.length}-${new Date().toISOString().slice(0, 7)}`); } catch { /* desk unavailable */ }
  }
  st.i = (st.i + 1) % IMPROVE.length; st.log = [...(st.log ?? []), { date: new Date().toISOString(), name, idea: idea.slice(0, 200), notes: notes.length }].slice(-30);
  await env.WALL.put('improver', JSON.stringify(st));
  return { ok: true, summary: job ? `${name}: idea filed on the Claude desk${idea ? ` (“${idea.slice(0, 90)}”)` : ''}` : `${name}: nothing to improve today`, next: IMPROVE[st.i][0] };
};

// 🎧 Listener (weekly): reads the new fan-survey answers, counts the votes (favourite song, what fans want more of,
// where they found the band) and asks the hive's open AI to group the fans' free-text ideas into a few clear wishes.
// The report shows on the admin page; when fans asked for something new it goes on the 🤖 Claude desk as well.
const listener = async (env) => {
  const { surveyRows, tally } = await import('./survey.js');
  const last = (await env.WALL.get('survey-report', 'json')) ?? { since: 0 };
  const rows = await surveyRows(env, last.since ?? 0);
  if (!rows.length) return { ok: true, summary: `No new survey answers${last.total ? ` (${last.total} so far)` : ''}` };
  const all = tally(await surveyRows(env)), fresh = tally(rows);
  const top = (o) => Object.entries(o).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k, v]) => `${k} (${v})`).join(', ') || 'none';
  const ideas = rows.map((r) => r.idea).filter(Boolean).slice(0, 40);
  let wishes = '';
  if (ideas.length && env.AI) {
    try {
      const out = await env.AI.run('@cf/meta/llama-3.1-8b-instruct-fast', { messages: [
        { role: 'system', content: 'You read anonymous ideas fans of a small Christian metal band left in a survey. Group them into at most 4 short, concrete wishes, one per line starting with "- ", most requested first. Ignore anything rude, off-topic or asking for personal data. Do not invent wishes that are not there.' },
        { role: 'user', content: ideas.map((x) => `* ${x}`).join('\n') },
      ], max_tokens: 200, temperature: 0.3 });
      wishes = String(out?.response ?? '').trim().slice(0, 800);
    } catch { wishes = ''; }
  }
  const report = { since: Math.max(...rows.map((r) => r.created)), date: new Date().toISOString(), total: all.total, newAnswers: rows.length, topSongs: top(all.song), wantMore: top(all.more), foundVia: top(all.found), wishes, newIdeas: ideas.length };
  await env.WALL.put('survey-report', JSON.stringify(report));
  if (ideas.length >= 3 || wishes) {
    try { const { deskAdd } = await import('./desk.js'); await deskAdd(env, `🎧 Listener: ${rows.length} new survey answers. Fans want more: ${top(fresh.more)}. Favourite songs: ${top(fresh.song)}.${wishes ? ` Their ideas, grouped: ${wishes.replace(/\n/g, ' ')}` : ''} Pick what fits the band and build it.`, 'listener', `listener-${report.date.slice(0, 10)}`); } catch { /* desk unavailable */ }
  }
  return { ok: true, summary: `${rows.length} new answers (${all.total} total). Fans want more: ${top(all.more)}. Top songs: ${top(all.song)}.` };
};

// ⚡ Optimiser (daily, part of the 🛡️ Guard squad): keeps the site fast on phones. Each run it weighs two pages in turn
// (the HTML, and the scripts, styles and images they load) against simple budgets and files anything too heavy on the
// 🤖 Claude desk. Budgets: page HTML 120 KB, one script 150 KB, one stylesheet 80 KB, one image 350 KB.
export const OPT_PAGES = ['/en/', '/play/', '/fan/', '/en/music/', '/en/gallery/', '/en/news/', '/today/', '/ro/'];
const BUDGETS = { html: 120, js: 150, css: 80, img: 350 };
const optimiser = async (env, origin) => {
  if (!env.ASSETS) return { ok: true, summary: 'Skipped' };
  const st = (await env.WALL.get('optimiser', 'json')) ?? { i: 0 };
  const pages = [OPT_PAGES[st.i % OPT_PAGES.length], OPT_PAGES[(st.i + 1) % OPT_PAGES.length]];
  const heavy = [], seen = new Set(); let weighed = 0;
  for (const page of pages) {
    let html = '';
    try { const r = await env.ASSETS.fetch(new Request(new URL(page, origin))); if (!r.ok) { r.body?.cancel?.(); continue; } html = await r.text(); } catch { continue; }
    const kb = Math.round(html.length / 1024); if (kb > BUDGETS.html) heavy.push(`${page} HTML ${kb} KB (budget ${BUDGETS.html})`);
    const base = new URL(page, origin);
    const refs = [...html.matchAll(/\s(?:src|href)="([^"#]+\.(m?js|css|jpe?g|png|webp|avif|gif))(?:\?[^"]*)?"/gi)].map((m) => [new URL(m[1], base).pathname, m[2].toLowerCase()]).filter(([u]) => u.startsWith('/'));
    for (const [u, ext] of refs) {
      if (seen.has(u) || weighed >= 4) continue; seen.add(u); weighed++;
      try {
        const r = await env.ASSETS.fetch(new Request(new URL(u, origin), { method: 'HEAD' })); r.body?.cancel?.();
        const size = Math.round(Number(r.headers.get('content-length') || 0) / 1024); if (!size) continue;
        const kind = /js$/.test(ext) ? 'js' : ext === 'css' ? 'css' : 'img';
        if (size > BUDGETS[kind]) heavy.push(`${u} ${size} KB (budget ${BUDGETS[kind]})`);
      } catch { /* next */ }
    }
  }
  st.i = (st.i + 2) % OPT_PAGES.length; st.last = { date: new Date().toISOString(), pages, heavy };
  await env.WALL.put('optimiser', JSON.stringify(st));
  if (heavy.length) { try { const { deskAdd } = await import('./desk.js'); await deskAdd(env, `⚡ Optimiser: too heavy for phones: ${heavy.join('; ')}. Make it lighter (compress, split, lazy-load), run the checks, ship.`, 'optimiser', `optimise-${pages.join('-')}-${new Date().toISOString().slice(0, 7)}`); } catch { /* */ } }
  return { ok: !heavy.length, summary: heavy.length ? `Too heavy: ${heavy.slice(0, 3).join('; ')}. Filed on the Claude desk.` : `${pages.join(' and ')} are within budget (${weighed} files weighed)` };
};

// 🩹 Medic (every shift, part of the 🛡️ Guard squad): reads what visitors' pages reported through the self-healing
// safeguard (public/heal.js → /api/heal): script errors, data it repaired, offline copies it refreshed, game controls
// the stabiliser had to free. Repairs that already happened on the phone are counted; anything that keeps coming back
// goes on the 🤖 Claude desk with the exact message and page, so it gets fixed at the source. Old reports are purged.
const medic = async (env) => {
  const { healRows, healPurge } = await import('./heal.js');
  const st = (await env.WALL.get('medic', 'json')) ?? { since: 0 };
  const rows = await healRows(env, st.since);
  await healPurge(env, Date.now() - 14 * 864e5);
  st.since = Date.now(); await env.WALL.put('medic', JSON.stringify(st));
  if (!rows.length) return { ok: true, summary: 'No problems reported by visitors since the last shift' };
  const repaired = rows.filter((r) => r.kind.startsWith('repair')).reduce((a, r) => a + r.n, 0);
  const stuck = rows.filter((r) => r.kind === 'input-stuck').reduce((a, r) => a + r.n, 0);
  const errors = rows.filter((r) => r.kind === 'error' || r.kind === 'rejection');
  const serious = errors.filter((r) => r.n >= 3);
  const lines = [];
  if (serious.length) lines.push(`Script errors on visitors' phones: ${serious.slice(0, 6).map((r) => `"${r.msg}" on ${r.page} (×${r.n})`).join('; ')}.`);
  if (stuck >= 5) lines.push(`The game controls stabiliser freed ${stuck} stuck controls: check the pads and joystick on ${[...new Set(rows.filter((r) => r.kind === 'input-stuck').map((r) => r.page))].join(', ')}.`);
  if (lines.length) { try { const { deskAdd } = await import('./desk.js'); await deskAdd(env, `🩹 Medic: ${lines.join(' ')} Reproduce, fix at the source, add a check, ship.`, 'medic', `medic-${new Date().toISOString().slice(0, 10)}`); } catch { /* desk unavailable */ } }
  return { ok: !serious.length, summary: `${errors.length} error type(s) (${serious.length} repeating), ${repaired} automatic repair(s) on visitors' phones, ${stuck} stuck control(s) freed${lines.length ? '; filed on the Claude desk' : ''}` };
};

// 📅 Promoter (daily): writes TOMORROW's 5 promotion posts and queues them for the Courier, one per peak slot:
// UTC 08:30, 11:30 (single posts) and 16:30, 18:30, 20:30 (carousels, evening/night) = Romania 10:30, 13:30, 18:30,
// 20:30, 22:30 in winter (band rule: nothing before 10:00 Romania time; summer time is one hour later). The cron in wrangler.jsonc wakes the hive 7 minutes later to publish.
// Format rules (band brief, Nov 2026): raw old-school/underground metal voice, not polished "AI" marketing; THREE
// STACKED HOOKS in the first three lines; at least one of the 3 E's (entertain, e.g. a meme format; educate, one
// true fact; emotion, honest struggle/faith); the last line loops back to the first. Themes rotate, and the 🧠
// Learner's scores (real Instagram results) swap the weakest theme for the strongest and feed the best hooks back in.
// Every caption passes postGuard (band rules) or is replaced by a plain true template.
// 📖 Friday evening (first carousel slot): the weekly comic sneak peek, cover + 2 panels + "read the full episode"; the episode
// number advances one per week. The full episode lives on the site (/comic/ep-N/).
export const COMIC_EPOCH = Date.UTC(2026, 10, 20); // Friday 20 Nov 2026 = episode 1
export const pickComic = (comics, day, i, kind) => (kind === 'carousel' && i === 2 && day.getUTCDay() === 5 && comics?.length ? comics[Math.max(0, Math.floor((day.getTime() - COMIC_EPOCH) / 6048e5)) % comics.length] : null);
// 🎬📝 Formats beyond photo + carousel (both free, open source, made at build time / in a Claude session):
// - a REEL (9:16 video made by scripts/tools/make-reels.mjs with ffmpeg from the designed slides and comic peeks) on
//   Tuesday and Thursday in the 22:30 Romania slot (clear of Metricool's 10/13/16 reels), rotating week by week;
// - a TEXT POST (typographic card, src/lib/posts.ts) every day in the 13:30 single slot instead of a plain photo.
// `used` = reel/card ids the Promoter posted in the last 30 days: the same video or card is not reposted within a month
// (a reel with nothing fresh left falls back to the normal carousel; cards fall back to the least-recent theme card).
export const pickFormat = (health, day, i, kind, theme, used = new Set()) => {
  const n = Math.floor(day.getTime() / 864e5);
  const fresh = (xs) => xs.filter((x) => !used.has(x.id));
  const reels = health?.reels ?? [], cards = health?.textPosts ?? [];
  // reels every evening (25 Nov 2026: video got 5-10x the views of photos, text cards and carousels on the band's account)
  if ((kind === 'reel' || (i === 4 && kind === 'carousel')) && reels.length) {
    // one scripted reel each evening (22:30, the slot people watch longest): good ones are few, so they are not burned two a
    // day; the midday slot uses the older slide reels
    const scripted = fresh(reels.filter((r) => r.caption)), older = fresh(reels.filter((r) => !r.caption));
    if (scripted.length && i === 4) return { format: 'reel', item: scripted[n % scripted.length] };
    const own = older.filter((r) => r.theme === theme), any = older;
    const pool = own.length ? own : any;
    return pool.length ? { format: 'reel', item: pool[n % pool.length] } : null;
  }
  if ((i === 1 && kind === 'single' || i === 5 && kind === 'text') && cards.length) {
    const own = cards.filter((c) => c.theme === theme);
    const pool = fresh(own).length ? fresh(own) : fresh(cards).length ? fresh(cards) : own.length ? own : cards;
    return { format: 'text', item: pool[n % pool.length] };
  }
  return null;
};
// 📚 THE WHYS (education series): Monday and Wednesday, first carousel slot (18:30 Romania); one "why" a day in order,
// two a week (designed in src/lib/slides.ts, themes starting with "why").
export const pickWhy = (carousels, day, i, kind) => {
  const dow = day.getUTCDay();
  if (kind !== 'carousel' || i !== 2 || (dow !== 1 && dow !== 3)) return null;
  const whys = (carousels ?? []).filter((c) => /^why/.test(c.theme));
  if (!whys.length) return null;
  const week = Math.max(0, Math.floor((day.getTime() - COMIC_EPOCH) / 6048e5));
  return whys[(week * 2 + (dow === 3 ? 1 : 0)) % whys.length];
};
export const PROMO_SLOTS = [8, 11, 16, 18, 20];
// 📈 Three posts a day, reach first (DIP, 23 Dec 2026, from 85 real posts: median reach reel 60-110, photo 20, carousel 15).
// Until then the plan followed likes ÷ reach, so carousels seen by 15 friends beat reels seen by 110 strangers and the
// hive cut its best format. Now: two posts of the leading format (reel) and one other post, never within 3 hours of a
// post someone else queued, never more than 3 a day in total. The data can still change the leader: another format
// leads once it beats reels by 15 % on the reach-first score, with at least 5 posts each.
export const DAY_CAP = 3;
export const weekVolume = (learn) => {
  if (learn?.scoreV !== SCORE_V) return { posts: DAY_CAP, lead: 'reel', flex: null, weak: null }; // averages of the old likes-per-reach score say nothing here
  const k = Object.entries(learn?.kinds ?? {}).filter(([, v]) => v.n >= 5).sort((a, b) => b[1].avg - a[1].avg);
  const reel = learn?.kinds?.reel;
  const lead = k.length && k[0][0] === 'carousel' && reel?.n >= 5 && k[0][1].avg >= reel.avg * 1.15 ? 'carousel' : 'reel';
  return { posts: DAY_CAP, lead, flex: null, weak: null };
};
// The slots tomorrow uses: [{ i, hour, kind }]. 13:30 and 22:30 Romania lead with the best format; 18:30 is the other
// post (THE WHYS on Monday and Wednesday, the comic on Friday, else a carousel).
export const daySlots = (vol = {}) => [1, 2, 4].map((i) => ({ i, hour: PROMO_SLOTS[i], kind: i === 2 ? 'carousel' : vol.lead ?? 'reel', flex: false }));
// Slots left once the posts of other sessions and people are counted (same day, 3 hours apart, DAY_CAP in total)
export const freeSlots = (slots, others) => {
  const at = others.map((x) => new Date(x.when)).map((d) => d.getUTCHours() + d.getUTCMinutes() / 60);
  const free = slots.filter((s) => !at.some((h) => Math.abs(h - (s.hour + 0.5)) < 3));
  return free.sort((a, b) => (a.kind === 'reel' ? 0 : 1) - (b.kind === 'reel' ? 0 : 1)).slice(0, Math.max(0, DAY_CAP - at.length)).sort((a, b) => a.hour - b.hour);
};
// all carousels or reels (25 Nov 2026): single photos and text cards cannot pass the viral exam (no motion, no sound)
export const PROMO_KINDS = ['carousel', 'carousel', 'carousel', 'carousel', 'carousel'];
export const PROMO_THEMES = ['faith', 'song', 'feature', 'band', 'community'];
// 🧪 Content methods under test (research/presold): the "Pre Sold" book's ideas in HONEST versions, next to the viral baseline.
// Every post carries one method; the 🧠 Learner scores methods on real Instagram results, so the data decides what stays.
// 🧪 Retention techniques (the band's list, 20 Nov 2026): one is under test per post, scored by the 🧠 Learner from real
// Instagram results, so the strongest win over time. Honest versions only: no invented facts, numbers, fans or quotes.
export const PROMO_METHODS = {
  interrupt: 'Pattern interruption: line 1 breaks the scroll with something unexpected from a metal band (a soft confession, an odd detail, a calm line before the heavy part). True to the facts.',
  curiosity: 'Curiosity loop: open a question or an unfinished thought in line 1 and close it only in the last line, so people read to the end.',
  hookstack: 'Hook stacking: lines 1, 2 and 3 are each a hook that builds on the one before (a detail, then a twist, then the stakes).',
  leading: 'Leading line: short lines, each one ending so the next one is needed (a cliff at the end of every line).',
  deadspace: 'Dead space: almost no caption. One strong line, an empty line, then the call to action. Let the picture or the music breathe.',
  authority: 'Authority positioning: speak from real experience only (two guys who write, record and mix every song themselves after work, faith in the lyrics). No fake credentials, no numbers that are not in the facts.',
  proof: 'Social proof, honest only: point to real, checkable proof from the facts (songs out, the free site and games, the fan pass, founders on the Ko-fi wall). Never invent numbers, fans, comments or quotes.',
  trojan: 'Trojan horse: lead with something useful for the viewer (a real lesson about making music with a day job, a tip, a relatable truth); the band and the song ride inside it, mentioned once.',
  usvsthem: 'Us vs them: us = indie bands, people with day jobs, honest faith in heavy music; them = the algorithm, labels, gatekeepers, the idea that music must be perfect. Never people, other bands, churches or other faiths.',
};
// 🩸 Brand bible: who the band is on every post (the Promoter and the Season Planner follow it). True facts only.
export const BRAND = `BRAND BIBLE. Archetype: the underdog: two working-class guys from Romania (Mr. D.I.P. vocals, RUSH production), no label, music made after the day jobs, faith and doubt side by side. Personality: blunt, self-aware humour, honest, never preachy, never polished. Gimmick (true): the band whose website is a free metal arcade with 8 games and a mascot, Mr. D.O.M.; "316" is John 3:16. Relatable: day jobs, bills (it is in the name: Bleeding Debts), being tired, doubting, still showing up. Vulnerability sells hardest, but ONLY from the band's real story in the Playbook or Knowledge: never invent a failure, an illness, a number or an event.
GROWTH PRINCIPLES (public frameworks, e.g. Alex Hormozi's, applied to music): give the best stuff away free (music, games, the app); volume and consistency beat perfection; one clear call to action per post; document the real process instead of creating fake moments; make the offer so good saying no feels silly (free songs, free arcade, €5 founders wall with your name on it); reward attention with value; play long-term games with long-term people (the newsletter and founders are the inner circle).`;
export const postGuard = (text) => {
  let t = String(text || '').replace(/\*\*|__|^["“]|["”]$/g, '').replace(/\r/g, '').trim();
  const bad = [/open\.spotify\.com|spotify\.link|spoti\.fi|pre-?save|(listen|stream|find|follow|add) (us |it |this )?on spotify/i, /https?:\/\/(?!claude-coding\.bleedingdebts316\.workers\.dev)\S+/i, /\b\d[\d.,]*\s?(k|m|thousand|million)?\s+(fans|followers|streams|listeners|views|plays)\b|\b(thousands|millions|hundreds) of (fans|followers|listeners|streams|views)\b/i,
    /follow\s*(for|4)\s*follow|f4f|giveaway|win an?\b|free (iphone|money|gift)|dm (me|us) to win|link in (my|our) dms/i, /\b(guaranteed|#1 (band|in the world)|number one band)\b/i,
    /\b(excited to (announce|share)|thrilled|game[- ]changer|elevate your|unlock the|delve|embark on|journey of a lifetime)\b/i]; // the polished "AI marketing" voice the band does not want
  if (!t || t.length < 30 || t.length > 2000 || bad.some((rx) => rx.test(t)) || leaksIn(t).length) return null; // leaksIn: notes about a post ([blanks], "Hook 1:", "Blank line") never become the post
  if ((t.match(/\p{Extended_Pictographic}/gu) ?? []).length > 3) return null; // emoji spam reads as a bot
  if (!/#bleedingdebts316/i.test(t) && (t.match(/#[\p{L}\p{N}_]+/gu) ?? []).length >= 5) t = t.replace(/#[\p{L}\p{N}_]+(?![\s\S]*#[\p{L}\p{N}_])/u, '#bleedingdebts316'); // Instagram allows 5
  if (!/#bleedingdebts316/i.test(t)) t += `${/\n#\w/.test(t) ? ' ' : '\n\n'}#bleedingdebts316`;
  return t;
};
// Safe templates: same structure (3 stacked hooks, one E, loop back), raw voice, only true facts
// 📤 The share ask: Instagram now ranks by sends/shares; the band's posts had none. One honest "send this to…" line,
// rotating, placed before the hashtags unless the caption already asks to send/share/tag.
export const SHARE_ASKS = [
  'Send this to the friend who still believes in real, heavy music.',
  'Send this to someone who needs to hear it today.',
  'Share this with the one friend who gets it.',
  'Send this to the person who keeps you going.',
  'Tag the friend you would take to our first show.',
];
export const withShareAsk = (text, k = 0) => {
  const t = String(text || '');
  if (/\b(send|share|tag)\b/i.test(t)) return t;
  const ask = SHARE_ASKS[((k % SHARE_ASKS.length) + SHARE_ASKS.length) % SHARE_ASKS.length];
  const lines = t.split('\n'); const h = lines.findIndex((l) => /^\s*#/.test(l));
  if (h < 0) return `${t.trim()}\n${ask}`;
  lines.splice(h, 0, ask, ...(lines[h - 1]?.trim() ? [] : [])); return lines.join('\n');
};
// One ask per caption (23 Dec 2026): the same five "send this to…" lines under every post read like a robot and brought
// 6 shares in 28 days. A caption that already asks something keeps its own ask.
export const oneAsk = (text, k = 0) => (/\?\s*$/m.test(String(text || '').split('\n').filter((l) => !/^\s*#/.test(l)).join('\n')) ? String(text) : withShareAsk(text, k));
// Safe-template captions. Each must clear the viral exam AND the score bar as a carousel (hook word in line 1, a searchable word
// in the body, a send ask, a question, 3-8 lines): worker.mjs checks every theme x carousel/single x image/video, so a template can never be the reason a slot stays empty.
// the song's own genre from the release data (health.json: the release's own `genre` field), never hard-coded
export const genreOf = (song) => String(song?.genre || '').split(/,| and /).map((x) => x.trim()).filter(Boolean).slice(0, 2).join(' and ') || 'heavy music';
export const promoTemplate = (theme, f, kind) => {
  const swipe = kind === 'carousel' ? '\nswipe →' : '';
  const send = (who) => `send this to ${who}.`;
  return ({
    faith: `nobody tells you faith and metal can share a stage.\ntwo guys in romania, christian metal, hope over heavy riffs.${swipe}\n\n${f.verse}\n\nwhat song got you through your worst year?\n${send('the friend who needs it today')}\nlink in bio\n\n#bleedingdebts316 #christianmetal #oldschoolmetal #undergroundmetal #romania`,
    song: `why we still make metal after the day job.\n"${f.song}" is ${f.genre} made after the shift. turn it up.${swipe}\n\nPOV: the breakdown hits and the work week disappears.\n\nwhich part hits harder for you: the riff or the vocals?\n${send('the friend who lives for breakdowns')}\nlink in bio\n\n#bleedingdebts316 #metal #heavymusic #undergroundmetal #newmusic`,
    feature: `nobody expects a metal band to build an arcade.\n8 free games on our site, made by a heavy metal band.${swipe}\n\n${f.feature}\n\nwhat game should we build next?\n${send('the friend who still plays arcade games')}\nlink in bio\n\n#bleedingdebts316 #metal #indieband #retrogaming #romania`,
    band: `unpopular opinion: underground metal needs no label.\nmr. d.i.p. on vocals, rush on production. two guys, one christian metal band.${swipe}\n\nnobody: / us: making metal after the day job\n\nwhat was the first metal band you ever heard?\n${send('the friend who showed you yours')}\nlink in bio\n\n#bleedingdebts316 #metalband #diy #oldschoolmetal #christianmetal`,
    comic: `new comic episode: the cliffhanger nobody saw coming.\n${f.comic}${swipe}\n\ntwo guys, a mysterious producer and a chatbot mascot vs. making metal.\n\nwho do you think wins?\n${send('a friend who reads comics')}\n\n#bleedingdebts316 #metalcomic #webcomic #bandlife #undergroundmetal`,
    community: `why the next song hits our newsletter first.\nnew metal lands in your inbox before any app.${swipe}\n\nfounders get their name on the wall for €5 on Ko-fi.\n\nwould you rather get songs early or behind-the-scenes first?\n${send('the friend who loves early drops')}\nlink in bio\n\n#bleedingdebts316 #supportindiemusic #undergroundmetal #metal #romania`,
  })[theme] ?? (/^why/.test(theme) ? `${f.why}${swipe}\n\nthe whys: honest answers from two guys making metal after the day job.\n\nwhat would you add? tell us below.\n${send('the friend who gets it')}\n\n#bleedingdebts316 #indiemusician #daywork #bandlife #christianmetal` : null);
};
const promoter = async (env, health, origin) => {
  const cfg = (await env.WALL.get('promo', 'json')) ?? {};
  if (cfg.on === false) return { ok: true, summary: 'Autopilot posting is switched off on the admin page' };
  const { connectedPlatforms } = await import('./composio.js');
  const viaComposio = await connectedPlatforms(env);
  const legacy = [...(env.BSKY_HANDLE && env.BSKY_APP_PASSWORD ? ['bluesky'] : []), ...(env.X_API_KEY && env.X_API_SECRET && env.X_ACCESS_TOKEN && env.X_ACCESS_SECRET ? ['x'] : [])]; // the band chose: Instagram, Facebook, Threads, X (+ TikTok/YouTube later) and Bluesky; never the fan Telegram/Discord channels
  const platforms = [...new Set([...viaComposio, ...legacy])];
  if (!platforms.length) return { ok: true, summary: 'No account connected yet: add the Composio key and connect the platforms once' };
  // 🌊 CF-3: with waves switched on (promo.waves, admin), the day is the 6 Bucharest waves with the 5.5/day pace guard per account
  if (cfg.waves === true) { const r = await (await import('./waves.js')).fillWaves(env, health, origin, { platforms }); return { ok: r.ok, summary: r.summary }; }
  const day = new Date(); day.setUTCDate(day.getUTCDate() + 1); const date = day.toISOString().slice(0, 10);
  const list = (await env.WALL.get('studio', 'json')) ?? [];
  if (list.some((x) => x.by === 'promoter' && x.when.slice(0, 10) === date)) return { ok: true, summary: `Tomorrow's posts are already queued` };
  const photos = health.studioPhotos ?? [], songs = health.songs ?? [];
  const n = Math.floor(day.getTime() / 864e5);
  const verses = ['"For God so loved the world…" (John 3:16)', '"The light shines in the darkness, and the darkness has not overcome it." (John 1:5)', '"Come to me, all you who are weary and burdened, and I will give you rest." (Matthew 11:28, NIV)', '"He heals the brokenhearted and binds up their wounds." (Psalm 147:3)', '"Be strong and courageous. Do not be afraid." (Joshua 1:9)'];
  // 🧠 what the Learner found: the weakest theme (after 3+ scored posts each) is replaced by the strongest today
  const learn = (await env.WALL.get('promo-learn', 'json')) ?? {};
  const themes = PROMO_THEMES.map((_, i) => PROMO_THEMES[(i + n) % PROMO_THEMES.length]);
  const ranked = Object.entries(learn.themes ?? {}).filter(([, v]) => v.n >= 3).sort((a, b) => b[1].avg - a[1].avg);
  // every other day only, so the weak theme keeps being re-tested
  if (n % 2 === 0 && ranked.length >= 2 && ranked[0][1].avg > ranked.at(-1)[1].avg * 1.2) { const k = themes.indexOf(ranked.at(-1)[0]); if (k >= 0) themes[k] = ranked[0][0]; }
  const provenHooks = (learn.bestHooks ?? []).slice(0, 3);
  // 📆 the Season Planner's week (the Monday on or before tomorrow)
  const plan = (await env.WALL.get('season-plan', 'json'))?.weeks ?? [];
  const wk = plan.filter((x) => Date.parse(x.week) <= day.getTime()).at(-1) ?? null;
  if (wk?.lean && !themes.includes(wk.lean)) themes[0] = wk.lean;
  const trending = ((await env.WALL.get('trend-notes', 'json')) ?? []).slice(0, 3).map((t) => t.p);
  let made = 0, fallbacks = 0, repeats = 0; const examSkips = [], assetSkips = [];
  let aiCalls = 0; const aiCap = TEAM.find(([k]) => k === 'promoter')?.[2] ?? 6; // regenerations only use what the first drafts left of this budget
  const monthAgo = Date.now() - 30 * 864e5;
  const recent = list.filter((x) => Date.parse(x.when) > monthAgo && x.status !== 'skipped');
  // also reels someone queued by hand (known by their file), so the same reel never goes out twice in a month
  const used = new Set(recent.flatMap((x) => [x.card, x.reel, /\/reels\/([\w-]+)\.mp4/.exec(x.media?.url || '')?.[1]]).filter(Boolean));
  const { samePost } = await import('./meta.js');
  const repeatsHistory = (t) => recent.some((x) => samePost(t, x.text));
  const opening = (t) => String(t || '').split('\n').find((l) => l.trim())?.toLowerCase().replace(/[^a-z0-9ăâîșțşţ ]+/g, '').replace(/\s+/g, ' ').trim() ?? '';
  const openings = new Set(recent.map((x) => opening(x.text)).filter((o) => o.length > 8));
  const repeatsOpening = (t) => openings.has(opening(t));
  const vol = weekVolume(learn); // today's results (the 6-month plan shows the same rule week by week)
  const othersThatDay = list.filter((x) => x.by !== 'promoter' && !['skipped', 'proposed', 'held', 'waiting'].includes(x.status) /* those may never go out */ && String(x.when).slice(0, 10) === date);
  const slots = freeSlots(daySlots(vol), othersThatDay);
  if (!slots.length) return { ok: true, summary: `${date} already has ${othersThatDay.length} post(s) queued by others: nothing added (max ${DAY_CAP} a day, 3 hours apart)` };
  // 📸 Instagram features per post (map: worker/igfeatures.js): alt text always, a first comment with the call to action,
  // collaborators only when the band set them, and at most ONE trial reel a day (a reel with a fresh hook), only while the
  // band leaves trial reels on, the direct Instagram route exists and Instagram has not refused trials recently.
  const { planIg } = await import('./igfeatures.js');
  const { pickAssets, checkDraft, resolveAssets } = await import('./assetbrain.js');
  const { coach, gradeContent, gradeCard, auditPrompt, GRADE_BAR } = await import('./grader.js');
  const waits = [];
  // the optional AI audit: one call per weak draft at most, and only while this run's AI calls stay inside the TEAM cost
  const audit = async (t, g) => {
    if (cfg.aiCaptions !== true || !env.AI || aiCalls >= aiCap) return null; // the audit rewrites with the same AI: same rule
    aiCalls++;
    try { return postGuard(String((await env.AI.run('@cf/meta/llama-3.1-8b-instruct-fast', { messages: [{ role: 'system', content: BRAND }, { role: 'user', content: auditPrompt(t, g) }], max_tokens: 240, temperature: 0.4 }))?.response ?? '')); }
    catch { return null; }
  };
  const trialBlock = await env.WALL.get('ig-trial-block', 'json');
  const trialBlocked = !!trialBlock && Date.parse(trialBlock.until) > Date.now();
  let trialUsed = list.some((x) => x.ig?.trial && String(x.when).slice(0, 10) === date);
  let trials = 0;
  let storyUsed = list.some((x) => x.ig?.story && String(x.when).slice(0, 10) === date);
  const canComment = (await env.WALL.get('connections', 'json'))?.report?.facebook?.canComment === true; // instagram_manage_comments on the key
  for (const { i, hour, kind: slotKind } of slots) {
    const PROMO_KINDS_I = slotKind === 'text' ? 'single' : 'carousel'; // a reel slot with no fresh reel left becomes a carousel
    const comic = pickComic(health.comics, day, i, PROMO_KINDS_I); const why = comic ? null : pickWhy(health.carousels, day, i, PROMO_KINDS_I); const theme = comic ? 'comic' : why ? why.theme : themes[i];
    const fmt = comic || why ? null : pickFormat(health, day, i, slotKind, theme, used); const reel = fmt?.format === 'reel' ? fmt.item : null, card = fmt?.format === 'text' ? fmt.item : null;
    const kind = reel ? 'reel' : PROMO_KINDS_I;
    const formula = wk?.formulas?.[i % 2] ?? HOOK_FORMULAS[(n + i) % HOOK_FORMULAS.length];
    const methodKeys = Object.keys(PROMO_METHODS); const method = methodKeys[(n * 5 + i) % methodKeys.length];
    const song = songs.length ? songs[(n + i) % songs.length] : null;
    const facts = { why: why ? `the whys: ${why.says.split(' / ')[0].toLowerCase()}` : '', comic: comic ? `Episode ${comic.n}: "${comic.title}". ${comic.logline} The full episode is free on our site (link in bio).` : '', verse: verses[(n + i) % verses.length], song: song?.title || (health.latest?.releases ?? [])[0] || 'our new single', feature: FEATURES[(n * 5 + i) % FEATURES.length], genre: genreOf(song) };
    const pick = (k) => photos[(n * 7 + i * 4 + k) % Math.max(1, photos.length)];
    const first = card ? { url: card.url, alt: `Text post: ${card.says}` } : reel ? { url: reel.from[0], alt: `Reel cover: ${reel.theme}` } : theme === 'song' && song?.cover ? { url: song.cover, alt: `Cover art of ${song.title}` } : pick(0);
    if (!first) continue;
    // carousels: 4 slides (the song cover or a photo first, then different band photos), all 4:5 JPEGs from the site
    const designed = comic ? { says: `comic episode ${comic.n}, "${comic.title}": ${comic.logline}`, variants: [comic.peek] } : kind === 'carousel' ? (health.carousels ?? []).find((c) => c.theme === theme) : null;
    const slides = designed ? designed.variants[(n + i) % designed.variants.length].map((url, k) => ({ url, alt: `${theme} slide ${k + 1}: ${designed.says.split(' / ')[k] ?? ''}` }))
      : kind === 'carousel' ? [first, ...[1, 2, 3].map(pick)].filter((p, j, a) => p && a.findIndex((q) => q.url === p.url) === j).slice(0, 4) : [first];
    const isCarousel = kind === 'carousel' && slides.length >= 2;
    // 🧠 CF-1: every draft carries ≥ 1 real asset from the soundbank (a reel, a lyric line from the band's sheets, the track);
    // a text-only blurb never gets queued (the slot stays empty with the reason)
    const assets = pickAssets({ theme, song, format: reel ? 'reel' : kind, k: n + i, reel: reel?.id }).map((a) => a.id);
    const assetCheck = checkDraft({ assets });
    if (!assetCheck.ok) { assetSkips.push(`slot ${i} (${theme}): ${assetCheck.why}`); continue; }
    let text = null;
    const aiDraft = async (fix = '') => {
      // 🧾 Off (24 Dec 2026): told "never invent facts", the free AI still wrote of a verse "on our living room wall" and of a
      // released song "we're working on". Captions come from the scripted reels and the checked templates. Only the band can
      // switch it on again (promo.aiCaptions).
      if (cfg.aiCaptions !== true) return null;
      if (!env.AI || aiCalls >= aiCap) return null; // total AI calls of this run never exceed the Promoter's declared TEAM cost
      aiCalls++;
      try {
        const out = await env.AI.run('@cf/meta/llama-3.1-8b-instruct-fast', { messages: [
          { role: 'system', content: `PLAYBOOK (always follow):\n${await playbook(env)}\n\n${BRAND}\n\nNEVER invent facts about the band: no jobs, places, history, churches, tours, labels, numbers or quotes that are not given below; the band speaks as "we"; quote Bible verses exactly as given. Write ONE ${isCarousel ? 'carousel (swipe) post' : 'post'} caption for Bleeding Debts 316 (independent Christian metal from Romania: Mr. D.I.P. on vocals, RUSH on production; two guys, no label, DIY). VOICE: raw, gritty, underground old-school metal fanzine; short blunt lines; lowercase is fine; NO polished marketing words (never "excited", "thrilled", "journey", "elevate", "unlock"); max 1 emoji. STRUCTURE: lines 1-3 are THREE STACKED HOOKS (1: an EDUCATIONAL or TRIGGERING truth built only from the facts, for example "[something] didn't happen for us. the real reason: [honest cause]", "nobody tells you [hard truth about indie music, faith or day jobs]", "unpopular opinion: [honest stance]" or "what people think an indie band looks like vs what it really is"; 2: the tension or stake, 3: what they get if they keep reading${isCarousel ? ' and "swipe →"' : ''}). Then a blank line and 1-2 lines that ENTERTAIN (a meme format such as "POV:" or "nobody: / us:"), EDUCATE (one true fact from the facts) or hit EMOTION (honest struggle, doubt, faith: vulnerable and relatable, only from the band's real story). Then a line that echoes line 1 so the post loops. Then ONE honest question fans would genuinely want to answer in the comments (their taste, their story, the song: never "comment X to win", never bait). Then ONE line asking people to send or share it with a specific kind of friend ("send this to the friend who…"). Then "link in bio". Then a blank line and 4-5 hashtags including #bleedingdebts316. Max 75 words before the hashtags. Theme: ${theme}. English. Use ONLY the facts given; never invent numbers, dates, shows, awards or quotes. Never link to Spotify or tell people to listen there (saying the band skips Spotify on purpose is fine), no links, no markdown.` },
          { role: 'user', content: `${reel ? `THIS IS A REEL (a ${reel.seconds}-second video: ${reel.says ?? `the ${reel.theme} slides; ${(health.carousels ?? []).find((c) => c.theme === reel.theme)?.says ?? ''}`}). Hook in the first line, short. ` : ''}${card ? `THE IMAGE IS A TEXT CARD that says: ${card.says}. Do not repeat it word for word; add the story behind it and one question. ` : ''}${why ? `THIS IS AN EDUCATION CAROUSEL from the series "THE WHYS" (honest answers about being an indie band with day jobs; the slides say: ${why.says}). Open with the question, answer it in our own voice, relatable and a little self-deprecating, no statistics, end with a question to the reader. ` : ''}${comic ? `THIS IS A COMIC SNEAK PEEK (cover + first two panels). ${facts.comic} Tease the cliffhanger, end with "read the full episode: link in bio". ` : ''}Facts: song "${facts.song}"${song?.url ? ' (free on the site)' : ''}; verse ${facts.verse}; site feature: ${facts.feature}; ${isCarousel ? `the slides say: ${designed ? designed.says : slides.map((s) => s.alt).join(' / ')}` : `photo: ${first.alt}`}. METHOD UNDER TEST (follow it): ${PROMO_METHODS[method]} Whatever the method, line 1 must interrupt the scroll. ${wk ? `THIS WEEK'S PLAN (follow it): ${wk.focus} ` : ''}HOOK FORMULA for line 1 (fill the blanks with the facts, keep the voice raw): ${formula.name}: ${formula.formula}. Other hook ideas: ${[0, 1].map((k) => HOOK_LIBRARY[(n * 5 + i * 2 + k) % HOOK_LIBRARY.length]).join(' | ')}.${provenHooks.length ? ` Hooks that worked best on our account (reuse the pattern, not the words): ${provenHooks.join(' | ')}.` : ''}${trending.length ? ` Hook patterns trending this week in metal Shorts (adapt one, never copy): ${trending.join(' | ')}.` : ''}${fix}` },
        ], max_tokens: 240, temperature: 0.85 });
        return postGuard(String(out?.response ?? ''));
      } catch { return null; }
    };
    text = reel?.caption ? postGuard(reel.caption) : await aiDraft(); // a scripted reel brings its own caption
    if (text && repeatsHistory(text)) text = null; // the AI echoed an earlier post: use the template instead
    if (text && repeatsOpening(text)) text = null; // same first line as a post this month (e.g. 5 posts opened identically)
    const fromAi = !!text; // the draft under exam is the AI's own (its issues feed the regeneration)
    if (!text) { text = postGuard(promoTemplate(theme, facts, isCarousel ? 'carousel' : 'single')); fallbacks++; }
    if (!text) continue;
    if (repeatsHistory(text) || repeatsOpening(text)) { repeats++; continue; } // never queue a caption (or opening line) that already went out this month
    text = oneAsk(text, n + i); // one ask per post: a send ask, or the caption's own question (never both bolted on)
    const when = new Date(Date.UTC(day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate(), hour, 30)).toISOString();
    const abs = (u) => new URL(u, origin).toString();
    const media = reel ? { url: abs(reel.url), type: 'video' } : isCarousel ? { url: abs(slides[0].url), type: 'carousel', urls: slides.map((s) => abs(s.url)) } : { url: abs(first.url), type: 'image' };
    // only Instagram shows the carousel; Facebook, Threads, X and Bluesky post the first slide, so no "swipe" there
    const capsOf = (t) => { const f = t.split('\n').filter((l) => !/\bswipe\b/i.test(l)).join('\n').replace(/\n{3,}/g, '\n\n'); return isCarousel ? Object.fromEntries(['facebook', 'threads', 'x', 'bluesky'].map((p) => [p, f])) : {}; };
    // 🎓 the viral exam + score bar (video 85, other 80) runs BEFORE queuing (2 Dec 2026: 7 posts were queued, then held by the Courier's own exam):
    // fails -> regenerate once with the exam's issues as instructions -> safe template -> otherwise the slot stays empty, with the reason.
    const { examAndFix } = await import('./viral.js');
    const tryExam = (t) => { const c = { text: t, captions: capsOf(t), media, ...(reel?.caption && t === reel.caption ? { scripted: true } : {}) }; const r = examAndFix(c, n + i); return { r, c }; };
    let cand = tryExam(text);
    if (!cand.r.passed && fromAi) {
      const again = await aiDraft(` YOUR LAST DRAFT FAILED THE VIRAL EXAM. Fix every point and keep everything else: ${cand.r.issues.join('; ')}.`);
      const g = again && !repeatsHistory(again) && !repeatsOpening(again) ? tryExam(oneAsk(again, n + i)) : null;
      if (g?.r.passed) cand = g;
      else { const tt = postGuard(promoTemplate(theme, facts, isCarousel ? 'carousel' : 'single')); if (tt && !repeatsHistory(tt) && !repeatsOpening(tt)) { fallbacks++; cand = tryExam(oneAsk(tt, n + i)); } }
    }
    if (!cand.r.passed) { examSkips.push(`slot ${i} (${theme}): ${cand.r.issues.map((x) => x.replace(/^viral exam · /, '')).join('; ').slice(0, 200)}`); continue; }
    // 💯 CF-2: the content-quality grade runs WITH the exam, never instead of it. Below 85 → the coach (≤ 3 deterministic
    // rewrites from the slot's real assets; one optional AI audit only while this run's TEAM cost allows) → the coached
    // text must pass the exam again. Still below → the post WAITS with its grade card (never published below the bar).
    const scripted = cand.c.scripted === true; // its caption goes out as written
    const coached = scripted ? { text: cand.c.text, passes: [], before: 0 } : await coach({ text: cand.c.text, media, assets }, { assets: resolveAssets(assets), k: n + i, ai: audit });
    const coachedText = coached.text === cand.c.text ? cand.c.text : postGuard(coached.text);
    const graded = coachedText && coachedText !== cand.c.text ? tryExam(oneAsk(coachedText, n + i)) : cand;
    if (graded.r.passed) cand = graded;
    const finalGrade = gradeContent({ text: cand.c.text, media, assets });
    const gradeOk = (scripted || finalGrade.passed) && graded.r.passed;
    const gradeCardOf = { ...gradeCard(finalGrade, finalGrade, coached.passes), before: coached.before }; // Before = the draft as written, after = what is queued
    if (!gradeOk) waits.push(`slot ${i} (${theme}): ${finalGrade.score}/100`);
    text = cand.c.text;
    if (reel) used.add(reel.id); if (card) used.add(card.id);
    const captions = cand.c.captions;
    const post = { id: `${Date.now().toString(36)}p${i}`, created: new Date().toISOString(), by: 'promoter', theme, ...(comic ? { comic: comic.n } : {}), kind: reel ? 'reel' : isCarousel ? 'carousel' : card ? 'text' : 'single', ...(scripted ? { scripted: true } : {}), ...(reel ? { poster: abs(reel.from[0]), reel: reel.id, ...(reel.series ? { series: reel.series } : {}) } : {}), ...(card ? { card: card.id } : {}), formula: formula.name, method, slot: i, assets, grade: gradeCardOf, text, captions, media, platforms: reel ? platforms : platforms.filter((p) => p !== 'tiktok' && p !== 'youtube') /* video-only places; Metricool's few posts are kept for reels */, when, status: gradeOk ? 'queued' : 'waiting', ...(gradeOk ? {} : { waiting: { why: `content-quality grade ${finalGrade.score}/100 is below the bar of ${GRADE_BAR}: ${finalGrade.deductions.slice(0, 3).map((d) => d.fix).join('; ')}`, at: new Date().toISOString() } }), results: {} };
    post.ig = planIg(post, { slides: isCarousel ? slides : [first], trialFree: !trialUsed, trialOn: cfg.trialReels === true, direct: !!env.META_PAGE_TOKEN, blocked: trialBlocked, strategy: cfg.trialStrategy, collaborators: cfg.collaborators, comments: canComment, freshHook: !repeatsOpening(text), k: n + i });
    if (post.ig.trial) { trialUsed = true; trials++; }
    // 📲 one story a day, from the day's first reel: stories keep followers warm, and a reel in a story gets a second look
    if (reel && !storyUsed && platforms.includes('instagram')) { post.ig.story = true; storyUsed = true; }
    list.push(post);
    if (gradeOk) made++;
  }
  await env.WALL.put('studio', JSON.stringify(list.slice(-150)));
  // posts other sessions/people queued for the same day (e.g. reels from the studio) cover it: empty Promoter slots are then not a failure
  const others = list.filter((x) => x.by !== 'promoter' && x.status !== 'skipped' && String(x.when).slice(0, 10) === date).length;
  return { ok: made > 0 || others > 0, summary: `${made} post(s) queued for ${date}${others ? ` (+${others} already queued by others)` : ''} (plan: ${vol.posts} a day${vol.flex ? `, extra ${vol.flex} in the evening because it performs best` : ''}, led by ${vol.lead}s) on ${platforms.join(', ')}${trials ? ' (1 trial reel for non-followers)' : ''}${fallbacks ? ` (${fallbacks} used the safe template)` : ''}${repeats ? `; ${repeats} slot(s) left empty: the caption repeated a post from this month` : ''}${examSkips.length ? `; ${examSkips.length} slot(s) left empty, failed the viral exam twice: ${examSkips.join(' | ')}` : ''}${assetSkips.length ? `; ${assetSkips.length} slot(s) left empty, no real asset: ${assetSkips.join(' | ')}` : ''}${waits.length ? `; ${waits.length} post(s) waiting below the grade bar (${GRADE_BAR}/100 content quality, not engagement): ${waits.join(' | ')}` : ''}` };
};

// 🧠 Learner (daily): reads the real Instagram results of the Promoter's posts (through Composio: reach, likes,
// comments, saves, shares; only the band's own account) once they are a day old, scores each post, and keeps a running
// score per theme and format plus the best-performing first lines. The Promoter uses it the next day. 5 posts per run.
// Reach-first score (v2, 23 Dec 2026): people reached plus weighted actions; a send counts most because sends carry a post
// to people who do not follow us. One save is taken off: every post carries exactly one, our own. Not divided by reach:
// that made a post seen by 10 friends "better" than one seen by 200 strangers.
export const SCORE_V = 2;
export const scorePost = (m) => Math.round((m.reach ?? 0) + 3 * (m.likes ?? 0) + 8 * (m.comments ?? 0) + 10 * Math.max(0, (m.saved ?? 0) - 1) + 20 * (m.shares ?? 0));
const median = (xs) => { const a = xs.slice().sort((x, y) => x - y), h = a.length >> 1; return a.length % 2 ? a[h] : (a[h - 1] + a[h]) / 2; };
const learner = async (env) => {
  const { connectedPlatforms, run } = await import('./composio.js');
  if (!(await connectedPlatforms(env)).includes('instagram')) return { ok: true, summary: 'Instagram is not connected through Composio yet: nothing to learn from' };
  const list = (await env.WALL.get('studio', 'json')) ?? [];
  // every post of the band counts, not only the Promoter's: the best reels came from the other queue and were never scored
  const isReel = (x) => x.kind === 'reel' || x.media?.type === 'video' || !!x.media?.drive;
  let rescored = 0;
  for (const x of list) if (x.metrics && x.scoreV !== SCORE_V) { x.score = scorePost(x.metrics); x.scoreV = SCORE_V; rescored++; }
  const todo = list.filter((x) => x.results?.instagram?.ok && x.results.instagram.id && x.score == null && (x.scoreTries ?? 0) < 3 && Date.now() - Date.parse(x.results.instagram.at || x.when) > 24 * 36e5).slice(0, 5);
  if (!todo.length && !rescored) return { ok: true, summary: 'No new published posts old enough to score' };
  let scored = 0;
  for (const x of todo) {
    try {
      const d = await run(env, 'INSTAGRAM_GET_IG_MEDIA_INSIGHTS', { ig_media_id: String(x.results.instagram.id), metric: ['reach', 'likes', 'comments', 'saved', 'shares', ...(isReel(x) ? ['ig_reels_avg_watch_time', 'reels_skip_rate'] : [])] }, 'instagram');
      const rows = d?.data ?? d?.response_data?.data ?? [];
      const m = Object.fromEntries((Array.isArray(rows) ? rows : []).map((r) => [r.name, Number(r.total_value?.value ?? r.values?.[0]?.value ?? 0)]));
      x.metrics = m; x.score = scorePost(m); x.scoreV = SCORE_V; if (!x.kind && isReel(x)) x.kind = 'reel'; scored++;
    } catch (e) { x.scoreError = String(e?.message || e).slice(0, 120); x.scoreTries = (x.scoreTries ?? 0) + 1; }
  }
  const all = list.filter((x) => typeof x.score === 'number');
  const agg = (key) => { const o = {}; for (const x of all) { const k = x[key] || (key === 'kind' ? (x.media?.type === 'carousel' ? 'carousel' : isReel(x) ? 'reel' : 'single') : null); if (k) (o[k] ??= []).push(x.score); } return Object.fromEntries(Object.entries(o).map(([k, v]) => [k, { n: v.length, avg: Math.round(median(v) * 10) / 10 }])); }; // median: one lucky post must not steer the plan
  // a good hook = many people reached AND few of them skipped
  const hold = (x) => x.score * (1 - Math.min(95, x.metrics?.reels_skip_rate ?? 70) / 100);
  const bestHooks = all.slice().sort((a, b) => hold(b) - hold(a)).slice(0, 5).map((x) => x.text.split('\n')[0].slice(0, 90));
  await env.WALL.put('studio', JSON.stringify(list.slice(-150)));
  await env.WALL.put('promo-learn', JSON.stringify({ at: new Date().toISOString(), posts: all.length, themes: agg('theme'), kinds: agg('kind'), formulas: agg('formula'), methods: agg('method'), series: agg('series'), scoreV: SCORE_V, bestHooks }));
  const top = Object.entries(agg('theme')).sort((a, b) => b[1].avg - a[1].avg)[0];
  return { ok: true, summary: `Scored ${scored} post(s) from real Instagram results${rescored ? `, rescored ${rescored} by reach` : ''} (${all.length} so far)${top ? `; strongest theme: ${top[0]} (${top[1].avg})` : ''}` };
};

// 🔭 Trend Scout (daily): consumes what performs RIGHT NOW. Through Composio it searches YouTube's official, free Data
// API for the week's most-viewed Shorts on a rotating metal/meme topic, ranks them by real view counts, and asks the
// free AI to turn the top titles into reusable hook PATTERNS (templates with [blanks], never anyone's words or names).
// The Promoter feeds the newest patterns into tomorrow's captions; the Learner then measures whether they worked.
export const TREND_TOPICS = ['metal meme shorts', 'christian metal shorts', 'metalcore breakdown shorts', 'band life meme', 'heavy riff shorts', 'old school metal shorts', 'metal reaction shorts', 'diy band recording shorts'];
const trendScout = async (env) => {
  const { connectedPlatforms, accounts, run } = await import('./composio.js');
  if (!env.COMPOSIO_API_KEY) return { ok: true, summary: 'No Composio key yet: nothing to scout' };
  const hasYt = Boolean((await accounts(env).catch(() => ({}))).youtube);
  void connectedPlatforms;
  const day = Math.floor(Date.now() / 864e5);
  const topic = TREND_TOPICS[day % TREND_TOPICS.length];
  // YouTube via Composio is one source, not a gate: when it refuses (403, quota, disconnected) the scout still
  // studies Bluesky and says why YouTube was skipped, instead of crashing into a 7-day pause (11-16 Dec).
  let vids = [];
  let ytNote = hasYt ? '' : 'YouTube not connected in Composio';
  if (hasYt) {
    try {
      const s = await run(env, 'YOUTUBE_SEARCH_YOU_TUBE', { q: topic, type: 'video', videoDuration: 'short', order: 'viewCount', publishedAfter: new Date(Date.now() - 7 * 864e5).toISOString().replace(/\.\d+Z$/, 'Z'), maxResults: 15 }, 'youtube');
      const items = s?.items ?? s?.response_data?.items ?? [];
      const ids = items.map((x) => x.id?.videoId ?? x.id).filter((x) => typeof x === 'string').slice(0, 15);
      if (ids.length) {
        const d = await run(env, 'YOUTUBE_GET_VIDEO_DETAILS_BATCH', { id: ids, parts: ['snippet', 'statistics'] }, 'youtube');
        vids = (d?.items ?? d?.response_data?.items ?? []).map((v) => ({ title: String(v.snippet?.title ?? '').slice(0, 120), views: Number(v.statistics?.viewCount ?? 0) })).filter((v) => v.title).sort((a, b) => b.views - a.views).slice(0, 8);
      }
    } catch (e) { ytNote = `YouTube skipped (${String(e?.message ?? e).slice(0, 80)})`; vids = []; }
  }
  // second open source: Bluesky's public search (top posts of the week). If Bluesky refuses or changes, it is skipped.
  let sky = [];
  try {
    const q = topic.replace(/\s*shorts$/, '');
    const r = await fetch(`https://public.api.bsky.app/xrpc/app.bsky.feed.searchPosts?q=${encodeURIComponent(q)}&sort=top&limit=15&since=${new Date(Date.now() - 7 * 864e5).toISOString()}`, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(10000) });
    if (r.ok) sky = ((await r.json())?.posts ?? []).map((p) => ({ title: String(p.record?.text ?? '').split('\n')[0].slice(0, 120), views: Number(p.likeCount ?? 0) * 20 })).filter((p) => p.title.length > 12).slice(0, 5);
  } catch { sky = []; }
  vids.push(...sky);
  if (!vids.length) return { ok: true, summary: `No trend data for "${topic}" this week${ytNote ? `; ${ytNote}` : ''}` };
  let patterns = [];
  if (env.AI) {
    try {
      const out = await env.AI.run('@cf/meta/llama-3.1-8b-instruct-fast', { messages: [
        { role: 'system', content: 'You study short-video hooks. From the titles of this week\'s most-viewed Shorts, extract 3 reusable HOOK PATTERNS as templates with [blanks] (for example "nobody: / me: [doing X at 2am]" or "this riff was written [unexpected situation]"). Never copy a title, never include names, channels, brands or numbers from them. One pattern per line, no numbering, max 12 words each.' },
        { role: 'user', content: vids.map((v) => `${v.title} (${v.views} views)`).join('\n') },
      ], max_tokens: 120, temperature: 0.4 });
      patterns = String(out?.response ?? '').split('\n').map((l) => l.replace(/^[\s\-*\d.)]+/, '').trim()).filter((l) => l.length > 8 && l.length < 110 && !/https?:|spotify/i.test(l)).slice(0, 3);
    } catch { patterns = []; }
  }
  const notes = (await env.WALL.get('trend-notes', 'json')) ?? [];
  notes.unshift(...patterns.map((p) => ({ p, topic, at: new Date().toISOString() })));
  await env.WALL.put('trend-notes', JSON.stringify(notes.slice(0, 30)));
  return { ok: true, summary: `Studied the top ${vids.length - sky.length} Shorts${sky.length ? ` + ${sky.length} Bluesky posts` : ''} for "${topic}" (best: ${vids[0].views.toLocaleString('en')} views); ${patterns.length} new hook pattern(s)${ytNote ? `; ${ytNote}` : ''}` };
};

// 📓 Notion Reader (daily): the band's phone-friendly inbox for the hive. In Notion, a page titled "Hive Learning"
// (and all its sub-pages) holds pasted captions, on-screen text and notes on posts that worked. Through Composio the
// bot reads ONLY that page tree (never the rest of the workspace), and when a page changed it turns the notes into
// 5 concrete insights in the 🧠 Knowledge, which travel with the Playbook to every writer bot (Promoter included).
const notionTitle = (pg) => Object.values(pg?.properties ?? {}).find((p) => p?.type === 'title')?.title?.map((t) => t.plain_text).join('') ?? '';
const notionReader = async (env) => {
  const { accounts, run } = await import('./composio.js');
  if (!env.COMPOSIO_API_KEY || !(await accounts(env).catch(() => ({}))).notion) return { ok: true, summary: 'Notion is not connected in Composio: nothing to read' };
  let root = await env.WALL.get('notion-learn-id');
  if (!root) {
    const r = await run(env, 'NOTION_SEARCH_NOTION_PAGE', { query: 'Hive Learning', filter_value: 'page', page_size: 25 }, 'notion');
    const hit = (r?.results ?? r?.data?.results ?? []).find((pg) => /^\s*hive learning\s*$/i.test(notionTitle(pg)));
    if (!hit) return { ok: true, summary: 'No Notion page titled "Hive Learning" yet (create it and share it with Composio)' };
    root = String(hit.id).replace(/-/g, ''); await env.WALL.put('notion-learn-id', root);
  }
  const md = async (id) => { const d = await run(env, 'NOTION_GET_PAGE_MARKDOWN', { page_id: id }, 'notion'); return { text: String(d?.markdown ?? d?.data?.markdown ?? ''), title: '' }; };
  const top = await md(root);
  const kids = [...top.text.matchAll(/<page url="[^"]*?([0-9a-f]{32})[^"]*">([^<]*)<\/page>/gi)].map((m) => ({ id: m[1], title: m[2] })).slice(0, 5);
  const pages = [{ id: root, title: 'Hive Learning', text: top.text }];
  for (const k of kids) { try { pages.push({ ...k, text: (await md(k.id)).text }); } catch { /* skip an unreadable sub-page */ } }
  const kb = (await env.WALL.get('kb', 'json')) ?? [];
  let learned = 0, changed = 0;
  for (const pg of pages) {
    const clean = pg.text.replace(/<[^>]+>/g, ' ').replace(/[ \t]+/g, ' ').trim();
    if (clean.length < 60) continue;
    const hash = String([...clean].reduce((h, c) => (h * 31 + c.charCodeAt(0)) | 0, 7));
    if ((await env.WALL.get(`notion-hash:${pg.id}`)) === hash) continue;
    changed++;
    let insights = [];
    if (env.AI) {
      try {
        const out = await env.AI.run('@cf/meta/llama-3.1-8b-instruct-fast', { messages: [
          { role: 'system', content: 'These are notes the band collected about social posts and reels that worked (captions, on-screen text, observations). Extract the 5 most useful, concrete rules for writing hooks, captions, carousels or short videos for an independent old-school/Christian metal band. One per line, max 25 words each, imperative. Never copy anyone\'s exact words, names or numbers. No links.' },
          { role: 'user', content: clean.slice(0, 12000) },
        ], max_tokens: 400, temperature: 0.3 });
        insights = String(out?.response ?? '').split('\n').map((l) => l.replace(/^[-*\d.)\s]+/, '').trim()).filter((l) => l.length > 15 && l.length < 220 && !/https?:|spotify/i.test(l)).slice(0, 5);
      } catch { insights = []; }
    }
    if (!insights.length) continue;
    const kid = `${Date.now().toString(36)}n${learned}`;
    await env.WALL.put(`kbtext:${kid}`, clean.slice(0, 200000));
    kb.unshift({ id: kid, title: `Notion: ${pg.title || 'Hive Learning'}`.slice(0, 120), source: 'notion', chars: clean.length, date: new Date().toISOString(), insights });
    await env.WALL.put(`notion-hash:${pg.id}`, hash);
    learned++;
  }
  if (learned) {
    await env.WALL.put('kb', JSON.stringify(kb.slice(0, 100)));
    await env.WALL.put('kb-insights', JSON.stringify([...new Set(kb.flatMap((x) => x.insights || []))].slice(0, 30))); // newest first: they reach the writers
  }
  return { ok: true, summary: learned ? `Learned from ${learned} changed Notion page(s) (${pages.length} read): ${kb[0].insights[0]}` : `Read ${pages.length} Notion page(s): ${changed ? 'no usable notes' : 'nothing new'}` };
};

// 🪝 Hook formulas: 16 of the 20 formulas from github.com/carlosadcaraujo/viral-hook-formulas (MIT License,
// © Carlos Araujo), minus Shocking Stat, Bold Claim, Proof and Urgency (they need numbers or claims the band would
// have to invent, or fake urgency). The 📆 Season Planner gives every week 2 of them; the 🧠 Learner scores them.
export const HOOK_FORMULAS = [
  // band request 25 Nov 2026 (engagement fell: 83 views avg, 0 shares in 60 posts): educational, triggering, "why X
  // didn't happen because Y". Honest versions only: the X and Y come from the band's real story and facts.
  {"name": "Why Not Because", "formula": "[Thing that didn't happen for us] didn't happen. The real reason: [honest cause]."},
  {"name": "Nobody Tells You", "formula": "Nobody tells you [hard truth about indie music, faith or day jobs]. Here's why."},
  {"name": "Real Reason", "formula": "The real reason [common outcome] — and it's not [what people assume]."},
  {"name": "Unpopular Opinion", "formula": "Unpopular opinion: [honest stance]. Here's why we still stand by it."},
  {"name": "Expectation vs Reality", "formula": "What people think [being an indie band] looks like vs. what it actually is."},
  {"name": "Lesson Learned", "formula": "We [did something] for [time] and it [didn't work]. What we'd do instead:"},
  {"name": "Curiosity Gap", "formula": "[Unexpected outcome] — and [surprising detail] is why."},
  {"name": "Pattern Interrupt", "formula": "Stop [what they're doing]. [Unexpected command or statement]."},
  {"name": "Contrarian Take", "formula": "[Common belief] is wrong. Here's what actually works."},
  {"name": "Don't Hook", "formula": "Don't [common action] until you [prerequisite]."},
  {"name": "Storytelling Open", "formula": "[Time/place], I [unexpected situation]. [Cliffhanger]."},
  {"name": "If You Qualifier", "formula": "If you [specific situation], this is [what they need]."},
  {"name": "Mistake Hook", "formula": "I [made a specific mistake] that [cost/consequence]. Here's what I learned."},
  {"name": "Secret/Hidden Hook", "formula": "The [hidden/secret/little-known] [thing] that [impressive result]."},
  {"name": "Comparison Hook", "formula": "[Option A] vs. [Option B]: [what you'll learn/discover]."},
  {"name": "Authority Hook", "formula": "As someone who [credential/experience], here's [insight]."},
  {"name": "Question Hook", "formula": "[Question that the viewer can't answer confidently]?"},
  {"name": "This vs. That Hook", "formula": "[What most people do] vs. [what actually works]."},
  {"name": "Confession Hook", "formula": "I have to be honest: [uncomfortable truth about your experience]."},
  {"name": "Future Pacing Hook", "formula": "Imagine [desirable future state]. That starts with [first step]."},
  {"name": "Listicle Hook", "formula": "[Number] [things] that [will help them achieve desired outcome]."},
  {"name": "Empathy Hook", "formula": "I know [their frustration/struggle]. [Validation]. [Promise of solution]."},
];

// 📆 Season Planner (weekly): plans the next 26 weeks (a semester) and DICTATES the Promoter's week: a focus line,
// the theme to lean on, 2 hook formulas and the key date coming up (site launch, Christmas, New Year, Orthodox Easter,
// release dates). It learns new formula templates every week from the titles of the most-viewed YouTube videos about
// hooks and viral posts (YouTube's free official API via Composio), and gives the formulas and themes that scored
// best on the band's own Instagram (the Learner) more weeks. Only plans; the Promoter writes, the Courier posts.
const KEY_DATES = [['2026-12-10', 'the site and fan app launch'], ['2026-12-25', 'Christmas'], ['2027-01-01', 'New Year'], ['2027-05-02', 'Easter (Orthodox, Romania)'], ['2027-12-25', 'Christmas']];
const seasonPlanner = async (env, health) => {
  const learn = (await env.WALL.get('promo-learn', 'json')) ?? {};
  // 1) learn new templates from the web (weekly, 2 free API calls), when YouTube is connected through Composio
  let learnedNow = 0;
  try {
    const { accounts, run } = await import('./composio.js');
    if (env.COMPOSIO_API_KEY && (await accounts(env).catch(() => ({}))).youtube) {
      const q = ['viral hook formula', 'how to write hooks for reels', 'viral post template', 'carousel post that went viral'][Math.floor(Date.now() / 6048e5) % 4];
      const s = await run(env, 'YOUTUBE_SEARCH_YOU_TUBE', { q, type: 'video', order: 'viewCount', publishedAfter: new Date(Date.now() - 90 * 864e5).toISOString().replace(/\.\d+Z$/, 'Z'), maxResults: 10 }, 'youtube');
      const titles = (s?.items ?? s?.response_data?.items ?? []).map((x) => String(x.snippet?.title ?? '')).filter(Boolean).slice(0, 10);
      if (titles.length && env.AI) {
        const out = await env.AI.run('@cf/meta/llama-3.1-8b-instruct-fast', { messages: [
          { role: 'system', content: 'From these titles of popular videos about writing viral hooks and posts, write up to 3 reusable HOOK FORMULAS as templates with [blanks], each as "Name: template". Never copy a title; no names, brands, numbers or promises of money. One per line.' },
          { role: 'user', content: titles.join('\n') },
        ], max_tokens: 160, temperature: 0.4 });
        const fresh = String(out?.response ?? '').split('\n').map((l) => l.replace(/^[\s\-*\d.)]+/, '').trim()).map((l) => { const m = l.match(/^([^:]{3,40}):\s*(.{10,120})$/); return m && /\[/.test(m[2]) && !/https?:|spotify|\$|€|\d{2,}/i.test(m[2]) ? { name: m[1].replace(/["*]/g, '').trim(), formula: m[2].trim(), learned: new Date().toISOString().slice(0, 10) } : null; }).filter(Boolean);
        const have = (await env.WALL.get('hook-formulas-learned', 'json')) ?? [];
        const merged = [...fresh, ...have].filter((f, i, a) => a.findIndex((g) => g.name.toLowerCase() === f.name.toLowerCase()) === i).slice(0, 20);
        learnedNow = merged.length - have.length;
        await env.WALL.put('hook-formulas-learned', JSON.stringify(merged));
      }
    }
  } catch { /* planning still works with the built-in formulas */ }
  // 2) the 26-week plan: themes and formulas weighted by real results
  const formulas = [...HOOK_FORMULAS, ...((await env.WALL.get('hook-formulas-learned', 'json')) ?? [])];
  const fScore = (name) => learn.formulas?.[name]?.n >= 2 ? learn.formulas[name].avg : null;
  const ranked = formulas.map((f, i) => ({ ...f, i, s: fScore(f.name) })).sort((a, b) => (b.s ?? -1) - (a.s ?? -1));
  const top = ranked.filter((f) => f.s != null).slice(0, 3);
  const themesRanked = Object.entries(learn.themes ?? {}).filter(([, v]) => v.n >= 3).sort((a, b) => b[1].avg - a[1].avg).map(([k]) => k);
  const monday = new Date(); monday.setUTCHours(0, 0, 0, 0); monday.setUTCDate(monday.getUTCDate() - ((monday.getUTCDay() + 6) % 7));
  const releases = (health.releaseDates ?? []).filter((r) => Date.parse(r.date) > Date.now()).map((r) => [String(r.date).slice(0, 10), `the release of "${r.title}"`]);
  const dates = [...KEY_DATES, ...releases].sort((a, b) => a[0].localeCompare(b[0]));
  const weeks = [];
  for (let w = 0; w < 26; w++) {
    const start = new Date(monday.getTime() + w * 6048e5), end = new Date(start.getTime() + 7 * 864e5);
    const key = dates.find(([d]) => Date.parse(d) >= start.getTime() && Date.parse(d) < end.getTime() + 7 * 864e5); // this week or the next: build up to it
    const n = Math.floor(start.getTime() / 6048e5);
    // every 3rd week tests fresh formulas; otherwise one proven formula (when there are results) + one rotating
    const rot = formulas[(n * 7) % formulas.length], rot2 = formulas[(n * 7 + 5) % formulas.length];
    const pair = (top.length && w % 3 !== 2) ? [top[w % top.length], rot] : [rot, rot2];
    const lean = themesRanked.length && w % 2 === 0 ? themesRanked[0] : PROMO_THEMES[n % PROMO_THEMES.length];
    const focus = key ? `Build up to ${key[1]} (${key[0]}): count down, tell why it matters to the band, invite fans in.` : ({ faith: 'Faith in the struggle: honest lines, verses, why two guys keep playing.', song: 'One song all week: the riff, the story behind it, where to hear it free.', feature: 'Show the free site: the arcade, the fan pass, the puzzles.', band: 'The people: Mr. D.I.P. and RUSH, the DIY way, day jobs and riffs.', community: 'Grow the inner circle: newsletter first, founders wall, ask fans questions.' })[lean];
    weeks.push({ week: start.toISOString().slice(0, 10), focus, lean, volume: weekVolume(learn), formulas: pair.map((f) => ({ name: f.name, formula: f.formula })), keyDate: key ? { date: key[0], what: key[1] } : null });
  }
  await env.WALL.put('season-plan', JSON.stringify({ at: new Date().toISOString(), weeks }));
  return { ok: true, summary: `26-week plan from ${weeks[0].week}: this week "${weeks[0].focus.slice(0, 70)}" with ${weeks[0].formulas.map((f) => f.name).join(' + ')}${learnedNow > 0 ? `; learned ${learnedNow} new formula(s) from the web` : ''}` };
};

// 🧽 Purifier (weekly): the cleanse. Removes data the site promised not to keep and leftovers nothing uses any more:
// Collaborate messages marked replied over 30 days ago (privacy promise), a launch that ended over 30 days ago,
// reaction counters of deleted posts, old bot-report history. Never touches posts, founders or photos.
const purifier = async (env, ids) => {
  const done = [];
  const inbox = (await env.WALL.get('inbox', 'json')) ?? [];
  const keep = inbox.filter((m) => !(m.status === 'replied' && Date.now() - Date.parse(m.date) > 30 * 864e5));
  if (keep.length !== inbox.length) { await env.WALL.put('inbox', JSON.stringify(keep)); done.push(`${inbox.length - keep.length} old replied message(s) deleted`); }
  const launch = await env.WALL.get('launch', 'json');
  if (launch && Date.now() - Date.parse(launch.date) > 30 * 864e5) { await env.WALL.delete('launch'); done.push('ended launch removed'); }
  if (env.DB) {
    try {
      const live = new Set(ids);
      const rows = (await env.DB.prepare('SELECT DISTINCT post FROM reactions').all()).results ?? [];
      const gone = rows.map((r) => r.post).filter((p) => !live.has(p));
      for (const p of gone) await env.DB.prepare('DELETE FROM reactions WHERE post = ?1').bind(p).run();
      if (gone.length) done.push(`reactions of ${gone.length} deleted post(s) cleared`);
    } catch { /* next week */ }
  }
  const hist = (await env.WALL.get('report-history', 'json')) ?? [];
  if (hist.length > 12) { await env.WALL.put('report-history', JSON.stringify(hist.slice(0, 12))); done.push('old report history trimmed'); }
  // Auto storage hygiene: delete the video/photo of Studio posts that are published and older than 21 days. The
  // post stays in the list (with its link and results); only the big media blob goes, so storage never fills up.
  try {
    const studio = (await env.WALL.get('studio', 'json')) ?? [];
    let freed = 0;
    for (const it of studio) {
      const mid = String(it.media?.url || '').match(/\/api\/studio-media\/([a-z0-9]+)$/)?.[1];
      if (it.status === 'published' && !it.mediaCleaned && mid && Date.now() - Date.parse(it.when) > 21 * 864e5) {
        await env.WALL.delete(`smedia:${mid}`); it.mediaCleaned = true; freed++;
      }
    }
    if (freed) { await env.WALL.put('studio', JSON.stringify(studio)); done.push(`${freed} old published video(s) cleared from storage`); }
  } catch { /* next week */ }
  return { ok: true, summary: done.length ? `Cleansed: ${done.join(', ')}` : 'Nothing to clean: the hive is tidy' };
};

// 📣 Press desk (weekly, 3 AI requests): three ready-to-send pitches (radio, media/blogs, businesses that license
// music) from the site's real news, signed honestly by the band. Drafts only: the band sends them personally
// (automatic cold e-mails break anti-spam rules; bots never pretend to be fans).
const pressDesk = async (env, health) => {
  if (!env.AI) return { ok: true, summary: 'No AI: skipped' };
  const { outreach } = await import('./fans.js');
  const launch = await env.WALL.get('launch', 'json');
  const latest = (health.latest?.releases ?? []).slice(0, 2).join(', ');
  const notes = `Latest songs: ${latest || 'see the website'}. ${launch ? `Next: ${launch.title} on ${launch.date.slice(0, 10)}.` : ''} Website with free music, videos, press kit and QR: https://bleedingdebts316.com/en/press/ . Offer value first (free exclusive interview, acoustic session, ready press kit, free licensing talk), one clear ask.`;
  const targets = [
    ['radio', 'a rock/metal or Christian radio station or show (pitch a song for airplay and offer a short interview)'],
    ['media', 'a music blog, magazine or podcast (pitch the story: two guys, day jobs, no label, a community called The Debt Collectors)'],
    ['business', 'a business that uses music: video creators, game studios, podcasts, ad agencies, sports or fitness brands (offer our songs for sync licensing on fair terms)'],
  ];
  const pitches = {};
  for (const [k, kind] of targets) pitches[k] = await outreach(env, { kind, target: 'there', notes, lang: 'en' });
  return { ok: true, summary: '3 fresh pitches ready (radio, media, business): copy, personalise the name, send', pitches };
};

// 🧠 Prompt coach (weekly, 1 AI request): reads the Playbook and this week's drafts, and proposes ONE concrete
// improvement to the Playbook (current prompt-writing practice: clear role, audience, goal, constraints, an example).
// It only suggests: the band applies it with one tap on the admin page.
const promptCoach = async (env, results) => {
  if (!env.AI) return { ok: true, summary: 'No AI: skipped' };
  const pb = await playbook(env);
  const samples = [results.planner?.plan, results.pressDesk?.pitches?.media, results.consul?.plan].filter(Boolean).map((x) => String(x).slice(0, 500)).join('\n---\n');
  const out = await env.AI.run('@cf/meta/llama-3.1-8b-instruct-fast', {
    messages: [
      { role: 'system', content: 'You are an expert in writing instructions for AI writing assistants. Given a band\'s writing PLAYBOOK and sample drafts it produced, propose exactly ONE new or rewritten playbook line that would most improve future drafts (more human, more specific, clearer call to action, or fewer clichés). Keep the band\'s values: honest, no fake urgency, never political. Reply with the line only, starting with a short label and a colon, max 30 words.' },
      { role: 'user', content: `PLAYBOOK:\n${pb}\n\nDRAFTS:\n${samples || '(no drafts yet)'}` },
    ],
    max_tokens: 80, temperature: 0.6,
  });
  const tip = String(out?.response ?? '').trim().split('\n')[0].slice(0, 220);
  return { ok: true, summary: tip ? 'One Playbook improvement suggested (apply it on the admin page)' : 'No suggestion this week', tip };
};

// 🐝 Worker bee (every shift, up to 2 AI requests): completes writing jobs left in the hive's task queue by Claude or
// the band (captions, newsletter drafts, pitches, post ideas), following the Playbook. Drafts only, never sent.
const workerBee = async (env) => {
  if (!env.AI) return { ok: true, summary: 'No AI: skipped' };
  const tasks = (await env.WALL.get('hive-tasks', 'json')) ?? [];
  const todo = tasks.filter((x) => x.status === 'pending').slice(0, 2);
  if (!todo.length) return { ok: true, summary: `Queue empty (${tasks.filter((x) => x.status === 'done').length} job(s) done so far)` };
  const pb = await playbook(env);
  for (const job of todo) {
    try {
      const out = await env.AI.run('@cf/meta/llama-3.1-8b-instruct-fast', {
        messages: [
          { role: 'system', content: `PLAYBOOK (always follow):\n${pb}\n\nYou are the writing team of Bleeding Debts 316, an independent Christian metal band from Romania (two guys, no label). Complete the job exactly as asked. Plain text, no markdown. Never invent facts, dates, numbers or prices beyond what the job gives you.` },
          { role: 'user', content: `Language: ${job.lang || 'en'}. JOB: ${job.prompt}` },
        ],
        max_tokens: 600, temperature: 0.7,
      });
      job.result = String(out?.response ?? '').trim().slice(0, 4000);
      job.status = job.result ? 'done' : 'pending';
      job.done = new Date().toISOString();
    } catch { /* stays pending for the next shift */ }
  }
  await env.WALL.put('hive-tasks', JSON.stringify(tasks.slice(-60)));
  return { ok: true, summary: `Finished ${todo.filter((x) => x.status === 'done').length} job(s); ${tasks.filter((x) => x.status === 'pending').length} still waiting` };
};

// 📨 Handoff (end of every shift, no requests): one short report for Claude and the band: what needs attention, the
// Council's moves and finished jobs. Claude reads it at the start of a session and acts on it.
const handoff = async (env, results) => {
  const attention = Object.entries(results).filter(([, v]) => v.ok === false).map(([k, v]) => `${k}: ${String(v.summary).slice(0, 160)}`);
  const tasks = (await env.WALL.get('hive-tasks', 'json')) ?? [];
  const report = {
    date: new Date().toISOString(),
    attention,
    council: results.consul?.plan || null,
    coachTip: results.promptCoach?.tip || null,
    finishedJobs: tasks.filter((x) => x.status === 'done').slice(-10).map((x) => ({ id: x.id, prompt: x.prompt.slice(0, 80), done: x.done })),
    waitingJobs: tasks.filter((x) => x.status === 'pending').length,
  };
  await env.WALL.put('handoff', JSON.stringify(report));
  return report;
};

// Marketing team's posting times (Bucharest): 12:17 = lunchtime peak, 20:17 = evening peak; both match a hive shift,
// so Instagram goes out on time. Until 18 Nov 2026 the evening belongs to the PostZen Reels, so we use 12:17.
// After that: evenings on Tue/Thu/Sat/Sun, lunchtime the other days. (Times are UTC: 10:00 and 18:00 in winter.)
// 🪝 Hook library: proven formats from products/research/hooks.md. The Showrunner gets 3 fresh ones each day to adapt
// (filled with TRUE details only, then checked against the Absolute Hook Rule).
export const HOOK_LIBRARY = [
  'Two guys, day jobs, no label. This is [song].', 'Metalheads who pray, this one\'s for you.', 'Ever screamed a prayer? We wrote one.',
  'If church felt too quiet, listen to this.', 'We wrote this riff at [time] after work.', 'Demo vs final: [song] in 10 seconds.',
  'The lyric everyone misses at [moment].', 'Christian metal sounds like this now.', 'You think Christian music is soft. Wait.',
  'POV: your pastor hears your band\'s new single.', 'POV: practising at 5am before work.', 'How it started: [year]. How it\'s going:',
  '[Number] days until our app goes live.', 'Stitch this with your heaviest worship cover.', 'We wrote this song about [real struggle].',
  'Romania, two guys, one riff. Listen.', 'The verse that almost didn\'t make it.', 'Why there\'s a Bible verse in this breakdown.',
  'This riff sounds evil. The lyric doesn\'t.', 'Listen for the [instrument] at the end.', 'Unpopular opinion: worship can be this heavy.',
  'One lyric, one riff, one reason we play.', 'If you\'ve doubted, this song is honest.', 'Mute your speakers. Okay, now unmute.',
  'Rating our own old demos. Brutal.', 'The story behind the name \'316\'.', 'Still unfinished: help us pick the ending.',
  'Watch till the end for the last line.', 'Office by day, this by night.', 'We built our own app. Here\'s why.',
];
export const bestSlot = (daysAhead = 1) => {
  const d = new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), new Date().getUTCDate() + daysAhead));
  const evening = d >= new Date('2026-11-19T00:00:00Z') && [0, 2, 4, 6].includes(d.getUTCDay());
  d.setUTCHours(evening ? 18 : 10, 0, 0, 0);
  return d.toISOString();
};

// 🎬 Showrunner (daily, 1 AI request): creates one ready-to-publish Studio post (photo from the site + caption in the
// Playbook voice, aimed at this week's genre bridge, feature spotlight and the next launch). Autopilot OFF (default):
// it waits as a proposal for the band's one-tap approval. Autopilot ON: it is queued directly, max 1 a day.
const showrunner = async (env, health, origin) => {
  if (!env.AI) return { ok: true, summary: 'No AI: skipped' };
  const photos = health.studioPhotos ?? [];
  if (!photos.length) return { ok: true, summary: 'No photos available' };
  const list = (await env.WALL.get('studio', 'json')) ?? [];
  const day = Math.floor(Date.now() / 864e5);
  if (list.some((x) => x.by === 'showrunner' && Math.floor(Date.parse(x.created) / 864e5) === day)) return { ok: true, summary: 'Today\'s post is already prepared' };
  if ((await env.WALL.get('promo', 'json'))?.on !== false && (await (await import('./composio.js')).connectedPlatforms(env)).length) return { ok: true, summary: 'The Promoter runs the daily posts (5 a day): no extra Showrunner post' };
  const auto = (await env.WALL.get('autopilot', 'json'))?.on === true;
  const photo = photos[(day * 7) % photos.length];
  const week = Math.floor(Date.now() / 6048e5);
  const launch = await env.WALL.get('launch', 'json');
  const days = launch ? Math.ceil((Date.parse(launch.date) - Date.now()) / 864e5) : null;
  const out = await env.AI.run('@cf/meta/llama-3.1-8b-instruct-fast', {
    messages: [
      { role: 'system', content: `PLAYBOOK (always follow):\n${await playbook(env)}\n\nYou write ONE Instagram/Facebook post for Bleeding Debts 316 (independent Christian metal from Romania, two guys, no label). First line: a scroll-stopping hook. Then 1-2 honest lines. Then ONE call to action. Then a blank line and 5 hashtags (always #bleedingdebts316). Max 70 words before the hashtags. English. No markdown, no quotes around the text, never invent facts.` },
      { role: 'user', content: `Photo: ${photo.alt}. Genre bridge this week: ${GENRES[week % GENRES.length]}. Feature to mention softly: ${FEATURES[week % FEATURES.length]}. Hook formats to adapt (pick one, fill it only with true details, or write a better one): ${[0, 1, 2].map((i) => HOOK_LIBRARY[(Math.floor(Date.now() / 864e5) * 3 + i) % HOOK_LIBRARY.length]).join(' | ')}. ${launch && days >= 0 ? `Countdown: ${launch.title} in ${days} day(s) (${launch.date.slice(0, 10)}).` : ''} Website: bleedingdebts316.com (on Instagram say "link in bio").` },
    ],
    max_tokens: 220, temperature: 0.8,
  });
  const text = String(out?.response ?? '').trim().replace(/^["“]|["”]$/g, '');
  if (text.length < 30) return { ok: true, summary: 'The AI gave no usable caption today' };
  // Hook check: the first line must be short and plain (one idea, ~10 words, no hashtags or links)
  const hook = text.split('\n')[0].trim();
  const words = hook.split(/\s+/).filter(Boolean);
  if (words.length > 14 || /#|https?:/.test(hook) || words.some((w) => w.replace(/[^\p{L}]/gu, '').length > 16)) {
    return { ok: true, summary: `Today\'s draft was skipped: its hook was not clear enough (“${hook.slice(0, 60)}…”). A new one comes tomorrow.` };
  }
  const when = bestSlot(1);
  if (list.some((x) => x.status !== 'failed' && x.when.slice(0, 10) === when.slice(0, 10))) return { ok: true, summary: 'Tomorrow already has a Studio post (series or manual): no extra post' };
  const item = { id: `${Date.now().toString(36)}s`, created: new Date().toISOString(), by: 'showrunner', text, captions: {}, media: { url: new URL(photo.url, origin).toString(), type: 'image' }, platforms: ['facebook', 'instagram', ...(env.BSKY_HANDLE && env.BSKY_APP_PASSWORD ? ['bluesky'] : []), ...(env.THREADS_TOKEN ? ['threads'] : []), ...(env.TELEGRAM_BOT_TOKEN && env.TELEGRAM_CHAT ? ['telegram'] : []), ...(env.DISCORD_WEBHOOK ? ['discord'] : [])], when, status: auto ? 'queued' : 'proposed', results: {} };
  if (auto && env.META_PAGE_TOKEN) {
    try {
      const { publishFacebook } = await import('./meta.js');
      const r = await publishFacebook(env, item);
      item.results.facebook = { ok: true, id: r.id || r.post_id || null, at: new Date().toISOString(), scheduled: true };
    } catch (e) { item.results.facebook = { ok: false, error: String(e?.message || e).slice(0, 160), tries: 1 }; }
  }
  list.push(item);
  await env.WALL.put('studio', JSON.stringify(list.slice(-150)));
  return { ok: true, summary: auto ? 'Autopilot: tomorrow\'s post is scheduled (Facebook 19:17, Instagram ~20:17)' : 'Tomorrow\'s post is ready: approve it in the Studio' };
};

// 🪝 Hook Lab (weekly, 2 AI requests): scores this week's hooks (Studio posts, proposals) for clarity, curiosity and
// logic, then writes an improved Absolute Hook Rule from the scores and the knowledge base. On autopilot it is applied
// directly (previous versions kept, revert on the admin page); otherwise it waits as a suggestion.
const hookLab = async (env) => {
  if (!env.AI) return { ok: true, summary: 'No AI: skipped' };
  const studio = (await env.WALL.get('studio', 'json')) ?? [];
  const hooks = [...new Set(studio.filter((x) => Date.now() - Date.parse(x.created || x.when) < 14 * 864e5).map((x) => x.text.split('\n')[0].trim()).filter(Boolean))].slice(0, 12);
  if (!hooks.length) return { ok: true, summary: 'No new hooks to score this week' };
  const rule = await hookRule(env);
  const scored = await env.AI.run('@cf/meta/llama-3.1-8b-instruct-fast', {
    messages: [
      { role: 'system', content: `You are a short-form video hook analyst. Score each hook 1-10 for: clarity (understood in 2 seconds), curiosity (makes you stay), logic (sound, no bait). Then give ONE better rewrite per hook following the rule. Rule:\n${rule}\nReply as lines: score | hook | rewrite` },
      { role: 'user', content: hooks.join('\n') },
    ], max_tokens: 700, temperature: 0.3,
  });
  const lines = String(scored?.response ?? '').split('\n').filter((l) => l.includes('|')).slice(0, 12);
  const scores = lines.map((l) => parseFloat(l.split('|')[0])).filter((n) => n > 0 && n <= 10);
  const avg = scores.length ? Math.round((scores.reduce((a, b) => a + b, 0) / scores.length) * 10) / 10 : null;
  let insights = '';
  try { insights = ((await env.WALL.get('kb-insights', 'json')) ?? []).slice(0, 10).join('\n'); } catch { insights = ''; }
  const upd = await env.AI.run('@cf/meta/llama-3.1-8b-instruct-fast', {
    messages: [
      { role: 'system', content: 'Improve this hook rulebook for an independent Christian metal band\'s short videos. Keep it 5-7 numbered lines, plain words, keep every safety line (never political, no fake urgency or numbers, no bait). Use the scored examples and the learned techniques. Reply with the numbered rules only.' },
      { role: 'user', content: `CURRENT RULE:\n${rule}\n\nSCORED HOOKS:\n${lines.join('\n')}\n\nLEARNED:\n${insights || 'none'}` },
    ], max_tokens: 400, temperature: 0.4,
  });
  const next = String(upd?.response ?? '').trim();
  const safe = next.length > 120 && next.length < 2500 && /political/i.test(next) && /urgency|fake/i.test(next);
  const auto = (await env.WALL.get('autopilot', 'json'))?.on === true;
  let applied = false;
  if (safe && auto) {
    const cur = (await env.WALL.get('hook-rule', 'json')) ?? { rule: DEFAULT_HOOK_RULE, version: 1, history: [] };
    await env.WALL.put('hook-rule', JSON.stringify({ rule: next, version: (cur.version || 1) + 1, by: 'Hook Lab', at: new Date().toISOString(), history: [{ rule: cur.rule, version: cur.version || 1 }, ...(cur.history || [])].slice(0, 10) }));
    applied = true;
  }
  return { ok: true, summary: `Scored ${scores.length} hook(s), average ${avg ?? '?'}/10. ${applied ? 'Autopilot: the Absolute Hook Rule was updated (revert anytime on the admin page).' : safe ? 'Suggested a better Hook Rule (turn Autopilot on to apply automatically).' : 'Kept the current Hook Rule.'}`, plan: lines.join('\n'), tip: safe && !applied ? next : null };
};

// 🧑‍✈️ Foreman (daily, up to 2 AI requests for reply drafts): makes sure every admin-page task has an owner.
// Refills the hive job queue with the weekly standing jobs, drafts replies to new Collaborate messages, flags unsent
// founder thank-yous and gaps in the next 7 days of the Studio. Nothing is sent: drafts and reminders only.
const STANDING_JOBS = [
  'Write this week\'s newsletter: a subject line and a short e-mail (max 150 words) with the latest news, one song to listen to, and the countdown to the next launch.',
  'Write 5 short captions for this week (Instagram/TikTok), each with a different hook following the Absolute Hook Rule and one call to action.',
  'Write 3 questions to ask fans in comments or stories this week that start real conversations about the band\'s songs and story.',
];
const foreman = async (env) => {
  const notes = [];
  const week = Math.floor(Date.now() / 6048e5);
  // 1) Weekly standing jobs for the Worker bee
  const tasks = (await env.WALL.get('hive-tasks', 'json')) ?? [];
  if (!tasks.some((x) => x.week === week && x.by === 'foreman')) {
    for (const prompt of STANDING_JOBS) tasks.push({ id: `${Date.now().toString(36)}f${STANDING_JOBS.indexOf(prompt)}`, prompt, lang: 'en', status: 'pending', date: new Date().toISOString(), by: 'foreman', week });
    await env.WALL.put('hive-tasks', JSON.stringify(tasks.slice(-60)));
    notes.push(`queued ${STANDING_JOBS.length} weekly jobs for the Worker bee`);
  }
  // 2) Reply drafts for new Collaborate messages (max 2 per day)
  const inbox = (await env.WALL.get('inbox', 'json')) ?? [];
  const fresh = inbox.filter((m) => m.status === 'new' && !m.draft).slice(0, 2);
  if (fresh.length) {
    const { outreach } = await import('./fans.js');
    for (const m of fresh) { try { m.draft = await outreach(env, { kind: `reply to a ${m.type} who wrote to us`, target: m.name, notes: `Their message: ${m.message}`, lang: m.lang }); } catch { /* next day */ } }
    await env.WALL.put('inbox', JSON.stringify(inbox));
    notes.push(`drafted ${fresh.filter((m) => m.draft).length} inbox repl(ies)`);
  }
  const waiting = inbox.filter((m) => m.status === 'new').length;
  // 3) Founders without a sent thank-you
  const unsent = ((await env.WALL.get('founders', 'json')) ?? []).filter((f) => !f.sent).length;
  // 4) Studio coverage for the next 7 days
  const studio = (await env.WALL.get('studio', 'json')) ?? [];
  const covered = new Set(studio.filter((x) => x.status !== 'failed').map((x) => x.when.slice(0, 10)));
  const gaps = [...Array(7)].map((_, i) => new Date(Date.now() + (i + 1) * 864e5).toISOString().slice(0, 10)).filter((d) => !covered.has(d));
  const auto = (await env.WALL.get('autopilot', 'json'))?.on === true;
  const todo = [];
  if (waiting) todo.push(`${waiting} Collaborate message(s) to answer (drafts ready)`);
  if (unsent) todo.push(`${unsent} founder thank-you(s) to send`);
  const mails = ((await env.WALL.get('opps', 'json')) ?? []).filter((o) => (o.status === 'new' && o.draft) || (o.status === 'pitched' && o.followDraft)).length;
  if (mails) notes.push(`${mails} pitch mail(s) ready in 🎯 Opportunities (tap 📧 to send)`);
  if (gaps.length && !auto) todo.push(`${gaps.length} day(s) without a post in the next week (turn Autopilot on or schedule)`);
  return { ok: !todo.length, summary: [notes.join('; '), todo.length ? `For you: ${todo.join(' · ')}` : 'Every task is covered', gaps.length && auto ? `Showrunner will fill ${gaps.length} open day(s)` : ''].filter(Boolean).join(' · ') };
};

// ---------- 🎯 Opportunity division: playlists, DJs, radio shows, curators, open calls ----------
// Scouts look outside once a week through free, official public APIs (no logins, no scraping, no Spotify, as the
// band asked). They only COLLECT leads into KV "opps"; the Opportunity desk drafts a human pitch and a person sends it.
// Never automatic messages, never paid streams or fake plays (those break every platform's rules).
const oppKey = (url) => String(url).toLowerCase().replace(/^https?:\/\/(www\.)?/, '').replace(/[?#].*$/, '').replace(/\/+$/, '');
export const addOpps = async (env, items) => {
  const list = (await env.WALL.get('opps', 'json')) ?? [];
  const have = new Set(list.map((o) => oppKey(o.url)));
  let added = 0;
  for (const it of items) {
    if (!it?.url || /spotify/i.test(it.url) || have.has(oppKey(it.url))) continue;
    have.add(oppKey(it.url)); added++;
    list.push({ id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, status: 'new', found: new Date().toISOString(), ...it, title: String(it.title || '').slice(0, 140), why: String(it.why || '').slice(0, 300) });
  }
  // Keep the pipeline small: everything you worked on, plus the newest leads
  const keep = list.filter((o) => o.status !== 'new').concat(list.filter((o) => o.status === 'new').slice(-200));
  await env.WALL.put('opps', JSON.stringify(keep.slice(-400)));
  return added;
};
export const OPP_QUERIES = ['christian metal', 'christian rock', 'metalcore', 'nu metal', 'alternative metal', 'worship rock', 'romanian rock', 'post hardcore', 'christian hardcore', 'gothic rock'];
const weekQueries = (n) => { const w = Math.floor(Date.now() / 6048e5); return [...Array(n)].map((_, i) => OPP_QUERIES[(w * n + i) % OPP_QUERIES.length]); };
// 🎧 Playlist scout: public Deezer playlists in our genres, made by real listeners/curators (Deezer's public API, no key)
const playlistScout = async (env) => {
  const items = [];
  for (const q of weekQueries(3)) {
    try {
      for (const p of (await getJson(`https://api.deezer.com/search/playlist?q=${encodeURIComponent(q)}&limit=25`))?.data ?? []) {
        if ((p.nb_tracks ?? 0) < 15 || /deezer/i.test(p.user?.name ?? '')) continue; // active, independent curators only
        items.push({ kind: 'playlist', platform: 'Deezer', title: p.title, url: p.link, who: p.user?.name, contact: p.user?.id ? `https://www.deezer.com/profile/${p.user.id}` : '', why: `${p.nb_tracks} tracks, "${q}"` });
        if (items.length >= 12) break;
      }
    } catch { /* next week */ }
  }
  const added = await addOpps(env, items);
  return { ok: true, summary: added ? `${added} new playlist(s) in our genres: see 🎯 Opportunities` : 'No new playlists this week' };
};
// 🎚️ DJ scout: radio shows and DJ mixes on Mixcloud that play our genres (Mixcloud's public API, no key)
const djScout = async (env) => {
  const items = []; const seenDj = new Set();
  for (const q of weekQueries(3)) {
    try {
      for (const c of (await getJson(`https://api.mixcloud.com/search/?q=${encodeURIComponent(q)}&type=cloudcast&limit=20`))?.data ?? []) {
        const dj = c.user?.url; if (!dj || seenDj.has(dj)) continue; seenDj.add(dj);
        items.push({ kind: 'dj', platform: 'Mixcloud', title: `${c.user.name}: ${c.name}`, url: dj, who: c.user.name, why: `Plays "${q}" shows/mixes` });
        if (items.length >= 10) break;
      }
    } catch { /* next week */ }
  }
  const added = await addOpps(env, items);
  return { ok: true, summary: added ? `${added} new DJ/radio show(s) to pitch: see 🎯 Opportunities` : 'No new DJs this week' };
};
// 📡 Social scout: public Bluesky posts where curators, zines and radio hosts announce open submissions
const socialScout = async (env) => {
  const items = [];
  const qs = ['"submissions open" metal', '"playlist submissions" rock', '"send me your music" metal', '"christian metal" playlist'];
  const w = Math.floor(Date.now() / 6048e5);
  for (const q of [0, 1, 2].map((i) => qs[(w + i) % qs.length])) {
    try {
      for (const p of (await getJson(`https://public.api.bsky.app/xrpc/app.bsky.feed.searchPosts?q=${encodeURIComponent(q)}&limit=15&sort=latest`))?.posts ?? []) {
        const h = p.author?.handle; const rkey = String(p.uri || '').split('/').pop();
        if (!h || same(h.split('.')[0]) || !rkey) continue;
        const text = String(p.record?.text || '').replace(/\s+/g, ' ');
        items.push({ kind: 'open call', platform: 'Bluesky', title: `${p.author.displayName || h}: ${text.slice(0, 90)}`, url: `https://bsky.app/profile/${h}/post/${rkey}`, who: h, why: `Post matching ${q}` });
        if (items.length >= 10) break;
      }
    } catch { /* Bluesky search may need a login some weeks: fine */ }
  }
  const added = await addOpps(env, items);
  return { ok: true, summary: added ? `${added} open call(s) for submissions: see 🎯 Opportunities` : 'No new open calls this week' };
};
// 📇 Contact finder (weekly): for leads with a website, reads ONLY the page the outlet itself published (contact or
// submission page) and keeps a published e-mail address meant for music submissions, with its source. Respects
// robots.txt, never social profiles, never bought or scraped lists, never personal addresses guessed.
const pageText = async (url) => {
  const r = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'text/html' }, signal: AbortSignal.timeout(12000), redirect: 'follow' });
  return r.ok ? (await r.text()).slice(0, 300000) : '';
};
export const pickEmail = (html, host) => {
  const found = [...new Set((String(html).replace(/&#64;|\s*\[at\]\s*|\s*\(at\)\s*/gi, '@').match(/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/gi) ?? []).map((x) => x.toLowerCase()))]
    .filter((x) => !/\.(png|jpe?g|gif|webp|svg)$/.test(x) && !/noreply|no-reply|example\.|sentry|wixpress|privacy|gdpr|abuse|webmaster/.test(x));
  const score = (x) => (/(submi|music|airplay|promo|radio|press|demo|review|playlist|booking)/.test(x) ? 3 : 0) + (host && x.endsWith(host.replace(/^www\./, '')) ? 2 : 0) + (/^(info|contact|hello|editor)/.test(x) ? 1 : 0);
  return found.sort((a, b) => score(b) - score(a))[0] || '';
};
const contactFinder = async (env) => {
  const list = (await env.WALL.get('opps', 'json')) ?? [];
  const todo = list.filter((o) => !o.email && !o.contactTried && o.status !== 'no' && /^https:\/\//.test(o.url) && !/deezer|mixcloud|bsky\.app|bandcamp\.com|submithub|groover|songtradr|pond5|ko-fi|youtube|google|workers\.dev/.test(o.url)).slice(0, 3);
  let got = 0;
  for (const o of todo) {
    o.contactTried = new Date().toISOString();
    try {
      const u = new URL(o.url);
      const robots = await pageText(`${u.origin}/robots.txt`).catch(() => '');
      const star = robots.split(/user-agent:\s*\*/i)[1]?.split(/user-agent:/i)[0] ?? '';
      if (/disallow:\s*\/\s*$/im.test(star)) continue; // the site asks bots to stay out: respect it
      const email = pickEmail(await pageText(o.url), u.hostname);
      if (email) { o.email = email; o.emailSource = o.url; got++; }
    } catch { /* site down: try another lead next week */ }
  }
  if (todo.length) await env.WALL.put('opps', JSON.stringify(list));
  return { ok: true, summary: todo.length ? `Checked ${todo.length} outlet page(s), found ${got} published submission address(es)` : 'No leads to check this week' };
};
// Evergreen leads from the research (products/research/growth-resources.md): added once, worked through over time
export const OPP_SEEDS = [
  ['radio', 'TheBlast.FM (Christian rock/metal radio)', 'https://www.theblast.fm/home/criteria-for-adding-music-to-theblast-fm/', 'Email airplay@theblast.fm with a link to one song, no attachments', 'airplay@theblast.fm'],
  ['radio', 'DOC Radio', 'https://www.docradio.org/christian-bands-and-artists-links.html', 'Email songs + bio (+ ISRC) to hello@docradio.org', 'hello@docradio.org'],
  ['radio', 'Dead To Self Radio', 'https://deadtoselfradio.com/about_d2s.php', '24/7 Christian rock and metal, supports independents'],
  ['radio', 'Solid Rock Radio', 'https://solidrockradio.org/about-us', 'Plays emerging independent artists'],
  ['radio', 'ChristianHardRock.Net', 'https://christianhardrock.net/about.php', 'Christian hard rock and metal channel'],
  ['radio', 'Pariah Rocks indie airplay', 'https://pariahrocks.com/indie', 'Indie airplay form'],
  ['radio', 'Radio Barikada (Romania)', 'mailto:contact@radiobarikada.ro', 'Romanian online rock radio', 'contact@radiobarikada.ro'],
  ['media', 'Metal Insider "Amplified"', 'https://metalinsider.net/columns/metal-insider-wants-your-band-to-get-amplified', 'Bio, photo, links to tips@metalinsider.com', 'tips@metalinsider.com'],
  ['media', 'Heaven\'s Metal Magazine compilation', 'https://heavensmetalmagazine.com/?p=17966', 'Open call for heavy Christian tracks'],
  ['media', 'Archaic Metallurgy', 'https://www.archaicmetallurgy.com/contact.php', 'Reviews every release received'],
  ['media', 'Ever Metal', 'https://www.ever-metal.com/contact-me/', 'Email submissions'],
  ['playlist', 'Bandcamp editorial pitch', 'https://get.bandcamp.help/en/articles/15263205-how-can-i-be-featured-on-bandcamp', 'Pitch a private pre-release about 2 months ahead (needs Bandcamp)'],
  ['playlist', 'SubmitHub (free standard credits)', 'https://www.submithub.com', 'Blogs, YouTube channels, playlists; SoundCloud/YouTube links'],
  ['playlist', 'Groover metal curators', 'https://groover.co/en/influencer/list/tags/metal/4/', 'About €2 per curator, reply guaranteed in 7 days'],
  // Funding the band can do from home with what already exists (no travel, no live contests for now)
  ['funding', 'Songtradr (sync licensing, free, non-exclusive)', 'https://www.songtradr.com', 'Upload existing songs + instrumentals; earns when used in videos, ads, games'],
  ['funding', 'Pond5 music contributor (free, non-exclusive)', 'https://www.pond5.com', 'Sell existing tracks as stock music'],
  ['funding', 'Bandcamp artist account', 'https://bandcamp.com/artists', 'Sell songs, the wallpaper pack and later The Debt Book; Bandcamp Fridays'],
  ['funding', 'Ko-fi shop + memberships', 'https://ko-fi.com/manage/shop', 'Sell the wallpaper pack and monthly founder memberships (PayPal works)'],
  ['funding', 'YouTube Partner Program', 'https://support.google.com/youtube/answer/72851', 'Shorts + videos toward monetisation, fan funding (Super Thanks)'],
  ['funding', 'AFCN music projects (online project)', 'https://www.afcn-proiecte.ro', 'Fund an online project (album, app, videos); needs an asociație partner'],
  ['funding', 'Sponsors: Christian and music brands', 'https://bleedingdebts316.com/en/collaborate/', 'Pitch small sponsors for the new songs and the live site (gear, strings, faith brands)'],
];
// 🎯 Opportunity desk (weekly, AI): drafts 2 human pitches for the best new leads, flags deadlines. You send them.
const oppDesk = async (env) => {
  if (!(await env.WALL.get('opps-seeded'))) {
    await addOpps(env, OPP_SEEDS.map(([kind, title, url, why, email]) => ({ kind, platform: 'research', title, url, why, ...(email ? { email } : {}) })));
    await env.WALL.put('opps-seeded', '1');
  }
  const list = (await env.WALL.get('opps', 'json')) ?? [];
  const order = ['funding', 'grant', 'radio', 'open call', 'playlist', 'dj', 'media'];
  const next = list.filter((o) => o.status === 'new' && !o.draft).sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind)).slice(0, 3);
  if (next.length && env.AI) {
    const { outreach } = await import('./fans.js');
    for (const o of next) {
      const ask = { playlist: 'ask them to consider one song for their playlist (offer the private link, thank them either way)', dj: 'ask the DJ/host to consider one song for a show and offer a short station ID or interview', radio: 'ask for airplay consideration of one song and offer a short interview', 'open call': 'answer their open call for submissions with one song', media: 'pitch the story for a feature or review', funding: 'a short, honest sponsor or partnership ask with value first (reach on Facebook/Instagram/Bluesky, the 10 December launch, our own app); if it is a platform sign-up, write the 2-line artist bio to use there instead', grant: 'ask a short question about eligibility for a duo' }[o.kind] || 'one clear ask';
      try { o.draft = await outreach(env, { kind: `${o.kind} pitch on ${o.platform}`, target: o.who || o.title, notes: `${ask}. Context: ${o.title}. ${o.why}. Use YouTube, Bandcamp, SoundCloud or website links only, never Spotify. Launch of our own app and site: 10 December 2026.`, lang: 'en' }); } catch { /* next week */ }
    }
  }
  // One polite follow-up 10 days after you pitched (never more than one: no nagging)
  const due = list.filter((o) => o.status === 'pitched' && o.followUp && !o.followDraft && Date.parse(o.followUp) <= Date.now()).slice(0, 2);
  if (due.length && env.AI) {
    const { outreach } = await import('./fans.js');
    for (const o of due) { try { o.followDraft = await outreach(env, { kind: `one short, friendly follow-up to an earlier ${o.kind} pitch (they did not answer yet; no pressure, thank them for their time, it is fine if it is not a fit)`, target: o.who || o.title, notes: o.title, lang: 'en' }); } catch { /* tomorrow */ } }
  }
  if (next.length || due.length) await env.WALL.put('opps', JSON.stringify(list));
  const fresh = list.filter((o) => o.status === 'new').length;
  const pitched = list.filter((o) => o.status === 'pitched').length;
  const won = list.filter((o) => o.status === 'won').length;
  return { ok: true, summary: `📬 ${list.filter((o) => o.draft && o.status === 'new').length + list.filter((o) => o.followDraft && o.status === 'pitched').length} mail(s) ready to send (one tap each) · ${fresh} lead(s) waiting · ${pitched} pitched · ${won} won 🎉` };
};

// 🔌 Connection doctor (daily): tests every social account the Studio posts to, repairs what it can by itself (Threads
// key renewal) and, when only the band can fix something, flags it ONLY if a post is at risk, with one clear step.
export const FIXES = {
  facebook: 'Facebook/Instagram key expired or invalid: open Graph API Explorer, tap Generate Access Token, copy it and paste it in the admin page → Studio → 🔑 Paste a new key (the hive makes it permanent; META_PAGE_TOKEN). https://developers.facebook.com/tools/explorer',
  bluesky: 'Bluesky login failed: make a new app password (Bluesky → Settings → Privacy and security → App passwords) and paste it in admin → Studio → 🔑 Paste a new key. https://bsky.app/settings/app-passwords',
  threads: 'Threads key invalid: Meta app → Use cases → Access the Threads API → Customize → Settings → User Token Generator → Generate → Copy (starts with TH), then paste it in admin → Studio → 🔑 Paste a new key. https://developers.facebook.com/apps',
  telegram: 'Telegram failed: check the bot is still an admin of the channel with "Post messages", and the secrets TELEGRAM_BOT_TOKEN / TELEGRAM_CHAT.',
  x: 'X keys rejected: developer.x.com → the app → Keys and tokens → regenerate the Access Token and Secret (Read and write), then paste the 4 keys in admin → 🔑 Keys box.',
  discord: 'Discord failed: the webhook was deleted; make a new one (channel → Edit → Integrations → Webhooks) and save it as DISCORD_WEBHOOK.',
};
// 🔌 Connection health (daily, read-only, official endpoints only): Facebook/Instagram /me (+ debug_token for the key's
// expiry), Threads /me (after the logged renewal), Bluesky createSession + getSession, X /2/users/me, Telegram, Discord.
// Up to 12 requests (TEAM cost). Where the API returns an expiry it is stored; within RECONNECT_DAYS of it the account
// gets reconnect: true (red "Reconnect" in the admin Studio and a Support desk card).
export const RECONNECT_DAYS = 10;
export const expiryState = (dates, now = Date.now()) => {
  const t = dates.filter((d) => d && d !== 'never').map((d) => Date.parse(d)).filter(Number.isFinite).sort((a, b) => a - b)[0];
  if (!t) return {};
  const daysLeft = Math.floor((t - now) / 864e5);
  return { expires: new Date(t).toISOString(), daysLeft, ...(daysLeft <= RECONNECT_DAYS ? { reconnect: true } : {}) };
};
const connector = async (env) => {
  const { metaInfo } = await import('./meta.js');
  const { bskyConnected, bskyHealth } = await import('./bluesky.js');
  const { threadsConnected, threadsInfo, refreshThreadsLogged, threadsExpiry } = await import('./threads.js');
  const { xConnected, xInfo } = await import('./x.js');
  const ch = await import('./channels.js');
  const report = {}; let crash = null;
  // The report is ALWAYS stored (KV "connections": Support desk cards, the Studio's Reconnect button, canComment), even
  // when a check or the Composio lookup crashes midway: whatever was found so far is kept, with the crash named.
  try {
  const checks = {
    facebook: env.META_PAGE_TOKEN && (async () => { const m = await metaInfo(env); if (m?.canPost === false) throw new Error(`Cannot post. Missing: ${m.missing.join(', ')}. Generate a new key in Graph API Explorer with these ticked.`); if (!m?.igUser) throw new Error('Instagram is not linked to the Page'); return { who: `${m.pageName} + @${m.igUser}`, canComment: m.canComment === true, ...expiryState([m.expires, m.dataExpires]) }; }),
    bluesky: bskyConnected(env) && (async () => (await bskyHealth(env)).who),
    // the Threads renewal is no longer swallowed: a failure is recorded (KV "threads-refresh") and shown here
    threads: threadsConnected(env) && (async () => { const rf = await refreshThreadsLogged(env); const me = await threadsInfo(env); return { who: `@${me.username}`, ...expiryState([await threadsExpiry(env)]), ...(rf.ok ? {} : { refreshError: rf.error }) }; }),
    // X's free plan rate-limits /2/users/me hard: a 429 means "try later", not "disconnected"
    x: xConnected(env) && (async () => { try { return `@${(await xInfo(env)).username || 'connected'}`; } catch (e) { if (e.status === 429 || /\b429\b|too many requests|rate.?limit/i.test(String(e?.message))) return { who: 'rate limited by X, try later', rateLimited: true }; throw e; } }),
    telegram: ch.telegramConnected(env) && (async () => (await ch.telegramInfo(env)).channel),
    discord: ch.discordConnected(env) && (async () => (await ch.discordInfo(env)).name),
  };
  // 🔌 Composio first: the platforms it keeps connected are checked there, not with the old per-platform keys
  const cz = await import('./composio.js');
  if (cz.composioOn(env)) {
    try {
      const acc = await cz.accounts(env, true);
      for (const [p, tk] of Object.entries(cz.COMPOSIO_PLATFORMS)) {
        if (acc[tk]) { report[p] = { ok: true, who: 'via Composio' }; checks[p] = null; if (p === 'instagram') checks.facebook = acc.facebook ? null : checks.facebook; }
        else report[p] = { ok: false, error: `${p} is not connected in Composio`, fix: `Connect ${p} once in Composio: ${cz.CONNECT_URL(tk)} (then it stays connected)` };
      }
      if (acc.facebook) checks.facebook = null;
    } catch (e) { report.composio = { ok: false, error: String(e?.message || e).slice(0, 160), fix: 'The Composio key stopped working: paste a new one in 🔑 Connections and keys (admin page, top).' }; }
  }
  for (const [p, fn] of Object.entries(checks)) {
    if (!fn) continue;
    try { const v = await fn(); report[p] = { ok: true, ...(typeof v === 'string' ? { who: v } : v), ...(v?.reconnect ? { fix: FIXES[p] } : {}) }; } catch (e) { report[p] = { ok: false, error: String(e?.message || e).slice(0, 160), fix: FIXES[p] }; }
  }
  } catch (e) { crash = `The connection check crashed midway: ${String(e?.message || e).slice(0, 120)}`; } // not an account: never a "Reconnect" card
  finally { await env.WALL.put('connections', JSON.stringify({ date: new Date().toISOString(), report, ...(crash ? { crash } : {}) })); }
  // Posts at risk: queued items in the next 48 h (or waiting) that use a broken platform (instagram rides on facebook's key)
  const studio = (await env.WALL.get('studio', 'json')) ?? [];
  const soon = studio.filter((x) => x.status === 'queued' && Date.parse(x.when) < Date.now() + 48 * 36e5);
  const broken = Object.keys(report).filter((p) => !report[p].ok);
  const viaC = Object.keys((await import('./composio.js')).COMPOSIO_PLATFORMS);
  const atRisk = broken.filter((p) => soon.some((x) => x.platforms.includes(p) || (p === 'facebook' && x.platforms.includes('instagram') && !report.instagram?.ok) || (p === 'composio' && x.platforms.some((q) => viaC.includes(q)))));
  const okList = Object.keys(report).filter((p) => report[p].ok);
  const expiring = Object.keys(report).filter((p) => report[p].ok && report[p].reconnect);
  const soonNote = expiring.length ? `⏳ Reconnect soon: ${expiring.map((p) => `${p} key expires in ${report[p].daysLeft} day(s)`).join(', ')}. ${expiring.map((p) => report[p].fix || FIXES[p] || '').join(' · ')}` : '';
  // both are reported: posts at risk first, then keys about to expire
  if (atRisk.length) return { ok: false, summary: `⚠️ Posts at risk. ${atRisk.map((p) => report[p]?.fix || FIXES[p]).join(' · ')} (Waiting posts are kept and go out after the fix, up to a day late.)${soonNote ? ` ${soonNote}` : ''}`, report };
  if (expiring.length) return { ok: false, summary: soonNote, report };
  return { ok: !crash, summary: (crash ? `⚠️ ${crash} · ` : '') + `${okList.length ? `✅ ${okList.join(', ')}` : 'No accounts connected'}${broken.length ? ` · ⚪ ${broken.join(', ')} broken (no post at risk yet)` : ''}`, report };
};

// 🛟 Support desk (every shift, no outside requests): gathers every situation where the band would otherwise have to
// step in, repairs what it can by itself, and turns the rest into short step-by-step cards (admin page, top).
// Prevention list: broken accounts, failed or stuck posts, missing media, an empty queue, paused bots, storage,
// expiring keys, the launch date. Claude reads the same cards ("fix what support found").
// 🩺 Healer (last in every shift, no outside requests): examines every bot that reported a problem and treats it.
// - temporary (timeout, rate limit, quota, network): the bot re-runs at the very next shift (at most 2 tries in a row);
// - connection (expired/invalid key, not connected): left to the 🛟 Support desk's one-tap fix cards;
// - code crash (a real bug): one repair job on the 🤖 Claude desk with the error (once per distinct error);
// - quality (a bot below its standard 3 shifts running): a desk job to improve it.
// It keeps a record (KV "healer") of patients and of bots healed since the last shift: shown on the admin page.
export const diagnose = (r = {}) => {
  const t = String(r.summary || '');
  if (/timeout|timed out|\b429\b|rate.?limit|quota|\b50[234]\b|network|fetch failed|temporar|unavailable|try again|tools failed|econn|socket|overloaded/i.test(t)) return 'temporary';
  if (/expired|invalid|not connected|disconnected|\bkey\b|token|permission|unauthori[sz]ed|\b40[13]\b|reconnect|missing:/i.test(t)) return 'connection';
  if ((r.crashes ?? 0) > 0 || /typeerror|referenceerror|syntaxerror|is not a function|cannot read prop|undefined/i.test(t)) return 'code';
  return 'quality';
};
const healer = async (env, results) => {
  const before = (await env.WALL.get('healer', 'json')) ?? { patients: [] };
  const sick = Object.entries(results).filter(([name, r]) => name !== 'healer' && r && r.ok === false);
  const patients = [];
  const { deskAdd } = await import('./desk.js');
  const { MESSENGERS } = await import('./growth.js');
  for (const [name, r] of sick) {
    const kind = diagnose(r);
    let action;
    if (kind === 'temporary') {
      const tries = r.retries ?? 0;
      if (tries < 2) { results[name] = { ...r, retryNow: true, retries: tries + 1 }; action = `re-runs next shift (try ${tries + 1} of 2)`; }
      else { action = 'still failing after 2 retries: sent to the Claude desk'; await deskAdd(env, `🩺 Healer: the ${name} bot keeps failing with a temporary-looking error after 2 retries: "${String(r.summary).slice(0, 200)}". Check the cause (quota, outside service), fix and ship.`, 'healer', `healer-${name}-${new Date().toISOString().slice(0, 10)}`); }
    } else if (kind === 'connection') action = 'needs the band: one-tap fix card on the Support desk';
    else if (kind === 'code') { action = 'code repair job filed on the Claude desk'; await deskAdd(env, `🩺 Healer: the ${name} bot crashed: "${String(r.summary).slice(0, 240)}". Reproduce with npm run check:worker, fix at the source, add a check, ship.`, 'healer', `healer-${name}-${String(r.summary).replace(/[^a-z]/gi, '').slice(0, 40)}`); }
    else if (MESSENGERS.has(name)) continue; // it has a card for the band: a message, not an illness
    else {
      const was = before.patients.find((p) => p.bot === name);
      const shifts = (was?.shifts ?? 0) + 1;
      action = shifts >= 3 ? 'below standard 3 shifts in a row: improvement job on the Claude desk' : `watching (shift ${shifts} of 3)`;
      if (shifts === 3) await deskAdd(env, `🩺 Healer: the ${name} bot has been below its standard for 3 shifts: "${String(r.summary).slice(0, 200)}". Improve it, add a check, ship.`, 'healer', `healer-${name}-quality`);
      patients.push({ bot: name, kind, action, shifts, summary: String(r.summary).slice(0, 140) }); continue;
    }
    patients.push({ bot: name, kind, action, summary: String(r.summary).slice(0, 140) });
  }
  const healed = before.patients.map((p) => p.bot).filter((b0) => results[b0]?.ok);
  await env.WALL.put('healer', JSON.stringify({ at: new Date().toISOString(), patients, healed }));
  const count = (k) => patients.filter((p) => p.kind === k).length;
  return { ok: true, summary: patients.length ? `🩺 ${patients.length} patient(s): ${count('temporary')} retried, ${count('connection')} need a key, ${count('code')} code job(s), ${count('quality')} watched${healed.length ? `; healed since last shift: ${healed.join(', ')}` : ''}` : `🩺 All bots healthy${healed.length ? `; healed since last shift: ${healed.join(', ')}` : ''}`, patients: patients.length };
};
const supportDesk = async (env, results) => {
  const cards = []; const fixed = [];
  const add = (level, title, steps, link) => cards.push({ level, title, steps, ...(link ? { link } : {}) });
  const now = Date.now();
  // 1) Accounts (from the Connection doctor)
  const connAll = (await env.WALL.get('connections', 'json')) ?? {};
  const conn = connAll.report ?? {};
  // a crashed connection check is a hive problem, not a disconnected account: its own card, no "Reconnect"
  if (connAll.crash) add('soon', 'Connection check crashed', [connAll.crash, 'The accounts it did check are listed; tell Claude "fix what support found" if it repeats.']);
  for (const [p, r] of Object.entries(conn)) if (!r.ok) add('now', `${p} is disconnected`, [FIXES[p] || 'Reconnect the account', `Error: ${r.error}`], 'admin:keys-box');
  else if (r.reconnect) add('now', `${p} key expires in ${r.daysLeft} day(s): reconnect`, [FIXES[p] || 'Reconnect the account', `Expires: ${String(r.expires).slice(0, 10)}`], 'admin:keys-box');
  // a Threads renewal that failed (it used to be swallowed): the old key keeps working until it expires
  const thr = await env.WALL.get('threads-refresh', 'json');
  if (env.THREADS_TOKEN && thr?.ok === false) add('soon', 'Threads key renewal failed', [`Error: ${thr.error}`, 'The hive retries daily; if it keeps failing, tap 🔗 Connect Threads (admin page) before the key runs out.'], 'admin:keys-box');
  // 2) Posts: re-queue failed ones once the account works again (within a day), flag stuck or media-less ones
  const studio = (await env.WALL.get('studio', 'json')) ?? [];
  let touched = false;
  for (const it of studio) {
    if (it.status === 'failed' && now - Date.parse(it.when) < 24 * 36e5) {
      const bad = it.platforms.filter((p) => !it.results?.[p]?.ok && !it.results?.[p]?.skipped);
      if (bad.every((p) => conn[p === 'instagram' ? 'facebook' : p]?.ok)) { for (const p of bad) delete it.results[p]; it.status = 'queued'; touched = true; fixed.push(`re-queued “${it.text.split('\n')[0].slice(0, 40)}”`); }
      else add('now', 'A post failed', [`“${it.text.split('\n')[0].slice(0, 60)}”: ${bad.map((p) => `${p}: ${it.results?.[p]?.error || 'error'}`).join(' · ')}`, 'Fix the account (card above) and the Support desk re-queues it automatically.']);
    }
    const id = String(it.media?.url || '').match(/\/api\/studio-media\/([a-z0-9]+)$/)?.[1];
    if (it.status === 'queued' && id && Date.parse(it.when) - now < 72 * 36e5 && !(await env.WALL.getWithMetadata(`smedia:${id}`)).metadata) {
      add('now', 'A scheduled post lost its video/photo', [`“${it.text.split('\n')[0].slice(0, 60)}” on ${it.when.slice(0, 10)}`, 'Open the Studio, remove it and add it again with the media (or tell Claude).']);
    }
  }
  if (touched) await env.WALL.put('studio', JSON.stringify(studio));
  // 3) Runway: days ahead with a post
  const auto = (await env.WALL.get('autopilot', 'json'))?.on === true;
  const ahead = new Set(studio.filter((x) => x.status === 'queued').map((x) => x.when.slice(0, 10)));
  const days = [...Array(3)].map((_, i) => new Date(now + (i + 1) * 864e5).toISOString().slice(0, 10)).filter((d) => !ahead.has(d)).length;
  if (days && !auto) add('soon', `${days} of the next 3 days have no post`, ['Turn on 🎬 Autopilot in the Studio, or schedule posts.']);
  // 4) Paused or failing bots (circuit breaker)
  for (const [k, r] of Object.entries(results)) if (r?.pausedUntil && Date.parse(r.pausedUntil) > now) {
    add('soon', `Bot ${k} is paused after repeated errors`, [String(r.summary).slice(0, 160), 'Filed on the 🤖 Claude desk: Claude picks it up on its next visit.']);
    // a bot that keeps failing is a code problem: hand it to Claude (once per bot per day)
    try { const { deskAdd } = await import('./desk.js'); await deskAdd(env, `Hive bot "${k}" is paused after repeated errors. Last result: ${String(r.summary).slice(0, 300)}. Find the cause in worker/bots.js and fix it.`, 'support desk', `bot-${k}-${new Date(now).toISOString().slice(0, 10)}`); } catch { /* the card above still tells the band */ }
  }
  // 5) Keys that expire: the Threads key renews itself; warn if renewal has not happened for 50 days
  const th = await env.WALL.get('threads-token', 'json');
  if (env.THREADS_TOKEN && th?.at && now - Date.parse(th.at) > 50 * 864e5) add('soon', 'The Threads key has not renewed for 50 days', ['Paste a fresh Threads key in 🔑 Paste a new key before day 60.']);
  // 6) Storage (free plan: 1 GB)
  const used = Number(String(results.janitor?.summary || '').match(/about (\d+) MB/)?.[1] || 0);
  if (used > 800) add('soon', `Storage is ${used} MB of 1024 MB`, ['Remove old videos in the Studio/posts, or tell Claude to clean up published Reel files.']);
  // 7) Launch readiness
  const launch = await env.WALL.get('launch', 'json');
  if (launch?.date) { const left = Math.ceil((Date.parse(launch.date) - now) / 864e5); if (left >= 0 && left <= 3) add('info', `Launch in ${left} day(s): ${launch.title}`, ['Check the site on your phone, pin the launch post, reply to every comment that day.']); }
  await env.WALL.put('support', JSON.stringify({ date: new Date().toISOString(), cards, fixed }));
  const urgent = cards.filter((c) => c.level === 'now').length;
  return { ok: !urgent, summary: `${urgent ? `🛟 ${urgent} thing(s) need you now` : '🛟 Nothing needs you'}${cards.length - urgent ? ` · ${cards.length - urgent} for later` : ''}${fixed.length ? ` · fixed by itself: ${fixed.join(', ')}` : ''}`, cards };
};

// 🧠 Strategist (daily): reads the day's real signals (engagement, best post, hook scores, the launch countdown)
// and DECIDES one focus for today that every writer bot follows. Bounded and safe: it steers content emphasis only,
// never spends money, never posts or contacts anyone by itself. Saved to KV "strategy" and shown on the admin page.
const strategist = async (env, health, results) => {
  const signals = (await env.WALL.get('signals', 'json')) ?? {};
  const hook = results.hookLab?.summary || '';
  const launch = await env.WALL.get('launch', 'json');
  const days = launch ? Math.ceil((Date.parse(launch.date) - Date.now()) / 864e5) : null;
  const note = (await env.WALL.get('council-note')) || '';
  const fallback = days != null && days >= 0
    ? `Today: everything points to the ${days}-day countdown to 10 December. Lead with the launch, one clear call to action (install / join The Debt Collectors), and the hook format that scored best.`
    : 'Today: lead with the band story and the heaviest 10 seconds, one clear call to action, reply to every comment.';
  let focus = fallback;
  if (env.AI) {
    try {
      const out = await env.AI.run('@cf/meta/llama-3.1-8b-instruct-fast', {
        messages: [
          { role: 'system', content: 'You are the daily strategist for an independent Christian metal band (two guys, Romania, no label) whose own app and site went live on 10 December 2026 (today is ' + new Date().toISOString().slice(0, 10) + '; never call the launch upcoming). In ONE sentence (max 35 words), decide today\'s single content focus based on the data. Be concrete and honest: no invented numbers, no money spend, no cold outreach. Favour what is already working.' },
          { role: 'user', content: `Signals: ${signals.posts || 0} posts, ${signals.reactions || 0} reactions, ${signals.comments || 0} comments. Best post: ${signals.best || 'n/a'}. Hooks: ${hook}. ${days != null && days >= 0 ? `Days to launch: ${days}.` : 'The site is live.'} Band direction: ${note || 'none'}.` },
        ],
        max_tokens: 90, temperature: 0.6,
      });
      const t = String(out?.response ?? '').trim().replace(/^["“]|["”]$/g, '');
      if (t.length > 25) focus = t;
    } catch { /* fallback */ }
  }
  await env.WALL.put('strategy', JSON.stringify({ date: new Date().toISOString(), focus, days }));
  return { ok: true, summary: focus };
};

// ---------- the shift scheduler: the hive ----------
// Like a beehive: 👑 the Council and the band set direction; 🛡️ guards defend; 🔧 workers maintain; 🔎 scouts look
// outside (rarely); 🌸 nurses care for the community. Cloudflare wakes the hive every 8 hours (wrangler.jsonc). Each bot has a cooldown (it rests until it is due
// again) and a request cost; a shift never spends more than BUDGET requests (the free plan allows 50 per run).
// Bots that touch other websites have long cooldowns; bots that only look at the site itself can run every shift.
export const BUDGET = 40;
export const TEAM = [
  // name, cooldown (hours), cost (requests), touches other websites?
  ['doctor', 24, 15, false], ['linkKeeper', 168, 15, true], ['scout', 720, 4, true], ['herald', 8, 2, true],
  ['guard', 8, 0, false], ['sweeper', 8, 5, false], ['janitor', 24, 0, false], ['examiner', 168, 3, false], ['domLab', 24, 6, false],
  ['planner', 168, 1, false], ['analyst', 24, 0, false], ['showWatcher', 24, 0, false], ['anniversary', 24, 0, false],
  ['trainer', 168, 0, false], ['sentry', 24, 2, false], ['seoAuditor', 24, 3, false], ['backup', 168, 0, false],
  ['updater', 168, 4, true], ['sentinel', 24, 8, false], ['consul', 168, 1, false], ['allies', 168, 2, true],
  ['mergeWatch', 8, 8, false], ['improver', 24, 3, false], ['curator', 24, 2, false], ['listener', 168, 2, false], ['optimiser', 24, 6, false], ['medic', 8, 1, false], ['promoter', 24, 6, false], ['learner', 24, 6, true], ['trendScout', 24, 4, true], ['notionReader', 24, 8, true], ['seasonPlanner', 168, 3, true], ['tester', 24, 4, false], ['purifier', 168, 0, false], ['pressDesk', 168, 3, false],
  ['healer', 8, 0, false], ['promptCoach', 168, 1, false], ['workerBee', 8, 2, false], ['courier', 8, 15, true], ['showrunner', 24, 1, false], ['hookLab', 168, 2, false], ['foreman', 24, 2, false],
  ['playlistScout', 168, 3, true], ['djScout', 168, 3, true], ['socialScout', 168, 3, true], ['oppDesk', 24, 3, false], ['contactFinder', 168, 6, true], ['connector', 24, 12, true], ['supportDesk', 8, 1, false], ['strategist', 24, 2, false], ['fixer', 8, 0, false], ['growth', 24, 0, false],
  ['meshWatch', 8, 3, true],
  ['hunter', 168, 3, true], // 🏹 public reference watch → desk findings (worker/hunter.js)
];

export const runBots = async (env, origin, { domChat, health = {}, force = false, spent = 0, runChecks, deps = {} } = {}) => {
  if (!env.WALL) return null;
  // One copy of the Studio queue per run: the Courier, Promoter and Showrunner all rewrite it, and KV may serve a read
  // from before this run's own write, which would undo the Courier's results and post again. Reads of 'studio' see the
  // last write of this run.
  const kv = env.WALL, mem = new Map();
  env = { ...env, WALL: { ...kv, get: (k, t) => (mem.has(k) ? Promise.resolve(t === 'json' ? JSON.parse(mem.get(k)) : mem.get(k)) : kv.get(k, t)), put: (k, v, o) => { if (k === 'studio') mem.set(k, v); return kv.put(k, v, o); }, delete: kv.delete.bind(kv), list: kv.list.bind(kv), getWithMetadata: kv.getWithMetadata.bind(kv) } };
  const asset = (p) => env.ASSETS.fetch(new Request(new URL(p, origin)));
  const ids = (await env.WALL.get('index', 'json')) ?? [];
  const prev = (await env.WALL.get('bots', 'json')) ?? { results: {} };
  const results = { ...prev.results };
  const jobs = {
    doctor: () => (runChecks ? runChecks(env, origin, { links: false }).then((r) => ({ ok: r.status !== 'problems', summary: `Site check: ${r.status} (pages ${r.pages}, Mr. D.O.M. ${r.dom})` })) : { ok: true, summary: 'Skipped' }),
    linkKeeper: () => (runChecks ? runChecks(env, origin, { links: true }).then((r) => ({ ok: r.status !== 'problems', summary: `Profile links: ${r.links} working` })) : { ok: true, summary: 'Skipped' }),
    scout: () => scout(health), herald: () => herald(env, asset, health, origin), guard: () => guard(env, ids),
    sweeper: () => sweeper(env, ids, results.sweeper?.date ?? '1970'), janitor: () => janitor(env, ids),
    examiner: () => examiner(domChat, origin), domLab: () => domLab(env, domChat, origin), planner: () => planner(env, health, ids), analyst: () => analyst(env, ids),
    showWatcher: () => showWatcher(health), anniversary: () => anniversary(health), trainer: () => trainer(env),
    sentry: () => sentry(asset), seoAuditor: () => seoAuditor(asset, health), backup: () => backup(env, ids),
    updater: () => updater(health), sentinel: () => sentinel(asset), consul: () => council(env, results), allies: () => allies(env, health), tester: () => tester(env, origin, deps), mergeWatch: () => mergeWatch(env, origin, { lite: true }), improver: () => improver(env, origin), curator: async () => (await import('./curator.js')).curator(env, origin), listener: () => listener(env), optimiser: () => optimiser(env, origin), medic: () => medic(env), promoter: () => promoter(env, health, origin), learner: () => learner(env), trendScout: () => trendScout(env), notionReader: () => notionReader(env), seasonPlanner: () => seasonPlanner(env, health), purifier: () => purifier(env, ids), pressDesk: () => pressDesk(env, health), promptCoach: () => promptCoach(env, results), workerBee: () => workerBee(env), courier: async () => (await import('./meta.js')).courier(env), showrunner: () => showrunner(env, health, origin), hookLab: () => hookLab(env), foreman: () => foreman(env),
    healer: () => healer(env, results), playlistScout: () => playlistScout(env), djScout: () => djScout(env), socialScout: () => socialScout(env), oppDesk: () => oppDesk(env), contactFinder: () => contactFinder(env), connector: () => connector(env), supportDesk: () => supportDesk(env, results), strategist: () => strategist(env, health, results), fixer: async () => (await import('./fixer.js')).fixer(env), growth: async () => (await import('./growth.js')).growth(env), hunter: async () => (await import('./hunter.js')).hunter(env),
    meshWatch: async () => (await import('./mesh.js')).meshWatch(env, { origin }),
  };
  // Adaptive shifts: a bot that found a problem comes back sooner to verify the fix (a third of its rest, never under
  // 8 h, and never for bots that visit other websites); a bot that was calm 3 times in a row rests up to twice as long.
  // Problems go first, then the most overdue. Circuit breaker: 3 crashes in a row pause a bot for 7 days (red banner).
  const now = Date.now();
  const restHours = (name, base, ext) => {
    const r = results[name];
    // daily bots never back off when calm: the Growth bot scores every day, and the Promoter plans each day's posts
    // (27 Nov: a calm back-off doubled the Promoter to 48 h, so every other day had no posts at all, TikTok included)
    if (!r || name === 'growth' || name === 'promoter') return base;
    if (r.ok === false && !ext) return Math.max(8, Math.round(base / 3));
    if ((r.calm ?? 0) >= 3) return Math.min(base * 2, base + 168);
    return base;
  };
  const queue = TEAM.map(([name, base, cost, ext]) => {
    const r = results[name];
    const last = r?.date ? Date.parse(r.date) : 0;
    const rest = restHours(name, base, ext);
    const paused = r?.pausedUntil && Date.parse(r.pausedUntil) > now;
    // Growth scores one record per UTC day: due whenever it has not run today (a late forced run must not skip tomorrow)
    const newDay = name === 'growth' && new Date(last).toISOString().slice(0, 10) !== new Date(now).toISOString().slice(0, 10);
    const due = !paused && (force || name === 'courier' || newDay || r?.retryNow || now - last >= (rest - 0.5) * 36e5); // retryNow: the 🩺 Healer asked for a re-run // the Courier publishes at every wake-up (posting slots); others rest; half an hour of slack so 8-hour bots never skip
    return { name, cost, rest, due, urgent: r?.ok === false, overdue: now - last - rest * 36e5 };
  }).filter((q) => q.due).sort((x, y) => ((y.name === 'courier') - (x.name === 'courier')) || ((y.name === 'connector') - (x.name === 'connector')) || ((y.name === 'supportDesk') - (x.name === 'supportDesk')) || (y.urgent - x.urgent) || (y.overdue - x.overdue)); // publishing is never starved by maintenance
  queue.sort((x, y) => (x.name === 'healer') - (y.name === 'healer')); // the Healer goes last: it examines this shift's results
  for (const { name, cost, rest } of queue) {
    if (spent + cost > BUDGET) continue; // over budget: this bot waits for the next shift
    spent += cost;
    const prev = results[name] ?? {};
    try {
      const res = await jobs[name]();
      results[name] = { date: new Date().toISOString(), ...res, crashes: 0, calm: res.ok ? (prev.calm ?? 0) + 1 : 0, rest, ...(res.ok ? {} : { retries: prev.retries ?? 0 }) };
    } catch (e) {
      const crashes = (prev.crashes ?? 0) + 1;
      results[name] = {
        date: new Date().toISOString(), ok: false, crashes, calm: 0, rest,
        summary: crashes >= 3 ? `Paused for 7 days after 3 errors in a row (${String(e?.message || e).slice(0, 80)}): tell Claude "fix what the bots found"` : `Error: ${String(e?.message || e).slice(0, 100)}`,
        ...(crashes >= 3 ? { pausedUntil: new Date(now + 7 * 864e5).toISOString() } : {}),
      };
    }
  }
  await handoff(env, results);
  const out = { date: new Date().toISOString(), spent, results };
  await env.WALL.put('bots', JSON.stringify(out));
  return out;
};

// ✍️ Copywriter (on demand from the admin page): social captions for a post, EN + RO, with hashtags.
export const writeCaption = async (env, text, kind) => {
  if (!env.AI) return null;
  const out = await env.AI.run('@cf/meta/llama-3.1-8b-instruct-fast', {
    messages: [
      { role: 'system', content: `PLAYBOOK (always follow):\n${await playbook(env)}\n\n` + 'You write social media captions for Bleeding Debts 316: an independent Christian metal band from Romania, just two guys (Rush The Flow and Mr. D.I.P.), no label, making music after their day jobs. Write like a real person, not a brand: first line is a scroll-stopping hook, then one or two honest lines of story, then ONE clear call to action (listen, comment, share, install the app, or become a founder on Ko-fi). Hormozi style, honest: no fake urgency, no invented facts, dates or prices, never political. Write the caption in English, then the same in Romanian, then one line of 8 to 12 hashtags (always #bleedingdebts316 #metal #romania). Max 45 words per language, 1-3 emojis. Format exactly:\nEN: ...\nRO: ...\n#tags' },
      { role: 'user', content: `Direction from the band: ${(await env.WALL?.get('council-note')) || 'none'}. Post type: ${kind}. Post text: ${String(text || '(no text: a new clip from the band)').slice(0, 600)}` },
    ],
    max_tokens: 260, temperature: 0.8,
  });
  return String(out?.response ?? '').trim();
};
// the two planners, exported for check:worker (they must know today's date and that the launch is past)
export { council, strategist };
