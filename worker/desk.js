// 🤖 Claude desk: jobs that need Claude (code changes, design, research, fixes the small hive AI cannot do).
// The band writes a job on the admin page, or a hive bot files one when it hits something it cannot fix itself.
// Claude reads the open jobs through the admin API, does the work in the repository, and writes back what was done.
const KEY = 'claude-desk';
export const deskList = async (env) => (await env.WALL.get(KEY, 'json')) ?? [];
// id makes a job unique: the same problem filed again by a bot is not added twice while it is still open.
export const deskAdd = async (env, text, by = 'band', id) => {
  const jobs = await deskList(env);
  const t = String(text || '').trim().slice(0, 1500);
  if (t.length < 6) return jobs;
  if (id && jobs.some((j) => j.id === id && j.status === 'open')) return jobs;
  jobs.push({ id: id && !jobs.some((j) => j.id === id) ? id : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`, text: t, by: String(by).slice(0, 30), status: 'open', date: new Date().toISOString() });
  const keep = jobs.slice(-80);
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
