// 🤖 Claude desk: jobs that need Claude (code changes, design, research, fixes the small hive AI cannot do).
// The band writes a job on the admin page, or a hive bot files one when it hits something it cannot fix itself.
// Claude reads the open jobs through the admin API, does the work in the repository, and writes back what was done.
const KEY = 'claude-desk';
export const deskList = async (env) => (await env.WALL.get(KEY, 'json')) ?? [];
// id makes a job unique: the same problem filed again by a bot is not added twice while it is still open.
// Some bots put the date in the id ("bot-trendScout-2026-12-16"). Those are the same finding on another day: the open
// job is refreshed (latest text, how often it was seen) instead of a new one being added every day.
const DAILY = /^((?:bot|curator)-.+?|curator)-\d{4}-\d{2}-\d{2}$/;
const findingOf = (id) => String(id || '').match(DAILY)?.[1] ?? String(id || '');
const MAX_JOBS = 80;
// Room is made with the bots' answered jobs first, then the bots' oldest, then the band's answered ones (the band may
// not have read that answer yet). A job the band wrote is never pushed out while it is open.
const trim = (jobs) => {
  let over = jobs.length - MAX_JOBS;
  if (over <= 0) return jobs;
  const drop = new Set();
  for (const pick of [(j) => j.by !== 'band' && j.status !== 'open', (j) => j.by !== 'band', (j) => j.status !== 'open']) for (const j of jobs) if (over > 0 && !drop.has(j) && pick(j) && j !== jobs.at(-1)) { drop.add(j); over -= 1; }
  return jobs.filter((j) => !drop.has(j));
};
export const deskAdd = async (env, text, by = 'band', id) => {
  const jobs = await deskList(env);
  const t = String(text || '').trim().slice(0, 1500);
  if (t.length < 6) return jobs;
  const finding = findingOf(id);
  const open = id && jobs.find((j) => j.status === 'open' && (j.id === id || (j.finding ?? findingOf(j.id)) === finding));
  if (open) {
    if (finding === id || open.lastId === id || open.id === id) return jobs;
    Object.assign(open, { text: t, lastId: id, seen: (open.seen ?? 1) + 1, last: new Date().toISOString() });
    await env.WALL.put(KEY, JSON.stringify(jobs));
    return jobs;
  }
  jobs.push({ id: id && !jobs.some((j) => j.id === id) ? id : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`, ...(id ? { finding } : {}), text: t, by: String(by).slice(0, 30), status: 'open', date: new Date().toISOString() });
  const keep = trim(jobs);
  await env.WALL.put(KEY, JSON.stringify(keep));
  return keep;
};
export const deskReply = async (env, id, reply, status = 'done') => {
  const jobs = await deskList(env);
  const j = jobs.find((x) => x.id === id);
  if (!j) throw new Error('No such job');
  j.reply = String(reply || '').trim().slice(0, 3000); j.status = status === 'open' ? 'open' : 'done'; j.answered = new Date().toISOString();
  await env.WALL.put(KEY, JSON.stringify(jobs));
  return jobs;
};
export const deskRemove = async (env, id) => { const jobs = (await deskList(env)).filter((x) => x.id !== id); await env.WALL.put(KEY, JSON.stringify(jobs)); return jobs; };
