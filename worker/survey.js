// 🗳️ Fan survey (/fan/): four quick, anonymous questions. No name, no e-mail, no location, no tracking: only the
// answers and the date. The free-text idea goes through the same word filter as the fan wall. One answer per visitor
// per day. After answering, fans see how everyone voted (counts only; ideas stay private for the band and the hive).
import { wordFilter, limited } from './wall.js';

const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });
export const ROUND = '2026-winter';
export const SONGS = ['Killer Maze', 'cornucopium', 'Gray Gatz Be', 'InsurREXion (MANIA)', 'not-yet'];
export const MORE = ['songs', 'videos', 'live', 'games', 'merch', 'behind', 'faith'];
export const FOUND = ['instagram', 'tiktok', 'youtube', 'friend', 'search', 'live', 'other'];

const schema = (env) => env.DB.prepare('CREATE TABLE IF NOT EXISTS survey (id INTEGER PRIMARY KEY AUTOINCREMENT, round TEXT NOT NULL, song TEXT, more TEXT, found TEXT, idea TEXT, created INTEGER NOT NULL)').run();

export const surveyRows = async (env, since = 0) => {
  if (env.DB) { await schema(env); return (await env.DB.prepare('SELECT round, song, more, found, idea, created FROM survey WHERE created > ?1 ORDER BY created DESC LIMIT 2000').bind(since).all()).results ?? []; }
  return ((await env.WALL?.get('survey', 'json')) ?? []).filter((r) => r.created > since);
};
export const tally = (rows) => {
  const t = { total: rows.length, song: {}, more: {}, found: {} };
  for (const r of rows) {
    if (r.song) t.song[r.song] = (t.song[r.song] ?? 0) + 1;
    if (r.found) t.found[r.found] = (t.found[r.found] ?? 0) + 1;
    for (const m of String(r.more || '').split(',').filter(Boolean)) t.more[m] = (t.more[m] ?? 0) + 1;
  }
  return t;
};

export const survey = async (request, env) => {
  if (request.method === 'GET') { try { return json({ round: ROUND, ...tally(await surveyRows(env)) }); } catch { return json({ round: ROUND, total: 0, song: {}, more: {}, found: {} }); } }
  if (request.method !== 'POST') return json({ error: 'GET or POST' }, 405);
  let b; try { b = await request.json(); } catch { return json({ error: 'Bad JSON' }, 400); }
  if (b?.website) return json({ ok: true }); // honeypot: bots fill hidden fields
  const song = SONGS.includes(b?.song) ? b.song : null;
  const more = (Array.isArray(b?.more) ? b.more : []).filter((m) => MORE.includes(m)).slice(0, MORE.length);
  const found = FOUND.includes(b?.found) ? b.found : null;
  const idea = String(b?.idea || '').replace(/[\u0000-\u001f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 300);
  if (!song && !more.length && !found && !idea) return json({ error: 'Pick at least one answer' }, 400);
  if (idea && wordFilter(idea)) return json({ error: 'Please keep the idea friendly' }, 400);
  if (await limited(env, request, 'survey', 86400)) return json({ error: 'Thanks, you already answered today' }, 429);
  const row = { round: ROUND, song, more: more.join(','), found, idea, created: Date.now() };
  if (env.DB) { await schema(env); await env.DB.prepare('INSERT INTO survey (round, song, more, found, idea, created) VALUES (?1, ?2, ?3, ?4, ?5, ?6)').bind(row.round, row.song, row.more, row.found, row.idea, row.created).run(); }
  else if (env.WALL) { const list = (await env.WALL.get('survey', 'json')) ?? []; list.push(row); await env.WALL.put('survey', JSON.stringify(list.slice(-2000))); }
  return json({ ok: true, round: ROUND, ...tally(await surveyRows(env)) });
};
