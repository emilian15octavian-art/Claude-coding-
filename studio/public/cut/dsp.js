// Pure-JS music DSP shared by the PC worker (lib/audio.mjs) and the phone editor (public/cut).
// Onsets, kick/snare transients, tempo, DP beat tracker, downbeats, energy sections.
export const SR = 22050;
const FRAME = 1024, HOP = 512;
export const FPS_ENV = SR / HOP; // onset-envelope frames per second (~43)
export const round = (x, d = 3) => Math.round(x * 10 ** d) / 10 ** d;

/** In-place iterative radix-2 FFT. */
export function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (-2 * Math.PI) / len, wr = Math.cos(ang), wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let cr = 1, ci = 0;
      for (let k = 0; k < len / 2; k++) {
        const a = i + k, b = a + len / 2;
        const tr = re[b] * cr - im[b] * ci, ti = re[b] * ci + im[b] * cr;
        re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti;
        const nr = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = nr;
      }
    }
  }
}

/** Frame-level features: spectral flux (all / low / high band), RMS, vocal-band share. */
export function features(pcm) {
  const nFrames = Math.max(0, Math.floor((pcm.length - FRAME) / HOP) + 1);
  const win = new Float32Array(FRAME).map((_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / FRAME));
  const binHz = SR / FRAME;
  const band = (lo, hi) => [Math.max(1, Math.floor(lo / binHz)), Math.min(FRAME / 2, Math.ceil(hi / binHz))];
  const [l0, l1] = band(30, 150), [h0, h1] = band(2000, 8000), [v0, v1] = band(300, 3400);
  const flux = new Float32Array(nFrames), low = new Float32Array(nFrames), high = new Float32Array(nFrames);
  const rms = new Float32Array(nFrames), vocal = new Float32Array(nFrames);
  let prev = new Float32Array(FRAME / 2 + 1);
  const re = new Float64Array(FRAME), im = new Float64Array(FRAME);
  for (let f = 0; f < nFrames; f++) {
    const off = f * HOP; let e = 0;
    for (let i = 0; i < FRAME; i++) { const s = pcm[off + i]; e += s * s; re[i] = s * win[i]; im[i] = 0; }
    rms[f] = Math.sqrt(e / FRAME);
    fft(re, im);
    const mag = new Float32Array(FRAME / 2 + 1);
    let fl = 0, lo = 0, hi = 0, vs = 0, tot = 0;
    for (let k = 1; k <= FRAME / 2; k++) {
      const m = Math.log1p(100 * Math.hypot(re[k], im[k]));
      mag[k] = m; const d = m - prev[k];
      tot += m; if (k >= v0 && k <= v1) vs += m;
      if (d > 0) { fl += d; if (k >= l0 && k <= l1) lo += d; if (k >= h0 && k <= h1) hi += d; }
    }
    flux[f] = fl; low[f] = lo; high[f] = hi; vocal[f] = tot ? vs / tot : 0; prev = mag;
  }
  return { flux: normalize(flux), low: normalize(low), high: normalize(high), rms, vocal, fps: FPS_ENV };
}

function normalize(a) {
  let mx = 0; for (const v of a) mx = Math.max(mx, v);
  return mx ? a.map((v) => v / mx) : a;
}

/** Peak-pick an envelope with an adaptive (moving mean) threshold. Returns times in seconds. */
export function peaks(env, fps, { delta = 0.07, wait = 0.1, win = 0.4 } = {}) {
  const out = [], w = Math.max(1, Math.round(win * fps)), gap = Math.round(wait * fps);
  let last = -1e9;
  for (let i = 1; i < env.length - 1; i++) {
    if (env[i] < env[i - 1] || env[i] < env[i + 1]) continue;
    let s = 0, n = 0;
    for (let j = Math.max(0, i - w); j <= Math.min(env.length - 1, i + w); j++) { s += env[j]; n++; }
    if (env[i] >= s / n + delta && i - last >= gap) { out.push(round(i / fps)); last = i; }
  }
  return out;
}

/** Tempo by autocorrelation of the onset envelope, with a log-normal prior centred on 120 BPM. */
export function tempo(env, fps, { min = 60, max = 200 } = {}) {
  const n = env.length; if (n < fps * 4) return { bpm: 0, confidence: 0 };
  const mean = env.reduce((a, b) => a + b, 0) / n;
  const x = env.map((v) => v - mean);
  let best = 0, bestScore = -Infinity, total = 0;
  const scores = [], raw = new Map();
  for (let bpm = min; bpm <= max; bpm += 0.5) {
    const lag = (60 / bpm) * fps;
    const L = Math.floor(lag), fr = lag - L;
    let ac = 0;
    for (let i = 0; i + L + 1 < n; i++) ac += x[i] * (x[i + L] * (1 - fr) + x[i + L + 1] * fr);
    // add the 2x lag (bar-level) evidence: real tempi repeat at double period too
    const prior = Math.exp(-0.5 * (Math.log2(bpm / 120) / 0.9) ** 2);
    raw.set(bpm, ac);
    const s = ac * prior;
    scores.push(s); total += Math.max(0, s);
    if (s > bestScore) { bestScore = s; best = bpm; }
  }
  // octave check: a strong double-time periodicity means we locked onto half tempo
  const dbl = raw.get(best * 2);
  if (dbl !== undefined && best < 90 && dbl >= 0.5 * raw.get(best)) best *= 2;
  // refine to 0.1 BPM: the 0.5 grid plus frame quantisation can be off by ~2 BPM
  // sum the correlation at 1..8 beat periods: long lags shrink the frame-rounding error
  const acAt = (bpm) => { let ac = 0; for (let k = 1; k <= 8; k++) { const lag = (60 / bpm) * fps * k, L = Math.floor(lag), fr = lag - L; if (L + 1 >= n / 2) break; for (let i = 0; i + L + 1 < n; i++) ac += x[i] * (x[i + L] * (1 - fr) + x[i + L + 1] * fr); } return ac; };
  let fine = best, fineAc = -Infinity;
  for (let b = best - 3; b <= best + 3; b += 0.1) { const a = acAt(b); if (a > fineAc) { fineAc = a; fine = b; } }
  best = round(fine, 1);
  return { bpm: best, confidence: round(total ? Math.max(0, bestScore) / total * scores.length / 20 : 0, 2) };
}

/** Dynamic-programming beat tracker (Ellis 2007). Returns beat times (s). */
export function trackBeats(env, fps, bpm, tightness = 100) {
  const n = env.length; if (!bpm || n === 0) return [];
  const period = (60 / bpm) * fps;
  const score = new Float64Array(n), back = new Int32Array(n).fill(-1);
  for (let i = 0; i < n; i++) {
    let best = 0, arg = -1;
    const lo = Math.max(0, Math.round(i - 2 * period)), hi = Math.round(i - period / 2);
    for (let j = lo; j <= hi && j >= 0; j++) {
      const v = score[j] - tightness * Math.log((i - j) / period) ** 2;
      if (v > best || arg === -1) { best = v; arg = j; }
    }
    score[i] = env[i] + (arg >= 0 ? best : 0); back[i] = arg;
  }
  // start from the best-scoring frame in the last period
  let i = n - 1, mx = -Infinity;
  for (let k = Math.max(0, Math.floor(n - period)); k < n; k++) if (score[k] > mx) { mx = score[k]; i = k; }
  const beats = [];
  while (i >= 0) { beats.push(round(i / fps)); i = back[i]; }
  return beats.reverse();
}

/** Pick which beat in each group of 4 is the downbeat (strongest low-band energy). */
export function downbeats(beats, low, fps) {
  const sums = [0, 0, 0, 0];
  beats.forEach((t, i) => { sums[i % 4] += low[Math.min(low.length - 1, Math.round(t * fps))] || 0; });
  const phase = sums.indexOf(Math.max(...sums));
  return beats.filter((_, i) => i % 4 === phase);
}

/**
 * Energy sections on a bar grid: RMS per 4-bar block, labelled intro/verse/chorus/drop/break/outro
 * by relative energy and vocal presence. Good enough to aim cuts, flashes and SFX.
 */
export function sections(feat, bars, duration) {
  if (bars.length < 2) return [{ start: 0, end: round(duration), energy: 1, vocal: 0.5, label: 'verse' }];
  const blocks = [];
  for (let i = 0; i < bars.length; i += 4) {
    const s = bars[i], e = i + 4 < bars.length ? bars[i + 4] : duration;
    if (e - s < 1) continue;
    const a = Math.floor(s * feat.fps), b = Math.min(feat.rms.length, Math.ceil(e * feat.fps));
    let er = 0, vo = 0; for (let k = a; k < b; k++) { er += feat.rms[k]; vo += feat.vocal[k]; }
    blocks.push({ start: round(s), end: round(e), energy: er / Math.max(1, b - a), vocal: vo / Math.max(1, b - a) });
  }
  if (blocks.length && blocks[0].start > 0.5) blocks.unshift({ start: 0, end: blocks[0].start, energy: blocks[0].energy * 0.5, vocal: 0 });
  const es = blocks.map((b) => b.energy).sort((a, b) => a - b);
  const q = (p) => es[Math.min(es.length - 1, Math.floor(p * es.length))];
  const hiE = q(0.7), loE = q(0.3);
  const vs = blocks.map((b) => b.vocal).sort((a, b) => a - b), midV = vs[Math.floor(vs.length / 2)];
  const mx = es[es.length - 1] || 1;
  blocks.forEach((b, i) => {
    const prev = blocks[i - 1];
    if (i === 0 && b.energy <= hiE) b.label = 'intro';
    else if (i === blocks.length - 1 && b.energy < hiE) b.label = 'outro';
    else if (b.energy >= hiE) b.label = prev && prev.energy < b.energy * 0.75 ? 'drop' : 'chorus';
    else if (b.energy <= loE) b.label = 'break';
    else b.label = 'verse';
    b.instrumental = b.vocal < midV * 0.9;
    if (b.instrumental && b.energy >= hiE) b.label = 'solo';
    b.energy = round(b.energy / mx, 2); b.vocal = round(b.vocal, 3);
  });
  // merge neighbours with the same label
  const merged = [];
  for (const b of blocks) {
    const last = merged[merged.length - 1];
    if (last && last.label === b.label) { last.end = b.end; last.energy = round((last.energy + b.energy) / 2, 2); }
    else merged.push({ ...b });
  }
  return merged;
}

/** RMS curve at `perSec` points per second (for the UI waveform + hook finder). */
export function downsample(arr, fps, perSec) {
  const step = fps / perSec, out = [];
  let mx = 0; for (const v of arr) mx = Math.max(mx, v);
  for (let i = 0; i < arr.length; i += step) {
    let s = 0, n = 0; for (let k = Math.floor(i); k < Math.min(arr.length, i + step); k++) { s += arr[k]; n++; }
    out.push(round(n && mx ? s / n / mx : 0, 3));
  }
  return out;
}

/** Gaussian smoothing (sigma in frames): makes autocorrelation robust to non-integer beat lags. */
export function smooth(env, sigma = 2) {
  const r = Math.ceil(sigma * 3), k = [];
  for (let i = -r; i <= r; i++) k.push(Math.exp(-(i * i) / (2 * sigma * sigma)));
  const ks = k.reduce((a, b) => a + b, 0);
  const out = new Float32Array(env.length);
  for (let i = 0; i < env.length; i++) { let s = 0; for (let j = -r; j <= r; j++) s += (env[i + j] || 0) * k[j + r]; out[i] = s / ks; }
  return out;
}

/** Full analysis of mono PCM at SR. Used by both sides; `external` lets the PC plug in Beat This. */
export function analyzePcm(pcm, opts = {}) {
  const duration = pcm.length / SR;
  const feat = opts.feat || features(pcm); // opts.feat: the same frames from the Rust module (dspwasm.js)
  const onsetEnv = feat.flux.map((v, i) => 0.3 * v + 0.7 * feat.low[i]);
  const sm = smooth(onsetEnv, 1.5);
  let { bpm, confidence } = tempo(sm, feat.fps);
  let beats = trackBeats(sm, feat.fps, bpm), bars = downbeats(beats, feat.low, feat.fps), tracker = 'builtin';
  if (opts.external?.beats?.length > 8) {
    beats = opts.external.beats; bars = opts.external.downbeats?.length ? opts.external.downbeats : downbeats(beats, feat.low, feat.fps); tracker = 'beat-this';
    const iv = beats.slice(1).map((b, i) => b - beats[i]).sort((a, b) => a - b); bpm = round(60 / iv[Math.floor(iv.length / 2)], 1); confidence = 1;
  }
  return {
    duration: round(duration), bpm, bpmConfidence: confidence, tracker, beats, downbeats: bars,
    onsets: peaks(onsetEnv, feat.fps),
    kicks: peaks(feat.low, feat.fps, { delta: 0.12, wait: 0.18 }),
    snares: peaks(feat.high, feat.fps, { delta: 0.12, wait: 0.18 }),
    sections: sections(feat, bars, duration),
    energyCurve: downsample(feat.rms, feat.fps, 4),
    dspEngine: feat.engine || 'js',
  };
}

/** Integrated loudness (LUFS, ITU-R BS.1770-4: K-weighting, 400 ms blocks, absolute + relative gates). */
export function lufs(channels, sr) {
  const biquad = (x, b, a) => { const y = new Float32Array(x.length); let x1 = 0, x2 = 0, y1 = 0, y2 = 0; for (let i = 0; i < x.length; i++) { const v = b[0] * x[i] + b[1] * x1 + b[2] * x2 - a[1] * y1 - a[2] * y2; x2 = x1; x1 = x[i]; y2 = y1; y1 = v; y[i] = v; } return y; };
  let K = Math.tan((Math.PI * 1681.9744509555319) / sr); const Q1 = 0.7071752369554193, Vh = 10 ** (3.99984385397 / 20), Vb = Vh ** 0.499666774155;
  let a0 = 1 + K / Q1 + K * K; const sb = [(Vh + (Vb * K) / Q1 + K * K) / a0, (2 * (K * K - Vh)) / a0, (Vh - (Vb * K) / Q1 + K * K) / a0], sa = [1, (2 * (K * K - 1)) / a0, (1 - K / Q1 + K * K) / a0];
  K = Math.tan((Math.PI * 38.13547087613982) / sr); const Q2 = 0.5003270373253953; a0 = 1 + K / Q2 + K * K;
  const hb = [1, -2, 1], ha = [1, (2 * (K * K - 1)) / a0, (1 - K / Q2 + K * K) / a0];
  const kw = channels.map((c) => biquad(biquad(c, sb, sa), hb, ha));
  const block = Math.round(0.4 * sr), hop = Math.round(0.1 * sr), z = [];
  for (let s = 0; s + block <= kw[0].length; s += hop) { let sum = 0; for (const c of kw) { let e = 0; for (let i = s; i < s + block; i++) e += c[i] * c[i]; sum += e / block; } z.push(sum); }
  const L = (p) => -0.691 + 10 * Math.log10(p);
  const abs = z.filter((p) => L(p) > -70); if (!abs.length) return -70;
  const rel = L(abs.reduce((a, b) => a + b, 0) / abs.length) - 10;
  const g = abs.filter((p) => L(p) > rel);
  return round(L(g.reduce((a, b) => a + b, 0) / g.length), 1);
}

/**
 * Look-ahead peak limiter (in place). Gain is computed per 32-sample block from the loudest sample
 * in that block and the next 4 (about 3 ms look-ahead at 44.1 kHz), so the gain is already down when
 * a peak arrives, then recovers with an exponential release. No clipping, no pumping on sustained
 * guitars. ceiling 0.89 ≈ -1 dBFS.
 */
export function limit(chans, sr, ceiling = 0.89, releaseMs = 80) {
  const n = chans[0]?.length || 0, B = 32, nb = Math.ceil(n / B); if (!n) return 1;
  const need = new Float32Array(nb);
  for (let b = 0; b < nb; b++) { let pk = 0; const e = Math.min(n, (b + 1) * B); for (const d of chans) for (let i = b * B; i < e; i++) { const a = Math.abs(d[i]); if (a > pk) pk = a; } need[b] = pk > ceiling ? ceiling / pk : 1; }
  const LA = 4, rel = Math.exp(-B / ((releaseMs / 1000) * sr)); const g = new Float32Array(nb + 1); let cur = 1, minG = 1;
  for (let b = 0; b < nb; b++) { let m = 1; for (let k = b; k <= Math.min(nb - 1, b + LA); k++) m = Math.min(m, need[k]); cur = m < cur ? m : m - (m - cur) * rel; g[b] = cur; minG = Math.min(minG, cur); }
  g[nb] = g[nb - 1];
  for (let b = 0; b < nb; b++) { const g0 = Math.min(g[b], need[b]), g1 = Math.min(g[b + 1], need[b]); const e = Math.min(n, (b + 1) * B);
    for (const d of chans) for (let i = b * B, j = 0; i < e; i++, j++) d[i] *= g0 + ((g1 - g0) * j) / B; }
  return minG;
}
/** Master a mix to a loudness target: gain (up to +12 dB, any amount down), then the limiter. */
export function master(chans, sr, target = -14, ceiling = 0.89) {
  const L0 = lufs(chans, sr); if (!Number.isFinite(L0)) return { lufsIn: L0, gainDb: 0 };
  // the limiter pulls loud mixes a little under the target, so measure again and top up
  // (at most 6 passes, total gain still capped at +12 dB) until within 0.3 LU
  let gainDb = 0, minG = 1, L = L0;
  for (let pass = 0; pass < 6; pass++) {
    const step = Math.min(12 - gainDb, target - L); if (pass && Math.abs(target - L) < 0.3) break;
    const k = 10 ** (step / 20); for (const d of chans) for (let i = 0; i < d.length; i++) d[i] *= k;
    gainDb += step; minG = Math.min(minG, limit(chans, sr, ceiling)); L = lufs(chans, sr);
    if (!Number.isFinite(L) || Math.abs(step) < 0.05 || gainDb >= 12) break;
  }
  return { lufsIn: L0, lufsOut: L, gainDb, limitDb: 20 * Math.log10(minG) };
}
