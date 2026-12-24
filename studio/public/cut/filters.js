// Colour looks as 3D LUTs generated in code (no files): each look is a function rgb -> rgb in 0..1.
// Your .cube packs (Drive "All LUT Packs", PC sync or phone import) are parsed by parseCube() and
// sit in the same list, so every look runs through the same GPU path in preview and export.

import { BANK_LOOKS } from './looksbank.js';
const clamp = (x) => Math.min(1, Math.max(0, x));
const luma = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
const sat = (r, g, b, s) => { const l = luma(r, g, b); return [l + (r - l) * s, l + (g - l) * s, l + (b - l) * s]; };
const con = (v, c, p = 0.5) => (v - p) * c + p;
const curve = (v, lift, gamma, gain) => clamp(Math.pow(clamp(v * gain + lift * (1 - v)), 1 / gamma));
const mix = (a, b, t) => a + (b - a) * t;

export const LOOKS = [
  { id: 'none', name: 'Original', f: (r, g, b) => [r, g, b] },
  // Measured from the official BD316 videos (Dec 2026): cornucopium = dark night, crushed blacks,
  // purple/magenta shadows, warm skin; insurrexion launch = teal/cyan + purple duotone.
  { id: 'bd-night', name: 'BD316 Night (Cornucopium)', f: (r, g, b) => { const l = luma(r, g, b); const [R, G, B] = sat(r, g, b, 1.15); const sh = 1 - clamp(l * 2.2); return [curve(clamp(R + 0.07 * sh), 0.0, 0.92, 1.05), curve(G * 0.92, 0.0, 0.9, 1.0), curve(clamp(B + 0.14 * sh), 0.0, 0.92, 1.02)]; } },
  { id: 'bd-teal', name: 'BD316 Teal Duo (Insurrexion)', f: (r, g, b) => { const l = con(luma(r, g, b), 1.2); const lo = [0.32, 0.08, 0.4], hi = [0.45, 1.0, 0.85]; const t = clamp(l); return [clamp(mix(lo[0], hi[0], t)), clamp(mix(lo[1], hi[1], t)), clamp(mix(lo[2], hi[2], t))]; } },
  { id: 'clean', name: 'Clean Pop', f: (r, g, b) => sat(con(r, 1.08), con(g, 1.08), con(b, 1.08), 1.12) },
  { id: 'cyber', name: 'Ultra Cyber', f: (r, g, b) => { const l = luma(r, g, b); let [R, G, B] = sat(r, g, b, 1.35); R = mix(R, R * 0.9 + 0.1 * l, 0.3); B = clamp(B + 0.12 * (1 - l)); G = clamp(G * 0.95 + 0.05 * B); return [con(R, 1.15), con(G, 1.12), con(clamp(B + 0.05 * l), 1.15)]; } },
  { id: 'noir-red', name: 'BD316 Noir Red', f: (r, g, b) => { const l = con(luma(r, g, b), 1.35); const red = clamp((r - Math.max(g, b)) * 2.2); return [clamp(mix(l, Math.max(l, r * 1.1), red)), clamp(l * (1 - red * 0.75)), clamp(l * (1 - red * 0.75))]; } },
  { id: 'teal-orange', name: 'Teal & Orange', f: (r, g, b) => { const l = luma(r, g, b); const w = clamp((l - 0.25) * 1.6); return [con(clamp(r + 0.10 * w - 0.06 * (1 - w)), 1.1), con(clamp(g + 0.02 * w + 0.03 * (1 - w)), 1.08), con(clamp(b - 0.10 * w + 0.10 * (1 - w)), 1.1)]; } },
  { id: 'gold', name: 'Gold Hour', f: (r, g, b) => { const [R, G, B] = sat(r, g, b, 1.1); return [curve(R, 0.03, 1.05, 1.05), curve(G, 0.02, 1.0, 0.98), curve(B * 0.82, 0.0, 0.95, 0.9)]; } },
  { id: 'warm', name: 'Warm Glow', f: (r, g, b) => [clamp(r * 1.06 + 0.02), clamp(g * 1.01 + 0.01), clamp(b * 0.9)] },
  { id: 'cool', name: 'Cold Blue', f: (r, g, b) => [clamp(r * 0.9), clamp(g * 0.99 + 0.01), clamp(b * 1.08 + 0.03)] },
  { id: 'moody', name: 'Urban Moody', f: (r, g, b) => { let [R, G, B] = sat(r, g, b, 0.75); return [curve(R, 0.06, 0.95, 0.92), curve(G, 0.06, 0.95, 0.95), curve(B, 0.09, 0.95, 0.97)]; } },
  { id: 'vintage', name: 'Vintage Film', f: (r, g, b) => { let [R, G, B] = sat(r, g, b, 0.8); return [curve(R, 0.08, 1.0, 0.95), curve(G, 0.06, 1.02, 0.9), curve(B * 0.85 + 0.05, 0.1, 1.05, 0.8)]; } },
  { id: 'bw', name: 'Black & White', f: (r, g, b) => { const l = con(luma(r, g, b), 1.2); return [l, l, l].map(clamp); } },
  { id: 'sepia', name: 'Sepia', f: (r, g, b) => [clamp(r * 0.393 + g * 0.769 + b * 0.189), clamp(r * 0.349 + g * 0.686 + b * 0.168), clamp(r * 0.272 + g * 0.534 + b * 0.131)] },
  { id: 'faded', name: 'Faded Matte', f: (r, g, b) => [r, g, b].map((v) => 0.08 + v * 0.84) },
  { id: 'punch', name: 'High Contrast', f: (r, g, b) => sat(con(r, 1.35), con(g, 1.35), con(b, 1.35), 1.15).map(clamp) },
  { id: 'pastel', name: 'Pastel', f: (r, g, b) => sat(r, g, b, 0.7).map((v) => clamp(0.15 + v * 0.85)) },
  { id: 'neon', name: 'Neon Night', f: (r, g, b) => { const [R, G, B] = sat(r, g, b, 1.6); return [clamp(R * 1.05 + 0.05 * B), clamp(G * 0.85), clamp(B * 1.2 + 0.05)]; } },
  { id: 'sunset', name: 'Sunset', f: (r, g, b) => [clamp(r * 1.1 + 0.05), clamp(g * 0.95 + 0.02), clamp(b * 0.85 + 0.06)] },
  { id: 'forest', name: 'Forest', f: (r, g, b) => [clamp(r * 0.92), clamp(g * 1.06 + 0.02), clamp(b * 0.92)] },
  { id: 'bleach', name: 'Bleach Bypass', f: (r, g, b) => { const l = luma(r, g, b); return [r, g, b].map((v) => clamp(con(mix(v, l, 0.5), 1.3))); } },
  { id: 'thermal', name: 'Thermal', f: (r, g, b) => { const l = luma(r, g, b); return [clamp(l * 3 - 1), clamp(Math.sin(l * Math.PI)), clamp(1 - l * 2)]; } },
  { id: 'cine-green', name: 'Matrix Green', f: (r, g, b) => { const l = luma(r, g, b); return [clamp(l * 0.7), clamp(con(l, 1.2) * 1.05), clamp(l * 0.6)]; } },
  { id: 'luxury', name: 'Luxury', f: (r, g, b) => { const [R, G, B] = sat(r, g, b, 0.9); return [curve(R, 0.02, 1.08, 1.0), curve(G, 0.02, 1.05, 0.97), curve(B, 0.04, 1.0, 0.92)]; } },
];

for (const l of LOOKS) l.cat = l.id === 'none' ? 'All' : l.id.startsWith('bd-') || l.id === 'noir-red' ? 'BD316' : 'Classic';
LOOKS.push(...BANK_LOOKS);

export const LUT_SIZE = 33;
/** Build Uint8 RGBA data for a 3D texture from a look function. */
export function lutFromFn(f, n = LUT_SIZE) {
  const d = new Uint8Array(n * n * n * 4); let i = 0;
  for (let b = 0; b < n; b++) for (let g = 0; g < n; g++) for (let r = 0; r < n; r++) {
    const o = f(r / (n - 1), g / (n - 1), b / (n - 1));
    d[i++] = Math.round(clamp(o[0]) * 255); d[i++] = Math.round(clamp(o[1]) * 255); d[i++] = Math.round(clamp(o[2]) * 255); d[i++] = 255;
  }
  return { size: n, data: d };
}

/** Parse a .cube file (Resolve/Adobe format) to texture data. */
export function parseCube(text) {
  let size = 0; const vals = []; let min = [0, 0, 0], max = [1, 1, 1];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim(); if (!line || line[0] === '#') continue;
    const p = line.split(/\s+/);
    if (p[0] === 'LUT_3D_SIZE') size = +p[1];
    else if (p[0] === 'DOMAIN_MIN') min = p.slice(1, 4).map(Number);
    else if (p[0] === 'DOMAIN_MAX') max = p.slice(1, 4).map(Number);
    else if (/^[-\d.eE+]+$/.test(p[0]) && p.length >= 3) vals.push(+p[0], +p[1], +p[2]);
  }
  if (!size || vals.length < size ** 3 * 3) throw new Error('not a 3D .cube LUT');
  const d = new Uint8Array(size ** 3 * 4);
  for (let i = 0, j = 0; i < size ** 3; i++) for (let k = 0; k < 4; k++) d[j++] = k === 3 ? 255 : Math.round(clamp((vals[i * 3 + k] - min[k]) / (max[k] - min[k])) * 255);
  return { size, data: d };
}

/** Built-in looks are turned into LUT textures only when first used (120+ looks, so startup stays fast). */
const lutCache = new Map();
export function builtinLut(id) {
  if (lutCache.has(id)) return lutCache.get(id);
  const l = LOOKS.find((x) => x.id === id); if (!l || id === 'none') return null;
  const d = lutFromFn(l.f); lutCache.set(id, d); return d;
}
