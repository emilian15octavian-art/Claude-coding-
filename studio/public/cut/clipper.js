// Clipper: long video (talk, live set, rehearsal, vlog) -> the best short moments.
// Pure scoring on per-frame series so it runs the same in Node tests and on the phone.
// Ideas follow open-source clippers (auto-editor's loudness/motion thresholds, PySceneDetect's
// content scores); no code copied.

const norm = (a) => { let lo = Infinity, hi = -Infinity; for (const v of a) { if (v < lo) lo = v; if (v > hi) hi = v; } const d = hi - lo || 1; return Float32Array.from(a, (v) => (v - lo) / d); };
const resample = (a, from, to, n) => { const out = new Float32Array(n); if (!a?.length) return out; for (let i = 0; i < n; i++) out[i] = a[Math.min(a.length - 1, Math.floor((i * from) / to))] || 0; return out; };

/**
 * series: { fps, rms (loudness), voice? (0..1 speech/singing share), motion?, faces? (0..1 per frame) }
 * Each series may come at its own rate: { data, fps }; plain arrays use series.fps.
 * Returns up to `count` non-overlapping windows { start, end, score, why } best first.
 */
export function findClips(series, duration, { len = 30, count = 5, minLen = Math.max(5, len * 0.6), maxLen = len * 1.25 } = {}) {
  const fps = 4, n = Math.max(1, Math.floor(duration * fps));
  const get = (k) => { const s = series[k]; if (!s) return null; const d = s.data || s, f = s.fps || series.fps; return resample(d, f, fps, n); };
  const loud = get('rms'), voice = get('voice'), motion = get('motion'), faces = get('faces');
  if (!loud) throw new Error('Clipper needs the clip sound');
  const L = norm(loud), M = motion ? norm(motion) : null;
  // per-frame interest: loud + talking/singing + movement + a face on screen
  const score = new Float32Array(n);
  for (let i = 0; i < n; i++) score[i] = 0.45 * L[i] + (voice ? 0.25 * voice[i] : 0) + (M ? 0.2 * M[i] : 0) + (faces ? 0.1 * faces[i] : 0);
  // a quiet point = local loudness well under the clip's typical level (sentence or bar end)
  const quiet = (t, lo, hi) => { let best = t, bv = Infinity; for (let s = Math.max(0, lo); s <= Math.min(duration, hi); s += 1 / fps) { const i = Math.min(n - 1, Math.round(s * fps)); const v = L[i] + Math.abs(s - t) * 0.04; if (v < bv) { bv = v; best = s; } } return +best.toFixed(2); };
  const win = Math.max(1, Math.round(Math.min(len, duration) * fps)); const pre = new Float64Array(n + 1); for (let i = 0; i < n; i++) pre[i + 1] = pre[i] + score[i];
  const cands = [];
  for (let i = 0; i + win <= n; i += 2) {
    const mean = (pre[i + win] - pre[i]) / win;
    // hook bonus: the first 3 s of a short have to grab, so a strong opening counts double
    const h = Math.min(win, 3 * fps), hook = (pre[i + h] - pre[i]) / h;
    cands.push({ i, sc: mean * 0.7 + hook * 0.3 });
  }
  if (!cands.length) return duration >= 3 ? [{ start: 0, end: +duration.toFixed(2), score: 1, why: 'whole clip (shorter than the target length)' }] : [];
  cands.sort((a, b) => b.sc - a.sc);
  const picked = [];
  for (const c of cands) {
    if (picked.length >= count) break;
    let start = c.i / fps, end = start + win / fps;
    start = quiet(start, start - 2, start + 1); end = quiet(end, end - 1.5, end + 2);
    if (end - start < minLen) end = Math.min(duration, start + minLen); if (end - start > maxLen) end = start + maxLen;
    if (picked.some((p) => start < p.end + 1 && end > p.start - 1)) continue;
    const i0 = Math.floor(start * fps), i1 = Math.min(n, Math.ceil(end * fps)), part = (a) => (a ? a.slice(i0, i1).reduce((x, y) => x + y, 0) / Math.max(1, i1 - i0) : 0);
    const why = [part(voice) > 0.4 && 'talking/singing', M && part(M) > 0.35 && 'lots of movement', part(L) > 0.55 && 'loud moment', part(faces) > 0.6 && 'face on screen'].filter(Boolean);
    picked.push({ start: +start.toFixed(2), end: +end.toFixed(2), score: +c.sc.toFixed(3), why: why.join(', ') || 'strongest part' });
  }
  return picked;
}
