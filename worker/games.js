// 🎮 Games scoreboard (/play/): weekly and all-time top 10 per game, kept in D1 (KV when there is no database).
// Scores that are impossible for the time played are refused, names go through the same word filter as the
// fan wall, and each visitor can send at most one score every 10 seconds per game.
import { wordFilter, limited } from './wall.js';

const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });
// Highest believable points per second of play, and the longest run that counts
export const GAMES = {
  runner: { perSec: 120, maxSec: 3600 },
  blocks: { perSec: 900, maxSec: 7200 }, // a 4-row clear at a high level is worth thousands in a few seconds
  puzzle: { perSec: 400, maxSec: 3600 },
  platform: { perSec: 400, maxSec: 3600 },
  rhythm: { perSec: 900, maxSec: 900 },
  squad: { perSec: 400, maxSec: 3600 },
  sling: { perSec: 900, maxSec: 3600 }, // a cleared tower with bananas left is worth thousands at once
  brawl: { perSec: 300, maxSec: 3600 },
};
const week = (d = new Date()) => { const t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())); const day = t.getUTCDay() || 7; t.setUTCDate(t.getUTCDate() + 4 - day); const y = new Date(Date.UTC(t.getUTCFullYear(), 0, 1)); return `${t.getUTCFullYear()}-W${String(Math.ceil(((t - y) / 864e5 + 1) / 7)).padStart(2, '0')}`; };
const cleanName = (n) => String(n || '').replace(/[\u0000-\u001f<>"`]/g, '').replace(/\s+/g, ' ').trim().slice(0, 18);

const schema = async (env) => env.DB.prepare('CREATE TABLE IF NOT EXISTS scores (id INTEGER PRIMARY KEY AUTOINCREMENT, game TEXT NOT NULL, name TEXT NOT NULL, score INTEGER NOT NULL, week TEXT NOT NULL, created INTEGER NOT NULL)').run();
const top = async (env, game, wk) => {
  if (env.DB) {
    await schema(env);
    const q = (where, ...b) => env.DB.prepare(`SELECT name, MAX(score) AS score FROM scores WHERE game = ?1 ${where} GROUP BY name ORDER BY score DESC LIMIT 10`).bind(game, ...b).all();
    const [w, a] = await Promise.all([q('AND week = ?2', wk), q('')]);
    return { week: w.results ?? [], all: a.results ?? [] };
  }
  const list = (await env.WALL?.get(`scores:${game}`, 'json')) ?? [];
  const best = (rows) => Object.values(rows.reduce((m, r) => { if (!m[r.name] || m[r.name].score < r.score) m[r.name] = r; return m; }, {})).sort((x, y) => y.score - x.score).slice(0, 10).map(({ name, score }) => ({ name, score }));
  return { week: best(list.filter((r) => r.week === wk)), all: best(list) };
};

export const games = async (request, env) => {
  const url = new URL(request.url);
  const game = url.searchParams.get('game') || '';
  if (request.method === 'GET') {
    if (!GAMES[game]) return json({ error: 'Unknown game' }, 400);
    try { return json({ game, weekId: week(), ...(await top(env, game, week())) }); } catch { return json({ game, weekId: week(), week: [], all: [] }); }
  }
  if (request.method !== 'POST') return json({ error: 'GET or POST' }, 405);
  let b; try { b = await request.json(); } catch { return json({ error: 'Bad JSON' }, 400); }
  const g = GAMES[b?.game];
  if (!g) return json({ error: 'Unknown game' }, 400);
  const score = Math.floor(Number(b.score)), secs = Number(b.seconds);
  if (!Number.isFinite(score) || score <= 0 || !Number.isFinite(secs) || secs < 3 || secs > g.maxSec) return json({ error: 'That run does not count' }, 400);
  if (score > secs * g.perSec + 200) return json({ error: 'That score is not possible for the time played' }, 400);
  const name = cleanName(b.name);
  if (name.length < 2) return json({ error: 'Pick a name of at least 2 characters' }, 400);
  if (wordFilter(name)) return json({ error: 'Please pick a friendlier name' }, 400);
  if (await limited(env, request, `score-${b.game}`, 10)) return json({ error: 'One score every 10 seconds, please' }, 429);
  const wk = week();
  if (env.DB) {
    await schema(env);
    await env.DB.prepare('INSERT INTO scores (game, name, score, week, created) VALUES (?1, ?2, ?3, ?4, ?5)').bind(b.game, name, score, wk, Date.now()).run();
  } else if (env.WALL) {
    const list = (await env.WALL.get(`scores:${b.game}`, 'json')) ?? [];
    list.push({ name, score, week: wk }); list.sort((x, y) => y.score - x.score);
    await env.WALL.put(`scores:${b.game}`, JSON.stringify(list.slice(0, 500)));
  }
  const board = await top(env, b.game, wk);
  const rank = board.week.findIndex((r) => r.name === name && r.score === score);
  return json({ ok: true, rank: rank >= 0 ? rank + 1 : null, ...board, game: b.game, weekId: wk });
};
