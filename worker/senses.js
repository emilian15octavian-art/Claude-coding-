// 👁️👂🫀 Senses: what the hive can SEE, HEAR and FEEL, from data it really has. Every channel without data says
// "no data yet" (never a made-up number); moods need at least MIN_TEXTS real texts per theme, else "insufficient data".
//   SEE  = the latest real-browser audit (worker/tenten.js): worst CLS, overflowing views, broken images, script errors;
//          media frame checks from .claude/tools/inspect-media.sh when a session stored them (KV 'media-inspect').
//   HEAR = audio facts of the band's own tracks when a session stored them (KV 'audio-facts': duration, loudness, tempo);
//          comments on the band's own posts from the Learner's Instagram read-back (studio item metrics);
//          mentions need instagram_manage_comments (band-side tasks T05–T08): "no data yet" until then.
//   FEEL = visitor problems (heal reports), the weekly site check's response time, delivery retries in the Studio,
//          fan wall reactions, survey answers, and a plain-language mood per theme from real fan text (wall comments,
//          survey ideas) using a small fixed word list (no AI guessing).
//
// Admin API (behind the admin gate, worker/hivecmd.js):
//   GET /api/fans/admin/senses → { at, see: {...}, hear: {...}, feel: {...} }
//       every leaf is { state: 'ok', ...numbers, n } or { state: 'no data yet' | 'insufficient data', why }
export const NO = (why) => ({ state: 'no data yet', why });
export const MIN_TEXTS = 3;
export const THEMES = {
  faith: /(?<!\p{L})(god|jesus|christ|faith|pray|prayer|church|lord|bible|credin|dumnezeu|isus)\w*/iu,
  doubt: /(?<!\p{L})(doubt|question|why|lost|fear|struggl|îndoial|frica)\w*/iu,
  grace: /(?<!\p{L})(grace|mercy|forgiv|hope|redemption|har|speran|iert)\w*/iu,
  'after-day-jobs': /(?<!\p{L})(day jobs?|work|job|tired|night|late|overtime|munc|servici)\w*/iu,
  romania: /(?<!\p{L})(romania|românia|bucharest|bucurești|bucuresti|romanian|român)\w*/iu,
};
const WARM = /\b(love|great|amazing|awesome|beautiful|blessed|thank|thanks|strong|hope|powerful|fire|epic|best|bless|super|frumos|minunat|mulțumesc|multumesc|tare)\w*|🤘|🔥|🖤|❤️|🙏/giu;
const HEAVY = /\b(sad|hate|bad|boring|worst|angry|hurt|pain|alone|broken|tired|lost|trist|urât|urat|greu)\w*/giu;
export const moodOf = (texts) => {
  if (texts.length < MIN_TEXTS) return { state: 'insufficient data', n: texts.length, why: `needs at least ${MIN_TEXTS} fan texts on this theme` };
  let warm = 0, heavy = 0;
  for (const t of texts) { warm += (t.match(WARM) ?? []).length; heavy += (t.match(HEAVY) ?? []).length; }
  const mood = warm === 0 && heavy === 0 ? 'neutral' : warm >= heavy * 2 ? 'warm' : heavy >= warm * 2 ? 'heavy' : 'mixed';
  return { state: 'ok', mood, n: texts.length, warmWords: warm, heavyWords: heavy };
};
export const themeMoods = (texts) => Object.fromEntries(Object.entries(THEMES).map(([k, re]) => [k, moodOf(texts.filter((t) => re.test(t)))]));

export const senses = async (env) => {
  const at = new Date().toISOString();
  const list = (await env.WALL.get('studio', 'json')) ?? [];
  // ---------- SEE ----------
  const tt = await env.WALL.get('tenten', 'json');
  const pages = tt?.pages ?? [];
  const see = {
    layout: pages.length ? { state: 'ok', at: tt.at, commit: tt.commit, views: pages.length, worstCls: Math.max(...pages.map((p) => p.cls || 0)), overflowViews: pages.filter((p) => p.overflowPx > 1).length, brokenImages: pages.reduce((a, p) => a + (p.broken || 0), 0), scriptErrors: pages.reduce((a, p) => a + (p.errors || 0), 0), smallTargets: pages.reduce((a, p) => a + (p.small || 0), 0) } : NO('no 10/10 audit stored yet (run scripts/tools/tenten-audit.mjs and POST reports/tenten.json)'),
    media: await env.WALL.get('media-inspect', 'json').then((m) => (m && Array.isArray(m.items) && m.items.length ? { state: 'ok', at: m.at, checked: m.items.length, problems: m.items.filter((i) => i.problem).length } : NO('no media frame checks stored yet (.claude/tools/inspect-media.sh)'))),
  };
  // ---------- HEAR ----------
  const af = await env.WALL.get('audio-facts', 'json');
  const withMetrics = list.filter((x) => x.metrics && typeof x.metrics.comments === 'number');
  const hear = {
    tracks: af && Array.isArray(af.tracks) && af.tracks.length ? { state: 'ok', at: af.at, tracks: af.tracks.slice(0, 12) } : NO('no audio facts stored yet (duration, loudness, tempo come from a session running ffmpeg/librosa on the masters)'),
    comments: withMetrics.length ? { state: 'ok', posts: withMetrics.length, comments: withMetrics.reduce((a, x) => a + x.metrics.comments, 0), perPost: Math.round(withMetrics.reduce((a, x) => a + x.metrics.comments, 0) / withMetrics.length * 10) / 10 } : NO('no Instagram results read back yet (the Learner reads them once posts are a day old)'),
    mentions: NO('needs the instagram_manage_comments permission on the band\'s account (band-side tasks T05–T08)'),
  };
  // ---------- FEEL ----------
  let heal = [], healErr = null;
  try { heal = await (await import('./heal.js')).healRows(env, Date.now() - 7 * 864e5); } catch (e) { healErr = String(e?.message || e).slice(0, 80); } // storage unreadable: reported as no data below, never as 0
  const report = await env.WALL.get('report', 'json');
  const tried = list.filter((x) => Date.now() - Date.parse(x.when) < 7 * 864e5 && x.platforms?.length);
  const results = tried.flatMap((x) => x.platforms.map((p) => x.results?.[p]).filter(Boolean));
  const wp = await wallPosts(env), reactions = {};
  for (const r of Object.values(wp.reactions)) for (const [e, n] of Object.entries(r)) reactions[e] = (reactions[e] ?? 0) + n;
  const { surveyRows, tally } = await import('./survey.js');
  let rows = [];
  try { rows = await surveyRows(env); } catch { rows = []; } // D1 down: no data
  const t = tally(rows);
  const texts = [...wp.comments, ...rows.map((r) => r.idea).filter(Boolean)];
  const totalReactions = Object.values(reactions).reduce((a, n) => a + n, 0);
  const feel = {
    visitorProblems: healErr ? NO(`heal storage unreadable (${healErr})`) : env.DB || heal.length ? { state: 'ok', days: 7, reports: heal.reduce((a, r) => a + (r.n || 0), 0), errors: heal.filter((r) => r.kind === 'error' || r.kind === 'rejection').reduce((a, r) => a + (r.n || 0), 0), repaired: heal.filter((r) => String(r.kind).startsWith('repair')).reduce((a, r) => a + (r.n || 0), 0) } : NO('no heal reports storage'),
    siteCheck: report?.date ? { state: 'ok', at: report.date, status: report.status, ms: report.ms ?? null, problems: (report.problems ?? []).length } : NO('the weekly site check has not run yet'),
    delivery: results.length ? { state: 'ok', days: 7, attempts: results.length, published: results.filter((r) => r.ok).length, retried: results.filter((r) => (r.tries ?? 0) > 1).length, failed: results.filter((r) => r.ok === false && !r.skipped).length } : NO('no posts tried in the last 7 days'),
    reactions: totalReactions ? { state: 'ok', total: totalReactions, byEmoji: reactions } : NO('no fan wall reactions yet'),
    survey: t.total ? { state: 'ok', answers: t.total, song: t.song, more: t.more } : NO('no survey answers yet'),
    mood: texts.length ? { state: 'ok', texts: texts.length, themes: themeMoods(texts) } : NO('no fan text yet (wall comments, survey ideas)'),
  };
  return { at, see, hear, feel };
};

// The latest fan wall posts (the same 30 the wall shows): comment texts, and reactions per post (D1 counters when the
// database is bound, plus counts kept on the post itself). Used by the senses and the merch forecaster.
export const wallPosts = async (env) => {
  const ids = ((await env.WALL.get('index', 'json')) ?? []).slice(0, 30);
  const posts = (await Promise.all(ids.map((i) => env.WALL.get(`post:${i}`, 'json')))).filter(Boolean);
  const reactions = {};
  for (const p of posts) reactions[p.id] = Object.fromEntries(Object.entries(p.reactions ?? {}).filter(([, n]) => n > 0));
  if (env.DB) {
    try {
      for (const row of (await env.DB.prepare('SELECT post, emoji, n FROM reactions').all()).results ?? []) if (reactions[row.post]) reactions[row.post][row.emoji] = (reactions[row.post][row.emoji] ?? 0) + Number(row.n || 0);
    } catch (e) { if (!/no such table/i.test(String(e?.message || e))) throw e; } // no reaction yet = no table yet
  }
  return { posts, reactions, comments: posts.flatMap((p) => (p.comments ?? []).map((c) => String(c.text || '')).filter(Boolean)) };
};
