// In-app runners for the Clipper and the free-footage search (Lyric Studio).
// Network: plain fetch first (Commons, Openverse and Archive answer with CORS); inside the Android app a
// blocked request is retried through Capacitor's native HTTP, which has no CORS.
import { findClips } from './clipper.js';
import { getBlob } from './media.js';
import { searchStock } from './stock.js';

/**
 * Loudness (10 per second) and a speech/singing proxy, streamed with Mediabunny so a 60-minute video never
 * sits decoded in memory. Voice proxy: share of energy in the first difference (high-passed signal) that sits
 * in a 'syllable' rhythm; good enough to rank moments, not to transcribe.
 */
async function soundSeries(blob, maxSec, onStep) {
  const { Input, BlobSource, ALL_FORMATS, AudioSampleSink } = await import('mediabunny');
  const input = new Input({ source: new BlobSource(blob), formats: ALL_FORMATS });
  try {
    const at = await input.getPrimaryAudioTrack(); if (!at) throw new Error('no sound track');
    const fps = 10, n = Math.ceil(maxSec * fps), e = new Float64Array(n), hp = new Float64Array(n), cnt = new Uint32Array(n);
    let last = 0, k = 0;
    for await (const smp of new AudioSampleSink(at).samples(0, maxSec)) {
      const len = smp.numberOfFrames, buf = new Float32Array(len); smp.copyTo(buf, { planeIndex: 0, format: 'f32-planar' });
      const t0 = smp.timestamp, sr = smp.sampleRate;
      for (let i = 0; i < len; i += 4) { const idx = Math.floor((t0 + i / sr) * fps); if (idx < 0 || idx >= n) continue; const v = buf[i]; e[idx] += v * v; const d = v - last; hp[idx] += d * d; cnt[idx]++; last = v; }
      smp.close(); if (++k % 200 === 0) onStep('Listening to the sound', 0.05 + 0.35 * Math.min(1, t0 / maxSec));
    }
    const rms = new Float32Array(n), voice = new Float32Array(n);
    for (let i = 0; i < n; i++) { rms[i] = cnt[i] ? Math.sqrt(e[i] / cnt[i]) : 0; voice[i] = e[i] > 1e-7 ? Math.min(1, (hp[i] / e[i]) * 1.5) : 0; }
    // syllables come and go 3-8 times a second: smooth the proxy so steady noise (fans, hiss) scores lower than speech
    let mx = 0; for (let i = 0; i < n; i++) mx = Math.max(mx, rms[i]);
    for (let i = 0; i < n; i++) { const a = rms[Math.max(0, i - 2)], b = rms[Math.min(n - 1, i + 2)]; const varies = mx ? Math.min(1, (Math.abs(rms[i] - a) + Math.abs(rms[i] - b)) / (mx * 0.3)) : 0; voice[i] = 0.5 * voice[i] + 0.5 * varies; }
    return { rms, voice, fps };
  } finally { input.dispose?.(); }
}

/** Score a long video and return the best short moments. onStep(text, frac). */
export async function clipVideo(m, { len = 30, count = 5, onStep = () => {} } = {}) {
  if (m.kind !== 'video') throw new Error('Clipper works on a video');
  const maxSec = Math.min(m.duration, 3 * 3600);
  onStep('Listening to the sound', 0.05);
  let snd;
  try { snd = await soundSeries(await getBlob(m.id), maxSec, onStep); }
  catch (e) { throw new Error(`This video has no readable sound (${e.message}). Clipper needs the sound to find the best moments.`); }
  const { rms, voice, fps } = snd;
  onStep('Watching for movement', 0.4);
  let motion = null;
  try {
    const { faceMotionSeries } = await import('./ai.js');
    const mfps = Math.max(0.5, Math.min(2, 600 / maxSec)); // about 600 frames whatever the length
    const s = await faceMotionSeries(await getBlob(m.id), maxSec, { fps: mfps, maxSec, landmarks: false, onProgress: (x) => onStep('Watching for movement', 0.4 + x * 0.5) });
    if (s) motion = { data: s.motion, fps: s.fps };
  } catch (e) { console.warn('clipper motion skipped', e.message); }
  const faces = m.track?.length ? (() => { const r = 2, n = Math.ceil(maxSec * r), a = new Float32Array(n); for (const p of m.track) if (p.face) { const i = Math.floor(p.t * r); for (let k = Math.max(0, i - 2); k < Math.min(n, i + 3); k++) a[k] = 1; } return { data: a, fps: r }; })() : null;
  onStep('Picking the best moments', 0.95);
  return findClips({ fps, rms, voice, motion, faces }, maxSec, { len, count });
}

const native = () => (window.Capacitor?.isNativePlatform?.() && window.Capacitor.Plugins?.CapacitorHttp) || null;
const b64ToBlob = (b64, type) => { const bin = atob(b64); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return new Blob([u], { type }); };
/** fetch that falls back to native HTTP inside the app when the browser blocks the request (CORS). */
export async function netFetch(url, opts = {}) {
  try { return await fetch(url, opts); } catch (e) {
    const H = native(); if (!H) throw e;
    const r = await H.request({ url, method: 'GET', headers: opts.headers || {}, responseType: opts.blob ? 'blob' : 'json' });
    return { ok: r.status < 400, status: r.status, json: async () => (typeof r.data === 'string' ? JSON.parse(r.data) : r.data), blob: async () => b64ToBlob(r.data, r.headers?.['Content-Type'] || 'application/octet-stream') };
  }
}
export const stockKeys = () => ({ pexels: localStorage.getItem('pexelsKey') || '', pixabay: localStorage.getItem('pixabayKey') || '' });
export const findFootage = (q, kinds) => searchStock(q, { keys: stockKeys(), kinds, fetcher: netFetch });

/** Download one result as a File, with its credit attached for the media library. */
export async function downloadFootage(r, onStep = () => {}) {
  onStep(`Downloading ${r.title || r.source}`);
  const res = await netFetch(r.url, { blob: true }); if (!res.ok) throw new Error(`${r.source} answered ${res.status}`);
  const blob = await res.blob(); const ext = (r.url.split('?')[0].match(/\.(mp4|webm|ogv|jpe?g|png|webp)$/i)?.[1] || (r.kind === 'video' ? 'mp4' : 'jpg')).toLowerCase();
  const type = blob.type && blob.type !== 'application/octet-stream' ? blob.type : (r.kind === 'video' ? `video/${ext === 'ogv' ? 'ogg' : ext}` : `image/${ext === 'jpg' ? 'jpeg' : ext}`);
  const name = `${(r.title || r.source).replace(/[^\w\- ]+/g, '').slice(0, 40).trim() || 'footage'}.${ext}`;
  return new File([blob], name, { type });
}
