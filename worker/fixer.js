// 🧯 Fixer: repairs broken posts before they go out, and never moves them (band request 26 Nov 2026: "install bots
// that fix broken posts and make sure they respect the schedule").
// Broken = text a model wrote ABOUT a post (hook-pattern notes, [placeholders], "Blank line", "Link in bio"…), see
// leaks.js. Repair = the post keeps its time, platforms, media and slot; only the words are replaced by one of the
// band's own caption blocks (captionbank.js: true, on-brand, already passes the viral exam on a reel or carousel).
// It runs inside the Courier's editor gate at every wake-up (right before posting) and as the 'fixer' bot that looks
// 48 hours ahead, so the band sees the repair in the Studio before the post time.
import { leaksIn, LINK_IN_BIO } from './leaks.js';
import { CAPTION_BANK, bankCaption, pickBank } from './captionbank.js';

const allText = (x) => [x.text, ...Object.values(x.captions ?? {})].filter(Boolean).join('\n');
const reached = (x) => (x.platforms ?? []).some((p) => x.results?.[p]?.ok);

// Repair one post in place. Returns the reasons it was broken ([] = nothing to do). Time/platforms/media never change.
export const repairPost = (x, k = 0, recentBank = []) => {
  if (!x || x.approved || reached(x)) return [];
  // small fix first: "link in bio" removed from an otherwise good caption (band rule), nothing else changes
  const cut = (t) => String(t).replace(LINK_IN_BIO, '').replace(/[ \t]+\n/g, '\n').trim();
  if (LINK_IN_BIO.test(allText(x))) { LINK_IN_BIO.lastIndex = 0; x.text = cut(x.text || ''); for (const p of Object.keys(x.captions ?? {})) if (x.captions[p]) x.captions[p] = cut(x.captions[p]); x.trimmed = 'removed "link in bio"'; }
  LINK_IN_BIO.lastIndex = 0;
  const why = leaksIn(allText(x));
  if (!why.length) return [];
  const block = pickBank(k, recentBank);
  const from = String(x.text || '').slice(0, 300);
  x.text = bankCaption(block);
  for (const p of Object.keys(x.captions ?? {})) if (x.captions[p] && leaksIn(x.captions[p]).length) delete x.captions[p]; // a broken per-platform caption falls back to the repaired text
  x.fixed = { at: new Date().toISOString(), why, from, bank: block.id };
  recentBank.push(block.id);
  return why;
};

// Caption blocks already used anywhere in the queue (the daily Drive reels use them too): a repair never repeats one.
export const usedBank = (list) => CAPTION_BANK.filter((b) => list.some((x) => String(x.text || '').includes(b.hook))).map((b) => b.id);

// Repair every not-yet-posted post due within `horizonH` hours. Held posts whose time has not come yet are
// re-queued after a repair only if the hold was about the broken text; a late post is never pushed out by the Fixer.
export const fixQueue = (list, now = Date.now(), horizonH = 48) => {
  const recentBank = usedBank(list);
  const fixed = [];
  list.forEach((x, k) => {
    if (!['queued', 'held'].includes(x.status) || Date.parse(x.when) > now + horizonH * 36e5) return;
    const why = repairPost(x, k, recentBank);
    if (!why.length) return;
    if (x.status === 'held' && Date.parse(x.when) > now && (x.held?.issues ?? []).every((i) => /viral exam · (text|captions|description)|placeholder|template|label|link in bio/i.test(i))) { x.status = 'queued'; delete x.held; }
    fixed.push({ id: x.id, when: x.when, why });
  });
  return fixed;
};

// Schedule check (report only, nothing is moved or deleted): days with more posts than the band's 4-6 a day.
export const crowdedDays = (list, max = 6) => {
  const per = {};
  for (const x of list) if (x.status === 'queued') { const d = String(x.when).slice(0, 10); per[d] = (per[d] ?? 0) + 1; }
  return Object.entries(per).filter(([, n]) => n > max).map(([d, n]) => `${d}: ${n} posts`);
};

// The bot: look 48 hours ahead, repair, report. 0 requests (no AI, no outside calls).
export const fixer = async (env) => {
  const list = (await env.WALL.get('studio', 'json')) ?? [];
  const fixed = fixQueue(list);
  if (fixed.length) await env.WALL.put('studio', JSON.stringify(list));
  const crowded = crowdedDays(list);
  const parts = [fixed.length ? `Fixed ${fixed.length} broken post(s), times kept (${fixed.map((f) => `${f.when.slice(5, 16).replace('T', ' ')}: ${f.why[0]}`).join('; ').slice(0, 300)})` : 'No broken posts in the next 48 h'];
  if (crowded.length) parts.push(`More than 6 posts on ${crowded.join(', ')}: the Courier still posts one per wake-up`);
  return { ok: true, summary: parts.join('. '), fixed: fixed.length, bank: CAPTION_BANK.length };
};
