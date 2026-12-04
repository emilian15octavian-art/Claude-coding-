// 👕 Merch forecaster: which lyric lines and motifs would make the best first merch, ranked ONLY from signals the hive
// really has. Never invents sales, prices or demand. Thin data → "insufficient data" (overall and per concept).
// Concepts: every hook line of the band's songs (public/tools/clipper/hooks.json = copy of content-lyrics/hooks.json,
// the band's own lyric sheets) and recurring motifs (a word that appears in 2+ hook lines).
// Signals per concept (each shown with its numbers next to the score):
//   posts     Studio posts whose text uses the line (or the motif), and their Instagram score from the Learner
//   survey    fan survey votes for the concept's song, plus how many fans asked for merch
//   wall      fan wall reactions on posts that name the song or quote the line
// Score = 0–100, relative to the best concept in this run; a concept needs MIN_EVENTS signal events to be ranked.
//
// Admin API (behind the admin gate, worker/hivecmd.js):
//   GET /api/fans/admin/merch → { at, state: 'ok' | 'insufficient data', why?, events, concepts: [{ id, kind: 'line'|'motif',
//        song, text, score: number|null, state, signals: { posts, postScoreAvg, surveyVotes, wallReactions }, because }],
//        merchInterest, route: { name, why, steps, verify }, checklist: [{ item, done: true|false|null, evidence }] }
import { SONGS } from './survey.js';
import { wallPosts } from './senses.js';

export const MIN_EVENTS = 3; // per concept
export const MIN_TOTAL = 10; // across all concepts, before any ranking is shown as meaningful
const norm = (s) => String(s || '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
const key = (s) => norm(s).replace(/ /g, '');
const STOP = new Set('a an and the of to in on for with you your you re re yeah oh no not is are be made out never with while most our we it its my me i at as by from or so that this'.split(' '));
const songName = (slug) => SONGS.find((s) => key(s) === key(slug.replace(/-/g, ''))) ?? slug;

export const concepts = (hooks) => {
  const out = [], words = new Map();
  for (const [slug, h] of Object.entries(hooks ?? {})) {
    if (!h || !Array.isArray(h.lines)) continue;
    for (const line of h.lines) {
      const text = String(line).replace(/[,.;:]+$/, '').trim();
      if (norm(text).split(' ').length < 2) continue;
      out.push({ id: `line:${slug}:${key(text).slice(0, 40)}`, kind: 'line', slug, song: songName(slug), text });
      for (const w of new Set(norm(text).split(' ').filter((x) => x.length >= 4 && !STOP.has(x)))) { const e = words.get(w) ?? { n: 0, slugs: new Set() }; e.n++; e.slugs.add(slug); words.set(w, e); }
    }
  }
  for (const [w, e] of words) if (e.n >= 2) { const slug = [...e.slugs][0]; out.push({ id: `motif:${w}`, kind: 'motif', slug, song: e.slugs.size === 1 ? songName(slug) : 'several songs', text: w, slugs: [...e.slugs] }); }
  return out;
};

const uses = (c, text) => { const t = norm(text); return c.kind === 'line' ? t.includes(norm(c.text)) : new RegExp(`\\b${c.text}\\b`).test(t); };

export const forecast = ({ hooks, studio = [], survey = { total: 0, song: {}, more: {} }, wall = { posts: [], reactions: {} } }) => {
  const list = concepts(hooks);
  const merchInterest = Number(survey.more?.merch) || 0;
  const scored = list.map((c) => {
    const posts = studio.filter((x) => uses(c, `${x.text || ''}\n${Object.values(x.captions ?? {}).join('\n')}`));
    const metric = posts.filter((x) => typeof x.score === 'number');
    const postScoreAvg = metric.length ? Math.round(metric.reduce((a, x) => a + x.score, 0) / metric.length * 10) / 10 : null;
    const songs = c.slugs ?? [c.slug];
    const surveyVotes = songs.reduce((a, s) => a + Object.entries(survey.song ?? {}).filter(([k]) => key(k) === key(s.replace(/-/g, ''))).reduce((b, [, n]) => b + n, 0), 0);
    const wallReactions = (wall.posts ?? []).filter((p) => { const t = `${p.title || ''}\n${p.text || ''}`; return uses(c, t) || songs.some((s) => norm(t).includes(norm(songName(s)))); })
      .reduce((a, p) => a + Object.values(wall.reactions?.[p.id] ?? {}).reduce((b, n) => b + n, 0), 0);
    const events = posts.length + metric.length + surveyVotes + wallReactions;
    const raw = posts.length * 1 + (postScoreAvg ?? 0) * metric.length * 0.5 + surveyVotes * 2 + wallReactions * 1;
    return { ...c, events, raw, signals: { posts: posts.length, scoredPosts: metric.length, postScoreAvg, surveyVotes, wallReactions } };
  });
  const total = scored.reduce((a, c) => a + c.events, 0);
  const best = Math.max(0, ...scored.filter((c) => c.events >= MIN_EVENTS).map((c) => c.raw));
  const ranked = scored.map((c) => {
    const ok = c.events >= MIN_EVENTS && total >= MIN_TOTAL && best > 0;
    const because = [c.signals.posts ? `used in ${c.signals.posts} post(s)` : null, c.signals.postScoreAvg != null ? `Instagram score ${c.signals.postScoreAvg} avg over ${c.signals.scoredPosts}` : null, c.signals.surveyVotes ? `${c.signals.surveyVotes} survey vote(s) for ${c.song}` : null, c.signals.wallReactions ? `${c.signals.wallReactions} wall reaction(s)` : null].filter(Boolean).join('; ') || 'no signal yet';
    const { raw, events, slugs, ...rest } = c;
    return { ...rest, events, score: ok ? Math.round(raw / best * 100) : null, state: ok ? 'ok' : 'insufficient data', because, ...(slugs ? { songs: slugs.map(songName) } : {}) };
  }).sort((a, b) => (b.score ?? -1) - (a.score ?? -1) || b.events - a.events || a.text.localeCompare(b.text));
  const top = ranked.find((c) => c.score != null);
  return {
    at: new Date().toISOString(),
    state: total >= MIN_TOTAL && top ? 'ok' : 'insufficient data',
    ...(total >= MIN_TOTAL && top ? {} : { why: `only ${total} signal event(s) across all concepts (needs ${MIN_TOTAL}, and ${MIN_EVENTS} on a concept to rank it): keep posting hook lines, collecting survey answers and wall reactions` }),
    events: total, merchInterest, surveyAnswers: survey.total || 0, concepts: ranked,
    route: {
      name: 'Print-on-demand, free to open (no upfront stock)',
      why: 'Nothing is printed until a fan orders, so there is no stock, no warehouse and no money spent before demand is real; it keeps the band on free tiers.',
      steps: ['Pick the top concept with real signals (above)', 'Make the artwork from the band\'s own lettering + the signature logo (admin compositor)', 'Open a free print-on-demand storefront that the band\'s Ko-fi page can link to (Ko-fi Shop or a POD service with a free plan)', 'Order one sample for the band before announcing', 'Announce with real photos of the sample, no invented scarcity'],
      verify: 'Fees, payout terms and shipping to Romania change: the band checks the current terms on the provider\'s own page before opening (no paid plan, no upfront order).',
    },
    checklist: [
      { item: 'A concept ranked from real signals', done: !!top, evidence: top ? `${top.text} (${top.because})` : 'insufficient data' },
      { item: 'Fans asked for merch in the survey', done: merchInterest > 0, evidence: `${merchInterest} of ${survey.total || 0} answers ticked "merch"` },
      { item: 'Lyric text taken from the band\'s own sheet (content-lyrics)', done: list.length > 0, evidence: `${list.filter((c) => c.kind === 'line').length} hook lines loaded from hooks.json` },
      { item: 'Artwork carries the signature logo', done: null, evidence: 'band to confirm in the admin (🏷️ compositor)' },
      { item: 'Sample ordered and checked by the band', done: null, evidence: 'band to confirm' },
      { item: 'Storefront terms checked (free plan, no upfront stock)', done: null, evidence: 'band to confirm on the provider\'s page' },
    ],
  };
};

// Gathers the real inputs and runs the forecast.
export const merchBoard = async (env) => {
  let hooks = {};
  try { const r = await env.ASSETS.fetch(new Request('https://x/tools/clipper/hooks.json')); if (r.ok) hooks = await r.json(); } catch { hooks = {}; } // no hooks file in this build: no concepts
  const studio = ((await env.WALL.get('studio', 'json')) ?? []).filter((x) => x.status === 'published' || x.platforms?.some((p) => x.results?.[p]?.ok));
  const { surveyRows, tally } = await import('./survey.js');
  let rows = [];
  try { rows = await surveyRows(env); } catch { rows = []; } // D1 down: survey counts as no signal
  const out = forecast({ hooks, studio, survey: tally(rows), wall: await wallPosts(env) });
  if (!Object.keys(hooks).filter((k) => !k.startsWith('_')).length) return { ...out, state: 'insufficient data', why: 'hook lines not available (/tools/clipper/hooks.json missing from this build)' };
  return out;
};
