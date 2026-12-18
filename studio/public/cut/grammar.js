// Long-form editing grammar (v5). Encodes the rules taught in standard film-editing texts and
// courses, so a 4-7 minute music video reads like it was cut by an editor, not a random shuffler:
//  - shot-size variety: wide -> medium -> close, never two of the same size from the same take in a row
//    (Murch, "In the Blink of an Eye": emotion and rhythm first; the "jump cut" rule; 30-degree rule proxy)
//  - cut on action: leave a shot while something moves, the eye follows the motion across the cut
//  - establish, then go in: each new song section opens wider, then tightens
//  - singer on the vocal: close-ups while the voice is on, wider/B-roll in instrumental parts
//  - pacing curve: hold longer at section starts (breathing), escalate the final chorus
// It scores candidate shots inside autoEdit (tpl.grammar) and reports how the finished cut obeys the rules.

export const SCALE = { wide: 0, mid: 1, cu: 2 };
const NAMES = ['wide', 'mid', 'cu'];

/** Shot size of a media window from its subject track (faces + people found at import). */
export function scaleOf(m, a = 0, b = Infinity) {
  const tr = m?.track || []; if (!tr.length) return m?.kind === 'image' ? 'wide' : 'wide';
  let es = tr.filter((e) => e.t >= a - 0.25 && e.t <= b + 0.25);
  if (!es.length) { let n = tr[0]; for (const e of tr) if (Math.abs(e.t - a) < Math.abs(n.t - a)) n = e; es = [n]; }
  const fh = es.reduce((s, e) => s + (e.face?.h || 0), 0) / es.length, ph = es.reduce((s, e) => s + (e.h || 0), 0) / es.length;
  if (fh >= 0.3 || ph >= 0.95) return 'cu';
  if (fh >= 0.13 || ph >= 0.6) return 'mid';
  return 'wide';
}

/** Motion at the cut point compared with the take's average: >0 = cutting while something moves. */
export function actionAt(m, t, win = 0.35) {
  const s = m?.samples || []; if (s.length < 3) return 0;
  const avg = s.reduce((a, x) => a + x.motion, 0) / s.length || 1e-6;
  const near = s.filter((x) => x.t >= t - win && x.t <= t + 0.1); if (!near.length) return 0;
  const v = near.reduce((a, x) => a + x.motion, 0) / near.length;
  return Math.max(-1, Math.min(1, v / avg - 1));
}

/** Grammar presets used by the director styles (weights stay small next to "use every file"). */
export const GRAMMAR = {
  classic: { scaleAlt: 0.9, action: 0.6, wideOpen: 0.7, vocalClose: 0.6, escalate: 2, breathe: true },
  narrative: { scaleAlt: 0.7, action: 0.4, wideOpen: 0.9, vocalClose: 0.5, escalate: 1.5, breathe: true },
  oner: { scaleAlt: 0.2, action: 0.2, wideOpen: 0.3, vocalClose: 0.3, escalate: 1, breathe: false },
  montage: { scaleAlt: 1, action: 1, wideOpen: 0.3, vocalClose: 0.3, escalate: 2, breathe: false },
  slowburn: { scaleAlt: 0.4, action: 0.5, wideOpen: 1, vocalClose: 0.5, escalate: 3, breathe: true, progression: 0.6 },
  live: { scaleAlt: 1, action: 0.7, wideOpen: 0.6, vocalClose: 0.8, escalate: 2, breathe: false },
  lyric: { scaleAlt: 0.6, action: 0.3, wideOpen: 0.5, vocalClose: 1, escalate: 1.5, breathe: true },
  energy: { scaleAlt: 1, action: 0.9, wideOpen: 0.2, vocalClose: 0.5, escalate: 2, breathe: false },
  vhs: { scaleAlt: 0.6, action: 0.5, wideOpen: 0.4, vocalClose: 0.4, escalate: 1.5, breathe: false },
  epic: { scaleAlt: 0.3, action: 0.6, wideOpen: 0.8, vocalClose: 0.5, escalate: 3, breathe: true, progression: 1 },
};
export const grammarOf = (g) => (typeof g === 'string' ? GRAMMAR[g] : g) || null;

/**
 * Bonus for putting window [a, b) of media m into the next slot.
 * ctx: { prev: {m, scale}, sectionStart: bool, voice: 0..1|null, pos: 0..1 (place in the song), role }
 */
export function grammarScore(g, m, a, b, ctx = {}) {
  g = grammarOf(g); if (!g) return 0;
  const sc = scaleOf(m, a, b), n = SCALE[sc]; let s = 0;
  if (ctx.prev?.scale && ctx.role !== 'broll') {
    const d = Math.abs(SCALE[ctx.prev.scale] - n);
    s += d === 0 ? -1.4 * g.scaleAlt * (ctx.prev.m?.id === m.id ? 1.5 : 1) : d === 1 ? 0.5 * g.scaleAlt : 0.2 * g.scaleAlt;
  }
  const wo = g.wideOpen * (g.progression && ctx.pos != null ? 1 - ctx.pos : 1);
  if (ctx.sectionStart) s += n === 0 ? wo : n === 2 ? -0.5 * wo : 0;
  if (ctx.voice != null && ctx.role !== 'broll') s += ctx.voice > 0.35 ? (n - 1) * 0.5 * g.vocalClose : ctx.voice < 0.12 ? (1 - n) * 0.3 * g.vocalClose : 0;
  if (g.progression && ctx.pos != null) s -= Math.abs(n - ctx.pos * 2) * 1.2 * g.progression;
  if (m.kind === 'video') s += g.action * 0.45 * actionAt(m, b);
  return s;
}

/** Beats per cut after the pacing curve: breathe at section starts, escalate the final chorus. */
export function pacedBeats(g, n, { sectionStart, lastChorus, label } = {}) {
  g = grammarOf(g); if (!g) return n;
  if (lastChorus && g.escalate > 1) n = Math.max(1, Math.round(n / g.escalate));
  if (g.breathe && sectionStart && !['chorus', 'drop'].includes(label)) n = Math.round(n * 1.5);
  return n;
}

/** How well a finished cut follows the grammar (for the QA bot, the tests and the edit report). */
export function grammarReport(p, L) {
  const v = p.video.filter((c) => c.kind === 'video' || c.kind === 'image'); if (v.length < 2) return { shots: v.length, scales: {}, sameScale: 0, jumpCuts: 0, onAction: 0, variety: 1 };
  const sz = v.map((c) => scaleOf(p.media[c.media], c.in, c.out));
  const scales = Object.fromEntries(NAMES.map((k) => [k, sz.filter((x) => x === k).length]));
  let same = 0, jump = 0, act = 0, actN = 0;
  for (let i = 1; i < v.length; i++) {
    const a = v[i - 1], b = v[i]; const ma = p.media[a.media];
    if (a.media === b.media && Math.abs(b.in - a.out) < 1.5 && a.transition?.name === 'cut') jump++;
    if (sz[i] === sz[i - 1] && (p.media[a.media]?.track?.length && p.media[b.media]?.track?.length)) same++;
    if (ma?.kind === 'video') { actN++; if (actionAt(ma, a.out) > 0) act++; }
  }
  const used = NAMES.filter((k) => scales[k]).length;
  const shotLen = L ? v.map((c, i) => (L.starts[i + 1] ?? L.duration) - L.starts[i]) : [];
  // shot size against position (epic build: wide -> close), as a correlation -1..1
  const pv = v.map((c, i) => [i, p.media[c.media]?.track?.length ? SCALE[sz[i]] : null]).filter(([, y]) => y !== null);
  const xs = pv.map(([i]) => i / (v.length - 1)), ys = pv.map(([, y]) => y); const mx = xs.reduce((a, b) => a + b, 0) / (xs.length || 1), my = ys.reduce((a, b) => a + b, 0) / (ys.length || 1);
  const cov = xs.reduce((a, x, i) => a + (x - mx) * (ys[i] - my), 0), vx = xs.reduce((a, x) => a + (x - mx) ** 2, 0), vy = ys.reduce((a, y) => a + (y - my) ** 2, 0);
  return { progression: vy ? +(cov / Math.sqrt(vx * vy)).toFixed(2) : 0, shots: v.length, scales, sameScale: same, jumpCuts: jump, onAction: actN ? +(act / actN).toFixed(2) : 0, variety: +(used / 3).toFixed(2), avgShot: shotLen.length ? +(shotLen.reduce((a, b) => a + b, 0) / shotLen.length).toFixed(2) : 0 };
}
