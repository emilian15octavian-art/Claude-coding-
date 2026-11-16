// 🩹 Self-healing reports (/api/heal): pages send what broke and what they repaired by themselves (public/heal.js).
// Anonymous: kind, message, page, a count and two dates. No IP, no user agent, no personal data. Reports are grouped
// (same kind + message + page = one row with a counter) in D1, so a busy day costs a few writes, not thousands.
// The 🩹 Medic bot (worker/bots.js) reads them every shift, files the real problems on the Claude desk and cleans up.
import { limited } from './wall.js';

const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });
export const KINDS = ['error', 'rejection', 'repair-storage', 'repair-reload', 'input-stuck'];
const clean = (s, n) => String(s ?? '').replace(/[\u0000-\u001f<>]/g, ' ').replace(/https?:\/\/\S+/g, '[url]').replace(/\s+/g, ' ').trim().slice(0, n);
const schema = (env) => env.DB.prepare('CREATE TABLE IF NOT EXISTS heal (k TEXT PRIMARY KEY, kind TEXT, msg TEXT, page TEXT, n INTEGER, first INTEGER, last INTEGER)').run();

export const healRows = async (env, since = 0) => {
  if (env.DB) { await schema(env); return (await env.DB.prepare('SELECT kind, msg, page, n, first, last FROM heal WHERE last > ?1 ORDER BY n DESC LIMIT 200').bind(since).all()).results ?? []; }
  return ((await env.WALL?.get('heal', 'json')) ?? []).filter((r) => r.last > since);
};
export const healPurge = async (env, before) => {
  if (env.DB) { await schema(env); await env.DB.prepare('DELETE FROM heal WHERE last < ?1').bind(before).run(); return; }
  const rows = (await env.WALL?.get('heal', 'json')) ?? []; await env.WALL?.put('heal', JSON.stringify(rows.filter((r) => r.last >= before)));
};

export const heal = async (request, env) => {
  if (request.method !== 'POST') return json({ error: 'POST only' }, 405);
  let b; try { b = JSON.parse(await request.text()); } catch { return json({ error: 'Bad JSON' }, 400); }
  const kind = KINDS.includes(b?.kind) ? b.kind : null;
  if (!kind) return json({ error: 'Unknown kind' }, 400);
  const msg = clean(b.msg, 180), page = clean(b.page, 80).replace(/[^\w\-/.]/g, '') || '/';
  if (!msg) return json({ error: 'Empty' }, 400);
  if (await limited(env, request, `heal-${kind}`, 20)) return json({ ok: true, slowed: true }); // never an error for the page
  const k = `${kind}|${msg}|${page}`.slice(0, 300), now = Date.now(), add = Math.max(1, Math.min(50, Number(b.n) || 1));
  if (env.DB) {
    await schema(env);
    await env.DB.prepare('INSERT INTO heal (k, kind, msg, page, n, first, last) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?6) ON CONFLICT(k) DO UPDATE SET n = n + ?5, last = ?6').bind(k, kind, msg, page, add, now).run();
  } else if (env.WALL) {
    const rows = (await env.WALL.get('heal', 'json')) ?? []; const r = rows.find((x) => x.k === k);
    if (r) { r.n += add; r.last = now; } else rows.push({ k, kind, msg, page, n: add, first: now, last: now });
    await env.WALL.put('heal', JSON.stringify(rows.sort((x, y) => y.last - x.last).slice(0, 150)));
  }
  return json({ ok: true });
};
