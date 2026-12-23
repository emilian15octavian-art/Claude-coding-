// Viral moments: score every bar-aligned window of a track and return the best parts for a short
// (the bit people replay). Signals, from the beat analysis (dsp.js): energy, how hard it hits in
// the first 3 seconds (the drop / hook), whether it holds a chorus or drop, rhythmic density,
// repetition (a chorus that comes back is the part people remember), and a clean bar start/end.

const mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);
const LABEL_W = { drop: 1, chorus: 0.9, verse: 0.45, break: 0.3, intro: 0.15, outro: 0.1 };

/** an: analysis {energyCurve (4 fps), sections, downbeats, onsets, duration}. Returns ranked windows. */
export function viralMoments(an, { len = 15, count = 5, singing = null } = {}) {
  if (!an?.energyCurve?.length || !an.duration) return [];
  const E = an.energyCurve, fps = 4, D = an.duration; const eMax = Math.max(...E) || 1;
  const eAt = (a, b) => mean(E.slice(Math.max(0, Math.floor(a * fps)), Math.max(Math.floor(a * fps) + 1, Math.ceil(b * fps)))) / eMax;
  const starts = (an.downbeats?.length ? an.downbeats : Array.from({ length: Math.floor(D / 2) }, (_, i) => i * 2)).filter((t) => t + len <= D + 0.01);
  const labelCount = {}; for (const s of an.sections || []) labelCount[s.label] = (labelCount[s.label] || 0) + 1;
  const onsets = an.onsets || [];
  const cands = starts.map((st) => {
    const en = st + len; const energy = eAt(st, en); const hit = eAt(st, st + 3) - eAt(Math.max(0, st - 4), st);
    const secs = (an.sections || []).filter((s) => s.end > st && s.start < en);
    const lab = secs.reduce((best, s) => { const ov = Math.min(en, s.end) - Math.max(st, s.start); const w = (LABEL_W[s.label] ?? 0.4) * (ov / len) * (labelCount[s.label] > 1 ? 1.15 : 1); return best + w; }, 0);
    const dens = Math.min(1, onsets.filter((t) => t >= st && t < en).length / (len * 3));
    const voc = singing?.length ? singing.reduce((a, [s, e]) => a + Math.max(0, Math.min(en, e) - Math.max(st, s)), 0) / len : 0.5;
    const early = secs.find((s) => (s.label === 'drop' || s.label === 'chorus') && s.start >= st - 0.5 && s.start <= st + 4);
    const score = 0.32 * energy + 0.2 * Math.max(0, Math.min(1, hit * 2.5 + 0.3)) + 0.25 * Math.min(1, lab) + 0.1 * dens + 0.08 * voc + (early ? 0.08 : 0) - (st < 1 ? 0.04 : 0);
    const why = [];
    if (early) why.push(`${early.label} hits at ${Math.max(0, early.start - st).toFixed(1)} s`); else if (hit > 0.15) why.push('energy jumps in the first 3 s');
    const main = secs.sort((a, b) => (Math.min(en, b.end) - Math.max(st, b.start)) - (Math.min(en, a.end) - Math.max(st, a.start)))[0];
    if (main) why.push(`${main.label}${labelCount[main.label] > 1 ? ' (repeats in the song)' : ''}`);
    if (energy > 0.75) why.push('high energy'); if (dens > 0.7) why.push('busy rhythm'); if (singing && voc > 0.6) why.push('vocals');
    return { start: +st.toFixed(2), end: +Math.min(D, en).toFixed(2), score: Math.round(Math.max(0, Math.min(1, score)) * 100), why };
  }).sort((a, b) => b.score - a.score);
  const out = []; for (const c of cands) { if (out.some((o) => c.start < o.end - len * 0.35 && c.end > o.start + len * 0.35)) continue; out.push(c); if (out.length >= count) break; }
  return out;
}
