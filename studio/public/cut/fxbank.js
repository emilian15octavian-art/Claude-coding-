// Effects bank (v7): every timeline effect is a small recipe that mixes the GPU primitives in gl.js
// (flash, shake, scale, rotation, RGB split, glitch, VHS, zoom blur, glow, pixelate, mirror, solarize,
// hue, split screen, kaleidoscope, blur, CRT scanlines, light leak, cinema bars, duotone) over time.
// Recipes are pure functions, so preview and export run the same maths. No files, nothing to license.

const max = (a, b) => Math.max(a || 0, b);
const sin = Math.sin, cos = Math.cos, PI = Math.PI;
/** Pulse 1 -> 0 after the most recent beat (or every 0.5 s when the song has no beat map). */
const beatPulse = (t, beats, len = 0.18) => { let last = -1; if (beats?.length) { for (const b of beats) { if (b > t) break; last = b; } } else last = Math.floor(t * 2) / 2; return last < 0 ? 0 : Math.max(0, 1 - (t - last) / len); };

// r(S, c): S = {fx, flash, sx, sy, scale, rot}; c = {k (0..1 through the effect), t, local, dur, amt, decay, beats}
const R = {
  // Basic
  flash: { cat: 'Basic', n: 'Flash', r: (S, c) => { S.flash = [1, 1, 1, c.decay * 0.85]; } },
  'flash-red': { cat: 'Basic', n: 'Red flash', r: (S, c) => { S.flash = [0.9, 0.13, 0.15, c.decay * 0.7]; } },
  'flash-black': { cat: 'Basic', n: 'Blackout', r: (S, c) => { S.flash = [0, 0, 0, c.decay * 0.9]; } },
  'flash-gold': { cat: 'Basic', n: 'Gold flash', r: (S, c) => { S.flash = [1, 0.82, 0.4, c.decay * 0.75]; } },
  'fade-in': { cat: 'Basic', n: 'Fade from black', r: (S, c) => { S.flash = [0, 0, 0, (1 - c.k) * c.amt]; } },
  'fade-out': { cat: 'Basic', n: 'Fade to black', r: (S, c) => { S.flash = [0, 0, 0, c.k * c.amt]; } },
  'fade-white': { cat: 'Basic', n: 'Fade to white', r: (S, c) => { S.flash = [1, 1, 1, c.k * c.amt]; } },
  strobe: { cat: 'Party', n: 'Strobe', r: (S, c) => { S.flash = [1, 1, 1, Math.floor(c.t * 16) % 2 ? 0.7 * c.amt : 0]; } },
  'strobe-red': { cat: 'Party', n: 'Red strobe', r: (S, c) => { S.flash = [0.9, 0.1, 0.12, Math.floor(c.t * 12) % 2 ? 0.65 * c.amt : 0]; } },
  'beat-flash': { cat: 'Beat', n: 'Flash on every beat', r: (S, c) => { S.flash = [1, 1, 1, beatPulse(c.t, c.beats) * 0.6 * c.amt]; } },
  'beat-zoom': { cat: 'Beat', n: 'Zoom on every beat', r: (S, c) => { S.scale *= 1 + 0.09 * beatPulse(c.t, c.beats, 0.22) * c.amt; } },
  'beat-shake': { cat: 'Beat', n: 'Shake on every beat', r: (S, c) => { const b = beatPulse(c.t, c.beats, 0.2) * c.amt; S.sx += sin(c.t * 70) * 0.02 * b; S.sy += cos(c.t * 83) * 0.02 * b; S.scale *= 1 + 0.04 * b; } },
  'beat-rgb': { cat: 'Beat', n: 'RGB split on beats', r: (S, c) => { S.fx.rgb = max(S.fx.rgb, beatPulse(c.t, c.beats, 0.2) * 1.8 * c.amt); } },
  'beat-blackout': { cat: 'Beat', n: 'Black blink on beats', r: (S, c) => { S.flash = [0, 0, 0, beatPulse(c.t, c.beats, 0.08) * 0.9 * c.amt]; } },
  'beat-invert': { cat: 'Beat', n: 'Negative on beats', r: (S, c) => { S.fx.invert = max(S.fx.invert, beatPulse(c.t, c.beats, 0.1) > 0.5 ? c.amt : 0); } },
  'beat-hue': { cat: 'Beat', n: 'Colour jump on beats', r: (S, c) => { let n = 0; for (const b of c.beats || []) { if (b > c.t) break; n++; } S.fx.hue = ((n * 0.21) % 1) * c.amt; } },
  // Camera
  shake: { cat: 'Camera', n: 'Shake', r: (S, c) => { S.sx += sin(c.t * 65) * 0.04 * c.decay; S.sy += cos(c.t * 87) * 0.04 * c.decay; S.scale *= 1 + 0.05 * c.decay; } },
  earthquake: { cat: 'Camera', n: 'Earthquake', r: (S, c) => { const a = c.amt * (0.6 + 0.4 * sin(c.k * PI)); S.sx += sin(c.t * 41) * 0.035 * a; S.sy += sin(c.t * 57 + 1) * 0.05 * a; S.rot += sin(c.t * 33) * 2 * a; S.scale *= 1 + 0.08 * a; S.fx.zoomBlur = max(S.fx.zoomBlur, 0.4 * a); } },
  handheld: { cat: 'Camera', n: 'Handheld', r: (S, c) => { S.sx += (sin(c.t * 1.3) + sin(c.t * 2.9) * 0.5) * 0.006 * c.amt; S.sy += (cos(c.t * 1.7) + sin(c.t * 3.7) * 0.5) * 0.006 * c.amt; S.rot += sin(c.t * 0.9) * 0.6 * c.amt; S.scale *= 1.04; } },
  punch: { cat: 'Camera', n: 'Zoom punch', r: (S, c) => { S.scale *= 1 + 0.12 * c.decay; } },
  'punch-out': { cat: 'Camera', n: 'Punch out', r: (S, c) => { S.scale *= 1 + 0.18 * (1 - c.decay / Math.max(0.001, c.amt)) * c.amt * (1 - c.k) + 0.0; } },
  'push-in': { cat: 'Camera', n: 'Slow push in', r: (S, c) => { S.scale *= 1 + 0.15 * c.k * c.amt; } },
  'pull-out': { cat: 'Camera', n: 'Slow pull out', r: (S, c) => { S.scale *= 1 + 0.15 * (1 - c.k) * c.amt; } },
  'dolly-zoom': { cat: 'Camera', n: 'Dolly zoom (vertigo)', r: (S, c) => { S.scale *= 1 + 0.25 * sin(c.k * PI) * c.amt; S.fx.zoomBlur = max(S.fx.zoomBlur, 0.8 * sin(c.k * PI) * c.amt); } },
  'whip-left': { cat: 'Camera', n: 'Whip pan', r: (S, c) => { const w = Math.pow(sin(c.k * PI), 3) * c.amt; S.sx += (c.k - 0.5) * 0.6 * w; S.fx.zoomBlur = max(S.fx.zoomBlur, 2.5 * w); S.fx.blurA = max(S.fx.blurA, 0.6 * w); } },
  'spin-in': { cat: 'Camera', n: 'Spin', r: (S, c) => { S.rot += (1 - c.k) ** 3 * 360 * c.amt; S.scale *= 1 + 0.2 * (1 - c.k) ** 2; } },
  'tilt-rock': { cat: 'Camera', n: 'Rock', r: (S, c) => { S.rot += sin(c.local * 3.2) * 4 * c.amt; S.scale *= 1.06; } },
  'heartbeat': { cat: 'Camera', n: 'Heartbeat', r: (S, c) => { const ph = (c.local % 0.9) / 0.9; const p = ph < 0.12 ? sin(ph / 0.12 * PI) : ph < 0.3 ? 0.6 * sin((ph - 0.12) / 0.18 * PI) : 0; S.scale *= 1 + 0.07 * p * c.amt; S.flash = [0.6, 0, 0.05, 0.15 * p * c.amt]; } },
  'zoom-blur': { cat: 'Camera', n: 'Zoom blur', r: (S, c) => { S.fx.zoomBlur = max(S.fx.zoomBlur, c.decay * 2.5); S.scale *= 1 + 0.06 * c.decay; } },
  // Glitch & retro
  rgb: { cat: 'Glitch', n: 'RGB split', r: (S, c) => { S.fx.rgb = max(S.fx.rgb, c.decay * 1.4 + 0.2 * c.amt); } },
  glitch: { cat: 'Glitch', n: 'Glitch', r: (S, c) => { S.fx.glitch = max(S.fx.glitch, c.amt * (0.4 + 0.6 * (1 - c.k))); S.fx.rgb = max(S.fx.rgb, 0.6 * c.amt); } },
  'glitch-heavy': { cat: 'Glitch', n: 'Data mosh', r: (S, c) => { S.fx.glitch = max(S.fx.glitch, c.amt); S.fx.rgb = max(S.fx.rgb, 2 * c.amt); S.fx.pixel = max(S.fx.pixel, (Math.floor(c.t * 9) % 3 === 0 ? 0.5 : 0) * c.amt); S.sx += (Math.floor(c.t * 20) % 2 ? 0.01 : -0.01) * c.amt; } },
  'digital-wave': { cat: 'Glitch', n: 'Signal lost', r: (S, c) => { S.fx.vhs = max(S.fx.vhs, 3 * c.amt); S.fx.glitch = max(S.fx.glitch, 0.5 * c.amt); S.fx.bw = max(S.fx.bw, 0.6 * c.amt); S.flash = [1, 1, 1, Math.floor(c.t * 30) % 7 === 0 ? 0.25 * c.amt : 0]; } },
  vhs: { cat: 'Retro', n: 'VHS', r: (S, c) => { S.fx.vhs = max(S.fx.vhs, c.amt); } },
  'vhs-rewind': { cat: 'Retro', n: 'VHS rewind', r: (S, c) => { S.fx.vhs = max(S.fx.vhs, 3 * c.amt); S.fx.scan = max(S.fx.scan, c.amt); S.sy += ((c.t * 3) % 1 - 0.5) * 0.02 * c.amt; S.fx.rgb = max(S.fx.rgb, c.amt); } },
  crt: { cat: 'Retro', n: 'Old TV', r: (S, c) => { S.fx.scan = max(S.fx.scan, c.amt); S.fx.rgb = max(S.fx.rgb, 0.3 * c.amt); } },
  'super8': { cat: 'Retro', n: 'Super 8', r: (S, c) => { S.fx.leak = max(S.fx.leak, 0.5 * c.amt); S.fx.blurA = max(S.fx.blurA, 0.15 * c.amt); S.sy += sin(c.t * 24) * 0.002 * c.amt; S.flash = [1, 0.9, 0.7, (Math.floor(c.t * 24) % 11 === 0 ? 0.12 : 0) * c.amt]; } },
  pixel: { cat: 'Retro', n: 'Pixelate', r: (S, c) => { S.fx.pixel = max(S.fx.pixel, c.amt * (1 - c.k)); } },
  '8bit': { cat: 'Retro', n: '8-bit', r: (S, c) => { S.fx.pixel = max(S.fx.pixel, 0.75 * c.amt); S.fx.poster = max(S.fx.poster, 0.35 * c.amt); } },
  // Light
  glow: { cat: 'Light', n: 'Glow', r: (S, c) => { S.fx.glow = max(S.fx.glow, c.amt); } },
  dreamy: { cat: 'Light', n: 'Dreamy', r: (S, c) => { S.fx.glow = max(S.fx.glow, 0.8 * c.amt); S.fx.blurA = max(S.fx.blurA, 0.25 * c.amt); S.flash = [1, 0.95, 0.9, 0.08 * c.amt]; } },
  'light-leak': { cat: 'Light', n: 'Light leak', r: (S, c) => { S.fx.leak = max(S.fx.leak, c.amt * (0.5 + 0.5 * sin(c.k * PI))); } },
  'film-burn': { cat: 'Light', n: 'Film burn', r: (S, c) => { const b = sin(c.k * PI) * c.amt; S.fx.leak = max(S.fx.leak, 1.6 * b); S.flash = [1, 0.55, 0.15, 0.45 * b * b]; } },
  lightning: { cat: 'Light', n: 'Lightning', r: (S, c) => { const on = [0.02, 0.09, 0.14, 0.31].some((x) => Math.abs(c.local - x) < 0.025); S.flash = [0.85, 0.9, 1, on ? 0.85 * c.amt : 0]; S.fx.bw = max(S.fx.bw, on ? 0.8 : 0); } },
  'neon-flicker': { cat: 'Light', n: 'Neon flicker', r: (S, c) => { const f = Math.sin(c.t * 50) > 0.7 || Math.floor(c.t * 7) % 5 === 0; S.fx.glow = max(S.fx.glow, 1.2 * c.amt); S.flash = [0, 0, 0, f ? 0.35 * c.amt : 0]; } },
  'sun-flare': { cat: 'Light', n: 'Sun flare', r: (S, c) => { S.fx.leak = max(S.fx.leak, 1.2 * c.amt); S.fx.glow = max(S.fx.glow, 0.4 * c.amt); } },
  // Colour
  bw: { cat: 'Colour', n: 'B&W', r: (S, c) => { S.fx.bw = max(S.fx.bw, c.amt); } },
  invert: { cat: 'Colour', n: 'Invert flicker', r: (S, c) => { S.fx.invert = max(S.fx.invert, Math.floor(c.t * 8) % 2 ? c.amt : 0); } },
  poster: { cat: 'Colour', n: 'Solarize (BD316)', r: (S, c) => { S.fx.poster = max(S.fx.poster, c.amt); } },
  duotone: { cat: 'Colour', n: 'BD316 red duotone', r: (S, c) => { S.fx.duo = max(S.fx.duo, c.amt); } },
  rainbow: { cat: 'Colour', n: 'Rainbow shift', r: (S, c) => { S.fx.hue = (c.local * 0.4 * c.amt) % 1; } },
  'colour-pop': { cat: 'Colour', n: 'Fade to colour', r: (S, c) => { S.fx.bw = max(S.fx.bw, (1 - c.k) * c.amt); } },
  'drain': { cat: 'Colour', n: 'Colour drains away', r: (S, c) => { S.fx.bw = max(S.fx.bw, c.k * c.amt); } },
  // Split & shape
  mirror: { cat: 'Split', n: 'Mirror', r: (S) => { S.fx.mirror = 1; } },
  'split-2': { cat: 'Split', n: 'Split screen 4', r: (S) => { S.fx.split = 2; } },
  'split-3': { cat: 'Split', n: 'Split screen 9', r: (S) => { S.fx.split = 3; } },
  'split-beat': { cat: 'Split', n: 'Split on beats (1→4→9)', r: (S, c) => { let n = 0; for (const b of c.beats || []) { if (b > c.t) break; n++; } S.fx.split = [0, 2, 3][n % 3]; } },
  kaleido: { cat: 'Split', n: 'Kaleidoscope', r: (S, c) => { S.fx.kaleido = 3 + Math.round(c.amt * 2); } },
  // Cinematic
  cinema: { cat: 'Cinematic', n: 'Cinema bars', r: (S, c) => { S.fx.bars = max(S.fx.bars, c.amt); } },
  'bars-in': { cat: 'Cinematic', n: 'Bars slide in', r: (S, c) => { S.fx.bars = max(S.fx.bars, Math.min(1, c.k * 3) * c.amt); } },
  'blur-in': { cat: 'Cinematic', n: 'Blur to focus', r: (S, c) => { S.fx.blurA = max(S.fx.blurA, (1 - c.k) ** 2 * c.amt); } },
  'blur-out': { cat: 'Cinematic', n: 'Lose focus', r: (S, c) => { S.fx.blurA = max(S.fx.blurA, c.k ** 2 * c.amt); } },
  'slow-mo-feel': { cat: 'Cinematic', n: 'Dream slow-mo look', r: (S, c) => { S.fx.blurA = max(S.fx.blurA, 0.18 * c.amt); S.fx.glow = max(S.fx.glow, 0.5 * c.amt); S.fx.bars = max(S.fx.bars, 0.6 * c.amt); } },
  'climax': { cat: 'Cinematic', n: 'Drop climax', r: (S, c) => { const d = c.decay; S.flash = [1, 1, 1, d * 0.8]; S.scale *= 1 + 0.15 * d; S.fx.rgb = max(S.fx.rgb, 1.5 * d); S.sx += sin(c.t * 70) * 0.03 * d; S.sy += cos(c.t * 90) * 0.03 * d; } },
};

export const FX_BANK = R;
export const FX_LIST = Object.entries(R).map(([id, x]) => ({ id, name: x.n, cat: x.cat }));
export const FX_CATS = [...new Set(FX_LIST.map((x) => x.cat))];
/** Effects that read as a look held for a while (default 3 s) rather than a hit (one beat). */
export const HELD_FX = new Set(['vhs', 'bw', 'glow', 'mirror', 'poster', 'handheld', 'crt', 'super8', '8bit', 'dreamy', 'light-leak', 'neon-flicker', 'sun-flare', 'duotone', 'rainbow', 'split-2', 'split-3', 'split-beat', 'kaleido', 'cinema', 'bars-in', 'slow-mo-feel', 'push-in', 'pull-out', 'tilt-rock', 'heartbeat', 'beat-flash', 'beat-zoom', 'beat-shake', 'beat-rgb', 'beat-blackout', 'beat-invert', 'beat-hue', 'strobe', 'strobe-red', 'earthquake', 'digital-wave', 'vhs-rewind', 'colour-pop', 'drain', 'fade-in', 'fade-out', 'fade-white', 'blur-in', 'blur-out', 'dolly-zoom']);

/** Apply every effect active at t. Returns {fx, flash, sx, sy, extraScale, extraRot}. */
export function applyFx(effects, t, base = {}, beats = []) {
  const S = { fx: { ...base }, flash: [1, 1, 1, 0], sx: 0, sy: 0, scale: 1, rot: 0 };
  for (const e of effects || []) {
    if (t < e.start || t > e.end) continue;
    const r = R[e.type]; if (!r) continue;
    const dur = Math.max(0.01, e.end - e.start), local = t - e.start, k = Math.min(1, Math.max(0, local / dur)), amt = e.amount ?? 1;
    r.r(S, { k, t, local, dur, amt, decay: (1 - k) ** 2 * amt, beats });
  }
  return { fx: S.fx, flash: S.flash, sx: S.sx, sy: S.sy, extraScale: S.scale, extraRot: S.rot };
}
