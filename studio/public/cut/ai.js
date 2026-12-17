// On-device AI (MediaPipe Tasks Vision, Apache-2.0; models bundled, works offline):
// - removeBackground(): person cut-out for photos/stickers (Photoshop "Remove background")
// - faceTrack(): where the subject is in a clip, for auto-reframe 16:9 -> 9:16 / 1:1
import { FilesetResolver, ImageSegmenter, FaceDetector, ObjectDetector, FaceLandmarker } from '@mediapipe/tasks-vision';
import { Input, BlobSource, ALL_FORMATS, CanvasSink } from 'mediabunny';
import { getBlob } from './media.js';

const BASE = 'build/mediapipe/';
let fileset = null, segmenter = null, faces = null, people = null, marks = null;
// GPU first (fast on phones); CPU when the web view has no usable GPU delegate
async function create(Task, opts) { try { return await Task.createFromOptions(await vision(), { ...opts, baseOptions: { ...opts.baseOptions, delegate: 'GPU' } }); } catch { return Task.createFromOptions(await vision(), { ...opts, baseOptions: { ...opts.baseOptions, delegate: 'CPU' } }); } }
async function vision() { if (!fileset) fileset = await FilesetResolver.forVisionTasks(BASE); return fileset; }
async function seg() {
  if (!segmenter) segmenter = await ImageSegmenter.createFromOptions(await vision(), { baseOptions: { modelAssetPath: `${BASE}selfie_segmenter.tflite`, delegate: 'GPU' }, runningMode: 'IMAGE', outputConfidenceMasks: true, outputCategoryMask: false });
  return segmenter;
}
async function fd() {
  if (!faces) faces = await create(FaceDetector, { baseOptions: { modelAssetPath: `${BASE}blaze_face_short_range.tflite` }, runningMode: 'IMAGE', minDetectionConfidence: 0.35 }); // weak faces are kept only inside a person (subjectOf)
  return faces;
}
async function od() {
  if (!people) people = await create(ObjectDetector, { baseOptions: { modelAssetPath: `${BASE}efficientdet_lite0.tflite` }, runningMode: 'IMAGE', scoreThreshold: 0.5, categoryAllowlist: ['person'], maxResults: 6 });
  return people;
}

/**
 * Subject of one frame (canvas): the people in it (union of everyone at least 40 % the size of the
 * biggest, so a duo stays together) and the biggest face. Box = {x, y, w, h} centre + size in 0..1.
 */
export async function subjectOf(canvas) {
  const W = canvas.width, H = canvas.height; const box = (b) => ({ x: (b.originX + b.width / 2) / W, y: (b.originY + b.height / 2) / H, w: b.width / W, h: b.height / H });
  const pr = (await od()).detect(canvas).detections.map((d) => box(d.boundingBox)).filter((b) => b.w * b.h > 0.012).sort((a, b) => b.w * b.h - a.w * a.h);
  // a confident face counts on its own; a weak one (dark stage, sunglasses) only when its centre is inside a detected person
  const inPerson = (f) => pr.some((p) => Math.abs(f.x - p.x) <= p.w / 2 && Math.abs(f.y - p.y) <= p.h / 2);
  const fr = (await fd()).detect(canvas).detections.map((d) => ({ ...box(d.boundingBox), sc: d.categories?.[0]?.score ?? 1 })).filter((f) => f.sc >= 0.6 || (f.sc >= 0.35 && inPerson(f))).sort((a, b) => b.w * b.h - a.w * a.h);
  // the face box from the detector is tight: grow it to hair + chin
  const face = fr[0] ? { x: fr[0].x, y: fr[0].y - fr[0].h * 0.08, w: Math.min(1, fr[0].w * 1.5), h: Math.min(1, fr[0].h * 1.7) } : null;
  let s = null;
  if (pr.length) {
    const big = pr[0].w * pr[0].h, grp = pr.filter((b) => b.w * b.h >= big * 0.4);
    const x0 = Math.min(...grp.map((b) => b.x - b.w / 2)), x1 = Math.max(...grp.map((b) => b.x + b.w / 2)), y0 = Math.min(...grp.map((b) => b.y - b.h / 2)), y1 = Math.max(...grp.map((b) => b.y + b.h / 2));
    s = { x: (x0 + x1) / 2, y: (y0 + y1) / 2, w: x1 - x0, h: y1 - y0 };
  }
  if (!s && face) s = { ...face };
  // no visible face (back to camera, far away): the head is about the top fifth of a person box
  // a close-up (person fills the height) has the face lower in the box than a full-body shot
  const cu = s && s.h > 0.75; const head = face || (s ? { x: s.x, y: s.y - s.h / 2 + s.h * (cu ? 0.32 : 0.12), w: s.w * (cu ? 0.5 : 0.45), h: s.h * (cu ? 0.42 : 0.24) } : null);
  if (s) { s = clampBox(s); s.face = clampBox(head); }
  return s;
}
/** Keep a box inside the source picture (a grown face box must not reach past the frame edge). */
export function clampBox(b) { const x0 = Math.max(0, b.x - b.w / 2), x1 = Math.min(1, b.x + b.w / 2), y0 = Math.max(0, b.y - b.h / 2), y1 = Math.min(1, b.y + b.h / 2); return { ...b, x: (x0 + x1) / 2, y: (y0 + y1) / 2, w: Math.max(0.01, x1 - x0), h: Math.max(0.01, y1 - y0) }; }
/** Smooth a track: median of 3 then a light moving average, so the frame never jitters. */
export function smoothTrack(tr) {
  const med = (a, b, c) => a + b + c - Math.max(a, b, c) - Math.min(a, b, c);
  const keys = ['x', 'y', 'w', 'h'];
  const m = tr.map((e, i) => { if (i === 0 || i === tr.length - 1) return { ...e }; const o = { ...e }; for (const k of keys) o[k] = med(tr[i - 1][k], e[k], tr[i + 1][k]); return o; });
  return m.map((e, i) => { const o = { ...e }; const n = [m[i - 1], e, m[i + 1]].filter(Boolean); for (const k of keys) o[k] = +(n.reduce((a, q) => a + q[k], 0) / n.length).toFixed(4); const nf = n.filter((q) => q.face); if (e.face && nf.length) { o.face = { ...e.face }; for (const k of keys) o.face[k] = +(nf.reduce((a, q) => a + q.face[k], 0) / nf.length).toFixed(4); } return o; });
}
/** 16x9 thumbnail of a frame: mean brightness, plus a 4x3 grid of colour shares and log brightness to spot cuts. */
export function sig(canvas) {
  const c = document.createElement('canvas'); c.width = 16; c.height = 9; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(canvas, 0, 0, 16, 9);
  const d = x.getImageData(0, 0, 16, 9).data; let sum = 0; const g = [];
  for (let gy = 0; gy < 3; gy++) for (let gx = 0; gx < 4; gx++) {
    let r = 0, G = 0, B = 0;
    for (let y = gy * 3; y < gy * 3 + 3; y++) for (let xx = gx * 4; xx < gx * 4 + 4; xx++) { const i = (y * 16 + xx) * 4; r += d[i]; G += d[i + 1]; B += d[i + 2]; }
    const t = r + G + B + 36; g.push(r / t, G / t, B / t, Math.log2((t / 12 / 255) * 3 + 0.02)); sum += 0.299 * r + 0.587 * G + 0.114 * B;
  }
  return { g, mean: sum / 144 / 255 };
}
/** Colour change (dc) and brightness change (dl) between two frames. Calibrated on dark stage footage. */
export function sigDiff(a, b) { let dc = 0, dl = 0; for (let k = 0; k < 48; k++) { const v = Math.abs(a.g[k] - b.g[k]); if (k % 4 === 3) dl += v; else dc += v; } return { dc: dc / 36, dl: dl / 12 }; }
/** A cut is a colour change, or a big brightness jump with some colour change (a strobe alone is not a cut). */
export const isCut = ({ dc, dl }) => dc > 0.11 || (dl > 1.5 && dc > 0.055);
/** Dark stage footage hides faces from the detectors: lift the shadows (gamma) on a copy before detecting. */
export function lift(canvas, mean) {
  if (!(mean < 0.3)) return canvas;
  const g = Math.max(0.35, Math.min(1, Math.log(0.42) / Math.log(Math.max(0.02, mean)))); const lut = new Uint8ClampedArray(256);
  for (let i = 0; i < 256; i++) lut[i] = Math.round(255 * Math.pow(i / 255, g));
  const c = document.createElement('canvas'); c.width = canvas.width; c.height = canvas.height; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(canvas, 0, 0);
  const img = x.getImageData(0, 0, c.width, c.height), d = img.data; for (let i = 0; i < d.length; i += 4) { d[i] = lut[d[i]]; d[i + 1] = lut[d[i + 1]]; d[i + 2] = lut[d[i + 2]]; }
  x.putImageData(img, 0, 0); return c;
}
/**
 * Track the subject through a whole video (or a photo) once at import: about 2 samples a second,
 * at most 240 per file (a 60-minute set is sampled every 15 s). Returns [{t, x, y, w, h, face}].
 */
export async function trackSubjects(blob, kind, duration, onProgress = () => {}) {
  if (kind === 'image') {
    const bmp = await createImageBitmap(blob); const k = Math.min(1, 512 / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas'); c.width = Math.max(2, Math.round(bmp.width * k)); c.height = Math.max(2, Math.round(bmp.height * k)); c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height); bmp.close();
    const s = await subjectOf(lift(c, sig(c).mean)); return s ? [{ t: 0, ...s }] : [];
  }
  const input = new Input({ source: new BlobSource(blob), formats: ALL_FORMATS });
  try {
    const vt = await input.getPrimaryVideoTrack(); if (!vt) return [];
    const step = Math.max(0.5, duration / 240); const times = []; for (let t = Math.min(0.1, duration / 2); t < duration; t += step) times.push(t);
    const w = 384, h = Math.max(2, Math.round((w * vt.displayHeight) / vt.displayWidth / 2) * 2);
    const sink = new CanvasSink(vt, { width: w, height: h, fit: 'fill' }); const out = []; const cuts = []; let i = 0, prev = null;
    for await (const wc of sink.canvasesAtTimestamps(times)) {
      if (wc) {
        const g = sig(wc.canvas); if (prev && isCut(sigDiff(prev, g))) cuts.push(+((times[i - 1] + times[i]) / 2).toFixed(2)); prev = g;
        const s = await subjectOf(lift(wc.canvas, g.mean)); if (s) out.push({ t: +times[i].toFixed(2), ...s });
      }
      i++; onProgress(i / times.length);
    }
    // split by shot: a position is never carried or smoothed across a cut inside the clip (clips cut from a finished video)
    const edges = [0, ...cuts, Math.max(duration, times.at(-1) + step)]; const res = [];
    for (let k = 0; k + 1 < edges.length; k++) {
      const seg = out.filter((e) => e.t >= edges[k] && e.t < edges[k + 1]);
      // a detection with no other detection within 1.5 s of the same shot is noise (a hand, a light): drop it
      const kept = seg.length > 2 && edges[k + 1] - edges[k] > 2 ? seg.filter((e, j) => (seg[j - 1] && e.t - seg[j - 1].t <= 1.5) || (seg[j + 1] && seg[j + 1].t - e.t <= 1.5)) : seg;
      for (const e of smoothTrack(kept)) res.push({ ...e, s0: edges[k], s1: +edges[k + 1].toFixed(2) });
    }
    return res;
  } finally { input.dispose?.(); }
}

/** Person cut-out: returns a PNG Blob with a transparent background. */
export async function removeBackground(blob, { feather = 0.15 } = {}) {
  const bmp = await createImageBitmap(blob);
  const maxSide = 1600, k = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  const ctx = c.getContext('2d', { willReadFrequently: true }); ctx.drawImage(bmp, 0, 0, c.width, c.height); bmp.close();
  const res = (await seg()).segment(c);
  const mask = res.confidenceMasks[0]; const mw = mask.width, mh = mask.height, m = mask.getAsFloat32Array();
  const img = ctx.getImageData(0, 0, c.width, c.height), d = img.data;
  for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) {
    const v = m[Math.min(mh - 1, Math.floor((y / c.height) * mh)) * mw + Math.min(mw - 1, Math.floor((x / c.width) * mw))];
    const a = Math.min(1, Math.max(0, (v - 0.5 + feather) / (2 * feather)));
    d[(y * c.width + x) * 4 + 3] = Math.round(a * 255);
  }
  ctx.putImageData(img, 0, 0); res.close?.();
  return new Promise((r) => c.toBlob(r, 'image/png'));
}

/** Face positions over a clip: [{t, x, y, w}] in 0..1 frame units (empty if no face). */
export async function faceTrack(mediaId, from, to, step = 0.5) {
  const input = new Input({ source: new BlobSource(await getBlob(mediaId)), formats: ALL_FORMATS });
  try {
    const vt = await input.getPrimaryVideoTrack(); if (!vt) return [];
    const sink = new CanvasSink(vt, { width: 320, height: Math.round((320 * vt.displayHeight) / vt.displayWidth / 2) * 2, fit: 'fill' });
    const times = []; for (let t = from; t < to; t += step) times.push(t);
    const det = await fd(); const out = [];
    let i = 0;
    for await (const wc of sink.canvasesAtTimestamps(times)) {
      if (wc) { const r = det.detect(wc.canvas); const best = r.detections.filter((d) => (d.categories?.[0]?.score ?? 1) >= 0.6).sort((a, b) => b.boundingBox.width - a.boundingBox.width)[0];
        if (best) { const b = best.boundingBox, W = wc.canvas.width, H = wc.canvas.height; out.push({ t: times[i], x: (b.originX + b.width / 2) / W, y: (b.originY + b.height / 2) / H, w: b.width / W }); } }
      i++;
    }
    return out;
  } finally { input.dispose?.(); }
}

/**
 * Auto-reframe: makes sure every clip's media has a subject track. The keep-in-frame engine
 * (framing.js) then holds faces/people in frame on every frame, for every ratio and zoom.
 */
export async function autoReframe(p, onStep = () => {}) {
  const { getBlob: gb } = await import('./media.js'); const list = [...new Set(p.video.map((c) => c.media))].map((id) => p.media[id]).filter((m) => m && (m.kind === 'video' || m.kind === 'image'));
  let n = 0;
  for (const m of list) { n++; if (m.track) continue; onStep(`Finding faces and people ${n}/${list.length}`, n / list.length); m.track = await trackSubjects(await gb(m.id), m.kind, m.duration || 3).catch(() => []); }
  for (const c of p.video) c.track = true;
  p.keepInFrame = true; return p;
}

async function lm() {
  if (!marks) marks = await create(FaceLandmarker, { baseOptions: { modelAssetPath: `${BASE}face_landmarker.task` }, runningMode: 'IMAGE', numFaces: 1, outputFaceBlendshapes: true, minFaceDetectionConfidence: 0.4 });
  return marks;
}
/**
 * Mouth opening (MediaPipe jawOpen blendshape) and body movement (frame difference) through a clip,
 * `fps` samples a second, for lip-sync without sound and for movement-to-beat sync.
 * Returns { fps, mouth: Float32Array (0..1, -1 = no face), motion: Float32Array, faces: share of frames with a face }.
 */
export async function faceMotionSeries(blob, duration, { fps = 10, maxSec = 90, landmarks = true, onProgress = () => {} } = {}) {
  const input = new Input({ source: new BlobSource(blob), formats: ALL_FORMATS });
  try {
    const vt = await input.getPrimaryVideoTrack(); if (!vt) return null;
    const len = Math.min(duration, maxSec); const times = []; for (let t = 0; t < len; t += 1 / fps) times.push(t);
    const w = 256, h = Math.max(2, Math.round((w * vt.displayHeight) / vt.displayWidth / 2) * 2);
    const sink = new CanvasSink(vt, { width: w, height: h, fit: 'fill' }); const det = landmarks ? await lm() : null;
    const mouth = new Float32Array(times.length).fill(-1), motion = new Float32Array(times.length); let prev = null, seen = 0, i = 0;
    for await (const wc of sink.canvasesAtTimestamps(times)) {
      if (wc) {
        const g = sig(wc.canvas); if (prev) { let d = 0; for (let k = 0; k < 48; k++) d += Math.abs(g.g[k] - prev.g[k]); motion[i] = d; } prev = g;
        const bs = det ? det.detect(lift(wc.canvas, g.mean)).faceBlendshapes?.[0]?.categories : null;
        if (bs) { const jaw = bs.find((c) => c.categoryName === 'jawOpen'); if (jaw) { mouth[i] = jaw.score; seen++; } }
      }
      i++; if (i % 10 === 0) onProgress(i / times.length);
    }
    return { fps, mouth, motion, faces: times.length ? seen / times.length : 0 };
  } finally { input.dispose?.(); }
}
