// On-device AI (MediaPipe Tasks Vision, Apache-2.0; models bundled, works offline):
// - removeBackground(): person cut-out for photos/stickers (Photoshop "Remove background")
// - faceTrack(): where the subject is in a clip, for auto-reframe 16:9 -> 9:16 / 1:1
import { FilesetResolver, ImageSegmenter, FaceDetector } from '@mediapipe/tasks-vision';
import { Input, BlobSource, ALL_FORMATS, CanvasSink } from 'mediabunny';
import { getBlob } from './media.js';

const BASE = 'build/mediapipe/';
let fileset = null, segmenter = null, faces = null;
async function vision() { if (!fileset) fileset = await FilesetResolver.forVisionTasks(BASE); return fileset; }
async function seg() {
  if (!segmenter) segmenter = await ImageSegmenter.createFromOptions(await vision(), { baseOptions: { modelAssetPath: `${BASE}selfie_segmenter.tflite`, delegate: 'GPU' }, runningMode: 'IMAGE', outputConfidenceMasks: true, outputCategoryMask: false });
  return segmenter;
}
async function fd() {
  if (!faces) faces = await FaceDetector.createFromOptions(await vision(), { baseOptions: { modelAssetPath: `${BASE}blaze_face_short_range.tflite`, delegate: 'GPU' }, runningMode: 'IMAGE', minDetectionConfidence: 0.45 });
  return faces;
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
      if (wc) { const r = det.detect(wc.canvas); const best = r.detections.sort((a, b) => b.boundingBox.width - a.boundingBox.width)[0];
        if (best) { const b = best.boundingBox, W = wc.canvas.width, H = wc.canvas.height; out.push({ t: times[i], x: (b.originX + b.width / 2) / W, y: (b.originY + b.height / 2) / H, w: b.width / W }); } }
      i++;
    }
    return out;
  } finally { input.dispose?.(); }
}

/**
 * Auto-reframe: for each wide clip in a vertical/square project, shift the crop so the face
 * (or the centre if none) stays in frame. Mutates clip.x (offset in frame widths).
 */
export async function autoReframe(p, onStep = () => {}) {
  const [aw, ah] = p.aspect.split(':').map(Number); const dstA = aw / ah; let n = 0;
  for (const c of p.video) {
    const m = p.media[c.media]; n++; onStep(`Tracking faces ${n}/${p.video.length}`, n / p.video.length);
    if (!m || m.kind !== 'video' || m.w / m.h <= dstA + 0.05) continue;
    const tr = await faceTrack(m.id, c.in, c.out, Math.max(0.3, (c.out - c.in) / 4)).catch(() => []);
    if (!tr.length) continue;
    const fx = tr.reduce((a, f) => a + f.x, 0) / tr.length; // 0..1 across the source width
    const srcA = m.w / m.h, k = Math.max(1, dstA / srcA); // cover scale in frame heights
    const visible = dstA / (srcA * k); // fraction of source width that is visible
    const maxShift = (1 - visible) / 2;
    const shift = Math.max(-maxShift, Math.min(maxShift, 0.5 - fx)); // move face to centre
    c.x = +((shift * srcA * k) / dstA).toFixed(4);
  }
  return p;
}
