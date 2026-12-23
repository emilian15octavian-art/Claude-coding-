// Audio effects on any sound (song, voice, SFX, clip sound): pro presets + 3-band EQ, built from
// WebAudio nodes so the preview and the offline export mix sound exactly the same.
// item.afx = { preset, bass, mid, treble } (dB). Project P.duck = { on, level } lowers the song
// under voices / clip sound, like CapCut's "auto ducking" or Premiere's Essential Sound.

export const AFX_PRESETS = [
  ['none', 'Original'], ['voice', '🎙 Voice enhance'], ['clean', '🧹 Clean up (hum + hiss)'], ['bass', '🔊 Bass boost'], ['bright', '✨ Bright'], ['warm', '🔥 Warm'],
  ['radio', '📻 Radio'], ['phone', '📞 Phone call'], ['lofi', '📼 Lo-fi'], ['muffled', '🚪 Next room (muffled)'], ['megaphone', '📣 Megaphone'], ['echo', '🔁 Echo'], ['hall', '⛪ Cathedral hall'], ['stadium', '🏟 Stadium'],
];

function impulse(ac, seconds, decay) {
  const n = Math.max(1, Math.round(ac.sampleRate * seconds)); const b = ac.createBuffer(2, n, ac.sampleRate);
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
  for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = 0; i < n; i++) d[i] = rnd() * (1 - i / n) ** decay; }
  return b;
}
const biq = (ac, type, f, gain = 0, Q = 0.707) => { const b = ac.createBiquadFilter(); b.type = type; b.frequency.value = f; b.gain.value = gain; b.Q.value = Q; return b; };
function wet(ac, input, output, node, mix) { const d = ac.createGain(), w = ac.createGain(); d.gain.value = 1 - mix * 0.5; w.gain.value = mix; input.connect(d).connect(output); input.connect(node).connect(w).connect(output); }

/** Build the effect chain for an item. Returns { input, output } (connect source -> input, output -> dest). */
export function afxChain(ac, afx = {}) {
  const input = ac.createGain(), output = ac.createGain(); let cur = input;
  const push = (n) => { cur.connect(n); cur = n; return n; };
  switch (afx.preset || 'none') {
    case 'voice': push(biq(ac, 'highpass', 90)); push(biq(ac, 'peaking', 300, -3, 1)); push(biq(ac, 'peaking', 3200, 4, 0.9)); push(biq(ac, 'highshelf', 9000, 2)); { const c = ac.createDynamicsCompressor(); c.threshold.value = -24; c.ratio.value = 3.5; c.attack.value = 0.005; c.release.value = 0.15; c.knee.value = 6; push(c); } break;
    case 'clean': push(biq(ac, 'highpass', 85)); push(biq(ac, 'notch', 50, 0, 8)); push(biq(ac, 'notch', 60, 0, 8)); push(biq(ac, 'lowpass', 11000)); break;
    case 'bass': push(biq(ac, 'lowshelf', 110, 6)); break;
    case 'bright': push(biq(ac, 'highshelf', 6000, 4)); push(biq(ac, 'peaking', 250, -2, 1)); break;
    case 'warm': push(biq(ac, 'lowshelf', 200, 3)); push(biq(ac, 'highshelf', 7000, -3)); break;
    case 'radio': push(biq(ac, 'highpass', 400)); push(biq(ac, 'lowpass', 4500)); push(biq(ac, 'peaking', 1500, 5, 1)); break;
    case 'phone': push(biq(ac, 'highpass', 300, 0, 1)); push(biq(ac, 'lowpass', 3400, 0, 1)); break;
    case 'lofi': push(biq(ac, 'highpass', 180)); push(biq(ac, 'lowpass', 3800)); break;
    case 'muffled': push(biq(ac, 'lowpass', 650, 0, 0.9)); break;
    case 'megaphone': { push(biq(ac, 'highpass', 600)); push(biq(ac, 'lowpass', 3000)); const ws = ac.createWaveShaper(); const k = new Float32Array(1024); for (let i = 0; i < 1024; i++) { const x = (i / 511.5) - 1; k[i] = Math.tanh(x * 3); } ws.curve = k; push(ws); break; }
    case 'echo': { const d = ac.createDelay(1.5); d.delayTime.value = 0.32; const fb = ac.createGain(); fb.gain.value = 0.38; d.connect(fb).connect(d); const n = ac.createGain(); wet(ac, cur, n, d, 0.45); cur = n; break; }
    case 'hall': { const cv = ac.createConvolver(); cv.buffer = impulse(ac, 3.2, 2.4); const n = ac.createGain(); wet(ac, cur, n, cv, 0.5); cur = n; break; }
    case 'stadium': { const cv = ac.createConvolver(); cv.buffer = impulse(ac, 2.2, 1.6); const d = ac.createDelay(1); d.delayTime.value = 0.09; const n = ac.createGain(); const w = ac.createGain(); cur.connect(d).connect(cv); wet(ac, cur, n, ac.createGain(), 0); cv.connect(w).connect(n); w.gain.value = 0.45; cur = n; break; }
    default:
  }
  if (afx.bass) push(biq(ac, 'lowshelf', 120, afx.bass));
  if (afx.mid) push(biq(ac, 'peaking', 1000, afx.mid, 0.8));
  if (afx.treble) push(biq(ac, 'highshelf', 6000, afx.treble));
  cur.connect(output); return { input, output };
}
export const hasAfx = (a) => !!a?.afx && ((a.afx.preset && a.afx.preset !== 'none') || a.afx.bass || a.afx.mid || a.afx.treble);

/** Time ranges (s) where a voice / clip sound plays, for ducking the song under them. */
export function voiceRanges(p, L) {
  const r = [];
  for (const a of p.audio) if (!a.mute && a.kind === 'voice') { const len = (a.out ?? 0) - (a.in || 0); if (len > 0) r.push([a.start, a.start + len]); }
  p.video.forEach((c, i) => { const m = p.media[c.media]; if (c.vol > 0.05 && m?.kind === 'video' && m.hasAudio !== false && !c.freeze) r.push([L.starts[i], L.starts[i] + (c.out - c.in) / (c.speed || 1)]); });
  for (const s of p.stickers || []) if (s.kind === 'video' && s.vol > 0.05 && !s.hidden) r.push([s.start, s.end]);
  r.sort((a, b) => a[0] - b[0]); const out = [];
  for (const x of r) { const last = out.at(-1); if (last && x[0] <= last[1] + 0.4) last[1] = Math.max(last[1], x[1]); else out.push([...x]); }
  return out;
}
/** Schedule duck automation on a gain param (music), times are timeline seconds offset by `at`. */
export function scheduleDuck(param, ranges, base, level, at = 0, from = 0) {
  const lo = base * level;
  for (const [s, e] of ranges) {
    if (e <= from) continue; const s1 = Math.max(s, from);
    param.setValueAtTime(base, at + Math.max(0, s1 - from - 0.25)); param.linearRampToValueAtTime(lo, at + Math.max(0, s1 - from));
    param.setValueAtTime(lo, at + Math.max(0, e - from)); param.linearRampToValueAtTime(base, at + Math.max(0, e - from) + 0.35);
  }
}
