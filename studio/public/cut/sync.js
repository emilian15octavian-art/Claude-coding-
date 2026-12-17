// Lip-sync and movement sync: find where in the song each take was filmed.
// A performance take filmed to playback carries the song in its own sound: matching the take's onset
// envelope against the song's (normalised cross-correlation, like PluralEyes / Resolve "sync by
// waveform") gives the exact song time of every frame. Without usable sound, the singer's mouth
// opening is matched to the song's vocal energy; without a face, the body movement to the beat.
// Pure maths here (Node-testable); decoding lives in sync-run.js.

/** Downsample an envelope from fps `from` to `to` by averaging. */
export function resample(env, from, to) {
  if (Math.abs(from - to) < 1e-6) return Float32Array.from(env);
  const n = Math.max(1, Math.floor((env.length * to) / from)), out = new Float32Array(n), k = from / to;
  for (let i = 0; i < n; i++) { const a = Math.floor(i * k), b = Math.max(a + 1, Math.floor((i + 1) * k)); let s = 0; for (let j = a; j < b && j < env.length; j++) s += env[j]; out[i] = s / Math.max(1, Math.min(b, env.length) - a); }
  return out;
}

/** Half-wave rectified first difference: where something starts (a hit, a word, a mouth opening). */
export function rise(env) { const out = new Float32Array(env.length); for (let i = 1; i < env.length; i++) out[i] = Math.max(0, env[i] - env[i - 1]); return out; }

/**
 * Where does `clip` sit inside `song`? Both envelopes at the same fps.
 * Returns { offset: song seconds at clip time 0, score: correlation at the best lag (-1..1),
 * z: how far the best lag stands out from the other lags (in standard deviations), overlap }.
 * Lags are tried so at least `minOverlap` of the clip lies inside the song.
 */
export function align(song, clip, fps, { minOverlap = 0.6, maxLen = 90 } = {}) {
  const c = clip.length > maxLen * fps ? clip.subarray(0, Math.round(maxLen * fps)) : clip; const n = c.length, m = song.length;
  if (n < fps * 1.5 || m < n * minOverlap) return null;
  const need = Math.ceil(n * minOverlap); const scores = []; let best = { lag: 0, r: -2 };
  // prefix sums of the song for O(1) window mean / variance
  const S = new Float64Array(m + 1), Q = new Float64Array(m + 1); for (let i = 0; i < m; i++) { S[i + 1] = S[i] + song[i]; Q[i + 1] = Q[i] + song[i] * song[i]; }
  const C = new Float64Array(n + 1), CQ = new Float64Array(n + 1); for (let i = 0; i < n; i++) { C[i + 1] = C[i] + c[i]; CQ[i + 1] = CQ[i] + c[i] * c[i]; }
  for (let lag = -(n - need); lag <= m - need; lag++) {
    const i0 = Math.max(0, -lag), i1 = Math.min(n, m - lag); const len = i1 - i0; if (len < need) continue;
    let dot = 0; for (let i = i0; i < i1; i++) dot += c[i] * song[i + lag];
    const sc = C[i1] - C[i0], qc = CQ[i1] - CQ[i0], ss = S[i1 + lag] - S[i0 + lag], qs = Q[i1 + lag] - Q[i0 + lag];
    const cov = dot - (sc * ss) / len, vc = qc - (sc * sc) / len, vs = qs - (ss * ss) / len;
    const r = vc > 1e-12 && vs > 1e-12 ? cov / Math.sqrt(vc * vs) : 0;
    scores.push(r); if (r > best.r) best = { lag, r, len };
  }
  if (!scores.length) return null;
  // stand-out of the peak, ignoring lags within 0.25 s of it (a peak has width)
  const mean = scores.reduce((a, b) => a + b, 0) / scores.length; const sd = Math.sqrt(scores.reduce((a, b) => a + (b - mean) ** 2, 0) / scores.length) || 1e-9;
  let second = -2; const lag0 = -(n - need); scores.forEach((r, k) => { if (Math.abs(k + lag0 - best.lag) > fps * 0.25 && r > second) second = r; });
  return { offset: +(best.lag / fps).toFixed(3), score: +best.r.toFixed(3), z: +((best.r - mean) / sd).toFixed(1), margin: +(best.r - second).toFixed(3), overlap: +(best.len / n).toFixed(2) };
}

/** Thresholds per method: sound is precise, mouth and motion need a clearer win. */
export const SYNC_MIN = { audio: { score: 0.35, z: 6, margin: 0.05 }, mouth: { score: 0.3, z: 5, margin: 0.06 }, motion: { score: 0.3, z: 5, margin: 0.06 } };
export const confident = (r, method) => !!r && r.score >= SYNC_MIN[method].score && r.z >= SYNC_MIN[method].z && r.margin >= SYNC_MIN[method].margin;

/**
 * Source in-point that keeps a synced take in sync at song time T (seconds into the song file):
 * frame t of the take was filmed at song time offset + t. null if the take does not cover T..T+span.
 */
export function syncedIn(sync, songT, span, dur) {
  if (!sync) return null; const t = songT - sync.offset;
  return t >= -0.02 && t + span <= dur + 0.02 ? Math.max(0, Math.min(dur - span, t)) : null;
}
