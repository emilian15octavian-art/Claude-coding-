// Keep-in-frame engine. Every clip carries a subject track (faces and people found at import, see
// ai.js trackSubjects). On every frame of the preview AND the export, after zoom presets, speed ramps,
// shakes, punches, user moves and any aspect ratio, keepInFrame() shifts the picture (and, if it must,
// pulls a zoom back) so the subject stays inside the frame with a margin, without showing black edges.
// Pure math, no DOM: Node tests sample every frame of every template in every format.
//
// Geometry (matches the shader in gl.js): a source point (sx, sy) in 0..1, top-left origin, lands at
//   ox = 0.5 + x + (sx - 0.5) * Wx,   oy = 0.5 + y + (sy - 0.5) * Hy
// where Wx = k * srcA * s / dstA and Hy = k * s are the picture's size in frame widths / heights,
// k = cover ? max(1, dstA / srcA) : min(1, dstA / srcA), s = scale, (x, y) = offset.

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const MARGIN = { x: 0.04, top: 0.05, bottom: 0.04 };

/** Subject box at source time t: {x, y, w, h} (centre + size, 0..1 of the source) or null. */
export function subjectAt(track, t) {
  if (!track?.length) return null;
  // shot-aware tracks: only use detections from the shot that is on screen at t
  if (track[0].s0 !== undefined) { track = track.filter((e) => t >= e.s0 && t < e.s1); if (!track.length) return null; }
  let i = 0; while (i < track.length - 1 && track[i + 1].t <= t) i++;
  const a = track[i], b = track[Math.min(track.length - 1, i + 1)];
  const near = Math.min(Math.abs(a.t - t), Math.abs(b.t - t));
  if (near > 1.5) return null; // no detection near this moment: leave the framing alone
  if (b === a || b.t <= a.t || t <= a.t) return a;
  const u = clamp((t - a.t) / (b.t - a.t), 0, 1), L = (p, q) => p + (q - p) * u;
  return { x: L(a.x, b.x), y: L(a.y, b.y), w: L(a.w, b.w), h: L(a.h, b.h), face: a.face && b.face ? { x: L(a.face.x, b.face.x), y: L(a.face.y, b.face.y), w: L(a.face.w, b.face.w), h: L(a.face.h, b.face.h) } : a.face || b.face || null };
}

/** Where a source box lands in the frame for these params. */
export function project(box, prm, srcA, dstA) {
  const k = prm.fit === 'contain' ? Math.min(1, dstA / srcA) : Math.max(1, dstA / srcA), s = prm.scale || 1;
  const Wx = (k * srcA * s) / dstA, Hy = k * s;
  return { x: 0.5 + (prm.x || 0) + (box.x - 0.5) * Wx, y: 0.5 + (prm.y || 0) + (box.y - 0.5) * Hy, w: box.w * Wx, h: box.h * Hy, Wx, Hy, k };
}

const fitsIn = (P) => P.w <= 1 - 2 * MARGIN.x + 1e-6 && P.h <= 1 - MARGIN.top - MARGIN.bottom + 1e-6;
/** What must stay in frame: the whole subject if it fits with margins, else its face, else the subject. */
export function targetOf(prm, box, srcA, dstA) { return !fitsIn(project(box, prm, srcA, dstA), prm) && box.face ? box.face : box; }

/** Mutates prm {fit, scale, x, y, rot} so the subject stays in frame. Returns what it did (tests). */
export function keepInFrame(prm, box, srcA, dstA, comp = 'keep') {
  if (!box || !(srcA > 0)) return null;
  if (comp === 'closeup' && box.face) { const F = project(box.face, prm, srcA, dstA); const want = clamp((prm.scale || 1) * 0.32 / Math.max(F.h, 1e-3), prm.scale || 1, 2.6); prm.scale = want; }
  const cover = prm.fit !== 'contain', rotated = Math.abs(prm.rot || 0) > 0.5;
  // 1) whole subject fits: keep it. 2) a pull-back (never below "fills the frame") makes it fit: pull
  // back. 3) otherwise hold the face, pulling back just enough for the face.
  const minS = cover ? 1 : 0.2, s0 = prm.scale || 1; let zoomed = 0;
  const needFor = (b) => { const P = project(b, prm, srcA, dstA); return s0 * Math.min((1 - 2 * MARGIN.x) / Math.max(P.w, 1e-6), (1 - MARGIN.top - MARGIN.bottom) / Math.max(P.h, 1e-6)); };
  let target = box;
  if (!fitsIn(project(box, prm, srcA, dstA))) {
    const sb = needFor(box);
    if (sb >= minS || !box.face) { prm.scale = Math.max(minS, sb); }
    else { target = box.face; if (!fitsIn(project(target, prm, srcA, dstA))) prm.scale = Math.max(minS, needFor(target)); }
    zoomed = prm.scale - s0;
  }
  const P = project(target, prm, srcA, dstA);
  let dx = 0, dy = 0;
  const l = P.x - P.w / 2, r = P.x + P.w / 2, t = P.y - P.h / 2, b = P.y + P.h / 2;
  if (P.w > 1 - 2 * MARGIN.x) dx = 0.5 - P.x; else if (l < MARGIN.x) dx = MARGIN.x - l; else if (r > 1 - MARGIN.x) dx = 1 - MARGIN.x - r;
  if (P.h > 1 - MARGIN.top - MARGIN.bottom) dy = MARGIN.top - t; else if (t < MARGIN.top) dy = MARGIN.top - t; else if (b > 1 - MARGIN.bottom) dy = 1 - MARGIN.bottom - b;
  // composition: move further toward the chosen spot, but never so far the subject leaves the frame
  if (comp !== 'keep' && P.w <= 1 - 2 * MARGIN.x) {
    const F = box.face ? project(box.face, prm, srcA, dstA) : null;
    const cxT = comp === 'thirds' ? (P.x < 0.5 ? 1 / 3 : 2 / 3) : 0.5;
    dx = clamp(cxT - P.x, MARGIN.x - l, 1 - MARGIN.x - r);
    if (F && P.h <= 1 - MARGIN.top - MARGIN.bottom) { const eyeT = comp === 'closeup' ? 0.42 : 0.36; dy = clamp(eyeT - F.y, MARGIN.top - t, 1 - MARGIN.bottom - b); }
  }
  let x = (prm.x || 0) + dx, y = (prm.y || 0) + dy;
  // cover: never show black edges (the picture must still cover the whole frame)
  if (cover && !rotated) { const mx = Math.max(0, (P.Wx - 1) / 2), my = Math.max(0, (P.Hy - 1) / 2); x = clamp(x, -mx, mx); y = clamp(y, -my, my); }
  const moved = Math.hypot(x - (prm.x || 0), y - (prm.y || 0));
  prm.x = x; prm.y = y;
  return { moved, zoomed, target: target === box ? 'subject' : 'face' };
}

/**
 * Check for tests and the QA army: 'in' (target inside the frame), 'edge' (outside only because the
 * subject is at the very edge of the source picture: no crop of that picture can show more of it) or 'out'.
 */
export function inFrame(prm, box, srcA, dstA, tol = 0.01) {
  const tgt = targetOf(prm, box, srcA, dstA); const P = project(tgt, prm, srcA, dstA);
  const outL = P.x - P.w / 2 < -tol, outR = P.x + P.w / 2 > 1 + tol, outT = P.y - P.h / 2 < -tol, outB = P.y + P.h / 2 > 1 + tol;
  if (!outL && !outR && !outT && !outB) return 'in';
  // picture edges in the frame: if the picture already touches the frame edge on that side, nothing more can be shown
  const picL = 0.5 + (prm.x || 0) - P.Wx / 2, picR = 0.5 + (prm.x || 0) + P.Wx / 2, picT = 0.5 + (prm.y || 0) - P.Hy / 2, picB = 0.5 + (prm.y || 0) + P.Hy / 2;
  const stuck = (outL ? picL >= -tol : true) && (outR ? picR <= 1 + tol : true) && (outT ? picT >= -tol : true) && (outB ? picB <= 1 + tol : true);
  const wider = P.w > 1 + tol || P.h > 1 + tol; // even the face is bigger than the frame (extreme zoom on a contain clip)
  return stuck || wider ? 'edge' : 'out';
}
