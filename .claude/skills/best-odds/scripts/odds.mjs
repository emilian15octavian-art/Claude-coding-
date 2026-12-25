#!/usr/bin/env node
// Decision simulator: compares options, combines routes, updates estimates, scores past forecasts.
// Usage: odds.mjs sim <file.json> | update <priorWins> <priorLosses> <wins> <losses> | score <file.json>
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export const rng = (seed = 1) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const triangle = ([lo, mid, hi], u) => {
  if (hi === lo) return mid;
  const c = (mid - lo) / (hi - lo);
  return u < c ? lo + Math.sqrt(u * (hi - lo) * (mid - lo)) : hi - Math.sqrt((1 - u) * (hi - lo) * (hi - mid));
};
const round = (x, n = 3) => Number(x.toFixed(n));

export function check({ options, maxLoss, link = 0 }) {
  if (!Array.isArray(options) || !options.length) throw new Error('options: need at least one');
  if (!Number.isFinite(maxLoss) || maxLoss < 0) throw new Error('maxLoss: state the most Dip can afford to lose (0 or more)');
  if (!(link >= 0 && link <= 1)) throw new Error('link: must be 0 to 1');
  for (const o of options) {
    const p = o.p;
    if (!Array.isArray(p) || p.length !== 3 || !(0 <= p[0] && p[0] <= p[1] && p[1] <= p[2] && p[2] <= 1)) throw new Error(`${o.name}: p must be [low, likely, high] between 0 and 1`);
    for (const k of ['gain', 'cost', 'lossIfFail']) if (!Number.isFinite(o[k] ?? 0) || (o[k] ?? 0) < 0) throw new Error(`${o.name}: ${k} must be 0 or more`);
    if (!o.basis) throw new Error(`${o.name}: basis is missing (where does p come from: "data: ..." or "guess: ...")`);
  }
}

// link: 0 = routes succeed or fail independently, 1 = one shared cause decides them all.
export function simulate(input, runs = 20000, seed = 316) {
  check(input);
  const { options, maxLoss, link = 0 } = input;
  const rand = rng(seed);
  const s = options.map(() => ({ win: 0, sum: 0, best: 0 }));
  const allowed = options.map((o) => (o.cost ?? 0) + (o.lossIfFail ?? 0) <= maxLoss);
  let any = 0;
  for (let r = 0; r < runs; r++) {
    const shared = rand();
    let hit = false;
    let top = -Infinity;
    let topI = -1;
    options.forEach((o, i) => {
      const p = triangle(o.p, rand());
      const own = rand();
      const u = rand() < link ? shared : own;
      const win = u < p;
      if (win) { s[i].win++; if (allowed[i]) hit = true; }
      s[i].sum += (win ? o.gain : -(o.lossIfFail ?? 0)) - (o.cost ?? 0);
      const ev = p * o.gain - (1 - p) * (o.lossIfFail ?? 0) - (o.cost ?? 0);
      if (allowed[i] && ev > top) { top = ev; topI = i; }
    });
    if (hit) any++;
    if (topI >= 0) s[topI].best++;
  }
  const table = options.map((o, i) => ({
    name: o.name, basis: o.basis, chance: round(s[i].win / runs), average: round(s[i].sum / runs, 2),
    worstCase: -((o.cost ?? 0) + (o.lossIfFail ?? 0)) || 0, bestIn: round(s[i].best / runs),
    verdict: !allowed[i] ? 'BLOCKED: can lose more than Dip can afford' : s[i].sum / runs <= 0 ? 'SKIP: loses on average' : 'OK',
  })).sort((a, b) => (b.verdict === 'OK') - (a.verdict === 'OK') || b.average - a.average);
  return { table, chanceAtLeastOne: round(any / runs) };
}

// Beta update: prior counts + real results.
export const update = (a, b, wins, losses) => {
  if (![a, b, wins, losses].every((x) => Number.isFinite(x) && x >= 0) || a + b + wins + losses === 0) throw new Error('update: four numbers, 0 or more');
  return round((a + wins) / (a + b + wins + losses));
};

// Brier score: 0 is perfect; compare with always guessing the base rate.
export const score = (rows) => {
  if (!rows.length || rows.some((r) => !(r.p >= 0 && r.p <= 1) || ![0, 1].includes(r.happened))) throw new Error('score: rows of {p, happened: 0|1}');
  const base = rows.reduce((t, r) => t + r.happened, 0) / rows.length;
  const brier = (f) => round(rows.reduce((t, r) => t + (f(r) - r.happened) ** 2, 0) / rows.length);
  return { n: rows.length, brier: brier((r) => r.p), baseRateBrier: brier(() => base) };
};

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const [cmd, ...a] = process.argv.slice(2);
  try {
    if (cmd === 'sim') { const out = simulate(JSON.parse(readFileSync(a[0], 'utf8'))); console.table(out.table); console.log('Chance at least one allowed route works:', out.chanceAtLeastOne); }
    else if (cmd === 'update') console.log(update(...a.map(Number)));
    else if (cmd === 'score') console.log(score(JSON.parse(readFileSync(a[0], 'utf8'))));
    else throw new Error('Usage: odds.mjs sim <file.json> | update <a> <b> <wins> <losses> | score <file.json>');
  } catch (e) { console.error(e.message); process.exit(1); }
}
