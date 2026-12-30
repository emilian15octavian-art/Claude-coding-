// Project model + timeline evaluation. Pure data + math: no DOM, so tests run it in Node.
//
// project = { id, name, aspect, res, fps, bg, filter:{id,amt}, adj, media:{id:meta}, video:[clip],
//             audio:[track], text:[item], stickers:[item], effects:[item], beats:{...}, lyrics }
// Main-track clips play back to back; a clip's transition overlaps it with the next one.

import { subjectAt, keepInFrame } from './framing.js';
import { keyed } from './overlay.js';
import { applyFx } from './fxbank.js';
export const ASPECTS = { '9:16': [9, 16], '16:9': [16, 9], '1:1': [1, 1], '4:5': [4, 5], '4:3': [4, 3], '21:9': [21, 9], '3:4': [3, 4] };
export const RES = { 480: 480, 720: 720, 1080: 1080, 1440: 1440, 2160: 2160 };
export const uid = (p = '') => p + Math.random().toString(36).slice(2, 9);
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const lerp = (a, b, t) => a + (b - a) * t;
export const ease = { linear: (t) => t, in: (t) => t * t, out: (t) => 1 - (1 - t) ** 2, inOut: (t) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2), back: (t) => 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2, elastic: (t) => (t === 0 || t === 1 ? t : 2 ** (-10 * t) * Math.sin((t * 10 - 0.75) * ((2 * Math.PI) / 3)) + 1) };

/** Output size for aspect + resolution (short side = res), even numbers for H.264. */
export function frameSize(aspect = '9:16', res = 1080) {
  const [a, b] = ASPECTS[aspect] || ASPECTS['9:16'];
  const short = Math.min(a, b), k = res / short;
  const ev = (v) => Math.max(2, Math.round(v / 2) * 2);
  return [ev(a * k), ev(b * k)];
}

/** Clip wheels add on top of the whole-video wheels (lift/gamma/gain, each [r,g,b]). */
export function mergeWheels(a, b) {
  if (!a && !b) return null; const o = {};
  for (const k of ['lift', 'gamma', 'gain']) o[k] = [0, 1, 2].map((i) => (a?.[k]?.[i] || 0) + (b?.[k]?.[i] || 0));
  return o;
}
export function newProject(o = {}) {
  return { v: 1, id: uid('p'), name: o.name || 'Untitled', created: Date.now(), updated: Date.now(), aspect: o.aspect || '9:16', res: 1080, fps: 30, bg: 'blur', bgColor: '#000000',
    filter: { id: 'none', amt: 1 }, adj: {}, media: {}, video: [], audio: [], text: [], stickers: [], effects: [], beats: null, template: o.template || null, caption: '' };
}

// ---- speed ramps: shape how source time maps over the clip (duration stays (out-in)/speed) ----
export const RAMPS = {
  none: (v) => v,
  montage: (v) => 0.35 * v + 0.65 * (0.5 + 0.5 * (2 * v - 1) ** 3), // fast-slow-fast
  hero: (v) => 0.3 * v + 0.7 * (v < 0.5 ? 2 * v * v : 1 - (-2 * v + 2) ** 2 / 2), // slow-fast-slow
  bullet: (v) => (v < 0.3 ? v * 1.8 : v < 0.7 ? 0.54 + (v - 0.3) * 0.25 : 0.64 + (v - 0.7) * 1.2),
  flashIn: (v) => 1 - (1 - v) ** 2.2,
  flashOut: (v) => v ** 2.2,
  ramp: (v) => (v < 0.5 ? 0.5 * (2 * v) ** 2.4 : 1 - 0.5 * (2 - 2 * v) ** 0.6),
};
export const rampFn = (name) => { const f = RAMPS[name] || RAMPS.none; return (v) => clamp(f(clamp(v, 0, 1)), 0, 1); };

export const clipDur = (c) => Math.max(0.05, (c.out - c.in) / (c.speed || 1));
export const trDur = (c, next) => (next && c.transition && c.transition.name !== 'cut' ? Math.min(c.transition.dur || 0.5, clipDur(c) * 0.45, clipDur(next) * 0.45) : 0);

/** Start time of every main-track clip (with transition overlaps) and the total duration. */
export function layout(p) {
  const starts = []; let t = 0;
  p.video.forEach((c, i) => { starts.push(t); t += clipDur(c) - trDur(c, p.video[i + 1]); });
  const vEnd = p.video.length ? starts[starts.length - 1] + clipDur(p.video[p.video.length - 1]) : 0;
  let end = vEnd;
  for (const tr of [...p.text, ...p.stickers]) if (!p.video.length) end = Math.max(end, tr.end);
  return { starts, duration: Math.max(end, 0.1), vEnd };
}
export function projectDuration(p) { return layout(p).duration; }

/** Clip index at time t (the incoming one wins only past the transition midpoint for selection). */
export function clipAt(p, t, L = layout(p)) {
  for (let i = p.video.length - 1; i >= 0; i--) if (t >= L.starts[i]) return i;
  return 0;
}

/** Zoom/motion presets (scale, x, y, roll r) over a clip, v in 0..1, dur seconds. */
export const CAMERA_MOVES = ['none', 'punch', 'push', 'pull', 'kenburns', 'pan-left', 'pan-right', 'spin-in', 'crash-zoom', 'crash-out', 'dolly-zoom', 'orbit-left', 'orbit-right', 'crane-up', 'crane-down', 'tilt-up', 'tilt-down', 'whip-left', 'whip-right', 'handheld', 'dutch', 'fpv', 'breathe', 'drift', 'beat-bounce'];
export function motion(kind, v, dur, seed = 0) {
  const tSec = v * dur;
  switch (kind) {
    case 'punch': return { s: 1 + 0.14 * Math.max(0, 1 - tSec / 0.28) ** 2, x: 0, y: 0 };
    case 'push': return { s: lerp(1, 1.09, ease.inOut(v)), x: 0, y: 0 };
    case 'pull': return { s: lerp(1.12, 1, ease.out(v)), x: 0, y: 0 };
    case 'kenburns': { const dir = seed % 2 ? 1 : -1; return { s: lerp(1.06, 1.16, v), x: dir * lerp(-0.025, 0.025, v), y: lerp(0.01, -0.01, v) }; }
    case 'pan-left': return { s: 1.15, x: lerp(0.05, -0.05, v), y: 0 };
    case 'pan-right': return { s: 1.15, x: lerp(-0.05, 0.05, v), y: 0 };
    case 'spin-in': return { s: lerp(1.25, 1, ease.out(Math.min(1, tSec / 0.5))), x: 0, y: 0, r: lerp(-8, 0, ease.out(Math.min(1, tSec / 0.5))) };
    // camera-move bank (v9): named moves like the Higgsfield / Open-Generative-AI catalogues, made as our
    // own 2D camera curves (scale, x/y offset as a fraction of the frame, roll in degrees)
    case 'crash-zoom': { const k = ease.out(Math.min(1, tSec / 0.35)); return { s: lerp(1, 1.45, k), x: 0, y: 0, zb: (1 - k) * 0.9 }; }
    case 'crash-out': { const k = ease.out(Math.min(1, tSec / 0.35)); return { s: lerp(1.45, 1, k), x: 0, y: 0, zb: (1 - k) * 0.9 }; }
    case 'dolly-zoom': { const k = ease.inOut(v); return { s: lerp(1, 1.22, k), x: 0, y: lerp(0, -0.012, k), r: 0 }; }
    case 'orbit-left': case 'orbit-right': { const d = kind === 'orbit-left' ? -1 : 1, k = ease.inOut(v); return { s: 1.2, x: d * lerp(-0.035, 0.035, k), y: Math.sin(k * Math.PI) * -0.01, r: d * lerp(-3, 3, k) }; }
    case 'crane-up': { const k = ease.inOut(v); return { s: lerp(1.2, 1.1, k), x: 0, y: lerp(0.06, -0.04, k) }; }
    case 'crane-down': { const k = ease.inOut(v); return { s: lerp(1.1, 1.2, k), x: 0, y: lerp(-0.04, 0.06, k) }; }
    case 'tilt-up': return { s: 1.16, x: 0, y: lerp(0.06, -0.06, ease.inOut(v)) };
    case 'tilt-down': return { s: 1.16, x: 0, y: lerp(-0.06, 0.06, ease.inOut(v)) };
    case 'whip-left': case 'whip-right': { const d = kind === 'whip-left' ? -1 : 1, k = Math.min(1, tSec / 0.25); const u = 1 - ease.out(k); return { s: 1.2 + 0.25 * u, x: d * 0.2 * u, y: 0, blur: u }; }
    case 'handheld': { const f = tSec + seed * 3.1; return { s: 1.08, x: 0.008 * (Math.sin(f * 2.3) + 0.6 * Math.sin(f * 5.7)), y: 0.007 * (Math.sin(f * 1.9 + 1) + 0.5 * Math.sin(f * 6.1)), r: 0.6 * Math.sin(f * 1.3) }; }
    case 'dutch': return { s: 1.24, x: 0, y: 0, r: lerp(0, 7, ease.out(Math.min(1, tSec / 0.6))) };
    case 'fpv': { const k = ease.inOut(v); return { s: lerp(1.16, 1.45, k), x: 0.02 * Math.sin(tSec * 2.2), y: 0.015 * Math.sin(tSec * 1.6 + 1), r: 3 * Math.sin(tSec * 1.4) }; }
    case 'breathe': return { s: 1.06 + 0.03 * Math.sin(tSec * 1.6), x: 0, y: 0 };
    case 'drift': { const d = seed % 2 ? 1 : -1; return { s: 1.1, x: d * lerp(-0.025, 0.025, v), y: lerp(0.015, -0.015, v), r: d * lerp(-0.8, 0.8, v) }; }
    case 'beat-bounce': return { s: 1.04 + 0.06 * Math.abs(Math.sin(tSec * Math.PI * 2)), x: 0, y: 0 };
    default: return { s: 1, x: 0, y: 0 };
  }
}

/** Clip in/out animations (CapCut "Animation"): returns extra scale/offset/opacity/rot. */
export function clipAnim(c, local, dur) {
  const o = { s: 1, x: 0, y: 0, a: 1, r: 0 }; const a = c.anim || {};
  const ai = a.in && a.in !== 'none' ? clamp(local / (a.inDur || 0.4), 0, 1) : 1;
  const ao = a.out && a.out !== 'none' ? clamp((dur - local) / (a.outDur || 0.4), 0, 1) : 1;
  const apply = (kind, k) => {
    if (k >= 1) return; const e = ease.out(k);
    if (kind === 'fade') o.a *= e;
    if (kind === 'zoom-in') o.s *= lerp(0.6, 1, e);
    if (kind === 'zoom-out') o.s *= lerp(1.5, 1, e);
    if (kind === 'slide-left') o.x += (1 - e) * 1.0;
    if (kind === 'slide-right') o.x -= (1 - e) * 1.0;
    if (kind === 'slide-up') o.y += (1 - e) * 1.0;
    if (kind === 'slide-down') o.y -= (1 - e) * 1.0;
    if (kind === 'rotate') { o.r += (1 - e) * -90; o.s *= lerp(0.4, 1, e); }
    if (kind === 'bounce') o.s *= ease.elastic(k) || 1;
  };
  apply(a.in, ai); apply(a.out, ao);
  return o;
}

/** Effects active at t from the effects track: returns fx amounts + flash + shake offset. */
export function effectsAt(p, t, base = {}) { return applyFx(p.effects, t, base, p.beats?.beats || []); }

/**
 * Everything needed to draw frame t: up to two clip layers (from/to) with source times and
 * render params, plus the transition between them. Used by preview and export alike.
 */
export function frameAt(p, t, L = layout(p)) {
  const out = { layers: [], transition: null };
  if (!p.video.length) return out;
  const [aw, ah] = ASPECTS[p.aspect] || ASPECTS['9:16']; const dstA = aw / ah;
  const i = clipAt(p, t, L);
  const add = (idx) => {
    const c0 = p.video[idx], start = L.starts[idx], dur = clipDur(c0), local = clamp(t - start, 0, dur), v = dur ? local / dur : 0;
    const c = c0.kf?.length ? keyed({ ...c0, start, scale: c0.scale ?? 1, x: c0.x || 0, y: c0.y || 0, rot: c0.rot || 0, opacity: c0.opacity ?? 1 }, start + local) : c0; // clip keyframes (v9)
    const src = c.freeze ? c.in : c.reverse ? c.out - (c.out - c.in) * rampFn(c.ramp)(v) - 0.001 : c.in + (c.out - c.in) * rampFn(c.ramp)(v);
    const m = motion(c.zoom, v, dur, idx), an = clipAnim(c, local, dur);
    const ef = effectsAt(p, t, c.fx || {});
    const filt = c.filter && c.filter.id !== 'inherit' ? c.filter : p.filter;
    out.layers.push({ idx, clip: c0, media: c0.media, srcT: src, local, params: { ...(c0.kf?.length && c.opacity < 1 ? { opacity: c.opacity } : {}),
      fit: c.fit || 'cover', scale: (c.scale || 1) * m.s * an.s * ef.extraScale, x: (c.x || 0) + m.x + an.x + ef.sx, y: (c.y || 0) + m.y + an.y + ef.sy,
      rot: (c.rot || 0) + (m.r || 0) + an.r + (ef.extraRot || 0), flip: !!c.flip, lut: filt?.id || 'none', lutAmt: filt?.amt ?? 1,
      adj: { ...(p.adj || {}), ...(c.adj || {}) }, wheels: mergeWheels(p.wheels, c.wheels), curves: c.curves || p.curves || null, fx: m.blur || m.zb ? { ...ef.fx, zoomBlur: Math.max(ef.fx?.zoomBlur || 0, (m.blur || 0) * 1.2, m.zb || 0) } : ef.fx, flash: ef.flash, bg: p.bg === 'blur' ? 'blur' : 'color', bgColor: hexRgb(p.bgColor || '#000000'), opacity: an.a, time: t,
    } });
    // keep the subject (faces / people found at import) in frame, whatever the zoom, motion or ratio
    const md = p.media?.[c.media];
    if (md?.track?.length && c.track !== false && p.keepInFrame !== false && md.w && md.h) out.layers.at(-1).frame = keepInFrame(out.layers.at(-1).params, subjectAt(md.track, md.kind === 'image' ? 0 : src), md.w / md.h, dstA, c.frameComp || p.frameComp || 'keep');
  };
  add(i);
  // in the overlap of clip i-1 -> i, show the transition from i-1 into i
  if (i > 0) {
    const prev = p.video[i - 1], td = trDur(prev, p.video[i]);
    if (td > 0 && t < L.starts[i] + td) { const to = out.layers.pop(); add(i - 1); out.layers.push(to); out.transition = { name: prev.transition.name, params: prev.transition.params || {}, progress: (t - L.starts[i]) / td }; }
  }
  return out;
}

export function hexRgb(h) { const m = /^#?([0-9a-f]{6})$/i.exec(h || ''); if (!m) return [0, 0, 0]; const n = parseInt(m[1], 16); return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; }

/** Split a clip at timeline time t. Returns the new right-hand clip id or null. */
/** Freeze frame at t: split the clip and hold the frame under the playhead for `hold` seconds. */
export function freezeAt(p, t, hold = 1.5) {
  const L = layout(p), i = clipAt(p, t, L), c = p.video[i]; if (!c) return null;
  const local = clamp(t - L.starts[i], 0, clipDur(c)), dur = clipDur(c);
  const srcT = c.freeze ? c.in : c.in + (c.out - c.in) * rampFn(c.ramp)(dur ? local / dur : 0);
  const fr = { ...structuredClone(c), id: uid('c'), in: srcT, out: srcT + hold, speed: 1, ramp: 'none', freeze: true, reverse: false, vol: 0, transition: { name: 'cut', dur: 0 } };
  if (local < 0.1) { p.video.splice(i, 0, fr); return fr.id; }
  if (dur - local < 0.1) { p.video.splice(i + 1, 0, fr); return fr.id; }
  splitAt(p, t); p.video.splice(i + 1, 0, fr); return fr.id;
}
export function splitAt(p, t) {
  const L = layout(p), i = clipAt(p, t, L), c = p.video[i]; if (!c) return null;
  const local = t - L.starts[i], dur = clipDur(c); if (local < 0.1 || dur - local < 0.1) return null;
  const srcCut = c.in + (c.out - c.in) * rampFn(c.ramp)(local / dur);
  const right = { ...structuredClone(c), id: uid('c'), in: srcCut };
  c.out = srcCut; c.transition = { name: 'cut', dur: 0 };
  p.video.splice(i + 1, 0, right); return right.id;
}

/** Undo/redo by snapshots (projects are small JSON). */
export class History {
  constructor(limit = 80) { this.stack = []; this.redoStack = []; this.limit = limit; }
  push(p) { this.stack.push(JSON.stringify(p)); if (this.stack.length > this.limit) this.stack.shift(); this.redoStack = []; }
  undo(p) { if (!this.stack.length) return null; this.redoStack.push(JSON.stringify(p)); return JSON.parse(this.stack.pop()); }
  redo(p) { if (!this.redoStack.length) return null; this.stack.push(JSON.stringify(p)); return JSON.parse(this.redoStack.pop()); }
}

/**
 * Lip-synced clips must show the moment of the take that matches the song at their place on the
 * timeline. Any fix that changes a clip's length before them (flash-frame merge, transition
 * shortening, opening trim, shot swap) moves them in time: this puts each one back on its song
 * moment (picture time = song time - the take's offset). Returns how many clips moved.
 */
export function relockLip(p) {
  const music = p.audio?.find((a) => a.kind === 'music'); if (!music || !p.video.some((c) => c.lip)) return 0;
  const L = layout(p); let moved = 0;
  p.video.forEach((c, i) => {
    const m = p.media[c.media]; if (!c.lip || !m?.sync || m.kind !== 'video' || (c.speed || 1) !== 1) return;
    const d = c.out - c.in; const want = (music.in || 0) + (L.starts[i] - (music.start || 0)) - m.sync.offset;
    if (want < 0 || want + d > m.duration + 0.02) { delete c.lip; return; } // that song moment is not in the take: it becomes a normal shot
    if (Math.abs(want - c.in) > 1e-3) { c.in = +want.toFixed(3); c.out = +(want + d).toFixed(3); moved++; }
  });
  return moved;
}
