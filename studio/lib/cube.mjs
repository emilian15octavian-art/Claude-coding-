// .cube 3D LUT parser + colour fingerprint used for automatic LUT matching and WebGL preview.
import { readFile } from 'node:fs/promises';

/** Parse Adobe/Resolve .cube text. Returns {title,size,domainMin,domainMax,data:Float32Array(size^3*3)}. */
export function parseCube(text) {
  let size = 0, title = '', is1d = false;
  let domainMin = [0, 0, 0], domainMax = [1, 1, 1];
  const vals = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const head = line.split(/\s+/)[0].toUpperCase();
    if (head === 'TITLE') { title = line.slice(5).trim().replace(/^"|"$/g, ''); continue; }
    if (head === 'LUT_3D_SIZE') { size = parseInt(line.split(/\s+/)[1], 10); continue; }
    if (head === 'LUT_1D_SIZE') { is1d = true; continue; }
    if (head === 'DOMAIN_MIN') { domainMin = line.split(/\s+/).slice(1, 4).map(Number); continue; }
    if (head === 'DOMAIN_MAX') { domainMax = line.split(/\s+/).slice(1, 4).map(Number); continue; }
    if (head === 'LUT_3D_INPUT_RANGE') { const [a, b] = line.split(/\s+/).slice(1, 3).map(Number); domainMin = [a, a, a]; domainMax = [b, b, b]; continue; }
    if (/^[A-Z_]+$/.test(head)) continue; // unknown keyword: ignore (spec says so)
    const p = line.split(/\s+/);
    if (p.length >= 3) vals.push(+p[0], +p[1], +p[2]);
  }
  if (is1d && !size) throw new Error('1D LUTs are not supported (need LUT_3D_SIZE)');
  if (!size || size < 2 || size > 129) throw new Error(`bad LUT_3D_SIZE ${size}`);
  const need = size ** 3 * 3;
  if (vals.length !== need) throw new Error(`expected ${need / 3} entries, got ${vals.length / 3}`);
  if (vals.some((v) => !Number.isFinite(v))) throw new Error('non-numeric LUT entry');
  return { title, size, domainMin, domainMax, data: Float32Array.from(vals) };
}

export async function loadCube(file) { return parseCube(await readFile(file, 'utf8')); }

/** Trilinear lookup, rgb in 0..1. .cube order: red fastest, then green, then blue. */
export function sample(lut, r, g, b) {
  const { size: N, data, domainMin: lo, domainMax: hi } = lut;
  const f = (v, i) => Math.min(N - 1, Math.max(0, ((v - lo[i]) / (hi[i] - lo[i])) * (N - 1)));
  const x = f(r, 0), y = f(g, 1), z = f(b, 2);
  const x0 = Math.floor(x), y0 = Math.floor(y), z0 = Math.floor(z);
  const x1 = Math.min(N - 1, x0 + 1), y1 = Math.min(N - 1, y0 + 1), z1 = Math.min(N - 1, z0 + 1);
  const dx = x - x0, dy = y - y0, dz = z - z0;
  const at = (i, j, k, c) => data[(i + j * N + k * N * N) * 3 + c];
  const out = [0, 0, 0];
  for (let c = 0; c < 3; c++) {
    const c00 = at(x0, y0, z0, c) * (1 - dx) + at(x1, y0, z0, c) * dx;
    const c10 = at(x0, y1, z0, c) * (1 - dx) + at(x1, y1, z0, c) * dx;
    const c01 = at(x0, y0, z1, c) * (1 - dx) + at(x1, y0, z1, c) * dx;
    const c11 = at(x0, y1, z1, c) * (1 - dx) + at(x1, y1, z1, c) * dx;
    out[c] = (c00 * (1 - dy) + c10 * dy) * (1 - dz) + (c01 * (1 - dy) + c11 * dy) * dz;
  }
  return out;
}

const luma = ([r, g, b]) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
const chroma = ([r, g, b]) => Math.max(r, g, b) - Math.min(r, g, b);

/**
 * Colour fingerprint of a LUT: how it moves brightness, contrast, warmth, tint and saturation.
 * Used to recommend a LUT for a mood and to match a reference video's palette.
 */
export function fingerprint(lut) {
  const grays = [0.05, 0.25, 0.5, 0.75, 0.95].map((v) => [v, v, v]);
  const og = grays.map((c) => sample(lut, ...c));
  const sat = [[0.8, 0.2, 0.2], [0.2, 0.7, 0.25], [0.2, 0.3, 0.8], [0.8, 0.7, 0.2], [0.75, 0.55, 0.45]];
  const os = sat.map((c) => sample(lut, ...c));
  const brightness = og.reduce((s, c, i) => s + luma(c) - grays[i][0], 0) / og.length;
  const contrast = (luma(og[3]) - luma(og[1])) / 0.5;
  const warmth = og.slice(1, 4).reduce((s, [r, , b]) => s + (r - b), 0) / 3;
  const tint = og.slice(1, 4).reduce((s, [r, g, b]) => s + (g - (r + b) / 2), 0) / 3;
  const saturation = os.reduce((s, c, i) => s + chroma(c) / Math.max(0.05, chroma(sat[i])), 0) / os.length;
  const blackLift = luma(og[0]) - 0.05;
  const shadowWarmth = og[1][0] - og[1][2], highWarmth = og[3][0] - og[3][2];
  const tags = [];
  if (warmth > 0.04) tags.push('warm'); if (warmth < -0.04) tags.push('cool');
  if (highWarmth - shadowWarmth > 0.06) tags.push('teal-orange');
  if (saturation < 0.75) tags.push('desaturated'); if (saturation > 1.2) tags.push('vivid');
  if (contrast > 1.25) tags.push('punchy'); if (contrast < 0.85) tags.push('soft');
  if (blackLift > 0.05) tags.push('faded');
  if (contrast > 1.45 && saturation > 1.3) tags.push('log-input');
  if (Math.abs(tint) > 0.04) tags.push(tint > 0 ? 'green-tint' : 'magenta-tint');
  if (brightness < -0.05) tags.push('dark'); if (brightness > 0.05) tags.push('bright');
  const r = (v) => Math.round(v * 1000) / 1000;
  return { brightness: r(brightness), contrast: r(contrast), warmth: r(warmth), tint: r(tint), saturation: r(saturation), blackLift: r(blackLift), tags };
}

/** Bytes for a WebGL2 RGB8 3D texture (width=r, height=g, depth=b), clamped. */
export function textureBytes(lut) {
  const out = new Uint8Array(lut.data.length);
  for (let i = 0; i < lut.data.length; i++) out[i] = Math.round(Math.min(1, Math.max(0, lut.data[i])) * 255);
  return out;
}

/** Build a LUT from a function (used for tests and built-in looks). */
export function makeCube(size, fn, title = 'generated') {
  const lines = [`TITLE "${title}"`, `LUT_3D_SIZE ${size}`];
  for (let b = 0; b < size; b++) for (let g = 0; g < size; g++) for (let r = 0; r < size; r++) {
    const o = fn(r / (size - 1), g / (size - 1), b / (size - 1)).map((v) => Math.min(1, Math.max(0, v)).toFixed(6));
    lines.push(o.join(' '));
  }
  return lines.join('\n') + '\n';
}
