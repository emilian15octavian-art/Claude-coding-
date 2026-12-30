// AI noise removal (v9): GTCRN speech enhancement (MIT, github.com/Xiaobin-Rong/gtcrn) compiled to
// WASM by @sapphi-red/web-noise-suppressor (MIT). Runs offline in an OfflineAudioContext at 48 kHz, so
// the cleaned voice is a normal sound file: preview and export are identical and nothing runs live.
const lib = () => import('@sapphi-red/web-noise-suppressor');

const SR = 48000;
let wasmP = null;
const base = () => new URL('build/nr/', document.baseURI).href;
const wasm = () => (wasmP ||= lib().then(({ loadGtcrn }) => loadGtcrn({ url: `${base()}gtcrn.wasm` })).catch((e) => { wasmP = null; throw e; }));

/** Clean speech in an AudioBuffer (any rate, any channels) -> mono 48 kHz AudioBuffer. `mix` 0..1 keeps some original. */
export async function denoiseBuffer(buf, { from = 0, to = buf.duration, mix = 1 } = {}) {
  const len = Math.max(1, Math.round((to - from) * SR)), ac = new OfflineAudioContext(1, len + 4096, SR);
  await ac.audioWorklet.addModule(`${base()}gtcrn-worklet.js`);
  const src = ac.createBufferSource(); src.buffer = buf;
  const { GtcrnWorkletNode } = await lib(); const node = new GtcrnWorkletNode(ac, { maxChannels: 1, wasmBinary: await wasm() });
  // the model loads inside the worklet; pause the render after the first block until it says 'ready'
  const ready = new Promise((res, rej) => { const to = setTimeout(() => rej(new Error('the noise model did not start')), 20000); node.port.onmessage = (e) => { if (e.data === 'ready') { clearTimeout(to); res(); } }; });
  const gate = ac.suspend(128 / SR).then(async () => { await ready; await ac.resume(); });
  const wet = ac.createGain(), dry = ac.createGain(); wet.gain.value = mix; dry.gain.value = 1 - mix;
  src.connect(node).connect(wet).connect(ac.destination); if (mix < 1) src.connect(dry).connect(ac.destination);
  src.start(256 / SR, from, to - from); const [out] = await Promise.all([ac.startRendering(), gate]); node.destroy?.();
  // the model adds a short fixed latency: line the result up with the original by cross-correlation
  const lag = bestLag(buf, out, from); const c = new OfflineAudioContext(1, len, SR).createBuffer(1, len, SR);
  c.getChannelData(0).set(out.getChannelData(0).subarray(lag, lag + len)); return c;
}

/** Samples the cleaned signal lags behind the original (0..4095), found on the loudest 2 s. */
export function bestLag(orig, clean, from = 0) {
  const o = orig.getChannelData(0), k = orig.sampleRate / SR, c = clean.getChannelData(0), win = Math.min(2 * SR, c.length - 4096);
  if (win < 2048) return 0; let best = 0, bv = -Infinity;
  for (let lag = 0; lag < 4096; lag += 16) { let s = 0; for (let i = 0; i < win; i += 8) s += (o[Math.floor((from * SR + i) * k)] || 0) * c[i + lag]; if (s > bv) { bv = s; best = lag; } }
  return best;
}

/** Mono 16-bit WAV from an AudioBuffer. */
export function wavBlob(b) {
  const d = b.getChannelData(0), n = d.length, v = new DataView(new ArrayBuffer(44 + n * 2)); const w = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  w(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); w(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, b.sampleRate, true); v.setUint32(28, b.sampleRate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, d[i])) * 0x7fff, true);
  return new Blob([v], { type: 'audio/wav' });
}

/** Noise level estimate (dBFS of the quietest 20% of 50 ms windows): lower after cleaning = it worked. */
export function noiseFloor(x, sr) {
  const n = Math.floor(sr * 0.05), r = []; for (let i = 0; i + n <= x.length; i += n) { let s = 0; for (let j = 0; j < n; j++) s += x[i + j] ** 2; r.push(Math.sqrt(s / n)); }
  r.sort((a, b) => a - b); const q = r.slice(0, Math.max(1, Math.floor(r.length * 0.2))); return 20 * Math.log10(q.reduce((a, b) => a + b, 0) / q.length + 1e-9);
}
