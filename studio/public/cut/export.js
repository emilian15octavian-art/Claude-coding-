// Export: renders every frame through the same compositor as the preview, decoding sources
// frame-accurately with Mediabunny (WebCodecs), mixes audio offline, and writes an MP4.
import { logoKey } from './brand.js';
import { Input, BlobSource, ALL_FORMATS, CanvasSink, AudioBufferSink, Output, Mp4OutputFormat, BufferTarget, CanvasSource, AudioBufferSource, getFirstEncodableVideoCodec, canEncodeAudio, QUALITY_HIGH, QUALITY_VERY_HIGH, QUALITY_MEDIUM } from 'mediabunny';
import { master, limit } from './dsp.js';
import { Compositor } from './gl.js';
import { frameAt, layout, frameSize } from './timeline.js';
import { drawOverlays } from './overlay.js';
import { getBlob, audioBuffer } from './media.js';
import { sfxBuffer, isBuiltinSfx } from './sfx.js';
import { LOOKS, lutFromFn, parseCube } from './filters.js';
import { PipRenderer, needsGpu } from './pip.js';
import { afxChain, hasAfx, voiceRanges, scheduleDuck } from './audiofx.js';
/** AAC-LC in every MP4 (v9): where the browser has no AAC encoder, register mediabunny's own FFmpeg-AAC WASM encoder (MPL-2.0). */
let aacReady = null;
export function ensureAac() {
  return (aacReady ||= (async () => { if (await canEncodeAudio('aac')) return 'native'; const { registerAacEncoder } = await import('@mediabunny/aac-encoder'); registerAacEncoder(); return 'wasm'; })().catch((e) => { aacReady = null; console.warn('AAC encoder unavailable', e.message); return 'none'; }));
}

const SR = 48000;

/** Decode just [from, to) of a media file's audio (works for 60-minute videos). */
async function audioRange(mediaId, from, to) {
  const input = new Input({ source: new BlobSource(await getBlob(mediaId)), formats: ALL_FORMATS });
  try {
    const at = await input.getPrimaryAudioTrack(); if (!at) return null;
    const sink = new AudioBufferSink(at); const parts = [];
    for await (const { buffer, timestamp } of sink.buffers(from, to)) parts.push({ buffer, timestamp });
    if (!parts.length) return null;
    const sr = parts[0].buffer.sampleRate, ch = Math.min(2, parts[0].buffer.numberOfChannels);
    const out = new AudioBuffer({ length: Math.max(1, Math.ceil((to - from) * sr)), sampleRate: sr, numberOfChannels: ch });
    for (const { buffer, timestamp } of parts) {
      const off = Math.round((timestamp - from) * sr);
      for (let c = 0; c < ch; c++) { let d = buffer.getChannelData(Math.min(c, buffer.numberOfChannels - 1)); let o = off; if (o < 0) { d = d.subarray(-o); o = 0; } if (o < out.length) out.copyToChannel(d.subarray(0, out.length - o), c, o); }
    }
    return out;
  } finally { input.dispose?.(); }
}

/** Mix the whole soundtrack offline (song, SFX, voice, clip sound). */
export async function mixAudio(p, duration, onStep = () => {}) {
  const oc = new OfflineAudioContext(2, Math.max(1, Math.ceil(duration * SR)), SR);
  const L = layout(p); const ducks = p.duck?.on ? voiceRanges(p, L) : [];
  for (const a of p.audio) {
    if (a.mute) continue;
    const buf = a.kind === 'sfx' && isBuiltinSfx(a.sfx) ? await sfxBuffer(a.sfx) : await audioBuffer(a.media || a.sfx).catch(() => null);
    if (!buf) continue;
    const s = oc.createBufferSource(); s.buffer = buf; const g = oc.createGain(); const v = a.vol ?? 1; g.gain.value = v;
    const inP = a.in || 0, outP = a.out ?? buf.duration, end = Math.min(duration, a.start + (outP - inP));
    if (a.fadeIn) { g.gain.setValueAtTime(0, a.start); g.gain.linearRampToValueAtTime(v, a.start + a.fadeIn); }
    if (a.fadeOut && end - a.fadeOut > a.start) { g.gain.setValueAtTime(v, end - a.fadeOut); g.gain.linearRampToValueAtTime(0, end); }
    let tail = s.connect(g);
    if (hasAfx(a)) { const ch = afxChain(oc, a.afx); tail.connect(ch.input); tail = ch.output; }
    if (a.kind === 'music' && ducks.length) { const dg = oc.createGain(); scheduleDuck(dg.gain, ducks, 1, p.duck.level ?? 0.3, 0, 0); tail = tail.connect(dg); }
    tail.connect(oc.destination); s.start(a.start, inP, Math.max(0.01, outP - inP));
  }
  // original clip sound
  for (let i = 0; i < p.video.length; i++) {
    const c = p.video[i], m = p.media[c.media];
    if (!m || m.kind !== 'video' || !(c.vol > 0) || m.hasAudio === false || c.freeze) continue;
    onStep(`Clip sound ${i + 1}/${p.video.length}`);
    const buf = await audioRange(c.media, c.in, c.out).catch(() => null); if (!buf) continue;
    if (c.reverse) for (let ch = 0; ch < buf.numberOfChannels; ch++) buf.getChannelData(ch).reverse();
    const s = oc.createBufferSource(); s.buffer = buf; s.playbackRate.value = c.speed || 1;
    const g = oc.createGain(); g.gain.value = c.vol; const st = L.starts[i], d = (c.out - c.in) / (c.speed || 1);
    g.gain.setValueAtTime(0, st); g.gain.linearRampToValueAtTime(c.vol, st + 0.03); g.gain.setValueAtTime(c.vol, Math.max(st + 0.03, st + d - 0.05)); g.gain.linearRampToValueAtTime(0, st + d);
    s.connect(g).connect(oc.destination); s.start(st);
  }
  // overlay video layers with sound up
  for (const st of p.stickers || []) {
    if (st.kind !== 'video' || !(st.vol > 0) || st.hidden) continue; const m = p.media[st.media]; if (!m || m.hasAudio === false) continue;
    const sp = st.speed || 1, len = Math.min(st.end, duration) - st.start; if (len <= 0) continue;
    const buf = await audioRange(st.media, st.in || 0, (st.in || 0) + len * sp).catch(() => null); if (!buf) continue;
    const s = oc.createBufferSource(); s.buffer = buf; s.playbackRate.value = sp; const g = oc.createGain(); g.gain.value = st.vol;
    s.connect(g).connect(oc.destination); s.start(st.start);
  }
  const out = await oc.startRendering();
  // mastering: loudness to the target (default -14 LUFS, up to +12 dB or any amount down), then a
  // look-ahead limiter holds peaks at -1 dBFS without squashing the whole mix
  const chans = Array.from({ length: out.numberOfChannels }, (_, c) => out.getChannelData(c));
  const target = p.loudness ?? -14;
  if (target) Object.assign(out, master(chans, out.sampleRate, target)); else limit(chans, out.sampleRate);
  return out;
}

/**
 * Export the project. opts: { res, fps, quality: 'medium'|'high'|'max', onProgress(frac, text), signal }
 * Returns { blob, w, h, codec, seconds }.
 */
export async function exportVideo(p, opts = {}) {
  const t0 = performance.now(); const prog = opts.onProgress || (() => {});
  const [W, H] = frameSize(p.aspect, opts.res || p.res || 1080); const fps = opts.fps || p.fps || 30;
  const { duration } = layout(p); const frames = Math.max(1, Math.round(duration * fps));
  const codec = await getFirstEncodableVideoCodec(['avc', 'hevc', 'vp9', 'av1'], { width: W, height: H });
  if (!codec) throw new Error(`This device cannot encode ${W}x${H} video: try a lower resolution`);
  const glc = document.createElement('canvas'); const comp = new Compositor(glc); comp.resize(W, H);
  const pipR = new PipRenderer();
  for (const lut of opts.luts || []) try { const cube = parseCube(lut.text); comp.setLut(lut.id, cube); pipR.setLut(lut.id, cube); } catch { /* skip bad */ }
  const out = document.createElement('canvas'); out.width = W; out.height = H; const ctx = out.getContext('2d');
  const images = new Map(opts.images || []);
  if (!images.has('logo')) { const logo = new Image(); logo.src = 'brand/logo-white.png'; await logo.decode().catch(() => {}); if (logo.naturalWidth) images.set('logo', logo); }
  for (const s of p.stickers) if (s.kind === 'logo' && s.src && !images.has(logoKey(s))) { const im = new Image(); im.src = s.src; await im.decode().catch(() => {}); if (im.naturalWidth) images.set(logoKey(s), im); }
  for (const m of Object.values(p.media)) if (m.kind === 'image' && !images.has(m.id)) images.set(m.id, await createImageBitmap(await getBlob(m.id)));
  for (const s of p.stickers) if (s.kind === 'image' && s.media && !images.has(s.media)) images.set(s.media, await createImageBitmap(await getBlob(s.media)).catch(() => null));

  // plan: which source time each clip needs on every frame it is visible
  const L = layout(p); const plan = new Map(); const frameInfo = [];
  for (let i = 0; i < frames; i++) {
    const f = frameAt(p, i / fps, L); frameInfo.push(f);
    for (const l of f.layers) { if (!plan.has(l.idx)) plan.set(l.idx, []); plan.get(l.idx).push(l.srcT); }
  }
  // decoders per clip (lazy), canvas-sized to cover the output
  const iters = new Map(); const inputs = [];
  const iterFor = async (idx) => {
    if (iters.has(idx)) return iters.get(idx);
    const c = p.video[idx], m = p.media[c.media]; let it = null;
    if (m.kind === 'video') {
      const input = new Input({ source: new BlobSource(await getBlob(m.id)), formats: ALL_FORMATS }); inputs.push(input);
      const vt = await input.getPrimaryVideoTrack();
      if (vt && (await vt.canDecode())) {
        const k = Math.min(1, Math.max(W / vt.displayWidth, H / vt.displayHeight) * Math.max(1, c.scale || 1) * 1.15);
        const sink = new CanvasSink(vt, { width: Math.max(2, Math.round((vt.displayWidth * k) / 2) * 2), height: Math.max(2, Math.round((vt.displayHeight * k) / 2) * 2), fit: 'fill', poolSize: 2 });
        it = sink.canvasesAtTimestamps(plan.get(idx).map((t) => Math.min(t, (m.duration || 1e9) - 0.001)))[Symbol.asyncIterator]();
      } else it = elementIter(await getBlob(m.id), plan.get(idx));
    }
    iters.set(idx, it); return it;
  };
  // overlay video layers: one frame-accurate decoder per layer, frames pulled in output order
  const pipIters = new Map(); const pipCur = new Map();
  for (const st of p.stickers || []) {
    if (st.kind !== 'video' || st.hidden) continue; const m = p.media[st.media]; if (!m) continue;
    const times = []; for (let i = 0; i < frames; i++) { const t = i / fps; if (t >= st.start && t <= st.end) times.push(Math.min((st.in || 0) + (t - st.start) * (st.speed || 1), (m.duration || 1e9) - 0.001)); }
    if (!times.length) continue;
    const input = new Input({ source: new BlobSource(await getBlob(m.id)), formats: ALL_FORMATS }); inputs.push(input);
    const vt = await input.getPrimaryVideoTrack();
    if (vt && (await vt.canDecode())) { const k = Math.min(1, 1280 / Math.max(vt.displayWidth, vt.displayHeight)); const sink = new CanvasSink(vt, { width: Math.max(2, Math.round((vt.displayWidth * k) / 2) * 2), height: Math.max(2, Math.round((vt.displayHeight * k) / 2) * 2), fit: 'fill', poolSize: 2 }); pipIters.set(st.id, sink.canvasesAtTimestamps(times)[Symbol.asyncIterator]()); }
    else pipIters.set(st.id, elementIter(await getBlob(m.id), times));
  }
  const pipFn = (st, t) => { const src = st.kind === 'video' ? pipCur.get(st.id) : images.get(st.kind === 'logo' ? logoKey(st) : st.media); if (!src) return null; return needsGpu(st) ? pipR.render(st, src, t) : src; };
  const vcodecQuality = { medium: QUALITY_MEDIUM, high: QUALITY_HIGH, max: QUALITY_VERY_HIGH }[opts.quality || 'high'];
  const output = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target: new BufferTarget() });
  const vsrc = new CanvasSource(out, { codec, quality: vcodecQuality, keyFrameInterval: 2 });
  output.addVideoTrack(vsrc, { frameRate: fps });
  let asrc = null; const hasAudio = p.audio.some((a) => !a.mute) || p.video.some((c) => c.vol > 0);
  if (hasAudio) { await ensureAac(); const ac = (await canEncodeAudio('aac')) ? 'aac' : (await canEncodeAudio('opus')) ? 'opus' : null; if (ac) { asrc = new AudioBufferSource({ codec: ac, bitrate: 192e3 }); output.addAudioTrack(asrc); } }
  await output.start();
  const trProgs = new Map();
  try {
    for (let i = 0; i < frames; i++) {
      if (opts.signal?.aborted) throw new Error('Export cancelled');
      const t = i / fps, f = frameInfo[i];
      const srcs = [];
      for (const l of f.layers) {
        const m = p.media[l.media];
        if (m.kind === 'image') { srcs.push(images.get(m.id)); continue; }
        const it = await iterFor(l.idx); const r = it ? await it.next() : { value: null };
        srcs.push(r.value?.canvas || r.value || null);
      }
      if (f.transition) {
        if (!trProgs.has(f.transition.name)) trProgs.set(f.transition.name, await comp.transitionProgram(f.transition.name).catch(() => null));
        comp.clear(0); comp.clear(1);
        comp.drawSource(srcs[0], f.layers[0].params, 0); comp.drawSource(srcs[1], f.layers[1].params, 1);
        comp.drawTransition(trProgs.get(f.transition.name), f.transition.progress, f.transition.params);
      } else { comp.clear(null); if (f.layers[0]) comp.drawSource(srcs[0], f.layers[0].params, null); }
      ctx.drawImage(glc, 0, 0, W, H);
      for (const st of p.stickers || []) { const it = pipIters.get(st.id); if (it && t >= st.start && t <= st.end) { const r = await it.next(); pipCur.set(st.id, r.value?.canvas || r.value || null); } }
      drawOverlays(ctx, W, H, p, t, images, { pip: pipFn });
      await vsrc.add(t, 1 / fps);
      if (i % 5 === 0) prog((i / frames) * (asrc ? 0.9 : 1), `Rendering ${i + 1}/${frames} frames`);
    }
    vsrc.close();
    if (asrc) { prog(0.92, 'Mixing sound'); const mix = await mixAudio(p, duration, (s) => prog(0.93, s)); await asrc.add(mix); asrc.close(); }
    prog(0.98, 'Writing MP4');
    await output.finalize();
  } catch (e) { await output.cancel().catch(() => {}); throw e; }
  finally { for (const inp of inputs) inp.dispose?.(); }
  const blob = new Blob([output.target.buffer], { type: 'video/mp4' });
  prog(1, 'Done');
  return { blob, w: W, h: H, codec, seconds: (performance.now() - t0) / 1000, duration };
}

/** Fallback decoder: seek a <video> per frame (slower, works for any format the WebView plays). */
async function* elementIterGen(blob, times) {
  const url = URL.createObjectURL(blob); const v = document.createElement('video'); v.muted = true; v.src = url; v.preload = 'auto';
  await new Promise((r, j) => { v.onloadeddata = r; v.onerror = () => j(new Error('cannot open a clip for export')); });
  try { for (const t of times) { v.currentTime = t; await new Promise((r) => { v.onseeked = r; setTimeout(r, 1500); }); yield v; } }
  finally { URL.revokeObjectURL(url); }
}
function elementIter(blob, times) { return elementIterGen(blob, times)[Symbol.asyncIterator](); }

/** Save or share the file: Android app -> Documents/BD316 Studio (+ share sheet); browser -> download. */
export async function saveVideo(blob, name) {
  const Cap = window.Capacitor; const fname = name.replace(/[^\w\- .]/g, '_');
  const FS = Cap?.Plugins?.Filesystem;
  if (Cap?.isNativePlatform?.() && FS) {
    const write = async (directory, path) => {
      const chunk = 3 * 1024 * 1024;
      for (let off = 0; off < blob.size; off += chunk) {
        const b64 = await blobToB64(blob.slice(off, off + chunk));
        if (off === 0) await FS.writeFile({ path, data: b64, directory, recursive: true });
        else await FS.appendFile({ path, data: b64, directory });
      }
      return (await FS.getUri({ path, directory })).uri;
    };
    try { return { where: `Documents/BD316 Studio/${fname}`, uri: await write('DOCUMENTS', `BD316 Studio/${fname}`) }; }
    catch (e) { console.warn('Documents not writable, keeping the video in the app', e.message); return { where: 'the app (use Share to save it to Gallery)', uri: await write('DATA', `exports/${fname}`) }; }
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = fname; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  return { where: 'Downloads', uri: null };
}
export async function shareVideo(uri, title) {
  const Share = window.Capacitor?.Plugins?.Share;
  if (Share && uri) { await Share.share({ title, url: uri, dialogTitle: 'Post or save' }); return true; }
  return false;
}
function blobToB64(b) { return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1]); r.onerror = rej; r.readAsDataURL(b); }); }
