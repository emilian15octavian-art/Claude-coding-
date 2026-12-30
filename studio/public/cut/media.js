// Media library: import phone/PC files into the app's private storage (OPFS) so drafts survive
// restarts, then analyse them on-device: video length/size/audio, thumbnails and a per-second
// "interest" score (motion, sharpness, brightness) via Mediabunny + WebCodecs; songs get beats.
import { Input, BlobSource, ALL_FORMATS, CanvasSink, AudioBufferSink } from 'mediabunny';
import { analyzePcm, SR } from './dsp.js';
import { initDspWasm, features as fastFeatures } from './dspwasm.js';
import { uid } from './timeline.js';

const mem = new Map();        // id -> Blob (fallback when OPFS is missing, and a hot cache)
const audioCache = new Map(); // id -> Promise<AudioBuffer>
let opfsDir = null;
async function dir() {
  if (opfsDir !== null) return opfsDir;
  try { opfsDir = await (await navigator.storage.getDirectory()).getDirectoryHandle('media', { create: true }); navigator.storage.persist?.(); }
  catch { opfsDir = false; }
  return opfsDir;
}

export function kindOf(file) {
  const t = file.type || '', n = (file.name || '').toLowerCase();
  if (t.startsWith('video/') || /\.(mp4|mov|m4v|webm|mkv|3gp)$/.test(n)) return 'video';
  if (t.startsWith('image/') || /\.(jpe?g|png|webp|gif|heic|avif|bmp)$/.test(n)) return 'image';
  if (t.startsWith('audio/') || /\.(mp3|wav|m4a|aac|ogg|opus|flac)$/.test(n)) return 'audio';
  if (/\.cube$/.test(n)) return 'lut';
  return 'other';
}

async function store(id, file, onProgress) {
  const d = await dir();
  if (!d) { mem.set(id, file); return; }
  const fh = await d.getFileHandle(id, { create: true }), w = await fh.createWritable();
  const total = file.size || 1; let done = 0;
  const reader = file.stream().getReader();
  for (;;) { const { value, done: end } = await reader.read(); if (end) break; await w.write(value); done += value.byteLength; onProgress?.(done / total); }
  await w.close();
}

export async function getBlob(id) {
  if (mem.has(id)) return mem.get(id);
  const d = await dir(); if (!d) throw new Error('media missing: re-import it');
  const f = await (await d.getFileHandle(id)).getFile(); return f;
}
export async function hasBlob(id) { try { await getBlob(id); return true; } catch { return false; } }
export async function deleteBlob(id) { mem.delete(id); audioCache.delete(id); const d = await dir(); if (d) await d.removeEntry(id).catch(() => {}); }
export async function storageInfo() { const e = await navigator.storage?.estimate?.(); return e ? { used: e.usage, quota: e.quota } : null; }

function thumbOf(canvas, w = 120) {
  const h = Math.round((canvas.height / canvas.width) * w) || w;
  const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').drawImage(canvas, 0, 0, w, h);
  return c.toDataURL('image/jpeg', 0.6);
}
function pixStats(ctx, w, h, prev) {
  const d = ctx.getImageData(0, 0, w, h).data; let sum = 0, lap = 0, diff = 0, rb = 0, gm = 0; const g = new Float32Array(w * h);
  for (let i = 0, j = 0; i < d.length; i += 4, j++) { g[j] = (d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11) / 255; sum += g[j]; rb += d[i] - d[i + 2]; gm += d[i + 1] - (d[i] + d[i + 2]) / 2; if (prev) diff += Math.abs(g[j] - prev[j]); }
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const k = y * w + x; const v = 4 * g[k] - g[k - 1] - g[k + 1] - g[k - w] - g[k + w]; lap += v * v; }
  // warm: red minus blue (white-balance cast), green: green minus magenta, both -1..1
  return { gray: g, bright: sum / g.length, sharp: lap / g.length, motion: prev ? diff / g.length : 0, warm: rb / g.length / 255, green: gm / g.length / 255 };
}

/** Analyse a video blob: duration, size, audio, thumbs, interest samples. */
export async function analyzeVideo(blob, onProgress) {
  const input = new Input({ source: new BlobSource(blob), formats: ALL_FORMATS });
  try {
    const vt = await input.getPrimaryVideoTrack(); if (!vt) throw new Error('no video track');
    const at = await input.getPrimaryAudioTrack().catch(() => null);
    const duration = await input.computeDuration();
    const w = vt.displayWidth, h = vt.displayHeight;
    const decodable = await vt.canDecode().catch(() => false);
    if (!decodable) throw new Error('codec not decodable here');
    // about one look per second up to 2 minutes, then evenly spread (120 max): long live footage gets
    // enough samples for the Director to find the best moments
    const n = Math.max(3, Math.min(120, Math.ceil(duration / 1)));
    const times = Array.from({ length: n }, (_, i) => (duration * (i + 0.5)) / n);
    const sink = new CanvasSink(vt, { width: 64, height: Math.max(2, Math.round((64 * h) / w / 2) * 2), fit: 'fill' });
    const samples = []; const thumbs = []; let prev = null, i = 0;
    const tmp = document.createElement('canvas'); const tctx = tmp.getContext('2d', { willReadFrequently: true });
    for await (const wc of sink.canvasesAtTimestamps(times)) {
      if (wc) {
        tmp.width = wc.canvas.width; tmp.height = wc.canvas.height; tctx.drawImage(wc.canvas, 0, 0);
        const st = pixStats(tctx, tmp.width, tmp.height, prev); prev = st.gray;
        samples.push({ t: +times[i].toFixed(2), motion: +st.motion.toFixed(4), sharp: +st.sharp.toFixed(5), bright: +st.bright.toFixed(3), warm: +st.warm.toFixed(3), green: +st.green.toFixed(3) });
        if (i % Math.max(1, Math.floor(n / 8)) === 0) thumbs.push(thumbOf(tmp, 96));
      }
      i++; onProgress?.(i / n);
    }
    return { duration, w, h, hasAudio: !!at, samples, thumbs, codec: vt.codec, engine: 'webcodecs' };
  } catch (e) {
    return analyzeVideoElement(blob, onProgress, e.message);
  } finally { input.dispose?.(); }
}

/** Fallback for files WebCodecs cannot read: a <video> element and seeks. */
async function analyzeVideoElement(blob, onProgress, why) {
  const url = URL.createObjectURL(blob); const v = document.createElement('video'); v.muted = true; v.preload = 'auto'; v.src = url; v.playsInline = true;
  try {
    await new Promise((res, rej) => { v.onloadedmetadata = res; v.onerror = () => rej(new Error(blob.size ? 'this video format cannot be opened on this device. If it was filmed with "High efficiency video" (HEVC) on, turn that off in Camera settings, or share the clip again as H.264' : 'the file is empty')); setTimeout(() => rej(new Error('video took too long to open')), 20000); });
    const duration = v.duration, w = v.videoWidth, h = v.videoHeight;
    const n = Math.max(3, Math.min(10, Math.ceil(duration / 3))); const samples = [], thumbs = [];
    const c = document.createElement('canvas'); c.width = 64; c.height = Math.max(2, Math.round((64 * h) / w)); const ctx = c.getContext('2d', { willReadFrequently: true }); let prev = null;
    for (let i = 0; i < n; i++) {
      const t = (duration * (i + 0.5)) / n; v.currentTime = t;
      await new Promise((r) => { v.onseeked = r; setTimeout(r, 3000); });
      ctx.drawImage(v, 0, 0, c.width, c.height); const st = pixStats(ctx, c.width, c.height, prev); prev = st.gray;
      samples.push({ t: +t.toFixed(2), motion: st.motion, sharp: st.sharp, bright: st.bright, warm: st.warm, green: st.green }); if (i % 2 === 0) thumbs.push(thumbOf(c, 96)); onProgress?.((i + 1) / n);
    }
    return { duration, w, h, hasAudio: true, samples, thumbs, engine: 'element', note: why };
  } finally { URL.revokeObjectURL(url); v.removeAttribute('src'); v.load(); }
}

export async function analyzeImage(blob) {
  const bmp = await createImageBitmap(blob);
  // small canvas only: a 50 MP phone photo drawn at full size can run a phone out of memory
  const sc = Math.min(1, 320 / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas'); c.width = Math.max(2, Math.round(bmp.width * sc)); c.height = Math.max(2, Math.round(bmp.height * sc));
  const ctx = c.getContext('2d', { willReadFrequently: true }); ctx.drawImage(bmp, 0, 0, c.width, c.height);
  const st = pixStats(ctx, c.width, c.height, null);
  const out = { w: bmp.width, h: bmp.height, thumbs: [thumbOf(c, 120)], duration: 3, samples: [{ t: 0, motion: 0, sharp: st.sharp, bright: +st.bright.toFixed(3), warm: +st.warm.toFixed(3), green: +st.green.toFixed(3) }] }; bmp.close(); return out;
}

/** Decode any audio (song, voice, or a video's soundtrack) to an AudioBuffer (cached per id). */
export function audioBuffer(id, blob) {
  if (!audioCache.has(id)) audioCache.set(id, (async () => {
    const b = blob || (await getBlob(id));
    const ac = new (window.OfflineAudioContext || window.webkitOfflineAudioContext)(2, 44100, 44100);
    try { return await ac.decodeAudioData(await b.arrayBuffer()); }
    catch { // video containers: pull the audio track out with Mediabunny
      const input = new Input({ source: new BlobSource(b), formats: ALL_FORMATS });
      const at = await input.getPrimaryAudioTrack(); if (!at) throw new Error('no audio in this file');
      const sink = new AudioBufferSink(at); const parts = [];
      for await (const { buffer, timestamp } of sink.buffers()) parts.push({ buffer, timestamp });
      if (!parts.length) throw new Error('audio could not be decoded');
      const sr = parts[0].buffer.sampleRate, ch = parts[0].buffer.numberOfChannels, end = parts.at(-1).timestamp + parts.at(-1).buffer.duration;
      const out = new AudioBuffer({ length: Math.ceil(end * sr), sampleRate: sr, numberOfChannels: ch });
      for (const { buffer, timestamp } of parts) for (let c = 0; c < ch; c++) out.copyToChannel(buffer.getChannelData(c), c, Math.round(timestamp * sr));
      return out;
    }
  })());
  return audioCache.get(id);
}

/** Beat/section analysis of a song on the device (same DSP as the PC worker). */
export async function analyzeSong(buf) {
  const len = Math.ceil(buf.duration * SR);
  const oc = new OfflineAudioContext(1, len, SR); const s = oc.createBufferSource(); s.buffer = buf; s.connect(oc.destination); s.start();
  const mono = (await oc.startRendering()).getChannelData(0);
  await new Promise((r) => setTimeout(r, 0));
  await initDspWasm(); // Rust frame analysis (about 4x faster); falls back to JavaScript by itself
  return analyzePcm(mono, { feat: fastFeatures(mono) });
}

/** Waveform peaks for drawing (perSec points per second). */
export function peaksOf(buf, perSec = 20) {
  const d = buf.getChannelData(0), step = Math.max(1, Math.floor(buf.sampleRate / perSec)), out = new Float32Array(Math.ceil(d.length / step));
  for (let i = 0; i < out.length; i++) { let m = 0; for (let k = i * step, e = Math.min(d.length, k + step); k < e; k += 8) m = Math.max(m, Math.abs(d[k])); out[i] = m; }
  return out;
}

/**
 * Import files: store + analyse. Returns media metas. onStep(text, fraction) reports progress.
 * Bad files are reported and skipped; one broken file never stops the other eleven.
 */
/** opts.sfx: the files are sound effects (pack import): no beat analysis, tagged with category/pack. */
export async function importFiles(files, onStep = () => {}, opts = {}) {
  const out = [], errors = []; const list = [...files];
  for (let i = 0; i < list.length; i++) {
    const f = list[i], kind = kindOf(f), id = uid('m'), label = `${i + 1}/${list.length} ${f.name}`;
    const frac = (x) => onStep(label, (i + x) / list.length);
    try {
      if (kind === 'other') throw new Error('not a video, photo, audio or .cube file');
      onStep(`Copying ${label}`, i / list.length);
      await store(id, f, (x) => frac(x * 0.5));
      const blob = await getBlob(id);
      let meta = { id, kind, name: f.name, size: f.size, type: f.type, added: Date.now() };
      onStep(`Analysing ${label}`, (i + 0.5) / list.length);
      if (kind === 'video') Object.assign(meta, await analyzeVideo(blob, (x) => frac(0.5 + x * 0.5)));
      else if (kind === 'image') Object.assign(meta, await analyzeImage(blob));
      else if (kind === 'audio' && opts.sfx) { const buf = await audioBuffer(id, blob); Object.assign(meta, { duration: buf.duration, isSfx: true, category: f.category || 'other', pack: f.pack || 'My sounds' }); }
      else if (kind === 'audio') { const buf = await audioBuffer(id, blob); meta.duration = buf.duration; meta.analysis = await analyzeSong(buf); }
      else if (kind === 'lut') meta.text = await blob.text();
      // is someone talking? (decides whether the Director keeps this clip's own sound under a song)
      if (kind === 'video' && meta.hasAudio && (meta.duration || 0) <= 900) {
        try { const { speechStats, monoOf } = await import('./speech.js'); const buf = await audioBuffer(id, blob); const st = speechStats(monoOf(buf, 60), buf.sampleRate); meta.speech = st.speech; meta.speechStats = st; }
        catch (e) { meta.speech = false; console.warn('speech check skipped', f.name, e.message); }
      }
      // faces + people through the clip, for the keep-in-frame engine (framing.js); never blocks the import
      if ((kind === 'video' || kind === 'image') && opts.deferTrack) meta.trackPending = true;
      else if (kind === 'video' || kind === 'image') {
        onStep(`Finding faces and people ${label}`, (i + 0.9) / list.length);
        try { const { trackSubjects } = await import('./ai.js'); meta.track = await trackSubjects(blob, kind, meta.duration || 3); }
        catch (e) { meta.track = []; meta.trackError = e.message; console.warn('subject tracking failed', f.name, e.message); }
      }
      out.push(meta);
    } catch (e) { errors.push({ name: f.name, error: e.message }); await deleteBlob(id); }
  }
  onStep('Done', 1);
  return { media: out, errors };
}
