// 🔥 Viral exam: every post must pass before the Courier publishes it (band request 25 Nov 2026, after 60 posts got
// 83 views on average and 0 shares). Five parts, each a "hook" a cold viewer meets:
//   visual   - a video (reel) or a carousel; a single photo or text card loses cold viewers (11-21 views on the band's
//              account vs 150-210 for real footage)
//   audio    - a video with sound (every site reel carries a band song; Drive reels are the band's own edits)
//   text     - the opening line: 3-14 words, not a generic opener ("Bleeding Debts 316 is…", "Check out…", "New post")
//   description - a body that says what this is in searchable words (metal, groove, rap metal, christian…), 2+ lines
//   captions - one ask (send/share/tag, or an honest question) and 3-5 hashtags (Instagram's limit is 5)
// Pass = text AND captions pass, and at least 4 of the 5. What can be fixed safely is fixed first (a missing share ask is
// added). A failing post is held for the band with the reasons; the band's own approval overrides, as with the editor.
import { oneAsk } from './bots.js';
import { humanise } from './humaniser.js';

const GENERIC = /^(bleeding debts 316 is|bleedingdebts316 is|check out|new post|hey (guys|everyone)|hello|link in bio|follow us|we are bleeding debts)/i;
const SEARCHABLE = /\b(metal|groove|rap ?metal|nu ?metal|christian|heavy|riff|underground|romania|romanian|rock|band|song|music)\b/i;

const lines = (t) => String(t || '').split('\n').map((l) => l.trim()).filter(Boolean);
const words = (l) => l.replace(/#\S+/g, '').split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w));

// one ask is enough: a send/share/tag line, or a line that ends in a question
const asks = (t) => /\b(send|share|tag)\b/i.test(t) || /\?\s*$/m.test(t.split('\n').filter((l) => !/^\s*#/.test(l)).join('\n'));
export const viralExam = (item) => {
  const text = String(item.text || '');
  const ls = lines(text);
  const body = ls.filter((l) => !/^#/.test(l));
  const first = body[0] ?? '';
  const tags = (text.match(/#[\p{L}\p{N}_]+/gu) ?? []).length;
  const video = item.media?.type === 'video' || !!item.media?.drive || /\.(mp4|mov|webm)(\?|$)/i.test(item.media?.url || '');
  const carousel = item.media?.type === 'carousel' && (item.media.urls ?? []).length >= 2;
  const n = words(first).length;
  const checks = [
    { part: 'visual', ok: video || carousel, why: video || carousel ? '' : 'a single photo or text card: cold viewers scroll past (use a reel or a carousel)' },
    { part: 'audio', ok: video && item.sound !== 'silent', why: video ? (item.sound === 'silent' ? 'the video is silent' : '') : 'no sound (not a video)' },
    { part: 'text', ok: n >= 3 && n <= 14 && !GENERIC.test(first), why: n < 3 ? 'the opening line is too short to be a hook' : n > 14 ? `the opening line is ${n} words (max 14: it must land in 2 seconds)` : GENERIC.test(first) ? `generic opener ("${first.slice(0, 40)}")` : '' },
    { part: 'description', ok: body.length >= 2 && SEARCHABLE.test(body.slice(1).join(' ') || first), why: body.length < 2 ? 'no body under the hook' : 'the caption never says what this is in searchable words (metal, groove, christian…)' },
    { part: 'captions', ok: asks(text) && tags >= 3 && tags <= 5, why: !asks(text) ? 'no ask (send/share/tag, or one honest question)' : tags < 3 ? `only ${tags} hashtag(s) (3-5)` : tags > 5 ? `${tags} hashtags (max 5, the Instagram limit)` : '' },
  ];
  const score = checks.filter((c) => c.ok).length;
  const must = checks.filter((c) => (c.part === 'text' || c.part === 'captions') && !c.ok);
  const passed = !must.length && score >= 4;
  return { passed, score, checks, issues: checks.filter((c) => !c.ok).map((c) => `viral exam · ${c.part}: ${c.why}`) };
};

// Fix what can be fixed without inventing anything (the share ask), then examine. Mutates item.text when fixed.
export const examAndFix = (item, k = 0) => {
  if (item.approved) return { passed: true, score: 5, checks: [], issues: [], approved: true };
  // humaniser gate first (DIP, 9 Dec): pause dashes and hidden watermark characters out of hive-written text
  const human = humanise(item.text);
  if (human !== item.text) { item.text = human; item.examFixed = 'humanised (dashes, hidden characters)'; }
  const fixedText = oneAsk(item.text, k);
  if (fixedText !== item.text) { item.text = fixedText; item.examFixed = [item.examFixed, 'added a share ask'].filter(Boolean).join('; '); }
  for (const [p, c] of Object.entries(item.captions ?? {})) if (c) item.captions[p] = oneAsk(humanise(c), k); // per-platform captions too
  const r = viralExam(item);
  const vs = viralScore(item);
  // The score is a gate too (band, 2 Dec 2026: low-scoring posts were going out and got no engagement):
  // reels need VIRAL_BAR.video, carousels/photos VIRAL_BAR.other. Only a band approval in the Studio skips it.
  const bar = barFor(item);
  // Scripted reels (tools/shorts, written and watched before they are queued) answer to the hard checks above, not to this
  // formula: over 23 real carousels the score had no link with reach (rank correlation 0.02; a 100/100 post reached 9
  // people), and chasing it made every caption sound the same.
  if (r.passed && !item.scripted && vs.score < bar) {
    r.passed = false;
    r.issues.push(`viral score ${vs.score}/100 is below the bar of ${bar}: ${vs.tips.slice(0, 3).join('; ')}`);
  }
  item.exam = { score: r.score, passed: r.passed, viral: vs.score, bar, at: new Date().toISOString() };
  return r;
};
export const VIRAL_BAR = { video: 85, other: 80 };
export const barFor = (item) => (item.media?.type === 'video' || item.media?.drive || /\.(mp4|mov|webm)(\?|$)/i.test(item.media?.url || '') ? VIRAL_BAR.video : VIRAL_BAR.other);

// 💯 Virality score 0-100 with rewrite tips (band protocol 26 Nov 2026: score every draft before it is posted).
// Weights follow the platforms' public ranking signals: watch/loop (video + sound), the 0-2 s hook, searchability,
// sends/shares and comments. A score, not a gate: the exam above still decides what may be posted.
const HOOKY = /\b(why|nobody|real reason|didn'?t|unpopular|pov|vs|stop|never|secret|truth|mistake|wait)\b|\d/i;
export const viralScore = (item) => {
  const ex = viralExam(item);
  const ok = Object.fromEntries(ex.checks.map((c) => [c.part, c.ok]));
  const text = String(item.text || '');
  const body = text.split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#'));
  const first = body[0] ?? '';
  const n = first.replace(/#\S+/g, '').split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
  const tags = (text.match(/#[\p{L}\p{N}_]+/gu) ?? []).length;
  const parts = [
    [ok.visual ? 20 : 0, 20, 'use a reel (best) or a carousel: single photos lose cold viewers'],
    [ok.audio ? 12 : 0, 12, 'give the video sound (a band song hook)'],
    [ok.text ? (n >= 5 && n <= 10 ? 14 : 10) : 0, 14, n > 10 ? `cut the opening line to 5-10 words (now ${n})` : 'open with a 5-10 word hook that lands in 2 seconds'],
    [HOOKY.test(first) ? 8 : 0, 8, 'make line 1 a curiosity/tension hook ("why…", "nobody tells you…", a number, "POV")'],
    [ok.description ? 12 : 0, 12, 'say what it is in searchable words (groove metal, christian metal, romania…)'],
    [asks(text) ? 12 : 0, 12, 'ask for one send/share ("send this to the friend who…")'],
    [tags >= 3 && tags <= 5 ? 8 : 0, 8, `use 3-5 hashtags (now ${tags})`],
    [/\?\s*$/m.test(body.slice(1).join('\n')) ? 8 : 0, 8, 'end with one honest question fans want to answer (comments)'],
    [body.length >= 3 && body.length <= 8 ? 6 : 0, 6, 'keep it to 3-8 short lines'],
  ];
  const score = parts.reduce((s, [got]) => s + got, 0);
  return { score, tips: parts.filter(([got, max]) => got < max).map(([, , tip]) => tip), exam: ex.passed };
};
