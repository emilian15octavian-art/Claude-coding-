// Pro colour tools (v9): lift / gamma / gain wheels, RGB curves and scopes, like the Resolve colour page,
// sized for a thumb. The maths here is pure (tested in test/colorui.test.mjs); the shader side is in gl.js.

const SQ3 = Math.sqrt(3);
export const WHEEL_K = 0.3; // full throw of a wheel = +-0.3 on a channel

/** A point on a colour wheel (x right = red, y up = between green and yellow...) plus a master level -> [r, g, b] offsets.
 *  The chroma part is balanced (its channels sum to zero), so moving the dot only tints and the master only brightens. */
export function wheelToRgb(x, y, master = 0) {
  const k = WHEEL_K; return [(2 * x) / 3, -x / 3 + y / SQ3, -x / 3 - y / SQ3].map((v) => +(v * k + master * k).toFixed(4));
}
/** Inverse of wheelToRgb: offsets -> { x, y, master }. */
export function rgbToWheel(rgb = [0, 0, 0]) {
  const k = WHEEL_K, [r, g, b] = rgb.map((v) => v / k), m = (r + g + b) / 3, cr = r - m, cg = g - m, cb = b - m;
  return { x: +(1.5 * cr).toFixed(4), y: +(((cg - cb) * SQ3) / 2).toFixed(4), master: +m.toFixed(4) };
}

const luma = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

/**
 * Scope image from RGBA pixels. kind: 'wave' (luma waveform), 'parade' (R, G, B waveforms side by side),
 * 'vector' (Cb/Cr vectorscope with skin-tone line), 'hist' (RGB + luma histogram). Returns {w, h, data}
 * (RGBA, ready for putImageData).
 */
export function scopeImage(px, w, h, kind = 'wave', W = 256, H = 128) {
  if (kind === 'vector') { W = H = Math.min(W, H) * 1.4 | 0; }
  const acc = new Float32Array(W * H * 3); const out = new Uint8ClampedArray(W * H * 4);
  const add = (x, y, c, v = 1) => { if (x < 0 || y < 0 || x >= W || y >= H) return; acc[(y * W + x) * 3 + c] += v; };
  if (kind === 'wave' || kind === 'parade') {
    const parts = kind === 'parade' ? 3 : 1, pw = W / parts;
    // every scope column reads its own source column, so a small frame still fills the scope with no gaps
    for (let c = 0; c < parts; c++) for (let X = 0; X < Math.floor(pw) - (parts > 1 ? 2 : 0); X++) {
      const x = Math.min(w - 1, Math.floor(((X + 0.5) * w) / (Math.floor(pw) - (parts > 1 ? 2 : 0))));
      for (let y = 0; y < h; y++) {
        const i = (y * w + x) * 4, r = px[i] / 255, g = px[i + 1] / 255, b = px[i + 2] / 255; const ox = Math.floor(c * pw) + X;
        if (parts === 1) { const Y = H - 1 - Math.round(luma(r, g, b) * (H - 1)); add(ox, Y, 0); add(ox, Y, 1); add(ox, Y, 2); }
        else add(ox, H - 1 - Math.round([r, g, b][c] * (H - 1)), c);
      }
    }
  } else if (kind === 'vector') {
    const cx = W / 2, cy = H / 2, R = W / 2 - 2;
    for (let i = 0; i < w * h * 4; i += 4) {
      const r = px[i] / 255, g = px[i + 1] / 255, b = px[i + 2] / 255;
      const cb = -0.1687 * r - 0.3313 * g + 0.5 * b, cr = 0.5 * r - 0.4187 * g - 0.0813 * b;
      const X = Math.round(cx + cb * 2 * R), Y = Math.round(cy - cr * 2 * R); add(X, Y, 0, r + 0.3); add(X, Y, 1, g + 0.3); add(X, Y, 2, b + 0.3);
    }
    // skin-tone line (about 123 degrees in Cb/Cr) and the graticule ring, drawn faintly
    for (let t = 0; t < R; t++) { const a = (123 * Math.PI) / 180; add(Math.round(cx + Math.cos(a) * t), Math.round(cy - Math.sin(a) * t), 0, 40); add(Math.round(cx + Math.cos(a) * t), Math.round(cy - Math.sin(a) * t), 1, 30); add(Math.round(cx + Math.cos(a) * t), Math.round(cy - Math.sin(a) * t), 2, 20); }
    for (let k = 0; k < 360; k++) { const a = (k * Math.PI) / 180; for (const c of [0, 1, 2]) add(Math.round(cx + Math.cos(a) * R), Math.round(cy + Math.sin(a) * R), c, 25); }
  } else {
    const bins = [new Float32Array(W), new Float32Array(W), new Float32Array(W), new Float32Array(W)];
    for (let i = 0; i < w * h * 4; i += 4) { const r = px[i], g = px[i + 1], b = px[i + 2]; const q = (v) => Math.min(W - 1, Math.floor((v / 256) * W)); bins[0][q(r)]++; bins[1][q(g)]++; bins[2][q(b)]++; bins[3][q(luma(r, g, b))]++; }
    const mx = Math.max(1, ...bins.slice(0, 3).map((bn) => Math.max(...bn)));
    for (let x = 0; x < W; x++) for (let c = 0; c < 3; c++) { const top = Math.round((bins[c][x] / mx) * (H - 1)); for (let y = H - 1; y >= H - 1 - top; y--) acc[(y * W + x) * 3 + c] += 60; }
  }
  // tone map: count -> brightness, so a few pixels still show and a busy area does not burn out
  const n = kind === 'wave' || kind === 'parade' ? h : (w * h) / W, gain = kind === 'hist' ? 1 : 900 / Math.max(1, n);
  for (let i = 0; i < W * H; i++) {
    for (let c = 0; c < 3; c++) out[i * 4 + c] = Math.min(255, Math.sqrt(acc[i * 3 + c] * gain) * 40);
    out[i * 4 + 3] = 255;
  }
  if (kind === 'wave' || kind === 'parade') for (const lv of [0, 0.25, 0.5, 0.75, 1]) { const y = H - 1 - Math.round(lv * (H - 1)); for (let x = 0; x < W; x += 3) { const i = (y * W + x) * 4; out[i] = Math.max(out[i], 70); out[i + 1] = Math.max(out[i + 1], 70); out[i + 2] = Math.max(out[i + 2], 70); } }
  return { w: W, h: H, data: out };
}

/** Numbers a colourist reads off the scopes: black and white points, average level, clipped share. */
export function scopeStats(px, w, h) {
  let lo = 1, hi = 0, sum = 0, clipLo = 0, clipHi = 0; const n = w * h;
  for (let i = 0; i < n * 4; i += 4) { const l = luma(px[i], px[i + 1], px[i + 2]) / 255; lo = Math.min(lo, l); hi = Math.max(hi, l); sum += l; if (l < 0.02) clipLo++; if (l > 0.98) clipHi++; }
  return { black: +lo.toFixed(3), white: +hi.toFixed(3), mean: +(sum / n).toFixed(3), crushed: +(clipLo / n).toFixed(3), clipped: +(clipHi / n).toFixed(3) };
}
