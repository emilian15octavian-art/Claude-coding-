// 🌱 Growth: the hive's daily self-growth loop (band request 26 Nov 2026: "make the hive autonomous for self growth").
// The hive already heals (Healer, Medic), learns from results (Learner), proposes ideas (Improver) and repairs posts
// (Fixer). This bot closes the loop once a day:
//   1. scores the last 24 h: bots failing, Healer patients, posts published / failed / held / repaired / skipped
//   2. keeps a 30-day history in KV "growth" (admin API: POST /api/fans/admin/promo → growth; read by Claude's daily
//      autonomous-growth cycle)
//   3. a problem that REPEATS (the same bot failing on 3 daily records in a row, posts held 3 days running, the same
//      platform failing 3 days) becomes one card on the Claude desk: "fix the root cause + add a check" (deduped).
// 0 requests: reads KV only, no AI, no outside calls.
import { deskAdd, deskList } from './desk.js';

const DAY = 864e5;
// These bots answer "not ok" when they have something for the band to do. That is a message, not a broken bot
// (a crash still counts).
export const MESSENGERS = new Set(['supportDesk']);

export const dayStats = (bots = {}, healer = {}, studio = [], now = Date.now()) => {
  const since = now - DAY;
  const recent = (iso) => { const t = Date.parse(iso); return t >= since && t <= now; }; // the last 24 h only, never future posts
  // a bot counts only if it failed in the last 24 h or is paused (a weekly bot's one old failure is not a daily problem)
  const failing = Object.entries(bots).filter(([n, r]) => n !== 'growth' && !(MESSENGERS.has(n) && !(r?.crashes > 0)) && r && r.ok === false && (recent(r.date) || (r.pausedUntil && Date.parse(r.pausedUntil) > now))).map(([n]) => n).sort();
  const posts = { published: 0, failed: 0, held: 0, repaired: 0, skipped: 0 };
  const platformFails = {}, authWaits = {};
  for (const x of studio) {
    const due = recent(x.when);
    if (due && x.status === 'published') posts.published++;
    if (due && x.status === 'failed') posts.failed++;
    if (x.status === 'held' && recent(x.held?.at)) posts.held++; // held posts count on the day they were held, once
    if (due && x.status === 'skipped') posts.skipped++;
    if (recent(x.fixed?.at)) posts.repaired++;
    for (const [p, r] of Object.entries(x.results ?? {})) {
      if (r && r.ok === false && !r.skipped && !r.auth && recent(r.at)) platformFails[p] = (platformFails[p] ?? 0) + 1;
      // an account waiting for a reconnect (expired key, missing permission, no key) is an alert, not noise (2 Dec 2026: 47 silent auth waits)
      if (r && r.ok === false && r.auth && recent(r.at)) authWaits[p] = (authWaits[p] ?? 0) + 1;
    }
  }
  return { date: new Date(now).toISOString().slice(0, 10), failing, patients: (healer.patients ?? []).map((p) => (typeof p === 'string' ? p : p?.bot ?? p?.name)).filter((x) => typeof x === 'string').filter(Boolean).slice(0, 10), posts, platformFails, authWaits };
};

// problems seen on each of the last `n` CONSECUTIVE days (a gap in the records breaks the streak)
const prevDay = (d) => new Date(Date.parse(`${d}T00:00:00Z`) - DAY).toISOString().slice(0, 10);
export const repeats = (history, n = 3) => {
  const last = history.slice(-n);
  if (last.length < n || last.some((d, i) => i > 0 && prevDay(d.date) !== last[i - 1].date)) return [];
  const out = [];
  const every = (pick) => [...new Set(last.flatMap(pick))].filter((k) => last.every((d) => pick(d).includes(k)));
  for (const b of every((d) => d.failing ?? [])) out.push({ key: `bot-${b}`, text: `the ${b} bot has failed on ${n} days in a row` });
  for (const p of every((d) => Object.keys(d.platformFails ?? {}))) out.push({ key: `platform-${p}`, text: `posting to ${p} has failed on ${n} days in a row` });
  for (const p of every((d) => Object.keys(d.authWaits ?? {}))) out.push({ key: `auth-${p}`, text: `${p} has been waiting for a reconnect (auth) on ${n} days in a row: the account needs its key or permission fixed` });
  if (last.every((d) => (d.posts?.held ?? 0) > 0)) out.push({ key: 'held', text: `posts were held by the editor on ${n} days in a row (${last.map((d) => d.posts.held).join(', ')})` });
  return out;
};

export const growth = async (env, now = Date.now()) => {
  const bots = (await env.WALL.get('bots', 'json'))?.results ?? {};
  const healer = (await env.WALL.get('healer', 'json')) ?? {};
  const studio = (await env.WALL.get('studio', 'json')) ?? [];
  const today = dayStats(bots, healer, studio, now);
  const all = (await env.WALL.get('growth', 'json')) ?? [];
  const earlierToday = all.find((d) => d.date === today.date); // a second run on the same day keeps what the first filed
  const history = all.filter((d) => d.date !== today.date);
  history.push(today);
  const kept = history.slice(-30);
  const found = repeats(kept);
  const jobs = await deskList(env);
  const filed = [];
  for (const r of found) {
    // one card per problem: skip while it is open, and for 7 days after it was answered (give the fix time to work)
    const tag = `[growth:${r.key}]`;
    const mine = jobs.filter((j) => j.by === 'growth' && String(j.text).includes(tag));
    if (mine.some((j) => j.status === 'open' || now - Date.parse(j.answered || j.date || 0) < 7 * DAY)) continue;
    await deskAdd(env, `🌱 Growth: ${r.text}. Find the root cause (not a retry), fix it, add a check so it cannot come back, ship. Evidence: KV "growth" (last 3 days) and the bot results. ${tag}`, 'growth', `growth-${r.key}`);
    filed.push(r.key);
  }
  kept[kept.length - 1].filed = [...new Set([...(earlierToday?.filed ?? []), ...filed])];
  await env.WALL.put('growth', JSON.stringify(kept));
  const p = today.posts;
  return { ok: true, summary: `Day scored: ${p.published} published, ${p.failed} failed, ${p.held} held, ${p.repaired} repaired; ${today.failing.length} bot(s) failing${Object.keys(today.authWaits).length ? `; ${Object.keys(today.authWaits).join(', ')} waiting for a reconnect (auth)` : ''}${filed.length ? `; ${filed.length} repeat problem(s) sent to the Claude desk` : found.length ? `; ${found.length} repeat problem(s) already on the desk` : ''}` };
};
