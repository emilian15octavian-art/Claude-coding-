// Retention engine for shorts (v5): the attention techniques short-form editors use, as rules.
//  1. Hook on screen by 1 s and a first cut by ~1.5 s (the scroll decision is made in the first second)
//  2. Pattern interrupts: something visibly changes at least every ~3 s (cut, zoom punch, flash, new text)
//  3. Open loop + payoff: a line that promises something ("wait for the drop") that the edit pays off
//  4. Loop seam: the last frames lead straight into the first, so a replay feels like one continuous video
//  5. Readable text: on screen long enough to read (about 3 words per second)
// applyRetention() edits a project in place; retentionReport() scores it for the QA army.
import { uid, layout } from './timeline.js';

export const RULES = { hookBy: 1, firstCut: 1.8, interrupt: 3.2, wps: 3.2 };
const LYR = (t) => t.lyric || /lyric/.test(t.style || '');

/** Moments where something visibly changes on screen. */
export function changeTimes(p, L = layout(p)) {
  const t = [...L.starts.slice(1), ...p.effects.filter((e) => !['vhs', 'glow'].includes(e.type) || e.end - e.start < 2).map((e) => e.start), ...p.text.map((x) => x.start), ...(p.stickers || []).filter((s) => s.kind !== 'logo').map((s) => s.start)];
  return [...new Set(t.filter((x) => x > 0.05 && x < L.duration - 0.05).map((x) => +x.toFixed(2)))].sort((a, b) => a - b);
}
export function gapsOf(p, max = RULES.interrupt, L = layout(p)) {
  const ts = [0, ...changeTimes(p, L), L.duration]; const out = [];
  for (let i = 1; i < ts.length; i++) if (ts[i] - ts[i - 1] > max) out.push([ts[i - 1], ts[i]]);
  return out;
}

const nearest = (arr, t, tol) => { let b = null; for (const x of arr || []) if (Math.abs(x - t) <= tol && (b === null || Math.abs(x - t) < Math.abs(b - t))) b = x; return b; };

/** Fill every dead stretch with a zoom punch / flash on the nearest beat. */
export function fillGaps(p, { beats = p.beats?.beats || [], max = RULES.interrupt } = {}) {
  let n = 0; const L = layout(p);
  for (const [a, b] of gapsOf(p, max, L)) {
    for (let t = a + max * 0.75; t < b - 0.6; t += max * 0.75) {
      const at = nearest(beats, t, 0.35) ?? t; const kind = n % 3 === 2 ? 'flash' : 'punch';
      p.effects.push({ id: uid('e'), type: kind, start: +at.toFixed(3), end: +(at + (kind === 'flash' ? 0.2 : 0.3)).toFixed(3), amount: kind === 'flash' ? 0.45 : 0.8, retention: true }); n++;
    }
  }
  return n;
}

/** End on the frames just before the first frame: replays loop seamlessly. */
export function loopSeam(p) {
  const v = p.video; if (v.length < 3) return false;
  const first = v[0], last = v.at(-1); const m = p.media[first.media];
  if (m?.kind !== 'video' || last.kind !== 'video' || last.lip || first.lip) return false;
  const need = (last.out - last.in);
  if (first.in < need + 0.05) { // slide the opening shot later in its take so the seam has frames to use
    const span = first.out - first.in, at = need + 0.05; if (at + span > (m.duration || 0) - 0.02) return false;
    first.in = +at.toFixed(3); first.out = +(at + span).toFixed(3);
  }
  const pen = v.at(-2);
  if (pen.media === first.media) { // no jump cut into the seam: the shot before it takes the last shot's footage instead
    const lm = p.media[last.media], span = pen.out - pen.in;
    if (last.media === first.media || last.kind !== 'video' || pen.lip || v.at(-3)?.media === last.media || last.in + span > (lm?.duration || 0)) return false;
    Object.assign(pen, { media: last.media, kind: last.kind, in: last.in, out: +(last.in + span).toFixed(3) });
  } else if (last.media !== first.media && v.filter((c) => c.media === last.media).length < 2) return false; // keep every file in the edit
  Object.assign(last, { media: first.media, in: +(first.in - need).toFixed(3), out: +first.in.toFixed(3), speed: 1, ramp: 'none', transition: { name: 'cut', dur: 0 }, loopSeam: true });
  return true;
}

/**
 * Apply the retention rules to a short. opts: { hooks: [..], drop: seconds, openLoop: text|false, loop: bool }
 */
export function applyRetention(p, opts = {}) {
  const L = layout(p), D = L.duration; const did = [];
  if (D > 90 || !p.video.length) return did;
  const hookish = p.text.filter((t) => !LYR(t) && t.style !== 'marquee' && t.start <= RULES.hookBy);
  if (!hookish.length) {
    const early = p.text.filter((t) => !LYR(t) && t.style !== 'marquee' && t.start < 3).sort((a, b) => a.start - b.start)[0];
    if (early) { early.end = +(early.end - early.start).toFixed(3); early.start = 0; did.push('hook moved to 0 s'); }
    else { const txt = opts.hooks?.[0] || 'Wait for the drop.'; p.text.push({ id: uid('t'), text: txt, style: 'hook', start: 0, end: +Math.min(D, Math.max(2.2, txt.split(/\s+/).length / RULES.wps + 0.6)).toFixed(3), x: 0.5, y: 0.33, scale: 1, rot: 0, anim: { in: 'pop', out: 'fade', loop: 'none' }, retention: true }); did.push('hook added'); }
  }
  // open loop -> payoff on the drop
  const drop = opts.drop; const hookEnd = Math.max(0, ...p.text.filter((t) => t.start <= RULES.hookBy && !LYR(t)).map((t) => t.end));
  if (opts.openLoop !== false && drop && drop > hookEnd + 1.5 && drop < D - 1 && !p.text.some((t) => t.openLoop)) {
    p.text.push({ id: uid('t'), text: opts.openLoop || 'wait for it ↓', style: 'caption', start: +hookEnd.toFixed(3), end: +(drop - 0.1).toFixed(3), x: 0.5, y: 0.2, scale: 0.8, rot: 0, anim: { in: 'fade', out: 'none', loop: 'pulse' }, openLoop: true, retention: true });
    if (!p.effects.some((e) => Math.abs(e.start - drop) < 0.2 && ['flash', 'strobe', 'punch'].includes(e.type))) p.effects.push({ id: uid('e'), type: 'punch', start: +drop.toFixed(3), end: +(drop + 0.3).toFixed(3), amount: 1, retention: true });
    did.push('open loop + payoff');
  }
  // text long enough to read
  for (const t of p.text) { const need = (String(t.text).match(/\S+/g) || []).length / RULES.wps + 0.3; if (!LYR(t) && t.end - t.start < need && t.start + need <= D) { t.end = +(t.start + need).toFixed(3); did.push('text held to read'); } }
  const n = fillGaps(p, { beats: opts.beats }); if (n) did.push(`${n} pattern interrupt(s)`);
  if (opts.loop !== false && loopSeam(p)) did.push('loop seam');
  p.retention = did; return did;
}

/** 0-100 retention score with the reasons, for the QA bot and the edit report. */
export function retentionReport(p) {
  const L = layout(p), D = L.duration; const issues = []; let score = 100;
  const hookAt = Math.min(99, ...p.text.filter((t) => !LYR(t) && t.style !== 'marquee').map((t) => t.start));
  if (hookAt > RULES.hookBy) { score -= 25; issues.push(`hook appears at ${hookAt === 99 ? 'never' : `${hookAt.toFixed(1)} s`} (needs ≤ ${RULES.hookBy} s)`); }
  const firstCut = L.starts[1] ?? D; if (firstCut > RULES.firstCut && D <= 90) { score -= 10; issues.push(`first cut at ${firstCut.toFixed(1)} s (≤ ${RULES.firstCut} s keeps the scroll)`); }
  const gaps = gapsOf(p, RULES.interrupt, L); if (gaps.length) { score -= Math.min(30, gaps.length * 6); issues.push(`${gaps.length} stretch(es) over ${RULES.interrupt} s with nothing changing`); }
  const loop = p.video.at(-1)?.loopSeam || false; if (!loop && D <= 60) { score -= 5; issues.push('no loop seam (replays restart with a jump)'); }
  const short = p.text.filter((t) => !LYR(t) && t.end - t.start < (String(t.text).match(/\S+/g) || []).length / RULES.wps).length; if (short) { score -= short * 3; issues.push(`${short} text(s) too fast to read`); }
  return { score: Math.max(0, score), hookAt: hookAt === 99 ? null : hookAt, firstCut, gaps: gaps.length, loop, openLoop: p.text.some((t) => t.openLoop), issues };
}
