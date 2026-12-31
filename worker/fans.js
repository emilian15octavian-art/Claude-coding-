// Fans 🤘: Hall of Founders (Ko-fi supporters), the next-launch countdown and share pages for news posts.
//  - POST /api/kofi                Ko-fi webhook (Ko-fi → Settings → API → Webhook URL); checked with the KOFI_TOKEN secret
//  - GET  /api/founders            public Hall of Founders (only supporters who chose "public" on Ko-fi)
//  - GET  /api/launch              next release / video / merch drop (set on the admin page)
//  - POST /api/vault               🎟️ supporters-only vault: Patreon supporters unlock it with this month's code
//  - GET  /n/<post id>             share page for a news post: preview for WhatsApp/Facebook/X, then opens the News page
//  - POST /api/fans/admin/...      admin: founders list + thank-you drafts, add a founder by hand, set the launch
// Privacy: e-mail addresses from Ko-fi are never stored; private supporters are kept without a name.
import { cleanInsights, isInsight } from './insights.js';
import { adminGate, wordFilter, publicPost, limited } from './wall.js';

// 📘 The Playbook: one living set of writing rules every writer bot follows (captions, plans, pitches, thank-yous,
// e-mails, the Council). The band edits it on the admin page; the Prompt coach bot suggests one improvement a week.
// Studio targeting fields: autoTargets (boolean, stored when the composer sends true or false; missing = keep the ticked list) and noAuto (known platform names).
const STUDIO_PLATFORMS = ['facebook', 'instagram', 'bluesky', 'threads', 'telegram', 'discord', 'x', 'tiktok', 'youtube'];
const HIVE_COMMAND = ['/api/fans/admin/tenten', '/api/fans/admin/senses', '/api/fans/admin/brand', '/api/fans/admin/hunter', '/api/fans/admin/merch'];
const targetFields = (a) => ({
  ...(a?.autoTargets === false || a?.autoTargets === true ? { autoTargets: a.autoTargets } : {}),
  ...(Array.isArray(a?.noAuto) && a.noAuto.some((p) => STUDIO_PLATFORMS.includes(p)) ? { noAuto: [...new Set(a.noAuto.filter((p) => STUDIO_PLATFORMS.includes(p)))] } : {}),
});
export const DEFAULT_PLAYBOOK = `Voice: two real guys from Romania talking, warm, honest, a bit raw. Never corporate, never hype words.
Truth: only facts from the website and the band; never invent shows, numbers, quotes, prices or promises. No fake urgency.
Structure: hook in the first line, then one short story beat, then exactly one clear call to action.
Value first: give something (free song, behind the scenes, a laugh, a verse) before asking for anything.
Faith: hope and grace, never preachy, never political, every person welcome.
Names: fans who support on Ko-fi are "founders"; the community is "The Debt Collectors".
Length: short. If a sentence does not earn its place, cut it.
Hooks: one idea in plain words that anyone understands in under 2 seconds, even with the sound off; about 10 words max;
no jargon or inside jokes; the rest of the post must logically deliver what the hook promises (no bait).`;
// 🪝 The Absolute Hook Rule: versioned, applied to every hook, caption, text transition and description the hive writes.
// The Hook Lab bot scores recent hooks every week and (on autopilot) publishes an improved version; history is kept.
export const DEFAULT_HOOK_RULE = `1. One idea, plain everyday words; a 12-year-old scrolling with the sound off gets it in under 2 seconds.
2. About 10 words or fewer. Front-load the most surprising word.
3. Open a loop: a question, a bold claim, a "wait for it", or a relatable pain the viewer feels.
4. The video must close the loop it opened (no bait), and the last line should lead back to the first (re-loop).
5. Specific beats generic: real numbers, real places, real moments from the band.
6. Never political, never hateful, never fake urgency or fake numbers.`;
export const hookRule = async (env) => {
  try { return (await env.WALL?.get('hook-rule', 'json'))?.rule || DEFAULT_HOOK_RULE; } catch { return DEFAULT_HOOK_RULE; }
};
export const playbook = async (env) => {
  let pb = DEFAULT_PLAYBOOK;
  try { pb = (await env.WALL?.get('playbook')) || DEFAULT_PLAYBOOK; } catch { /* default */ }
  // The Absolute Hook Rule and the top knowledge insights travel with the Playbook to every writer bot
  let insights = '';
  try { insights = ((await env.WALL?.get('kb-insights', 'json')) ?? []).filter(isInsight).slice(0, 8).map((x) => `- ${x}`).join('\n'); } catch { insights = ''; }
  let strat = '';
  try { const st = await env.WALL?.get('strategy', 'json'); if (st?.focus) strat = `\n\nTODAY'S FOCUS (the Strategist set this from today's data — follow it):\n${st.focus}`; } catch { strat = ''; }
  return `${pb}\n\nABSOLUTE HOOK RULE (applies to every hook, caption, on-screen text and description):\n${await hookRule(env)}${insights ? `\n\nWHAT WE LEARNED (from studied videos):\n${insights}` : ''}${strat}`;
};

const json = (body, status = 200, extra = {}) => new Response(JSON.stringify(body), {
  status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...extra },
});
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clean = (s, n) => { const t = String(s ?? '').replace(/https?:\/\/\S+/g, '').replace(/\s+/g, ' ').trim().slice(0, n); return t && !wordFilter(t) ? t : ''; };
// must match src/i18n/routes.ts news slugs (all 14 languages; check:worker compares them)
const NEWS_SLUG = { en: 'news', fr: 'actualites', ro: 'noutati', it: 'news', es: 'noticias', ar: 'akhbar', ru: 'novosti', el: 'nea', de: 'news', nl: 'nieuws', pl: 'aktualnosci', hu: 'hirek', bg: 'novini', sr: 'vesti' };
export { NEWS_SLUG };

// ✍️ The thank-you: written by the AI in the band's own voice, as human as possible, for the band to send.
export const thankYou = async (env, { name, message, amount, currency }) => {
  const who = name || 'friend';
  const fallback = `Hey ${who},\n\nwe just saw your support and honestly, it made our day. Two guys, no label, a lot of late nights: you just bought us another hour in the studio. We owe you one, and we don't forget our debts.\n\nYour name is in the Hall of Founders now. Thank you for believing in this.\n\nMr. D.I.P. & RUSH\nBleeding Debts 316`;
  if (!env.AI) return fallback;
  try {
    const out = await env.AI.run('@cf/meta/llama-3.1-8b-instruct-fast', {
      messages: [
        { role: 'system', content: `PLAYBOOK (always follow):\n${await playbook(env)}\n\n` + 'You are Mr. D.I.P. (vocals) and RUSH (production) of Bleeding Debts 316, a two-man independent Christian metal band from Romania with no label. Write a short personal thank-you message (60-110 words) to a fan who just supported you on Ko-fi. Sound like a real person writing by hand: warm, a bit raw, specific, no corporate phrases, no hashtags, at most one emoji. If they left a message, respond to it naturally. Mention, lightly, that they are now one of the band\'s founders in the Hall of Founders and that you owe them (a gentle "debt" wordplay is welcome, not forced). Never invent facts, songs or promises. Sign off as: Mr. D.I.P. & RUSH. Write in the language of the fan\'s message if there is one, otherwise English.' },
        { role: 'user', content: `Fan name: ${who}. Amount: ${amount || '?'} ${currency || ''}. Their message: ${message || '(no message)'}` },
      ],
      max_tokens: 220, temperature: 0.8,
    });
    const text = String(out?.response ?? '').trim();
    return text.length > 40 ? text : fallback;
  } catch { return fallback; }
};

// 🎬 Clipper: post text for one clip, from what is said in it. Text only, for the band to read and edit before it goes out.
export const clipCopy = async (env, o) => {
  const said = String(o.said || '').replace(/\s+/g, ' ').trim().slice(0, 600);
  const hook = String(o.hook || '').trim().slice(0, 80);
  const tags = '#christianmetal #metal #newmusic #bleedingdebts316 #faith #indiemusic';
  const fallback = `${hook || (said ? `"${said.split(' ').slice(0, 14).join(' ')}"` : 'Two guys, day jobs, no label. This is what it sounds like.')}\n\nBleeding Debts 316 · Christian metal from Romania.\nOur free app goes live 10 December — link in bio.\n\n${tags}`;
  if (!env.AI) return { text: fallback, ai: false };
  try {
    const out = await env.AI.run('@cf/meta/llama-3.1-8b-instruct-fast', {
      messages: [
        { role: 'system', content: `PLAYBOOK (always follow):\n${await playbook(env)}\n\n` + 'You write the post text for one short vertical video clip by Bleeding Debts 316 (independent Christian metal duo from Romania: Mr. D.I.P. vocals, RUSH production; no label; free app and site launch 10 December 2026). Output ONLY the post text, no preface, no quotes around it. Shape: line 1 is a scroll-stopping hook of at most 10 words; then 1 or 2 short honest sentences in first person plural; then one call to action ("link in bio" or a question to answer in comments); then a last line with 5 to 7 lowercase hashtags. Use only facts given here. No invented numbers, awards, shows or quotes. No links. No Spotify. No emojis except at most one. Under 420 characters before the hashtags.' },
        { role: 'user', content: `Platform: ${String(o.platform || 'reel').slice(0, 20)}. Clip length: ${Number(o.seconds) || 20}s. Hook shown on the video: ${hook || '(none)'}. Words heard in the clip (may be sung, may contain mistakes): ${said || '(instrumental, no clear words)'}` },
      ],
      max_tokens: 260, temperature: 0.7,
    });
    const t = String(out?.response ?? '').trim().replace(/^["“]|["”]$/g, '');
    return t.length > 60 && !/spotify|https?:\/\//i.test(t) ? { text: t.slice(0, 2000), ai: true } : { text: fallback, ai: false };
  } catch { return { text: fallback, ai: false }; }
};

const weatherCache = new Map();
// ✍️ Outreach / reply writer (on demand). Drafts only: the band reads, edits and sends from their own e-mail.
// 🤝 Closer kit: a call/DM script for a HUMAN to use (Hormozi's CLOSER framework + honest objection answers).
// It is a coaching sheet, not a robot caller: AI voices on calls, pretending to be human, or dodging spam/AI
// filters is illegal or banned in most places (EU AI Act transparency, US FCC robocall rules) and burns the band's name.
export const closerKit = async (env, o) => {
  const fallback = `CLOSER for ${o.who || o.title}\nC – Clarify why we're talking: "[their goal: great songs for their listeners / sponsors that fit]"\nL – Label the problem: "Sounds like you get lots of generic submissions…"\nO – Overview their past: "What worked for you before?"\nS – Sell the outcome: a fresh, clean, heavy song their audience can't find elsewhere + our community sharing it\nE – Explain concerns: listen for "not a fit", "no time", "no budget"\nR – Reinforce: thank them, confirm the next step and date\n\nObjections:\n• "Not our style" → "Totally fair. Is there a show or list of yours where heavier songs fit?"\n• "No time" → "One song, 3 minutes, link below. No reply needed if it's a no."\n• "No budget" (sponsors) → "We can start with product only, and send you the numbers after launch."`;
  if (!env.AI) return fallback;
  try {
    const out = await env.AI.run('@cf/meta/llama-3.1-8b-instruct-fast', {
      messages: [
        { role: 'system', content: `PLAYBOOK (always follow):\n${await playbook(env)}\n\nYou coach Mr. D.I.P. (Bleeding Debts 316, Christian metal duo from Romania, no label, day jobs; own free app and site launching 10 December 2026) for a short phone call, voice note or DM that HE does himself. Use Alex Hormozi's CLOSER framework (Clarify, Label, Overview, Sell the vacation, Explain away concerns, Reinforce), plus Chris Voss style labels and calibrated "how/what" questions. Value first, one ask, honest: no pressure tactics, no fake scarcity, no invented numbers. Output: 1) a 3-line opener, 2) CLOSER steps with one line each, 3) the 3 most likely objections with an honest answer each, 4) the exact next step to agree. Max 220 words.` },
        { role: 'user', content: `Lead: ${o.title}. Type: ${o.kind} on ${o.platform}. Who: ${o.who || 'unknown'}. Notes: ${o.why || ''}` },
      ],
      max_tokens: 420, temperature: 0.6,
    });
    const t = String(out?.response ?? '').trim();
    return t.length > 80 ? t : fallback;
  } catch { return fallback; }
};
export const outreach = async (env, { kind, target, notes, lang }) => {
  const fallback = `Hi ${target},\n\nwe're Bleeding Debts 316, two guys from Romania making honest Christian metal after our day jobs, no label. We came across your work and felt we're on the same road.\n\nWould you be open to a short chat about doing something together? No pressure, just two projects helping each other grow.\n\nThanks for reading,\nMr. D.I.P. & RUSH\nhttps://bleedingdebts316.com`;
  if (!env.AI) return fallback;
  try {
    const out = await env.AI.run('@cf/meta/llama-3.1-8b-instruct-fast', {
      messages: [
        { role: 'system', content: `PLAYBOOK (always follow):\n${await playbook(env)}\n\n` + 'You write e-mails for Bleeding Debts 316: an independent Christian metal band from Romania, just two guys (Mr. D.I.P., vocals; RUSH, production), no label, making music after their day jobs, building a community called The Debt Collectors and planning charity (children, mothers, people with disabilities) through a registered partner once they grow. Write like a real person: short (90-150 words), warm, specific to the recipient, one clear and easy ask, no hype, no flattery overload, no corporate words, no invented facts, numbers or promises, never political. Give value first (what is in it for them). Start with a subject line "Subject: ...". Sign: Mr. D.I.P. & RUSH, Bleeding Debts 316, https://bleedingdebts316.com. Write in the language code given.' },
        { role: 'user', content: `Language: ${lang}. Type: ${kind}. Recipient: ${target}. Notes: ${notes || 'none'}` },
      ],
      max_tokens: 320, temperature: 0.7,
    });
    const t = String(out?.response ?? '').trim();
    return t.length > 60 ? t : fallback;
  } catch { return fallback; }
};

const founders = async (env) => (await env.WALL.get('founders', 'json')) ?? [];
const saveFounders = (env, list) => env.WALL.put('founders', JSON.stringify(list.slice(0, 500)));
export const publicFounders = (list) => list.filter((f) => f.public && f.name).slice(0, 100).map((f) => ({ name: f.name, message: f.message, date: f.date }));

// the pages' live translations ({ original: translated }), read from the site's own static files; {} if unavailable
const liveDict = async (env, url, lang) => {
  try { const r = await env.ASSETS?.fetch(new Request(new URL(`/live-i18n/${lang}.json`, url))); return r?.ok ? await r.json() : {}; }
  catch (e) { console.error('live-i18n', lang, e?.message); return {}; }
};
const nlSubs = async (env) => (await env.WALL.get('nl-subs', 'json')) ?? [];
// a milestone with source launch|founders|newsletter counts itself; older ones without a source are matched by title
export const milestoneSource = (m) => m.source ?? (/\blaunch\b/i.test(m.title) && !/\blaunch (?:the|a|an|our)\b/i.test(m.title) ? 'launch' : /founder/i.test(m.title) ? 'founders' : /newsletter/i.test(m.title) ? 'newsletter' : 'manual');
export const liveMilestones = async (env) => {
  const list = (await env.WALL.get('milestones', 'json')) ?? [];
  const live = {};
  const count = async (src) => {
    if (src in live) return live[src];
    // launch: reached once a launch date has passed; 'launched' keeps it when the admin sets the next launch
    if (src === 'launch') { const l = await env.WALL.get('launch', 'json'); live[src] = (l?.date && Date.now() >= Date.parse(l.date)) || (await env.WALL.get('launched')) ? 1 : null; }
    else if (src === 'founders') live[src] = (await founders(env)).length;
    // newsletter sign-ups reported by the page cannot be verified without a captcha key, so they are shown to the band
    // on the admin page (recorded) and never raise the public number (no inflatable counts: band rule, review 23 Dec)
    else live[src] = null;
    return live[src];
  };
  // the admin's typed number stays the floor (sign-ups before the counter existed are not lost)
  return Promise.all(list.map(async (m) => { const n = await count(milestoneSource(m)); return { title: m.title, current: n == null ? m.current : Math.max(m.current, n), goal: m.goal, reward: m.reward }; }));
};

export const fans = async (request, env, pathname) => {
  if (!env.WALL) return json({ error: 'not set up' }, 503);
  const method = request.method;

  // Ko-fi webhook
  if (pathname === '/api/kofi' && method === 'POST') {
    if (!env.KOFI_TOKEN) return json({ error: 'KOFI_TOKEN is not set' }, 503);
    let d;
    try { d = JSON.parse((await request.formData()).get('data')); } catch { return json({ error: 'bad data' }, 400); }
    if (!d || d.verification_token !== env.KOFI_TOKEN) return json({ error: 'wrong token' }, 401);
    const list = await founders(env);
    const txn = String(d.kofi_transaction_id || d.message_id || '');
    if (txn && list.some((f) => f.txn === txn)) return json({ ok: true, duplicate: true });
    const pub = d.is_public !== false;
    const entry = {
      id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, txn, date: new Date().toISOString(),
      name: pub ? clean(d.from_name, 40) || 'A founder' : '', message: pub ? clean(d.message, 200) : '',
      public: pub, amount: String(d.amount || ''), currency: String(d.currency || ''), type: String(d.type || 'Donation'), sent: false,
    };
    entry.thanks = await thankYou(env, { name: clean(d.from_name, 40), message: clean(d.message, 200), amount: entry.amount, currency: entry.currency });
    await saveFounders(env, [entry, ...list]);
    return json({ ok: true });
  }

  if (pathname === '/api/founders' && method === 'GET') {
    return json({ founders: publicFounders(await founders(env)) }, 200, { 'Cache-Control': 'public, max-age=60' });
  }

  // 🌦️ Mr. D.O.M.'s doom forecast: approximate city from Cloudflare (no location prompt, nothing stored), weather from
  // Open-Meteo (free, no key). Only rounded coordinates leave Cloudflare; results are cached for 30 minutes per area.
  if (pathname === '/api/weather' && method === 'GET') {
    const cf = request.cf || {};
    // Exact weather when the visitor taps "Use my location" (coordinates rounded to about 10 km, never stored);
    // otherwise the approximate city Cloudflare derives from the connection.
    const q = new URL(request.url).searchParams;
    const exact = q.has('lat') && q.has('lon') && Math.abs(Number(q.get('lat'))) <= 90 && Math.abs(Number(q.get('lon'))) <= 180;
    const lat = Math.round(Number(exact ? q.get('lat') : cf.latitude) * 10) / 10, lon = Math.round(Number(exact ? q.get('lon') : cf.longitude) * 10) / 10;
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || (lat === 0 && lon === 0)) return json({ weather: null }, 200, { 'Cache-Control': 'private, max-age=600' });
    const key = `${lat},${lon}`;
    const hit = weatherCache.get(key);
    let w = hit && Date.now() - hit.t < 18e5 ? hit.w : null;
    if (!w) {
      try {
        const r = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,weather_code&timezone=auto`, { signal: AbortSignal.timeout(6000) });
        const d = await r.json();
        const code = Number(d.current?.weather_code ?? -1);
        const kind = code <= 1 ? 'clear' : code <= 3 ? 'cloudy' : code <= 48 ? 'fog' : code <= 67 || (code >= 80 && code <= 82) ? 'rain' : code <= 77 || code === 85 || code === 86 ? 'snow' : 'storm';
        w = { temp: Math.round(Number(d.current?.temperature_2m)), kind, elev: Number.isFinite(Number(d.elevation)) ? Math.round(Number(d.elevation)) : null }; // elevation (m) comes free with the forecast
        if (!Number.isFinite(w.temp)) w = null;
        else { weatherCache.set(key, { t: Date.now(), w }); if (weatherCache.size > 500) weatherCache.clear(); }
      } catch { w = null; }
    }
    const city = exact ? '' : String(cf.city || '').slice(0, 40); // exact location: shown as 📍, no lookup needed
    return json({ weather: w && { ...w, city, exact } }, 200, { 'Cache-Control': 'private, max-age=900' });
  }

  // 🔗 Connect buttons: the platform sends the band back here after its own login screen
  const oc = pathname.match(/^\/api\/fans\/oauth\/(meta|threads)$/);
  if (oc && method === 'GET') {
    const { finishConnect } = await import('./keys.js');
    const u = new URL(request.url);
    let msg;
    try { msg = u.searchParams.get('error') ? `Not connected: ${u.searchParams.get('error_description') || u.searchParams.get('error')}` : `✅ ${await finishConnect(env, u.origin, oc[1], u.searchParams.get('code'), u.searchParams.get('state'))}`; } catch (e) { msg = `❌ ${String(e?.message || e).slice(0, 200)}`; }
    return Response.redirect(`${u.origin}/admin/?connect=${encodeURIComponent(msg)}`, 302);
  }

  // Studio media uploaded from the band's phone (public, so Facebook/Instagram/Bluesky can fetch it)
  const sm = pathname.match(/^\/api\/studio-media\/([a-z0-9]{6,30})$/);
  if (sm && (method === 'GET' || method === 'HEAD')) {
    const { value, metadata } = await env.WALL.getWithMetadata(`smedia:${sm[1]}`, 'arrayBuffer');
    if (!value) return new Response('Not found', { status: 404 });
    return new Response(method === 'HEAD' ? null : value, { headers: { 'Content-Type': metadata?.type || 'application/octet-stream', 'Content-Length': String(value.byteLength), 'Cache-Control': 'public, max-age=31536000, immutable', 'X-Content-Type-Options': 'nosniff' } });
  }

  // 🤝 Collaborate form (artists, partners/investors, charities) → private inbox on the admin page
  if (pathname === '/api/collab' && method === 'POST') {
    let b = {};
    try { b = await request.json(); } catch { return json({ error: 'bad' }, 400); }
    if (b.website) return json({ ok: true }); // honeypot
    const type = ['artist', 'partner', 'charity'].includes(b.type) ? b.type : 'artist';
    const name = String(b.name ?? '').trim().slice(0, 60), message = String(b.message ?? '').trim().slice(0, 1500);
    const email = String(b.email ?? '').trim().slice(0, 120);
    let link = '';
    try { const u = new URL(String(b.link || '')); if (u.protocol === 'https:') link = u.toString().slice(0, 200); } catch { link = ''; }
    if (name.length < 2 || message.length < 10 || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return json({ error: 'empty' }, 400);
    if (/https?:\/\/|www\./i.test(message) || wordFilter(`${name} ${message}`)) return json({ error: 'rejected' }, 422);
    if (await limited(env, request, 'collab', 120)) return json({ error: 'slow' }, 429);
    const inbox = (await env.WALL.get('inbox', 'json')) ?? [];
    inbox.unshift({ id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, date: new Date().toISOString(), type, name, email, link, message, lang: String(b.lang || 'en').slice(0, 2), status: 'new' });
    try { await env.WALL.put('inbox', JSON.stringify(inbox.slice(0, 200))); } catch { return json({ error: 'busy' }, 503); }
    return json({ ok: true });
  }

  // 🏆 Community milestones (set on the admin page): progress the whole community reaches together, each with a reward
  // RM-06 (23 Dec): launch, founders and newsletter milestones count by themselves instead of staying at the number
  // typed on the admin page (live showed launch 0/1 and newsletter 0/100 after the launch).
  if (pathname === '/api/milestones' && method === 'GET') {
    return json({ milestones: await liveMilestones(env) }, 200, { 'Cache-Control': 'public, max-age=60' });
  }

  // 📰 Newsletter count: after Web3Forms accepts a sign-up, the page reports it here. Only a salted hash of the address
  // is kept (to count each person once); one report per connection every 8 hours. Shown to the band on the admin page
  // only (newsletterRecorded): unverified reports never change the public milestone.
  if (pathname === '/api/newsletter/joined' && method === 'POST') {
    let email = '';
    try { email = String((await request.json()).email || '').trim().toLowerCase(); } catch { return json({ error: 'JSON only' }, 400); }
    if (!/^[^\s@]{1,64}@[^\s@]{1,190}\.[a-z]{2,24}$/.test(email)) return json({ error: 'bad email' }, 400);
    if (await limited(env, request, 'nl-joined', 28800)) return json({ ok: true });
    const h = [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${email}|bd316-nl`)))].slice(0, 12).map((b) => b.toString(16).padStart(2, '0')).join('');
    const subs = await nlSubs(env);
    if (!subs.includes(h)) { subs.push(h); await env.WALL.put('nl-subs', JSON.stringify(subs.slice(-20000))); }
    return json({ ok: true });
  }

  // 🎟️ Supporters vault: the band posts this month's code on Patreon (patrons-only post); the code opens extra links
  // here (early songs, demos, behind the scenes). A shared code is a soft gate: change it every month on the admin page.
  if (pathname === '/api/vault' && method === 'GET') {
    const v = await env.WALL.get('vault', 'json');
    return json({ open: !!(v?.code && v.items?.length) }, 200, { 'Cache-Control': 'public, max-age=60' });
  }
  if (pathname === '/api/vault' && method === 'POST') {
    const v = await env.WALL.get('vault', 'json');
    if (!v?.code || !v.items?.length) return json({ error: 'closed' }, 404);
    if (await limited(env, request, 'vault', 4)) return json({ error: 'slow' }, 429);
    const b = await request.json().catch(() => ({}));
    const norm = (x) => String(x || '').trim().toUpperCase().replace(/\s+/g, '').slice(0, 40);
    const a = norm(b.code), c = norm(v.code);
    let diff = a.length ^ c.length;
    for (let i = 0; i < c.length; i++) diff |= (a.charCodeAt(i) || 0) ^ c.charCodeAt(i);
    if (diff) return json({ error: 'wrong' }, 403);
    return json({ items: v.items }, 200, { 'Cache-Control': 'no-store' });
  }

  if (pathname === '/api/launch' && method === 'GET') {
    const l = await env.WALL.get('launch', 'json');
    const live = l && Date.now() < Date.parse(l.date) + 14 * 864e5; // shown until 2 weeks after the launch
    return json({ launch: live ? l : null }, 200, { 'Cache-Control': 'public, max-age=60' });
  }

  // Share page for a news post (link previews), then straight to the News page in the visitor's language
  const share = pathname.match(/^\/n\/([a-z0-9]{6,30})\/?$/);
  if (share && method === 'GET') {
    const post = await env.WALL.get(`post:${share[1]}`, 'json');
    const url = new URL(request.url);
    const want = url.searchParams.get('l') || (request.headers.get('Accept-Language') || 'en').slice(0, 2).toLowerCase();
    const lang = NEWS_SLUG[want] ? want : 'en';
    const target = `/${lang}/${NEWS_SLUG[lang]}/#post-${share[1]}`;
    if (!post) return Response.redirect(new URL(`/${lang}/${NEWS_SLUG[lang]}/`, url).toString(), 302);
    const p = publicPost(post);
    // one language per preview (DIP 23 Dec): the same careful translations the pages use (/live-i18n/<lang>.json, matched to
    // the exact original); a text with no translation yet uses the corrected English, then the original
    const [tr, en] = lang === 'en' ? await liveDict(env, url, 'en').then((d) => [d, d]) : await Promise.all([liveDict(env, url, lang), liveDict(env, url, 'en')]);
    const say = (s) => (s ? tr[s] ?? en[s] ?? s : s);
    const ptitle = say(p.title), ptext = say(p.text);
    const title = ptitle || (ptext ? ptext.split('\n')[0].slice(0, 90) : 'News from Bleeding Debts 316');
    const desc = (ptext || 'The rise of an independent band from Romania, made by two guys every day.').slice(0, 180);
    const img = p.image ? new URL(p.image, url).toString() : new URL('/og/en/home.png', url).toString();
    const html = `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)} | Bleeding Debts 316</title><meta name="description" content="${esc(desc)}"><meta name="robots" content="noindex">
<meta property="og:type" content="article"><meta property="og:site_name" content="Bleeding Debts 316"><meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}"><meta property="og:image" content="${esc(img)}"><meta property="og:url" content="${esc(url.origin + url.pathname)}">
<meta name="twitter:card" content="summary_large_image"><link rel="canonical" href="${esc(new URL(target, url).toString())}">
<meta http-equiv="refresh" content="0;url=${esc(target)}"></head><body style="background:#000;color:#fff;font:16px system-ui;padding:2rem">
<p><a href="${esc(target)}" style="color:#fff">${esc(title)}: Bleeding Debts 316</a></p></body></html>`;
    return new Response(html, { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'public, max-age=300', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'" } });
  }

  // Admin
  if (pathname.startsWith('/api/fans/admin/')) {
    { const gate = await adminGate(request, env); if (gate) return gate; }
    // Upload a photo (JPEG) or video (MP4) from the phone for a Studio post (raw bytes, checked by signature)
    if (pathname === '/api/fans/admin/studio-media' && method === 'PUT') {
      const type = (request.headers.get('Content-Type') || '').split(';')[0];
      const bin = await request.arrayBuffer();
      const h = new Uint8Array(bin.slice(0, 12));
      const jpeg = h[0] === 0xff && h[1] === 0xd8 && h[2] === 0xff;
      const mp4 = h[4] === 0x66 && h[5] === 0x74 && h[6] === 0x79 && h[7] === 0x70;
      if (!(type === 'image/jpeg' && jpeg) && !(type === 'video/mp4' && mp4)) return json({ error: 'Use a photo (it is converted to JPEG) or an MP4 video' }, 415);
      if (bin.byteLength > 24 * 1024 * 1024) return json({ error: 'File too large (max 24 MB)' }, 413);
      const mid = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
      await env.WALL.put(`smedia:${mid}`, bin, { metadata: { type, size: bin.byteLength } });
      return json({ ok: true, url: new URL(`/api/studio-media/${mid}`, request.url).toString(), type: type === 'video/mp4' ? 'video' : 'image' });
    }
    let body = {};
    if (method === 'POST') { try { body = await request.json(); } catch { body = {}; } }
    // 🎬 Video edits (VID): one timeline format for every editor (docs/plans/timeline-schema.md). POST {doc, id?}
    // validates and saves; GET ?id= reopens one; GET without id lists the newest 20. Nothing invalid is stored.
    if (pathname === '/api/fans/admin/timeline') {
      const { validate } = await import('./timeline.js');
      const url = new URL(request.url);
      const safeId = (v) => (/^[a-z0-9]{6,32}$/.test(String(v || '')) ? String(v) : null);
      if (method === 'GET') {
        const id = safeId(url.searchParams.get('id'));
        if (url.searchParams.has('id')) {
          const doc = id ? await env.WALL.get(`timeline:${id}`, 'json') : null;
          return doc ? json({ id, doc }) : json({ error: 'No saved edit with that id' }, 404);
        }
        return json({ list: (await env.WALL.get('timelines', 'json')) ?? [] });
      }
      if (method !== 'POST') return json({ error: 'Use GET or POST' }, 405);
      if (JSON.stringify(body.doc ?? null).length > 1_000_000) return json({ ok: false, errors: ['edit is larger than 1 MB: split it'] }, 413);
      const v = validate(body.doc);
      if (!v.ok) return json({ ok: false, errors: v.errors }, 422);
      const id = safeId(body.id) || `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
      const m = body.doc.metadata.bd316;
      await env.WALL.put(`timeline:${id}`, JSON.stringify(body.doc));
      const list = ((await env.WALL.get('timelines', 'json')) ?? []).filter((x) => x.id !== id);
      list.unshift({ id, name: String(body.doc.name || '').slice(0, 80), song: m.song, template: m.template ? String(m.template).slice(0, 40) : null, saved: new Date().toISOString() });
      await env.WALL.put('timelines', JSON.stringify(list.slice(0, 20)));
      return json({ ok: true, id, errors: [] });
    }
    if (pathname === '/api/fans/admin/clip-copy') return json(await clipCopy(env, body));
    if (pathname === '/api/fans/admin/founders') return json({ founders: await founders(env), kofiReady: !!env.KOFI_TOKEN });
    if (pathname === '/api/fans/admin/founders/sent') {
      const list = await founders(env);
      const f = list.find((x) => x.id === body.id);
      if (f) { f.sent = !!body.sent; await saveFounders(env, list); }
      return json({ ok: true });
    }
    if (pathname === '/api/fans/admin/founders/add') {
      const name = clean(body.name, 40);
      if (!name) return json({ error: 'Write a name (no links or bad words)' }, 400);
      const entry = { id: `${Date.now().toString(36)}m`, txn: '', date: new Date().toISOString(), name, message: clean(body.message, 200), public: body.public !== false, amount: '', currency: '', type: 'Manual', sent: false };
      entry.thanks = await thankYou(env, { name, message: entry.message });
      await saveFounders(env, [entry, ...(await founders(env))]);
      return json({ ok: true, founder: entry });
    }
    if (pathname === '/api/fans/admin/founders/remove') {
      await saveFounders(env, (await founders(env)).filter((x) => x.id !== body.id));
      return json({ ok: true });
    }
    // 🤝 Inbox: collaboration / partner / charity messages
    if (pathname === '/api/fans/admin/inbox') {
      let inbox = (await env.WALL.get('inbox', 'json')) ?? [];
      if (body.delete) { inbox = inbox.filter((m) => m.id !== body.delete); await env.WALL.put('inbox', JSON.stringify(inbox)); }
      if (body.done) { const m = inbox.find((x) => x.id === body.done); if (m) { m.status = 'replied'; await env.WALL.put('inbox', JSON.stringify(inbox)); } }
      if (body.reply) {
        const m = inbox.find((x) => x.id === body.reply);
        if (!m) return json({ error: 'Not found' }, 404);
        return json({ draft: await outreach(env, { kind: `reply to a ${m.type} who wrote to us`, target: m.name, notes: `Their message: ${m.message}${m.link ? ` (their work: ${m.link})` : ''}`, lang: m.lang }) });
      }
      return json({ inbox });
    }
    // ✍️ Outreach writer: a human first e-mail to an artist, partner, investor, charity, venue or media (you send it)
    if (pathname === '/api/fans/admin/outreach') {
      const target = clean(body.target, 80) || 'there';
      return json({ draft: await outreach(env, { kind: String(body.kind || 'artist').slice(0, 40), target, notes: String(body.notes || '').slice(0, 600), lang: String(body.lang || 'en').slice(0, 2) }) });
    }
    // 🐝 Hive task queue: add writing jobs for the Worker bee, read results and the handoff report
    if (pathname === '/api/fans/admin/hive') {
      let tasks = (await env.WALL.get('hive-tasks', 'json')) ?? [];
      if (typeof body.add === 'string' && body.add.trim().length > 5) {
        tasks.push({ id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`, prompt: body.add.trim().slice(0, 800), lang: String(body.lang || 'en').slice(0, 2), status: 'pending', date: new Date().toISOString(), by: 'band' });
        await env.WALL.put('hive-tasks', JSON.stringify(tasks.slice(-60)));
      }
      if (body.remove) { tasks = tasks.filter((x) => x.id !== body.remove); await env.WALL.put('hive-tasks', JSON.stringify(tasks)); }
      return json({ tasks, handoff: await env.WALL.get('handoff', 'json') });
    }
    // 🤖 Claude desk: jobs for Claude from the band or the hive; Claude answers here when the work is done
    if (pathname === '/api/fans/admin/claude-desk') {
      const { deskList, deskAdd, deskReply, deskRemove } = await import('./desk.js');
      try {
        if (typeof body.add === 'string') return json({ jobs: await deskAdd(env, body.add, 'band') });
        if (body.reply?.id) return json({ jobs: await deskReply(env, String(body.reply.id), body.reply.text, body.reply.status) });
        if (body.remove) return json({ jobs: await deskRemove(env, String(body.remove)) });
      } catch (e) { return json({ error: String(e?.message || e).slice(0, 200) }, 400); }
      return json({ jobs: await deskList(env) });
    }
    // 🔟 Hive Command (read-mostly): 10/10 scorecard, senses, signature logo, hunters, merch forecaster (worker/hivecmd.js)
    if (HIVE_COMMAND.includes(pathname)) { const { hiveCommand } = await import('./hivecmd.js'); const out = await hiveCommand(env, pathname, method, body); return json(out.body, out.status); }
    // 🗳️ Fan survey results for the band: vote counts plus the latest ideas (ideas never shown publicly)
    if (pathname === '/api/fans/admin/survey') {
      const { surveyRows, tally, ROUND } = await import('./survey.js');
      const rows = await surveyRows(env);
      return json({ round: ROUND, ...tally(rows), ideas: rows.filter((r) => r.idea).slice(0, 50).map((r) => ({ idea: r.idea, date: new Date(r.created).toISOString().slice(0, 10) })), report: await env.WALL.get('survey-report', 'json') });
    }
    // 🔭 Merge watcher on demand: check the release that is live right now (Claude calls this after each deploy)
    if (pathname === '/api/fans/admin/merge-watch') {
      const { mergeWatch } = await import('./bots.js');
      return json(await mergeWatch(env, new URL(request.url).origin, { force: body.force !== false }));
    }
    if (pathname === '/api/fans/admin/connect') {
      const { startConnect } = await import('./keys.js');
      try { return json({ url: await startConnect(env, new URL(request.url).origin, String(body.platform || '')) }); } catch (e) { return json({ error: String(e?.message || e).slice(0, 200) }, 400); }
    }
    // 🔑 Keys box: paste a new social key; it is tested (and a Meta key made permanent) before it is saved
    // 🧠 AI switchboard: today's use per provider, who is active, who is resting
    if (pathname === '/api/fans/admin/ai-status') {
      const { makeRouter } = await import('./airouter.js');
      const r = env.AI?.status ? env.AI : makeRouter(env);
      return json(await r.status());
    }
    // 🧠 Ask the AI straight from the admin page (same switchboard and playbook as the hive)
    if (pathname === '/api/fans/admin/ai-ask') {
      const prompt = String(body.prompt || '').trim().slice(0, 4000);
      if (!prompt) return json({ error: 'Write what you need first' }, 400);
      if (!env.AI) return json({ error: 'No AI is connected' }, 503);
      const history = (Array.isArray(body.history) ? body.history : []).slice(-6).filter((m) => ['user', 'assistant'].includes(m?.role)).map((m) => ({ role: m.role, content: String(m.content || '').slice(0, 2000) }));
      try {
        const out = await env.AI.run('@cf/meta/llama-3.1-8b-instruct-fast', {
          messages: [
            { role: 'system', content: `PLAYBOOK (always follow):\n${await playbook(env)}\n\nYou are the in-house assistant of Bleeding Debts 316 (independent Christian metal duo from Romania: Mr. D.I.P. vocals, RUSH production; no label; free app and site launching 10 December 2026). You help the band with captions, hooks, e-mails, plans, translations and ideas. Be direct and practical. Use only facts you are given; if you do not know something about the band, say so and ask. Never invent numbers, shows, awards or quotes. No Spotify links.` },
            ...history, { role: 'user', content: prompt },
          ],
          max_tokens: 700, temperature: 0.6,
        });
        return json({ text: String(out?.response ?? '').trim(), provider: out?.provider || 'cf' });
      } catch (e) { return json({ error: String(e?.message || e).slice(0, 300) }, 503); }
    }
    if (pathname === '/api/fans/admin/keys') {
      const { saveKey, KEY_ENV } = await import('./keys.js');
      let status = null, error = null;
      if (body.platform) { try { status = await saveKey(env, String(body.platform), body.value, String(body.extra || '')); } catch (e) { error = String(e?.message || e).slice(0, 200); } }
      const saved = (await env.WALL.get('keys', 'json')) ?? {};
      const have = Object.fromEntries(Object.entries(KEY_ENV).map(([k, n]) => [k, saved[k] ? 'saved here' : env[n] ? 'Cloudflare secret' : 'missing']));
      return json({ status, error, have, permanentMeta: !!(env.META_APP_ID && env.META_APP_SECRET), redirects: { meta: `${new URL(request.url).origin}/api/fans/oauth/meta`, threads: `${new URL(request.url).origin}/api/fans/oauth/threads` } }, error ? 400 : 200);
    }
    // 🔎 Token shape (read-only): where each key comes from, its length and prefix class; never the value
    if (pathname === '/api/fans/admin/token-shape') {
      const { tokenShapes } = await import('./keys.js');
      return json(await tokenShapes(env));
    }
    // 🎯 Opportunities: leads from the playlist/DJ/social scouts and the research; you pitch, then mark the result
    if (pathname === '/api/fans/admin/opps') {
      const { addOpps } = await import('./bots.js');
      if (body.add?.url) await addOpps(env, [{ kind: String(body.add.kind || 'playlist').slice(0, 20), platform: 'you', title: clean(body.add.title, 140) || body.add.url, url: String(body.add.url).slice(0, 400), why: clean(body.add.why, 300), ...(/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(body.add.email || '') ? { email: String(body.add.email).slice(0, 120) } : {}) }]);
      let list = (await env.WALL.get('opps', 'json')) ?? [];
      const o = list.find((x) => x.id === body.id);
      if (o && ['new', 'pitched', 'won', 'no'].includes(body.status)) { o.status = body.status; o.updated = new Date().toISOString(); if (body.status === 'pitched') o.followUp = new Date(Date.now() + 10 * 864e5).toISOString(); }
      if (o && body.pitch) { const { outreach: write } = await import('./fans.js'); o.draft = await write(env, { kind: `${o.kind} pitch on ${o.platform}`, target: o.who || o.title, notes: `${o.title}. ${o.why}. One clear ask. Never Spotify links. Our own app and site launch on 10 December 2026.`, lang: String(body.lang || 'en').slice(0, 2) }); }
      if (o && body.closer) o.closer = await closerKit(env, o);
      if (body.remove) list = list.filter((x) => x.id !== body.remove);
      if (o || body.remove) await env.WALL.put('opps', JSON.stringify(list));
      return json({ opps: list.slice().reverse() });
    }
    // ✝️ Cross 316 Studio: Meta connection check and the publishing queue
    if (pathname === '/api/fans/admin/meta') {
      const { metaInfo } = await import('./meta.js');
      const { bskyConnected, bskyInfo } = await import('./bluesky.js');
      const { threadsConnected, threadsInfo } = await import('./threads.js');
      const ch = await import('./channels.js');
      const out = { meta: { connected: false }, bluesky: { connected: false }, threads: { connected: false }, telegram: { connected: false }, discord: { connected: false } };
      for (const [k, on, info] of [['telegram', ch.telegramConnected, ch.telegramInfo], ['discord', ch.discordConnected, ch.discordInfo]]) {
        if (on(env)) { try { out[k] = { connected: true, ...(await info(env)) }; } catch (e) { out[k] = { connected: false, error: String(e?.message || e).slice(0, 200) }; } } else out[k].error = 'not connected yet';
      }
      if (threadsConnected(env)) { try { out.threads = { connected: true, ...(await threadsInfo(env)) }; } catch (e) { out.threads = { connected: false, error: String(e?.message || e).slice(0, 200) }; } } else out.threads.error = 'not connected yet';
      if (env.META_PAGE_TOKEN) { try { const mi = await metaInfo(env); out.meta = { connected: mi.canPost !== false, readOnly: mi.canPost === false, ...mi }; if (mi.canPost === false) out.meta.error = `Connected for reading but CANNOT post. Missing: ${mi.missing.join(', ')}. In Graph API Explorer tick these two, Generate Access Token again, then paste the new key.`; } catch (e) { out.meta = { connected: false, error: String(e?.message || e).slice(0, 200) }; } } else out.meta.error = 'not connected yet';
      if (bskyConnected(env)) { try { out.bluesky = { connected: true, ...(await bskyInfo(env)) }; } catch (e) { out.bluesky = { connected: false, error: String(e?.message || e).slice(0, 200) }; } } else out.bluesky.error = 'not connected yet';
      return json(out);
    }
    // 📅 Promoter autopilot: Composio connections, on/off, the next posts it queued
    if (pathname === '/api/fans/admin/promo') {
      const { composioStatus } = await import('./composio.js');
      // on/off + the band's Instagram feature choices (trial reels on/off and how they graduate, collaborators)
      const cfg0 = (await env.WALL.get('promo', 'json')) ?? {};
      if (typeof body.on === 'boolean' || typeof body.trialReels === 'boolean' || body.trialStrategy || body.collaborators != null) {
        const { TRIAL_STRATEGIES, cleanCollaborators } = await import('./igfeatures.js');
        await env.WALL.put('promo', JSON.stringify({ ...cfg0, ...(typeof body.on === 'boolean' ? { on: body.on } : {}), ...(typeof body.trialReels === 'boolean' ? { trialReels: body.trialReels } : {}), ...(TRIAL_STRATEGIES.includes(body.trialStrategy) ? { trialStrategy: body.trialStrategy } : {}), ...(body.collaborators != null ? { collaborators: cleanCollaborators(body.collaborators) } : {}), at: new Date().toISOString() }));
      }
      let list = (await env.WALL.get('studio', 'json')) ?? [];
      if (typeof body.remove === 'string') { list = list.filter((x) => !(x.id === body.remove && x.by === 'promoter')); await env.WALL.put('studio', JSON.stringify(list)); }
      const bots = (await env.WALL.get('bots', 'json'))?.results ?? {};
      const growthLog = ((await env.WALL.get('growth', 'json')) ?? []).slice(-7);
      const cfg = (await env.WALL.get('promo', 'json')) ?? {};
      return json({ growth: growthLog, on: cfg.on !== false, ig: { trialReels: cfg.trialReels === true, trialStrategy: cfg.trialStrategy || 'MANUAL', canComment: (await env.WALL.get('connections', 'json'))?.report?.facebook?.canComment === true, collaborators: cfg.collaborators ?? [], trialBlock: await env.WALL.get('ig-trial-block', 'json') }, composio: await composioStatus(env), slots: ['08:30', '11:30', '16:30 carousel', '18:30 carousel', '20:30 carousel'], learn: await env.WALL.get('promo-learn', 'json'), trends: ((await env.WALL.get('trend-notes', 'json')) ?? []).slice(0, 5), season: ((await env.WALL.get('season-plan', 'json'))?.weeks ?? []).slice(0, 8), last: bots.promoter ?? null, courier: bots.courier ?? null,
        next: list.filter((x) => x.by === 'promoter' && x.status === 'queued').sort((a, b) => Date.parse(a.when) - Date.parse(b.when)).slice(0, 10) });
    }
    if (pathname === '/api/fans/admin/studio') {
      let list = (await env.WALL.get('studio', 'json')) ?? [];
      if (body.remove) { list = list.filter((x) => x.id !== body.remove); await env.WALL.put('studio', JSON.stringify(list)); }
      if (typeof body.autopilot === 'boolean') await env.WALL.put('autopilot', JSON.stringify({ on: body.autopilot, at: new Date().toISOString() }));
      // 🚧 Reopen a platform the Barrier closed (the band checked the fix)
      if (typeof body.reopen === 'string') { const b = (await env.WALL.get('barrier', 'json')) ?? {}; delete b[body.reopen]; await env.WALL.put('barrier', JSON.stringify(b)); }
      // 📮 Post now: run the Courier immediately, outside the 6 fixed wake-ups (missed posts first)
      if (body.publishNow === true) {
        const { courier } = await import('./meta.js');
        const r = await courier(env).catch((e) => ({ ok: false, summary: String(e?.message || e).slice(0, 200) }));
        return json({ list: (await env.WALL.get('studio', 'json')) ?? [], barrier: (await env.WALL.get('barrier', 'json')) ?? {}, courier: r });
      }
      // 📸 The band edits an item's Instagram features: trial reel on/off (+ how it graduates), alt text per slide,
      // the first comment, collaborators, a story. Only before Instagram got it; a changed item makes a fresh container.
      if (body.features && typeof body.features.id === 'string') {
        const f = body.features, item = list.find((x) => x.id === f.id && ['queued', 'held', 'proposed', 'waiting'].includes(x.status) && !x.results?.instagram?.ok);
        if (item) {
          const { TRIAL_STRATEGIES, cleanCollaborators } = await import('./igfeatures.js');
          const ig = { ...(item.ig ?? {}) }, trialWas = !!ig.trial;
          const video = item.media?.type === 'video' || !!item.media?.drive;
          if (typeof f.trial === 'boolean') { if (f.trial && video) ig.trial = { graduation_strategy: TRIAL_STRATEGIES.includes(f.strategy) ? f.strategy : ig.trial?.graduation_strategy || 'MANUAL' }; else delete ig.trial; }
          if (Array.isArray(f.alt)) ig.alt = f.alt.map((a) => String(a || '').trim().slice(0, 1000)).filter(Boolean).slice(0, 10);
          if (typeof f.firstComment === 'string') { if (f.firstComment.trim()) ig.firstComment = f.firstComment.trim().slice(0, 2200); else delete ig.firstComment; }
          if (f.collaborators != null) { const co = cleanCollaborators(f.collaborators); if (co.length) ig.collaborators = co; else delete ig.collaborators; }
          if (typeof f.story === 'boolean') { if (f.story) ig.story = true; else delete ig.story; }
          item.ig = ig; delete item.igContainer;
          // a trial-reel hold is lifted once the band unticks the trial (or ticks it again on purpose): it goes back to the queue
          if (!!ig.trial !== trialWas && item.status === 'held' && item.results?.instagram?.held) { delete item.results.instagram; delete item.held; item.status = 'queued'; if (Date.parse(item.when) < Date.now()) item.when = new Date().toISOString(); }
          await env.WALL.put('studio', JSON.stringify(list));
        }
      }
      // 🎯 per-post targeting: autoTargets (default on) lets the Courier add every connected account the media fits;
      // noAuto lists platforms that must never be added automatically. Only before the item has gone out everywhere.
      if (body.targets && typeof body.targets.id === 'string') {
        const item = list.find((x) => x.id === body.targets.id && ['queued', 'held', 'proposed', 'waiting'].includes(x.status));
        if (item) { delete item.autoTargets; delete item.noAuto; Object.assign(item, targetFields(body.targets)); await env.WALL.put('studio', JSON.stringify(list)); }
      }
      if (body.approve) {
        const item = list.find((x) => x.id === body.approve && ['proposed', 'held', 'waiting'].includes(x.status));
        if (item) {
          if (typeof body.text === 'string' && body.text.trim()) item.text = body.text.trim().slice(0, 2200);
          if (item.status === 'held' || item.status === 'waiting') { item.approved = true; delete item.held; delete item.waiting; if (Date.parse(item.when) < Date.now()) item.when = new Date().toISOString(); } // the band checked it: the editor lets it through
          item.status = 'queued';
          if (item.platforms.includes('facebook') && env.META_PAGE_TOKEN && item.media?.type !== 'video' && !item.media?.drive && Date.parse(item.when) - Date.now() > 720000) { // videos: no native pre-scheduling (the Page token has no video rights; Composio posts them)
            try {
              const { publishFacebook } = await import('./meta.js');
              const r = await publishFacebook(env, item);
              item.results.facebook = { ok: true, id: r.id || r.post_id || null, at: new Date().toISOString(), scheduled: true };
            } catch (e) { item.results.facebook = { ok: false, error: String(e?.message || e).slice(0, 160), tries: 1, pre: true, at: new Date().toISOString() }; } // pre-scheduling only: the Courier still posts it
          }
          await env.WALL.put('studio', JSON.stringify(list));
        }
      }
      if (body.add) {
        const a = body.add;
        const platforms = (Array.isArray(a.platforms) ? a.platforms : []).filter((p) => ['facebook', 'instagram', 'bluesky', 'threads', 'telegram', 'discord', 'x', 'tiktok', 'youtube'].includes(p));
        const text = String(a.text || '').trim().slice(0, 2200);
        const when = Date.parse(a.when);
        let media = null;
        try { if (a.media?.url) { const u = new URL(a.media.url); if (u.protocol === 'https:') media = { url: u.toString(), type: a.media.type === 'video' ? 'video' : 'image' }; } } catch { media = null; }
        // a reel from the band's Google Drive: stored by file id, the Courier fetches a fresh link when it posts
        if (!media && /^[A-Za-z0-9_-]{10,80}$/.test(String(a.media?.drive || ''))) media = { drive: String(a.media.drive), type: 'video', name: String(a.media.name || '').slice(0, 80) };
        if (!platforms.length || !text || !when) return json({ error: 'Choose at least one platform, write the text and pick a time' }, 400);
        if (platforms.includes('instagram') && !media) return json({ error: 'Instagram needs a photo or a video' }, 400);
        const item = { id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`, created: new Date().toISOString(), text, ...targetFields(a), ...(/^[0-9a-f]{16}$/.test(String(a.brand?.sig || '')) ? { brand: { sig: String(a.brand.sig), at: new Date().toISOString() } } : {}), ...(a.allowRepeat === true ? { allowRepeat: true } : {}), captions: { facebook: String(a.captions?.facebook || '').slice(0, 2200) || undefined, instagram: String(a.captions?.instagram || '').slice(0, 2200) || undefined, threads: String(a.captions?.threads || '').slice(0, 500) || undefined }, media, platforms, when: new Date(when).toISOString(), status: 'queued', results: {} };
        // Facebook: schedule natively right away when the time is at least 12 minutes ahead (exact time on Facebook)
        if (platforms.includes('facebook') && env.META_PAGE_TOKEN && !media?.drive && media?.type !== 'video' && when - Date.now() > 720000) { // (Drive reels get their link at posting time; videos: the Page token has no video rights, Composio posts them)
          try {
            const { publishFacebook } = await import('./meta.js');
            const r = await publishFacebook(env, item);
            item.results.facebook = { ok: true, id: r.id || r.post_id || null, at: new Date().toISOString(), scheduled: true };
          } catch (e) { item.results.facebook = { ok: false, error: String(e?.message || e).slice(0, 160), tries: 1, pre: true, at: new Date().toISOString() }; } // pre-scheduling only: the Courier still posts it
        }
        if (platforms.every((p) => item.results[p]?.ok)) item.status = 'published';
        list.push(item);
        await env.WALL.put('studio', JSON.stringify(list.slice(-150)));
        return json({ ok: true, item, list });
      }
      const { IG_NOT_IN_API } = await import('./igfeatures.js');
      const wv = await import('./waves.js');
      return json({ list: wv.markWakes(list), wake: { hours: wv.CRON_HOURS, minute: wv.CRON_MINUTE }, barrier: (await env.WALL.get('barrier', 'json')) ?? {}, connected: !!env.META_PAGE_TOKEN, autopilot: (await env.WALL.get('autopilot', 'json'))?.on === true, health: await env.WALL.get('connections', 'json'), threadsRefresh: await env.WALL.get('threads-refresh', 'json'), igNotInApi: IG_NOT_IN_API });
    }
    // 🪝 Hook rule: view, edit (new version), revert
    if (pathname === '/api/fans/admin/hookrule') {
      const cur = (await env.WALL.get('hook-rule', 'json')) ?? { rule: DEFAULT_HOOK_RULE, version: 1, history: [] };
      if (typeof body.rule === 'string' && body.rule.trim().length > 40) {
        const next = { rule: body.rule.trim().slice(0, 2500), version: (cur.version || 1) + 1, by: 'band', at: new Date().toISOString(), history: [{ rule: cur.rule, version: cur.version || 1 }, ...(cur.history || [])].slice(0, 10) };
        await env.WALL.put('hook-rule', JSON.stringify(next)); return json(next);
      }
      if (body.revert && cur.history?.length) {
        const [prev, ...rest] = cur.history;
        const next = { rule: prev.rule, version: (cur.version || 1) + 1, by: 'band (revert)', at: new Date().toISOString(), history: [{ rule: cur.rule, version: cur.version }, ...rest].slice(0, 10) };
        await env.WALL.put('hook-rule', JSON.stringify(next)); return json(next);
      }
      return json(cur);
    }
    // 🧠 Knowledge base: paste a transcript (from tactiq.io, YouTube "Show transcript", your own videos); the AI extracts
    // hook techniques and insights that every writer bot then uses
    if (pathname === '/api/fans/admin/knowledge') {
      let kb = (await env.WALL.get('kb', 'json')) ?? [];
      if (body.remove) { kb = kb.filter((x) => x.id !== body.remove); await env.WALL.delete(`kbtext:${body.remove}`); }
      // 🔗 Link only: no transcript (or a short one) + an https link → read that one public page (worker/linkreader.js)
      let fromLink = null; let link = null;
      const pasted = typeof body.text === 'string' ? body.text.trim() : '';
      const src = String(body.source || '').trim();
      if (pasted.length <= 200 && src) {
        const { readLink } = await import('./linkreader.js');
        const got = await readLink(src);
        if (got.ok) fromLink = got; else link = { ok: false, error: got.error };
      } else if (pasted && pasted.length <= 200) link = { ok: false, error: 'Paste the whole transcript (over 200 characters) or give a link to a public article.' };
      if (pasted.length > 200 || fromLink) {
        const kid = `${Date.now().toString(36)}k`;
        const text = (fromLink ? fromLink.text : pasted).slice(0, 200000);
        await env.WALL.put(`kbtext:${kid}`, text);
        let insights = [];
        if (env.AI) {
          try {
            const sample = text.length > 12000 ? `${text.slice(0, 6000)}\n…\n${text.slice(-6000)}` : text;
            const out = await env.AI.run('@cf/meta/llama-3.1-8b-instruct-fast', {
              messages: [
                { role: 'system', content: 'From this transcript or article, extract the 5 most useful, concrete techniques for writing hooks, captions or short-form video that grows an audience (for an independent metal band). One per line, max 25 words each, no numbering, no fluff, no invented facts.' },
                { role: 'user', content: sample },
              ], max_tokens: 400, temperature: 0.3,
            });
            insights = cleanInsights(out?.response);
          } catch { insights = []; }
        }
        kb.unshift({ id: kid, title: String(body.title || fromLink?.title || (fromLink ? fromLink.host : 'Transcript')).slice(0, 120), source: (fromLink ? fromLink.url : src).slice(0, 300), chars: text.length, date: new Date().toISOString(), insights, ...(fromLink ? { via: 'link' } : {}) });
        if (fromLink) link = { ok: true, host: fromLink.host, chars: text.length, insights: insights.length };
        const all = [...new Set(kb.flatMap((x) => (x.insights || []).filter(isInsight)))].slice(0, 30);
        await env.WALL.put('kb-insights', JSON.stringify(all));
      }
      await env.WALL.put('kb', JSON.stringify(kb.slice(0, 100)));
      return json({ kb, insights: ((await env.WALL.get('kb-insights', 'json')) ?? []).filter(isInsight), ...(link ? { link } : {}) });
    }
    if (pathname === '/api/fans/admin/playbook') {
      if (typeof body.playbook === 'string') {
        const pb = body.playbook.trim().slice(0, 3000);
        if (pb) await env.WALL.put('playbook', pb); else await env.WALL.delete('playbook');
      }
      return json({ playbook: await playbook(env), isDefault: !(await env.WALL.get('playbook')) });
    }
    if (pathname === '/api/fans/admin/milestones') {
      if (Array.isArray(body.milestones)) {
        const before = (await env.WALL.get('milestones', 'json')) ?? [];
        for (const m of body.milestones) if (m && m.source == null) m.source = before.find((b) => b.title === m.title)?.source; // the admin page does not send it
        const list = body.milestones.slice(0, 8).map((m) => ({
          title: clean(m.title, 80), current: Math.max(0, Math.floor(Number(m.current) || 0)), goal: Math.max(1, Math.floor(Number(m.goal) || 1)), reward: clean(m.reward, 120),
          ...(['launch', 'founders', 'newsletter', 'manual'].includes(m.source) ? { source: m.source } : {}),
        })).filter((m) => m.title);
        await env.WALL.put('milestones', JSON.stringify(list));
      }
      return json({ milestones: (await env.WALL.get('milestones', 'json')) ?? [], newsletterRecorded: (await nlSubs(env)).length });
    }
    // 🎞️ free-use stock videos (Pixabay licence: commercial use, no attribution) for lyric reels; key from the Keys box
    if (pathname === '/api/fans/admin/stock') {
      const { withKeys } = await import('./keys.js'); const { fitsMood } = await import('./scenes.js');
      const key = (await withKeys(env)).PIXABAY_KEY;
      if (!key) return json({ error: 'Add the free Pixabay API key in the 🔑 Keys box first' }, 400);
      const q = String(body.q || '').replace(/[^\p{L}\p{N} -]/gu, '').trim().slice(0, 80);
      if (!q) return json({ error: 'Say what to search for (e.g. storm clouds)' }, 400);
      const r = await fetch(`https://pixabay.com/api/videos/?key=${encodeURIComponent(key)}&q=${encodeURIComponent(q)}&per_page=${Math.min(30, Math.max(3, Number(body.n) || 12))}&safesearch=true`, { signal: AbortSignal.timeout(15000) });
      if (!r.ok) return json({ error: `Pixabay answered ${r.status}` }, 502);
      const d = await r.json().catch(() => ({}));
      const hits = (d.hits ?? []).map((h) => ({ id: h.id, tags: h.tags, seconds: h.duration, page: h.pageURL, url: (h.videos?.large?.url || h.videos?.medium?.url || h.videos?.small?.url || ''), w: h.videos?.large?.width || h.videos?.medium?.width, h: h.videos?.large?.height || h.videos?.medium?.height })).filter((h) => h.url && fitsMood(h)); // only footage that fits the band's dystopian / apocalyptic / abstract world
      return json({ q, total: d.totalHits ?? 0, hits, licence: 'Pixabay Content License: free for commercial use, no attribution required' });
    }
    if (pathname === '/api/fans/admin/vault') {
      const cur = (await env.WALL.get('vault', 'json')) ?? { code: '', items: [] };
      if (typeof body.code === 'string' || Array.isArray(body.items)) {
        if (typeof body.code === 'string') cur.code = clean(body.code, 40).replace(/\s+/g, '');
        if (Array.isArray(body.items)) {
          cur.items = body.items.slice(0, 20).map((it) => {
            let url = '';
            try { const u = new URL(String(it.url || '')); if (u.protocol === 'https:' || u.protocol === 'http:') url = u.toString(); } catch { url = ''; }
            return { title: clean(it.title, 100), url, note: clean(it.note, 200) };
          }).filter((it) => it.title && it.url);
        }
        if (cur.code && cur.code.length < 4) return json({ error: 'Use a code of at least 4 characters' }, 400);
        await env.WALL.put('vault', JSON.stringify(cur));
      }
      return json(cur);
    }
    if (pathname === '/api/fans/admin/launch') {
      if (body.clear) { await env.WALL.delete('launch'); return json({ ok: true, launch: null }); }
      const title = clean(body.title, 80);
      const date = Date.parse(body.date);
      let link = '';
      try { const u = new URL(String(body.url || '')); if (u.protocol === 'https:') link = u.toString(); } catch { link = ''; }
      if (!title || !date) return json({ error: 'Give the launch a title and a date' }, 400);
      const launch = { title, date: new Date(date).toISOString(), url: link, kind: ['single', 'video', 'album', 'merch', 'show'].includes(body.kind) ? body.kind : 'single' };
      const prevLaunch = await env.WALL.get('launch', 'json');
      if (prevLaunch?.date && Date.now() >= Date.parse(prevLaunch.date)) await env.WALL.put('launched', prevLaunch.date); // the launch milestone stays reached
      await env.WALL.put('launch', JSON.stringify(launch));
      return json({ ok: true, launch });
    }
    return json({ error: 'Not found' }, 404);
  }
  return json({ error: 'Not found' }, 404);
};
