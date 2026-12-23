// Colour AI: one-tap auto-enhance (exposure, contrast, white balance, a touch of colour) and shot
// matching (make this clip's light and colour match another clip, like Resolve's Shot Match).
// Works from small frame samples, then writes ordinary Adjust values the user can still tweak.

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

/** Stats of an image / canvas / bitmap: mean RGB, luma mean + spread, average saturation. */
export function frameStats(src) {
  const cv = document.createElement('canvas'); cv.width = 48; cv.height = 27; const x = cv.getContext('2d', { willReadFrequently: true });
  x.drawImage(src, 0, 0, 48, 27); return statsFromPixels(x.getImageData(0, 0, 48, 27).data);
}
export function statsFromPixels(d) {
  let r = 0, g = 0, b = 0, l = 0, l2 = 0, sat = 0; const n = d.length / 4;
  for (let i = 0; i < d.length; i += 4) { const R = d[i] / 255, G = d[i + 1] / 255, B = d[i + 2] / 255; const L = 0.2126 * R + 0.7152 * G + 0.0722 * B; r += R; g += G; b += B; l += L; l2 += L * L; sat += Math.max(R, G, B) - Math.min(R, G, B); }
  const mean = l / n; return { r: r / n, g: g / n, b: b / n, mean, std: Math.sqrt(Math.max(0, l2 / n - mean * mean)), sat: sat / n };
}
export function mergeStats(list) {
  const ok = list.filter(Boolean); if (!ok.length) return null; const avg = (k) => ok.reduce((a, s) => a + s[k], 0) / ok.length;
  return { r: avg('r'), g: avg('g'), b: avg('b'), mean: avg('mean'), std: avg('std'), sat: avg('sat') };
}

/** Solve exposure + contrast so the luma mean/spread land on M/S (matches the shader's math). */
function lightTo(st, M, S) {
  const sd = Math.max(0.02, st.std), mu = Math.max(0.02, st.mean);
  const den = mu * S - sd * (M - 0.5); let k = den > 1e-4 ? (0.5 * S) / den : M / mu; k = clamp(k, 0.35, 3);
  const c = clamp(S / (sd * k) - 1, -0.5, 0.7);
  return { exposure: +Math.log2(k).toFixed(3), contrast: +c.toFixed(3) };
}
const balance = (st, ref = { r: 0, g: 0, b: 0 }, strength = 0.7) => ({
  temp: +clamp((-((st.r - st.b) - (ref.r - ref.b)) / 0.16) * strength, -0.6, 0.6).toFixed(3),
  tint: +clamp((-((st.g - (st.r + st.b) / 2) - (ref.g - (ref.r + ref.b) / 2)) / 0.06) * strength, -0.6, 0.6).toFixed(3),
});

/** Auto-enhance: well exposed, punchy but natural, neutral white balance, colour lifted if flat. */
export function autoEnhance(st, { mood = 'natural' } = {}) {
  if (!st) return null;
  const M = mood === 'moody' ? 0.38 : 0.47, S = mood === 'moody' ? 0.23 : clamp(Math.max(st.std, 0.19), 0.19, 0.24);
  const sat = st.sat < 0.12 ? 0.18 : st.sat < 0.2 ? 0.08 : st.sat > 0.45 ? -0.1 : 0;
  return { ...lightTo(st, M, S), ...balance(st, { r: 0, g: 0, b: 0 }, 0.6), satur: +sat.toFixed(2) };
}
/** Match: make `st` look like `ref` (light, spread, colour cast, saturation). */
export function matchTo(st, ref) {
  if (!st || !ref) return null;
  return { ...lightTo(st, ref.mean, ref.std), ...balance(st, ref, 0.85), satur: +clamp(ref.sat / Math.max(0.03, st.sat) - 1, -0.5, 0.5).toFixed(2) };
}
