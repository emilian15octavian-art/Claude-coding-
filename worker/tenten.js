// 🔟 10/10 scorecard: how close the public site and the admin are to 10/10, measured, never guessed.
// Source of truth = the real-browser audit (scripts/tools/tenten-audit.mjs: Playwright at 1440×900 and 390×844 against
// the built site). The audit JSON is posted here by the Claude session; the worker scores it with the SAME function the
// audit script uses (scoreAudit, below), keeps the latest result and a Before → After log in KV, and files every area
// under 90 on the Claude desk as a concrete finding with a fix. No audit stored yet = "no data yet" (never a made-up score).
//
// Areas (each 0–100 and x/10, per side: site + admin):
//   layout    horizontal overflow and overlapping tap targets
//   touch     tap targets smaller than 44 × 44 px (inline text links exempt, as in WCAG 2.5.8)
//   stability layout shift (CLS), broken images, script errors on load
//   states    pages that call /api show a loading state, an error state (API down) and an empty state (no data)
//
// Admin API (behind the admin gate, worker/hivecmd.js):
//   GET  /api/fans/admin/tenten  → { latest: null | { at, commit, scores, findings, pages }, log: [{ at, commit, before, after, delta }], state: 'ok' | 'no data yet' }
//        scores = { site: { layout: { score, ten, n }, touch, stability, states, overall: { score, ten } }, admin: { … } }
//        (score null + note 'insufficient data' when no page view measured that area)
//        findings = [{ id, side, area, score, problem, fix, examples: ['/en/ @phone: …'] }]
//   POST /api/fans/admin/tenten  { audit: <reports/tenten.json> } → { ok, latest, logEntry, filed }
export const AREAS = ['layout', 'touch', 'stability', 'states'];
export const SIDES = ['site', 'admin'];
export const TARGET = 90; // under this, an area becomes a finding
const LOG_KEY = 'tenten-log', KEY = 'tenten';
const clamp = (n) => Math.max(0, Math.min(100, Math.round(n)));
const mean = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : null);
const where = (p) => `${p.path} @${p.viewport}`;

// One page view → a 0–100 score per area (null when the area does not apply to that view).
export const scoreView = (p) => {
  const overflow = Number(p.overflow?.px) > 1;
  const overlaps = Array.isArray(p.overlaps) ? p.overlaps.length : 0;
  const layout = clamp(100 - (overflow ? 30 : 0) - Math.min(40, overlaps * 8));
  const targets = Number(p.targets) || 0, small = Array.isArray(p.smallTargets) ? p.smallTargets.length : 0;
  const touch = targets > 0 ? clamp(100 * (1 - small / targets) - Math.min(20, small * 2)) : null;
  const cls = Number(p.cls) || 0, broken = Array.isArray(p.images?.broken) ? p.images.broken.length : 0;
  const errors = Array.isArray(p.pageErrors) ? p.pageErrors.length : 0;
  const stability = clamp((cls <= 0.1 ? 100 : cls <= 0.25 ? 70 : 40) - Math.min(45, broken * 15) - Math.min(30, errors * 10));
  let states = null;
  if (p.states?.api) {
    const checks = ['loading', 'error', 'empty'].map((k) => p.states[k]).filter((v) => typeof v === 'boolean');
    states = checks.length ? clamp(100 * checks.filter(Boolean).length / checks.length) : null;
  }
  return { layout, touch, stability, states };
};

const FIX = {
  layout: { problem: 'content wider than the screen or tap targets on top of each other', fix: 'Find the offending element (listed) and give it max-width: 100% / flex-wrap / overflow-wrap; separate overlapping controls with gap or margin.' },
  touch: { problem: 'tap targets smaller than 44 × 44 px', fix: 'Give the listed controls min-height/min-width 44px (padding, not font size); inline links inside sentences are exempt.' },
  stability: { problem: 'layout shift, broken images or script errors while loading', fix: 'Reserve space (width/height or aspect-ratio) for media and late content, fix or remove broken image sources, fix the listed script errors.' },
  states: { problem: 'a page that loads data shows nothing useful while it loads, when the API fails or when there is no data', fix: 'Add a visible loading message (aria-busy or "Loading…"), an error message with a retry when /api fails, and an empty-state message when the list is empty.' },
};
const examples = (views, area) => {
  const out = [];
  for (const p of views) {
    if (area === 'layout') { if (Number(p.overflow?.px) > 1) out.push(`${where(p)}: ${p.overflow.px}px overflow${p.overflow.offenders?.length ? ` (${p.overflow.offenders.slice(0, 2).join(', ')})` : ''}`); for (const o of (p.overlaps ?? []).slice(0, 2)) out.push(`${where(p)}: ${o.a} overlaps ${o.b}`); }
    if (area === 'touch') for (const s of (p.smallTargets ?? []).slice(0, 3)) out.push(`${where(p)}: ${s.sel} is ${s.w}×${s.h}px`);
    if (area === 'stability') { if (Number(p.cls) > 0.1) out.push(`${where(p)}: CLS ${p.cls}`); for (const b of (p.images?.broken ?? []).slice(0, 2)) out.push(`${where(p)}: broken image ${b}`); for (const e of (p.pageErrors ?? []).slice(0, 2)) out.push(`${where(p)}: script error "${String(e).slice(0, 80)}"`); }
    if (area === 'states' && p.states?.api) for (const k of ['loading', 'error', 'empty']) if (p.states[k] === false) out.push(`${where(p)}: no ${k} state`);
  }
  return [...new Set(out)].slice(0, 8);
};

// The whole audit → scores per side and area + findings for every area under TARGET.
export const scoreAudit = (audit) => {
  const views = (Array.isArray(audit?.pages) ? audit.pages : []).filter((p) => SIDES.includes(p?.side) && typeof p.path === 'string');
  const scores = {}, findings = [];
  for (const side of SIDES) {
    const mine = views.filter((p) => p.side === side);
    const per = mine.map((p) => ({ p, s: scoreView(p) }));
    scores[side] = {};
    for (const area of AREAS) {
      const vals = per.map((x) => x.s[area]).filter((v) => typeof v === 'number');
      const m = mean(vals);
      scores[side][area] = m == null ? { score: null, ten: null, n: 0, note: 'insufficient data' } : { score: clamp(m), ten: Math.round(m) / 10, n: vals.length };
      if (m != null && clamp(m) < TARGET) findings.push({ id: `tenten-${side}-${area}`, side, area, score: clamp(m), ...FIX[area], examples: examples(per.filter((x) => typeof x.s[area] === 'number' && x.s[area] < 100).map((x) => x.p), area) });
    }
    const all = AREAS.map((a) => scores[side][a].score).filter((v) => typeof v === 'number');
    const o = mean(all);
    scores[side].overall = o == null ? { score: null, ten: null, note: 'no data yet' } : { score: clamp(o), ten: Math.round(o) / 10 };
  }
  return { scores, findings: findings.sort((a, b) => a.score - b.score) };
};

// Compact per-view summary kept with the latest result (the full audit stays in reports/tenten.json in the repo).
const summary = (p) => ({ side: p.side, path: String(p.path).slice(0, 120), viewport: String(p.viewport || '').slice(0, 10), ...scoreView(p), overflowPx: Number(p.overflow?.px) || 0, overlaps: (p.overlaps ?? []).length, small: (p.smallTargets ?? []).length, targets: Number(p.targets) || 0, cls: Number(p.cls) || 0, broken: (p.images?.broken ?? []).length, errors: (p.pageErrors ?? []).length });
const flat = (scores) => Object.fromEntries(SIDES.flatMap((s) => [...AREAS, 'overall'].map((a) => [`${s}.${a}`, scores?.[s]?.[a]?.score ?? null])));

export const validAudit = (a) => !!a && typeof a === 'object' && Array.isArray(a.pages) && a.pages.length > 0 && a.pages.length <= 200 && a.pages.every((p) => p && SIDES.includes(p.side) && typeof p.path === 'string');

export const storeAudit = async (env, audit) => {
  if (!validAudit(audit)) throw new Error('Not an audit: expected { pages: [{ side: "site"|"admin", path, viewport, … }] } from scripts/tools/tenten-audit.mjs');
  const { scores, findings } = scoreAudit(audit);
  const prev = await env.WALL.get(KEY, 'json');
  const latest = { at: new Date().toISOString(), auditAt: String(audit.at || '').slice(0, 30) || null, commit: String(audit.commit || '').slice(0, 40) || null, scores, findings, pages: audit.pages.map(summary) };
  const before = prev ? flat(prev.scores) : null, after = flat(scores);
  const delta = before ? Object.fromEntries(Object.keys(after).filter((k) => typeof after[k] === 'number' && typeof before[k] === 'number' && after[k] !== before[k]).map((k) => [k, after[k] - before[k]])) : null;
  const logEntry = { at: latest.at, commit: latest.commit, beforeCommit: prev?.commit ?? null, before, after, delta };
  const log = (await env.WALL.get(LOG_KEY, 'json')) ?? [];
  log.unshift(logEntry);
  await env.WALL.put(KEY, JSON.stringify(latest));
  await env.WALL.put(LOG_KEY, JSON.stringify(log.slice(0, 60)));
  // every area under 90 → one open desk job per side+area (deskAdd skips it while the same job is still open)
  const { deskAdd } = await import('./desk.js');
  let filed = 0;
  for (const f of findings) {
    await deskAdd(env, `🔟 10/10 audit: ${f.side} ${f.area} scores ${f.score}/100 (${f.problem}). Fix: ${f.fix}${f.examples.length ? ` Examples: ${f.examples.join('; ')}` : ''}`, 'tenten', f.id);
    filed++;
  }
  return { ok: true, latest, logEntry, filed };
};

export const tentenState = async (env) => {
  const latest = await env.WALL.get(KEY, 'json');
  return { latest: latest ?? null, log: (await env.WALL.get(LOG_KEY, 'json')) ?? [], state: latest ? 'ok' : 'no data yet', target: TARGET };
};
