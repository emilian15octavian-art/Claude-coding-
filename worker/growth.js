// 🌱 Growth: the hive's daily self-growth loop (band request 26 Nov 2026: "make the hive autonomous for self growth").
// The hive already heals (Healer, Medic), learns from results (Learner), proposes ideas (Improver) and repairs posts
// (Fixer). This bot closes the loop once a day:
//   1. scores the last 24 h: bots failing, Healer patients, posts published / failed / held / repaired / skipped
//   2. keeps a 30-day history in KV "growth" (shown on the admin page, read by Claude's daily autonomous-growth cycle)
//   3. a problem that REPEATS (the same bot failing on 3 daily records in a row, posts held 3 days running, the same
//      platform failing 3 days) becomes one card on the Claude desk: "fix the root cause + add a check" (deduped).
// 0 requests: reads KV only, no AI, no outside calls.
import { deskAdd } from './desk.js';

const DAY = 864e5;

export const dayStats = (bots = {}, healer = {}, studio = [], now = Date.now()) => {
  const since = now - DAY;
  const recent = (iso) => iso && Date.parse(iso) >= since;
  const failing = Object.entries(bots).filter(([n, r]) => n !== 'growth' && r && r.ok === false).map(([n]) => n).sort();
  const posts = { published: 0, failed: 0, held: 0, repaired: 0, skipped: 0 };
  const platformFails = {};
  for (const x of studio) {
    if (!recent(x.when) && !recent(x.held?.at) && !recent(x.fixed?.at)) continue;
    if (x.status === 'published') posts.published++;
    if (x.status === 'failed') posts.failed++;
    if (x.status === 'held') posts.held++;
    if (x.status === 'skipped') posts.skipped++;
    if (recent(x.fixed?.at)) posts.repaired++;
    for (const [p, r] of Object.entries(x.results ?? {})) if (r && r.ok === false && !r.skipped && !r.auth && recent(r.at)) platformFails[p] = (platformFails[p] ?? 0) + 1;
  }
  return { date: new Date(now).toISOString().slice(0, 10), failing, patients: (healer.patients ?? []).map((p) => p.name ?? p).filter(Boolean).slice(0, 10), posts, platformFails };
};

// problems seen on each of the last `n` daily records
export const repeats = (history, n = 3) => {
  const last = history.slice(-n);
  if (last.length < n) return [];
  const out = [];
  const every = (pick) => [...new Set(last.flatMap(pick))].filter((k) => last.every((d) => pick(d).includes(k)));
  for (const b of every((d) => d.failing ?? [])) out.push({ key: `bot-${b}`, text: `the ${b} bot has failed on ${n} days in a row` });
  for (const p of every((d) => Object.keys(d.platformFails ?? {}))) out.push({ key: `platform-${p}`, text: `posting to ${p} has failed on ${n} days in a row` });
  if (last.every((d) => (d.posts?.held ?? 0) > 0)) out.push({ key: 'held', text: `posts were held by the editor on ${n} days in a row (${last.map((d) => d.posts.held).join(', ')})` });
  return out;
};

export const growth = async (env, now = Date.now()) => {
  const bots = (await env.WALL.get('bots', 'json'))?.results ?? {};
  const healer = (await env.WALL.get('healer', 'json')) ?? {};
  const studio = (await env.WALL.get('studio', 'json')) ?? [];
  const today = dayStats(bots, healer, studio, now);
  const history = ((await env.WALL.get('growth', 'json')) ?? []).filter((d) => d.date !== today.date);
  history.push(today);
  const kept = history.slice(-30);
  const found = repeats(kept);
  for (const r of found) {
    await deskAdd(env, `🌱 Growth: ${r.text}. Find the root cause (not a retry), fix it, add a check so it cannot come back, ship. Evidence: KV "growth" (last 3 days) and the bot results.`, 'growth', `growth-${r.key}-${today.date.slice(0, 7)}`);
  }
  kept[kept.length - 1].filed = found.map((r) => r.key);
  await env.WALL.put('growth', JSON.stringify(kept));
  const p = today.posts;
  return { ok: true, summary: `Day scored: ${p.published} published, ${p.failed} failed, ${p.held} held, ${p.repaired} repaired; ${today.failing.length} bot(s) failing${found.length ? `; ${found.length} repeat problem(s) sent to the Claude desk` : ''}` };
};
