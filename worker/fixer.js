// 🧯 Fixer: repairs broken posts before they go out, and never moves them (band request 26 Nov 2026: "install bots
// that fix broken posts and make sure they respect the schedule").
// Broken = text a model wrote ABOUT a post (hook-pattern notes, [placeholders], "Blank line"…), see leaks.js.
// Repair = only BOT-written posts are rewritten (the band's own posts are held for them by the editor instead); the post
// keeps its time, platforms, media and slot; only the words become one of the band's own caption blocks (captionbank.js),
// never one already used in the queue, and never a block about sound on a post without sound. "link in bio" becomes
// "on our site". It runs in the Courier before the duplicate guard at every wake-up, and as the 'fixer' bot that looks
// 48 hours ahead so the band sees the repair in the Studio before the post time. It never releases a held post.
import { leaksIn, LINK_IN_BIO_TEST, linkInBioOut } from './leaks.js';
import { CAPTION_BANK, bankCaption } from './captionbank.js';
import { examAndFix } from './viral.js';

export const BOT_AUTHORS = ['promoter', 'showrunner', 'foreman', 'trainer', 'domLab'];
const reached = (x) => (x.platforms ?? []).some((p) => x.results?.[p]?.ok);
const SOUNDY = /\b(riff|vocal|speaker|snare|drop|hear|listen|sound|guitar|drum|scream|loud)\w*/i;
const hasSound = (x) => x.media?.type === 'video' || !!x.media?.drive;

// Caption blocks already used anywhere in the queue (the daily Drive reels use them too): a repair never repeats one.
export const usedBank = (list) => CAPTION_BANK.filter((b) => list.some((x) => String(x.text || '').includes(b.hook))).map((b) => b.id);

// Repair one post in place. Returns { why, changed }: why = what was broken in the main text ([] = text fine).
// Time/platforms/media/slot never change. A broken post with no free fitting block keeps its text (the editor holds it).
export const repairPost = (x, k = 0, used = []) => {
  const out = { why: [], changed: false };
  if (!x || x.approved || reached(x) || !BOT_AUTHORS.includes(x.by)) return out;
  // small fixes: "link in bio" → "on our site"; a broken per-platform caption is dropped (falls back to the text)
  if (LINK_IN_BIO_TEST.test(x.text || '')) { x.text = linkInBioOut(x.text); out.changed = true; }
  for (const p of Object.keys(x.captions ?? {})) {
    if (!x.captions[p]) continue;
    if (leaksIn(x.captions[p]).length) { delete x.captions[p]; out.changed = true; } else if (LINK_IN_BIO_TEST.test(x.captions[p])) { x.captions[p] = linkInBioOut(x.captions[p]); out.changed = true; }
  }
  out.why = leaksIn(x.text);
  if (!out.why.length) return out;
  // only blocks that clear the viral exam AND the score bar for this post's media (2 Dec 2026: weak repairs got no engagement)
  const clears = (b) => examAndFix({ text: bankCaption(b), media: x.media, sound: x.sound }, 0).passed;
  const free = CAPTION_BANK.filter((b) => !used.includes(b.id) && (hasSound(x) || !SOUNDY.test(`${b.hook} ${b.body}`)) && clears(b));
  if (!free.length) { out.why.push('no unused caption block that clears the viral bar left to repair it with'); return out; }
  const block = free[((k % free.length) + free.length) % free.length];
  x.fixed = { at: new Date().toISOString(), why: [...out.why], from: String(x.text || '').slice(0, 300), bank: block.id };
  x.text = bankCaption(block);
  used.push(block.id);
  out.changed = true;
  return out;
};

// Repair every queued post due within `horizonH` hours. Held posts stay held (the band decides), with a note.
export const fixQueue = (list, now = Date.now(), horizonH = 48) => {
  const used = usedBank(list);
  const fixed = [];
  let changed = false;
  list.forEach((x, k) => {
    if (!['queued', 'held'].includes(x.status) || Date.parse(x.when) > now + horizonH * 36e5) return;
    const r = repairPost(x, k, used);
    if (r.changed) changed = true;
    if (r.changed && x.fixed && r.why.length) {
      if (x.status === 'held') x.held = { ...(x.held ?? {}), note: 'repaired by the Fixer: check it and approve to send' };
      fixed.push({ id: x.id, when: x.when, why: r.why });
    }
  });
  return { fixed, changed };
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
  const { fixed, changed } = fixQueue(list);
  if (changed) await env.WALL.put('studio', JSON.stringify(list));
  const crowded = crowdedDays(list);
  const parts = [fixed.length ? `Fixed ${fixed.length} broken post(s), times kept (${fixed.map((f) => `${f.when.slice(5, 16).replace('T', ' ')}: ${f.why[0]}`).join('; ').slice(0, 300)})` : 'No broken posts in the next 48 h'];
  if (crowded.length) parts.push(`More than 6 posts on ${crowded.join(', ')}: the Courier still posts one per wake-up`);
  return { ok: true, summary: parts.join('. '), fixed: fixed.length };
};
