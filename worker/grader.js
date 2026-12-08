// 💯 Grader + coach (CF-2, docs/plans/content-factory.md). A 100-point CONTENT-QUALITY score for one draft: it says how
// well the caption is built, never how it performed. It is never shown as engagement (no views, likes or reach here).
// It runs together with the viral exam (worker/viral.js examAndFix + VIRAL_BAR), never instead of it.
// Five pillars: Triple Hook 30, CIA (curiosity, interest, action) 25, education/save 20, SEO/platform fit 15, asset
// grounding 10. Pass = 85 for every format. A draft below the bar is coached (≤ 3 deterministic passes of template
// rewrites built only from the draft's real assets and the band's true story); still below → it waits with its grade
// card, never published. An AI audit is optional, one call at most, inside the caller's TEAM cost.
// The rules below are distilled from the skills the worker cannot read at runtime: .claude/skills/ig-reel (hook in 2 s,
// loop, payoff), ig-caption (one ask, no link in the caption, ≤ 5 hashtags, search words in the text, 125 visible
// characters), ig-human (slop lexicon, em dashes, reflex bait), social-swarm (the viral score parts), mkt-copywriting
// (specific over vague, one CTA, supportable claims), mkt-ai-seo (say what it is in words people search).
import { assetFacts, resolveAssets, checkDraft } from './assetbrain.js';

export const GRADE_BAR = 85;
export const MAX_PASSES = 3;
export const GRADE_KIND = 'content-quality score (how the post is built), not engagement';

export const RUBRIC = {
  pillars: { hook: 30, cia: 25, save: 20, seo: 15, asset: 10 },
  // dead phrases fail the CIA pillar outright (ig-human reflex bait, ig-caption "no link in the caption", band feedback)
  dead: [
    ['new song out now', /\bnew (song|single|track|music|video|album|ep)\b[^.\n]{0,12}\bout now\b/i],
    ['out now', /\bout now\b/i],
    ['link in bio', /\blinks? in (the |my |our )?bio\b/i],
    ['check it out', /\bcheck (it|us|this|them) out\b/i],
    ['stream now', /\bstream (it |this )?now\b/i],
    ["don't forget to", /\bdon'?t forget to\b/i],
    ['hope you enjoy', /\bhope you (enjoy|like)\b/i],
    ['follow for more', /\b(follow|like) (for|4) more\b/i],
    ['stop scrolling', /\bstop scrolling\b/i],
    ['double tap if', /\bdouble tap if\b/i],
    ['tag someone who needs this', /\btag someone who needs this\b/i],
  ],
  // ig-human slop lexicon (the part that shows up in band captions) + the polished voice postGuard refuses
  slop: [['delve', ''], ['leverage', 'use'], ['robust', 'strong'], ['seamless', 'smooth'], ['crucial', 'key'], ['testament to', 'proof of'], ["in today's fast-paced world", ''], ['elevate', 'lift'], ['unlock', 'open'], ['game-changer', 'big change'], ['game changer', 'big change'], ['excited to', 'here to'], ['thrilled', 'glad'], ['embark on', 'start'], ['journey', 'road'], ['the algorithm loves', ''], ["run don't walk", '']],
  generic: /^(bleeding debts 316 is|bleedingdebts316 is|check out|new post|hey (guys|everyone)|hello|link in bio|follow us|we are bleeding debts)/i,
  hooky: /\b(why|nobody|real reason|didn'?t|unpopular|pov|vs|stop|never|secret|truth|mistake|wait|what if|how)\b|\d|\?/i,
  payoff: /\b(swipe|wait for|listen for|watch|turn it up|till the end|to the end|here'?s|the answer|keep reading|pov|nobody:)|→|\bat \d+:\d\d\b/i,
  concrete: /\d|"[^"\n]{3,}"|“[^”\n]{3,}”|\bromania|\bmr\.? ?d\.?i\.?p\b|\brush\b|\b(christian|groove|nu|dark|rap|death|black|heavy) metal\b|\bmetalcore\b|\barcade\b|\bko-fi\b|\bjohn \d/i,
  ask: /\b(send|share|tag)\b[^.\n]*\b(this|it|friend|someone|person|one)\b|\bcomment\b|\bdm us\b/i,
  edu: /\b(why|how|the real reason|lesson|learned|made after|after (the|our|a) (day job|shift|work)|in our own words|written|recorded|mixed|what it means)\b|\b(john|psalm|matthew|joshua) \d/i,
  save: /\b(save this|save it|wait for|listen for|watch for|rewatch|replay|on loop|turn it up|keep this)\b|\bat \d+:\d\d\b/i,
  search: ['metal', 'christian metal', 'groove metal', 'nu metal', 'dark metal', 'metalcore', 'heavy', 'riff', 'underground', 'romania', 'romanian', 'band', 'song', 'lyrics', 'faith', 'breakdown'],
  sources: {
    hook: 'ig-reel (hook lands in 2 s, 3 stacked hooks, payoff), social-media-skills hook-writer (open a gap, pay it off)',
    cia: 'mkt-copywriting (specific over vague, one CTA), ig-caption (one ask, no link in the caption), ig-human (reflex bait)',
    save: 'wondelai contagious (practical value), ig-reel (payoff worth a replay)',
    seo: 'mkt-ai-seo + ig-caption (searchable words in the text, ≤ 5 hashtags, 125 visible characters), ig-human (slop, em dashes)',
    asset: 'content factory plan: every draft carries a real asset and talks about it',
  },
};

const bodyOf = (t) => String(t || '').split('\n').map((l) => l.trim()).filter((l) => l && !/^#/.test(l));
const wc = (l) => String(l || '').replace(/#\S+/g, '').split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
const tagsOf = (t) => String(t || '').match(/#[\p{L}\p{N}_]+/gu) ?? [];
const low = (s) => String(s || '').toLowerCase();
export const deadIn = (t) => RUBRIC.dead.filter(([, rx]) => rx.test(String(t || ''))).map(([name]) => name);
const slopIn = (t) => RUBRIC.slop.filter(([w]) => low(t).includes(w)).map(([w]) => w).concat(/—/.test(String(t || '')) ? ['em dash'] : []);
const foreignUrl = (t) => /https?:\/\/(?!claude-coding\.bleedingdebts316\.workers\.dev)\S+/i.test(String(t || ''));
const termsIn = (t) => new Set(RUBRIC.search.filter((w) => new RegExp(`\\b${w}\\b`, 'i').test(t)).map((w) => w.split(' ').at(-1) === 'metal' ? 'metal' : w)).size;
const mentions = (t, f) => {
  const s = low(t);
  return !!((f.title && s.includes(low(f.title))) || (f.line && s.includes(low(f.line).split(/\s+/).slice(0, 4).join(' '))) || (f.at && s.includes(f.at)));
};

// The grade: { score, pillars, deductions: [{ pillar, code, pts, why, fix }], dead, rejected, passed, bar, kind }
export const gradeContent = (item, opts = {}) => {
  const assets = opts.assets ?? resolveAssets(item?.assets);
  const f = assetFacts(assets);
  const text = String(item?.text || '');
  const body = bodyOf(text);
  const [l1 = '', l2 = '', l3 = ''] = body;
  const dead = deadIn(text);
  const D = [];
  const part = (pillar, code, max, got, why, fix) => { if (got < max) D.push({ pillar, code, pts: max - got, why, fix }); return got; };
  // 1) Triple Hook (30)
  const ok1 = wc(l1) >= 3 && wc(l1) <= 14 && !RUBRIC.generic.test(l1) && !deadIn(l1).length;
  const h1 = part('hook', 'hook1', 12, ok1 ? 6 + (RUBRIC.hooky.test(l1) ? 4 : 0) + (wc(l1) <= 10 ? 2 : 0) : 0, !l1 ? 'no opening line' : !ok1 ? `line 1 is not a hook ("${l1.slice(0, 50)}")` : 'line 1 has no tension word or is over 10 words', 'open with a 5-10 word line that opens a gap: why…, nobody tells you…, unpopular opinion…');
  const h2 = part('hook', 'hook2', 9, (l2 ? 3 : 0) + (l2 && wc(l2) <= 20 ? 2 : 0) + (RUBRIC.concrete.test(l2) ? 4 : 0), !l2 ? 'no second hook line' : 'line 2 has no concrete detail (a name, a number, the genre, Romania)', 'line 2 = the stake, with one concrete true detail');
  const h3 = part('hook', 'hook3', 9, (l3 ? 3 : 0) + (l3 && wc(l3) <= 20 ? 2 : 0) + (RUBRIC.payoff.test(l3) ? 4 : 0), !l3 ? 'no third hook line' : 'line 3 does not promise a payoff (swipe, wait for…, listen for…)', 'line 3 = what they get if they stay: swipe →, wait for "<lyric>"…');
  // 2) CIA (25): dead phrases fail the whole pillar
  const asks = body.filter((l) => RUBRIC.ask.test(l)).length;
  let cia = part('cia', 'curiosity', 8, RUBRIC.hooky.test(`${l1} ${l2}`) || body.some((l) => /\?\s*$/.test(l)) ? 8 : 0, 'no curiosity gap and no question', 'add a tension word up top or one honest question');
  cia += part('cia', 'interest', 9, (mentions(text, f) ? 5 : 0) + (body.slice(1).some((l) => RUBRIC.concrete.test(l)) ? 4 : 0), 'nothing specific: name the song, a lyric line or a true detail', 'quote the asset: the song title, its lyric line, the time it hits');
  cia += part('cia', 'action', 8, asks === 1 ? 8 : asks > 1 ? 4 : 0, asks > 1 ? `${asks} asks (one ask converts, two is none)` : 'no ask', 'one ask: send this to the friend who…');
  if (dead.length) { D.push({ pillar: 'cia', code: 'dead', pts: cia, why: `dead phrase(s): ${dead.join(', ')}`, fix: 'cut them and point at the real asset instead' }); cia = 0; }
  // 3) Education / save (20)
  const sv = part('save', 'teach', 10, RUBRIC.edu.test(text) ? 10 : 0, 'teaches nothing (no why/how, no true story behind the song)', 'add one true line: what the song is about in our own words') + part('save', 'save', 10, RUBRIC.save.test(text) ? 10 : 0, 'no reason to save or replay', 'give a replay trigger: wait for "<lyric>" at m:ss in the song');
  // 4) SEO / platform fit (15)
  const terms = termsIn(body.join(' '));
  const tags = tagsOf(text).length;
  const seo = part('seo', 'terms', 5, terms >= 2 ? 5 : terms === 1 ? 2 : 0, `${terms} searchable term(s) in the text`, 'say what it is in words people type: christian metal, groove metal, romania…')
    + part('seo', 'tags', 4, tags >= 3 && tags <= 5 ? 4 : tags === 6 ? 2 : 0, `${tags} hashtag(s) (3-5)`, 'use 3-5 specific hashtags, #bleedingdebts316 first')
    + part('seo', 'fit', 3, l1.length <= 125 && text.length <= 2200 && !foreignUrl(text) ? 3 : 0, foreignUrl(text) ? 'a link in the caption (captions are not clickable)' : 'too long for the visible part', 'line 1 under 125 characters, no links in the caption')
    + part('seo', 'human', 3, slopIn(text).length ? 0 : 3, `reads like AI copy (${slopIn(text).join(', ')})`, 'plain words, commas instead of em dashes');
  // 5) Asset grounding (10)
  const chk = checkDraft({ assets: assets.map((a) => a.id) });
  const as = part('asset', 'asset-none', 5, chk.ok ? 5 : 0, chk.why || 'no asset', 'attach a real clip, lyric line or track') + part('asset', 'asset-mention', 5, chk.ok && mentions(text, f) ? 5 : 0, 'the text never mentions its asset', 'name the song or quote its lyric line');
  const pillars = { hook: h1 + h2 + h3, cia, save: sv, seo, asset: as };
  const score = Object.values(pillars).reduce((s, v) => s + v, 0);
  const rejected = chk.ok ? null : chk.why;
  return { score, pillars, deductions: D, dead, rejected, passed: !rejected && score >= GRADE_BAR, bar: GRADE_BAR, kind: GRADE_KIND };
};

// ---------- the coach: deterministic template rewrites from the real assets ----------
const HOOKS = [
  (f) => f.line && f.title && `why we wrote "${f.line}" into "${f.title}".`,
  (f) => f.title && `nobody tells you "${f.title}" was made after the day job.`,
  (f) => f.line && `unpopular opinion: "${f.line}" is our heaviest line.`,
];
const hookLine = (f, k) => {
  for (let j = 0; j < HOOKS.length; j++) { const h = HOOKS[(k + j) % HOOKS.length](f); if (h && wc(h) <= 12) return h; }
  return 'why two guys in romania still make metal after work.';
};
const tensionLine = (f) => `${low(f.genre)} from two guys in romania: no label, made after the day job.`;
const payoffLine = (f) => (f.line && f.at ? `wait for "${f.line}" at ${f.at} in the song.` : f.line ? `listen for "${f.line}".` : 'turn it up and listen to the end.');
const pointerLine = (f) => (f.title ? `"${f.title}" is free on our site, turn it up.` : 'the full song is free on our site, turn it up.');
const meaningLine = (f) => {
  if (!f.meaning) return 'made after the day job by two guys in romania.';
  const m = f.meaning.replace(/^about\s+/i, '').replace(/\.$/, '');
  const short = m.length > 90 ? `${m.slice(0, 90).replace(/[ ,;]+\S*$/, '')}` : m;
  return `the song in our own words: ${short.charAt(0).toLowerCase()}${short.slice(1)}.`;
};
const questionLine = (f) => (f.title ? `what line from "${f.title}" stuck with you?` : 'what song got you through your worst year?');
const ASKS = ['send this to the friend who still believes in real, heavy music.', 'send this to someone who needs to hear it today.', 'share this with the one friend who gets it.'];
const tagLine = (tags, f) => {
  const pool = ['#bleedingdebts316', ...tags.map(low), ...(f.hashtags ?? []).map(low), '#christianmetal', '#undergroundmetal', '#romanianmetal'];
  return [...new Set(pool)].slice(0, Math.max(3, Math.min(5, new Set(tags.map(low)).size || 4))).join(' ');
};

const rewrite = (text, f, k) => {
  const done = [];
  let t = String(text || '').replace(/\r/g, '');
  for (const [name, rx] of RUBRIC.dead) if (rx.test(t)) { t = t.replace(new RegExp(rx.source, 'gi'), ''); done.push(`cut dead phrase "${name}"`); }
  for (const [w, to] of RUBRIC.slop) if (low(t).includes(w)) { t = t.replace(new RegExp(w.replace(/[-']/g, '.'), 'gi'), to); done.push(`plain word for "${w}"`); }
  if (/—/.test(t)) { t = t.replace(/\s*—\s*/g, ', '); done.push('em dash → comma'); }
  if (foreignUrl(t)) { t = t.replace(/https?:\/\/(?!claude-coding\.bleedingdebts316\.workers\.dev)\S+/gi, ''); done.push('removed a link from the caption'); }
  t = t.replace(/\(\s*\)/g, '').replace(/[ \t]+([.,!?:;])/g, '$1').replace(/[ \t]{2,}/g, ' ');
  let B = bodyOf(t).filter((l) => /[\p{L}\p{N}]/u.test(l) || /→/.test(l));
  let tags = tagsOf(t);
  B = B.map((l) => l.replace(/#[\p{L}\p{N}_]+/gu, '').trim()).filter(Boolean);
  const g1 = B[0] && wc(B[0]) >= 3 && wc(B[0]) <= 10 && !RUBRIC.generic.test(B[0]) && RUBRIC.hooky.test(B[0]);
  if (!g1) { B[0] = hookLine(f, k); done.push('new line 1 hook from the asset'); }
  if (!B[1] || !RUBRIC.concrete.test(B[1]) || wc(B[1]) > 20) { if (B[1] && !RUBRIC.ask.test(B[1]) && !/\?\s*$/.test(B[1])) B[1] = tensionLine(f); else B.splice(1, 0, tensionLine(f)); done.push('line 2: the stake with a true detail'); }
  if (!B[2] || !RUBRIC.payoff.test(B[2]) || wc(B[2]) > 20) { B.splice(2, 0, payoffLine(f)); done.push('line 3: a payoff from the asset'); }
  const has = (rx) => rx.test(B.join('\n'));
  const askAt = () => B.findIndex((l, i) => i > 2 && RUBRIC.ask.test(l));
  const before = () => (askAt() > 0 ? askAt() : B.length);
  if (!mentions(B.join('\n'), f) || !has(RUBRIC.save)) { B.splice(before(), 0, pointerLine(f)); done.push('points at the real asset (song + where to hear it)'); }
  if (!has(RUBRIC.edu)) { B.splice(Math.min(3, B.length), 0, meaningLine(f)); done.push('one true line about the song (band\'s own meaning)'); }
  if (!B.some((l, i) => i > 0 && /\?\s*$/.test(l))) { B.splice(before(), 0, questionLine(f)); done.push('one honest question'); }
  const asks = B.map((l, i) => (i > 0 && RUBRIC.ask.test(l) ? i : -1)).filter((i) => i > 0);
  if (!asks.length) { B.push(ASKS[((k % ASKS.length) + ASKS.length) % ASKS.length]); done.push('one share ask'); }
  if (asks.length > 1) { B = B.filter((_, i) => !asks.slice(1).includes(i)); done.push('one ask only'); }
  if (termsIn(B.join(' ')) < 2) { B[1] = tensionLine(f); done.push('searchable words (genre, romania)'); }
  // keep 3-8 lines (the viral score's shape): drop optional middle lines first, never the hooks, ask, question or pointer
  const keep = (l, i) => i < 3 || RUBRIC.ask.test(l) || /\?\s*$/.test(l) || (f.title && l.includes(`"${f.title}"`));
  while (B.length > 8) { const j = B.findIndex((l, i) => !keep(l, i)); if (j < 0) break; B.splice(j, 1); done.push('trimmed to 8 lines'); }
  const n = tags.length;
  if (n < 3 || n > 5 || !tags.some((x) => low(x) === '#bleedingdebts316')) { tags = tagLine(tags, f).split(' '); done.push('3-5 specific hashtags'); }
  const out = `${B.slice(0, 3).join('\n')}\n\n${B.slice(3).join('\n')}\n\n${tags.join(' ')}`.replace(/\n{3,}/g, '\n\n').trim();
  return { text: out, done };
};

// Coach: grade → deterministic rewrite → grade, at most MAX_PASSES times; then, only if still below the bar and the
// caller allows it, ONE optional AI audit (the caller counts it against its TEAM cost). Returns the Before → After card.
export const coach = async (item, { assets = null, k = 0, ai = null } = {}) => {
  const as = assets ?? resolveAssets(item?.assets);
  const f = assetFacts(as);
  let text = String(item?.text || '');
  const first = gradeContent({ ...item, text }, { assets: as });
  let g = first; const passes = [];
  for (let p = 0; p < MAX_PASSES && !g.passed && !g.rejected; p++) {
    const r = rewrite(text, f, k + p);
    if (r.text === text) break;
    text = r.text; g = gradeContent({ ...item, text }, { assets: as });
    passes.push({ pass: p + 1, score: g.score, rewrites: r.done, left: g.deductions.map((d) => `${d.pillar} -${d.pts}: ${d.why}`) });
  }
  let aiUsed = 0;
  if (!g.passed && !g.rejected && typeof ai === 'function') {
    aiUsed = 1;
    const s = await ai(text, g);
    const g2 = s ? gradeContent({ ...item, text: s }, { assets: as }) : null;
    if (g2 && g2.score > g.score) { text = s; g = g2; passes.push({ pass: 'ai', score: g.score, rewrites: ['AI audit rewrite'], left: g.deductions.map((d) => `${d.pillar} -${d.pts}: ${d.why}`) }); }
  }
  return { text, passed: g.passed, before: first.score, after: g.score, grade: g, passes, aiUsed, card: gradeCard(first, g, passes) };
};

// The card the Studio / War Room shows next to an item (never as engagement)
export const gradeCard = (before, after, passes = []) => ({
  score: after.score, before: before.score, bar: GRADE_BAR, passed: after.passed, kind: GRADE_KIND,
  pillars: after.pillars, left: after.deductions.map((d) => ({ pillar: d.pillar, pts: d.pts, why: d.why, fix: d.fix })),
  passes: passes.map((p) => ({ pass: p.pass, score: p.score, rewrites: p.rewrites })), rejected: after.rejected ?? null, at: new Date().toISOString(),
});

// The prompt for the optional AI audit (one call; the caller runs it and checks the result with postGuard)
export const auditPrompt = (text, g) => `Rewrite this Instagram caption for Bleeding Debts 316 so it scores 85+ on this rubric. Keep every fact; invent nothing (no numbers, events or quotes that are not in it). Rubric: lines 1-3 are three stacked hooks (line 1: 5-10 words with a tension word; line 2: a concrete true detail; line 3: a payoff such as "wait for…" or "swipe →"); one honest question; exactly ONE ask ("send this to the friend who…"); name the song or quote its lyric line; one true line on what the song is about; searchable words (christian metal, groove metal, romania); 3-5 hashtags incl. #bleedingdebts316; no links, no "link in bio", no "out now", no em dashes. Fix these points: ${g.deductions.map((d) => d.fix).join('; ')}.\n\nCAPTION:\n${text}`;
