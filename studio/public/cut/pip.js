// Overlay layers (picture-in-picture): any video or photo placed above the main track, with the
// same pro controls CapCut / Premiere give a layer: blend mode, shape mask with feather, chroma
// key (green / blue screen), colour adjust and LUT. One small GPU compositor renders each layer's
// pixels (key + grade), then the 2D canvas places it (position, size, rotation, mask, blend).
import { Compositor } from './gl.js';

export const BLENDS = [['source-over', 'Normal'], ['screen', 'Screen'], ['lighten', 'Lighten'], ['multiply', 'Multiply'], ['darken', 'Darken'], ['overlay', 'Overlay'], ['soft-light', 'Soft light'], ['hard-light', 'Hard light'], ['color-dodge', 'Colour dodge'], ['color-burn', 'Colour burn'], ['difference', 'Difference'], ['exclusion', 'Exclusion'], ['hue', 'Hue'], ['color', 'Colour'], ['luminosity', 'Luminosity']];
export const MASKS = [['none', 'None'], ['circle', 'Circle'], ['rect', 'Rectangle'], ['round', 'Rounded'], ['heart', 'Heart'], ['star', 'Star'], ['linear', 'Linear'], ['mirror', 'Mirror band'], ['film', 'Film strip']];
export const KEY_PRESETS = [['green', [0, 1, 0], 'Green screen'], ['blue', [0, 0.28, 1], 'Blue screen'], ['black', [0, 0, 0], 'Black'], ['white', [1, 1, 1], 'White']];

/** Does this layer need the GPU pass (video, key, grade)? Plain photos/emoji draw straight. */
const lutOf = (s) => (s.filter?.id && !['none', 'inherit'].includes(s.filter.id) ? s.filter.id : null);
export const needsGpu = (s) => s.kind === 'video' || !!(s.chroma?.on || lutOf(s) || (s.adj && Object.values(s.adj).some((v) => v)));

export class PipRenderer {
  constructor(luts = []) { this.cv = null; this.comp = null; this.luts = luts; this.failed = false; }
  ensure() {
    if (this.comp || this.failed) return this.comp;
    try { this.cv = document.createElement('canvas'); this.cv.width = 4; this.cv.height = 4; this.comp = new Compositor(this.cv); for (const [id, lut] of this.luts) this.comp.setLut(id, lut); }
    catch { this.failed = true; } return this.comp;
  }
  setLut(id, lut) { this.luts.push([id, lut]); this.comp?.setLut(id, lut); }
  /** Render one layer's source (video element / canvas / bitmap) keyed + graded. Returns a canvas. */
  render(s, src, t = 0) {
    const sw = src?.videoWidth || src?.displayWidth || src?.width, sh = src?.videoHeight || src?.displayHeight || src?.height;
    if (!sw || !sh) return null;
    const comp = this.ensure(); if (!comp) return src;
    const k = Math.min(1, 1280 / Math.max(sw, sh)); const w = Math.max(2, Math.round(sw * k)), h = Math.max(2, Math.round(sh * k));
    if (comp.w !== w || comp.h !== h) comp.resize(w, h);
    comp.clear(null, [0, 0, 0], 0);
    comp.drawSource(src, { fit: 'cover', lut: lutOf(s), lutAmt: s.filter?.amt ?? 1, adj: s.adj, chroma: s.chroma, alpha: true, time: t }, null);
    return this.cv;
  }
}

function star(ctx, r, n = 5) { ctx.beginPath(); for (let i = 0; i < n * 2; i++) { const a = (i * Math.PI) / n - Math.PI / 2, rr = i % 2 ? r * 0.45 : r; ctx[i ? 'lineTo' : 'moveTo'](Math.cos(a) * rr, Math.sin(a) * rr); } ctx.closePath(); }
function heart(ctx, w, h) { ctx.beginPath(); ctx.moveTo(0, h * 0.35); ctx.bezierCurveTo(-w * 0.55, -h * 0.05, -w * 0.3, -h * 0.55, 0, -h * 0.22); ctx.bezierCurveTo(w * 0.3, -h * 0.55, w * 0.55, -h * 0.05, 0, h * 0.35); ctx.closePath(); }

/** Path of a mask shape centred at 0,0 for a w x h layer. m: {shape, size, round, angle, invert}. */
export function maskPath(ctx, m, w, h) {
  const sz = m.size ?? 1; const mw = w * sz, mh = h * sz;
  ctx.save(); ctx.rotate(((m.angle || 0) * Math.PI) / 180);
  switch (m.shape) {
    case 'circle': ctx.beginPath(); ctx.ellipse(0, 0, mw / 2, mh / 2, 0, 0, Math.PI * 2); break;
    case 'rect': ctx.beginPath(); ctx.rect(-mw / 2, -mh / 2, mw, mh); break;
    case 'round': { const r = Math.min(mw, mh) * (m.round ?? 0.18); ctx.beginPath(); ctx.roundRect(-mw / 2, -mh / 2, mw, mh, r); break; }
    case 'heart': heart(ctx, mw, mh); break;
    case 'star': star(ctx, Math.min(mw, mh) / 2); break;
    case 'linear': ctx.beginPath(); ctx.rect(-w * 2, -h * 2, w * 4, h * 2 + (m.pos ?? 0) * h); break;
    case 'mirror': ctx.beginPath(); ctx.rect(-w * 2, -mh * 0.25, w * 4, mh * 0.5); break;
    case 'film': ctx.beginPath(); ctx.rect(-w * 2, -mh * 0.36, w * 4, mh * 0.72); break;
    default: ctx.beginPath(); ctx.rect(-w / 2, -h / 2, w, h);
  }
  ctx.restore();
}

let scratch = null;
/** Draw a layer image (w x h at the current transform origin) with mask + feather + blend. */
export function drawLayer(ctx, img, w, h, s) {
  const m = s.mask?.shape && s.mask.shape !== 'none' ? s.mask : null;
  const blend = s.blend && s.blend !== 'source-over' ? s.blend : null;
  if (blend) ctx.globalCompositeOperation = blend;
  if (s.border?.width && !m) { ctx.save(); ctx.strokeStyle = s.border.color || '#ffffff'; ctx.lineWidth = s.border.width * Math.min(w, h) * 0.04; ctx.strokeRect(-w / 2, -h / 2, w, h); ctx.restore(); }
  if (!m) { ctx.drawImage(img, -w / 2, -h / 2, w, h); return; }
  const feather = (m.feather || 0) * Math.min(w, h) * 0.25;
  if (!feather && !m.invert) { ctx.save(); maskPath(ctx, m, w, h); ctx.clip(); ctx.drawImage(img, -w / 2, -h / 2, w, h); ctx.restore(); if (s.border?.width) { ctx.save(); ctx.strokeStyle = s.border.color || '#fff'; ctx.lineWidth = s.border.width * Math.min(w, h) * 0.04; maskPath(ctx, m, w, h); ctx.stroke(); ctx.restore(); } return; }
  // feathered / inverted: compose on a scratch canvas, then place it
  const W = Math.max(2, Math.ceil(w + feather * 4)), H = Math.max(2, Math.ceil(h + feather * 4));
  scratch ||= document.createElement('canvas'); scratch.width = W; scratch.height = H; const c = scratch.getContext('2d');
  c.clearRect(0, 0, W, H); c.save(); c.translate(W / 2, H / 2); c.drawImage(img, -w / 2, -h / 2, w, h); c.restore();
  c.globalCompositeOperation = m.invert ? 'destination-out' : 'destination-in';
  c.save(); c.translate(W / 2, H / 2); if (feather) c.filter = `blur(${feather.toFixed(1)}px)`; c.fillStyle = '#000'; maskPath(c, m, w, h); c.fill(); c.restore();
  c.globalCompositeOperation = 'source-over'; c.filter = 'none';
  ctx.drawImage(scratch, -W / 2, -H / 2, W, H);
}
