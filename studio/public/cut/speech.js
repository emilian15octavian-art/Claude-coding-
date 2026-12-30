// Is someone TALKING in this clip? A small, fast voice-activity check that runs on the phone at
// import, with no model download. Speech is told apart from music by four cues:
//  - little energy below 250 Hz (music has kick/bass; speech hardly any),
//  - short pauses between phrases (music rarely stops),
//  - a syllable rhythm of about 2-8 loudness peaks per second,
//  - sound present for part of the time, not wall-to-wall.
// The result decides whether the AI Director keeps a clip's own sound under the song.

/** @param {Float32Array} x mono samples  @param {number} sr sample rate
 *  @returns {{ speech: boolean, score: number, low: number, pauses: number, syl: number, active: number }} */
export function speechStats(x, sr) {
  const n = x.length; if (!n || n < sr * 0.5) return { speech: false, score: 0, low: 0, pauses: 0, syl: 0, active: 0 };
  // energy below 250 Hz vs total (one-pole low-pass)
  const a = 1 - Math.exp((-2 * Math.PI * 250) / sr); let y = 0, eLow = 0, eAll = 0;
  for (let i = 0; i < n; i++) { y += a * (x[i] - y); eLow += y * y; eAll += x[i] * x[i]; }
  const low = eAll > 0 ? eLow / eAll : 0;
  // 20 ms loudness frames
  const F = Math.max(1, Math.round(sr * 0.02)), m = Math.floor(n / F), rms = new Float32Array(m);
  for (let f = 0; f < m; f++) { let s = 0; for (let i = f * F; i < (f + 1) * F; i++) s += x[i] * x[i]; rms[f] = Math.sqrt(s / F); }
  const sorted = Float32Array.from(rms).sort(), p95 = sorted[Math.floor(m * 0.95)] || 0;
  if (p95 < 0.005) return { speech: false, score: 0, low, pauses: 0, syl: 0, active: 0 };
  const thr = Math.max(0.004, p95 * 0.12); let act = 0, gaps = 0, run = 0;
  for (let f = 0; f < m; f++) { if (rms[f] > thr) { if (run >= 6 && act) gaps++; run = 0; act++; } else run++; } // a gap = 120 ms+ of quiet after sound
  const secs = n / sr, active = act / m, pauses = gaps / secs;
  // syllable peaks: local maxima of the smoothed loudness that rise clearly above their surroundings
  const sm = new Float32Array(m); for (let f = 0; f < m; f++) { let s = 0, c = 0; for (let k = -2; k <= 2; k++) { const j = f + k; if (j >= 0 && j < m) { s += rms[j]; c++; } } sm[f] = s / c; }
  let peaks = 0, last = -99;
  for (let f = 3; f < m - 3; f++) {
    if (sm[f] > thr * 1.5 && sm[f] >= sm[f - 1] && sm[f] > sm[f + 1] && f - last >= 5) {
      const dip = Math.min(...sm.subarray(Math.max(0, f - 8), f)), dip2 = Math.min(...sm.subarray(f + 1, Math.min(m, f + 9)));
      if (sm[f] - Math.max(dip, dip2) > sm[f] * 0.3) { peaks++; last = f; }
    }
  }
  const syl = act ? peaks / (act * 0.02) : 0;
  let score = 0;
  if (low < 0.3) score += 0.3; if (pauses > 0.2) score += 0.25; if (syl >= 2 && syl <= 9) score += 0.25; if (active > 0.2 && active < 0.97) score += 0.2;
  return { speech: score >= 0.75, score: +score.toFixed(2), low: +low.toFixed(3), pauses: +pauses.toFixed(2), syl: +syl.toFixed(2), active: +active.toFixed(2) };
}

/** Mono mix of the first `maxSec` seconds of an AudioBuffer. */
export function monoOf(buf, maxSec = 60) {
  const len = Math.min(buf.length, Math.round(buf.sampleRate * maxSec)), out = new Float32Array(len);
  for (let c = 0; c < buf.numberOfChannels; c++) { const d = buf.getChannelData(c); for (let i = 0; i < len; i++) out[i] += d[i] / buf.numberOfChannels; }
  return out;
}
