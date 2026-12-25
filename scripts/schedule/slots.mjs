#!/usr/bin/env node
// Checks one day of posts against DIP's rule (max 3 a day per account, 4 h apart) and offers free slots.
// Usage: node scripts/schedule/slots.mjs posts.json --day 2026-12-26 [--now ISO] [--json]   |   --self-test
// posts.json: [{ "when": ISO, "platform": "instagram", "state": "live|queued", "app": "Composio"|null, "text": "..." }]
// Merge every source first: live posts, the hive queue and Facebook's scheduled posts. Times are UTC. No network here.
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export const CAP = 3, GAP_H = 4;
export const SLOTS = ['20:38', '16:38', '11:38']; // the hive's posting minutes, first choice first
export const OURS = ['composio', 'hive'];
const H = 36e5;

export function checkDay(posts, day, { now = Date.now(), cap = CAP, gap = GAP_H } = {}) {
  const bad = posts.filter((p) => !p.platform || Number.isNaN(Date.parse(p.when)));
  if (bad.length) throw new Error(`${bad.length} post(s) without a valid time or platform`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day || '') || Number.isNaN(Date.parse(day))) throw new Error('--day must be YYYY-MM-DD');
  const out = {};
  for (const platform of [...new Set(posts.map((p) => p.platform))].sort()) {
    const all = posts.filter((p) => p.platform === platform).map((p) => ({ ...p, t: Date.parse(p.when) })).sort((a, b) => a.t - b.t);
    const today = all.filter((p) => new Date(p.t).toISOString().startsWith(day));
    const close = all.slice(1).map((p, i) => [all[i], p]).filter(([a, b]) => b.t - a.t < gap * H && (today.includes(a) || today.includes(b)))
      .map(([a, b]) => ({ a: a.when, b: b.when, minutes: Math.round((b.t - a.t) / 6e4) }));
    // app === undefined means "unknown", never "outside": Instagram does not say which app made a post
    const outside = today.filter((p) => p.app !== undefined && !OURS.includes(String(p.app).toLowerCase()));
    const taken = all.map((p) => p.t), free = [];
    for (const s of SLOTS) {
      const t = Date.parse(`${day}T${s}:00Z`);
      if (today.length + free.length < cap && t > now && taken.every((x) => Math.abs(x - t) >= gap * H)) { taken.push(t); free.push(new Date(t).toISOString()); }
    }
    out[platform] = { count: today.length, over: Math.max(0, today.length - cap), close, outside: outside.map((p) => ({ when: p.when, app: p.app, text: (p.text || '').slice(0, 60) })), free };
  }
  return out;
}

function selfTest() {
  const ig = (when, app) => ({ when, platform: 'instagram', app });
  const now = Date.parse('2026-12-24T00:00Z');
  const t = (name, ok) => { if (!ok) { console.error(`FAIL ${name}`); process.exitCode = 1; } else console.log(`ok   ${name}`); };
  const xmas = ['07:00', '13:00', '16:00', '16:38', '18:00', '20:38'].map((h) => ig(`2026-12-25T${h}:00Z`, h.endsWith('38') ? 'Composio' : null));
  let r = checkDay(xmas, '2026-12-25', { now }).instagram;
  t('25 Dec: 6 posts, 3 over', r.count === 6 && r.over === 3);
  t('25 Dec: 4 outside posts, 38 min clash, no free slot', r.outside.length === 4 && r.close.some((c) => c.minutes === 38) && !r.free.length);
  r = checkDay([ig('2026-12-26T07:00:00Z', null), ig('2026-12-26T13:00:00Z', null)], '2026-12-26', { now }).instagram;
  t('two outside posts leave exactly one slot', r.free.length === 1 && r.free[0].includes('20:38'));
  r = checkDay([ig('2026-12-25T22:30:00Z', 'Composio')], '2026-12-26', { now }).instagram;
  t('empty day offers all three slots', r.count === 0 && r.free.length === 3);
  r = checkDay([ig('2026-12-27T00:10:00Z', 'Composio')], '2026-12-26', { now }).instagram;
  t('a post just after midnight blocks 20:38', !r.free.some((f) => f.includes('20:38')));
  r = checkDay([{ when: '2026-12-26T07:00:00Z', platform: 'instagram' }], '2026-12-26', { now }).instagram;
  t('unknown app is not called outside', !r.outside.length);
  t('no slot in the past', !checkDay([ig('2026-12-26T01:00:00Z', 'hive')], '2026-12-26', { now: Date.parse('2026-12-27T00:00Z') }).instagram.free.length);
  let threw = 0; for (const a of [[[{ when: 'x', platform: 'instagram' }], '2026-12-26'], [[], 'tomorrow']]) try { checkDay(...a); } catch { threw++; }
  t('bad input is refused', threw === 2);
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const a = process.argv.slice(2), opt = (k) => (a.includes(k) ? a[a.indexOf(k) + 1] : undefined);
  if (a.includes('--self-test')) selfTest();
  else try {
    const r = checkDay(JSON.parse(readFileSync(a[0], 'utf8')), opt('--day'), { now: opt('--now') ? Date.parse(opt('--now')) : Date.now() });
    if (a.includes('--json')) console.log(JSON.stringify(r, null, 1));
    else for (const [p, d] of Object.entries(r)) {
      console.log(`${p}: ${d.count} post(s)${d.over ? `, ${d.over} OVER the limit` : ''}`);
      for (const c of d.close) console.log(`  too close: ${c.a} and ${c.b} (${c.minutes} min)`);
      for (const o of d.outside) console.log(`  outside the hive: ${o.when} [${o.app ?? 'no app stamp'}] ${o.text}`);
      console.log(`  free: ${d.free.join(', ') || 'none'}`);
    }
  } catch (e) { console.error(`slots: ${e.message}`); process.exitCode = 1; }
}
