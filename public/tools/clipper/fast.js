/* Clipper Studio — fast engine.
   Uses the browser's own (usually hardware) video decoder and encoder through Mediabunny (open source, MPL-2.0,
   vendor/mediabunny.min.mjs) instead of the software encoder in ffmpeg.wasm. What that changes:
   - speed: clips render several times faster, close to real time or better on a phone;
   - memory: the video is read from disk in small pieces (never copied whole into memory), and the 30 MB
     ffmpeg engine is not loaded at all;
   - smoothness: captions, hook, zoom and progress bar are drawn per frame on a canvas (no stack of image inputs).
   Anything this engine cannot do on a given browser or file throws, and clipper.js falls back to ffmpeg.wasm. */
(() => {
  let MB = null;
  const HERE = document.currentScript?.src || location.href;
  const lib = async () => (MB ??= await import(new URL('vendor/mediabunny.min.mjs', HERE).href));

  // Can this browser encode H.264 itself? (Needs a secure page and WebCodecs.)
  let okCache = null;
  async function available() {
    if (okCache != null) return okCache;
    try {
      if (!window.isSecureContext || typeof VideoEncoder === 'undefined' || typeof VideoDecoder === 'undefined' || typeof OffscreenCanvas === 'undefined') return (okCache = false);
      const tries = ['avc1.640028', 'avc1.4d0028', 'avc1.42001f'];
      for (const codec of tries) { const s = await VideoEncoder.isConfigSupported({ codec, width: 720, height: 1280, bitrate: 3e6, framerate: 30 }); if (s.supported) return (okCache = true); }
      return (okCache = false);
    } catch { return (okCache = false); }
  }

  // Open a file without reading it: only the index and the parts that are asked for are read from disk.
  async function open(file) {
    const M = await lib();
    const input = new M.Input({ source: new M.BlobSource(file), formats: M.ALL_FORMATS });
    const [video, audio] = await Promise.all([input.getPrimaryVideoTrack(), input.getPrimaryAudioTrack()]);
    if (!video) throw new Error('no video track');
    if (!(await video.canDecode())) throw new Error('this browser cannot decode the video in this file');
    const duration = await input.computeDuration();
    return { file, input, video, audio, duration, audioOk: audio ? await audio.canDecode().catch(() => false) : false };
  }

  // Loudness envelope of the whole sound track, streamed: one number per `hop` seconds, constant memory.
  async function envelope(h, hop, onProgress) {
    if (!h.audio || !h.audioOk) return null;
    const M = await lib();
    const sink = new M.AudioSampleSink(h.audio);
    const n = Math.max(1, Math.ceil(h.duration / hop)), sum = new Float64Array(n), cnt = new Uint32Array(n);
    let buf = new Float32Array(0), seen = 0;
    for await (const s of sink.samples()) {
      try {
        const frames = s.numberOfFrames; if (buf.length < frames) buf = new Float32Array(frames);
        s.copyTo(buf, { planeIndex: 0, format: 'f32-planar' });
        const sr = s.sampleRate, t0 = s.timestamp;
        // 1 sample in 4 is plenty for loudness and 4x cheaper
        for (let i = 0; i < frames; i += 4) { const k = Math.floor((t0 + i / sr) / hop); if (k >= 0 && k < n) { sum[k] += buf[i] * buf[i]; cnt[k]++; } }
        if (onProgress && (++seen & 255) === 0) onProgress(Math.min(1, t0 / h.duration));
      } finally { s.close(); }
    }
    const env = new Float32Array(n); for (let k = 0; k < n; k++) env[k] = cnt[k] ? Math.sqrt(sum[k] / cnt[k]) : 0;
    return env;
  }

  // The sound of one clip as 16 kHz mono samples (what the speech model wants).
  async function clipAudio16k(h, start, len) {
    if (!h.audio || !h.audioOk) throw new Error('no decodable sound');
    const M = await lib();
    const sink = new M.AudioBufferSink(h.audio);
    const ctx = new OfflineAudioContext(1, Math.max(1, Math.ceil(len * 16000)), 16000);
    for await (const { buffer, timestamp } of sink.buffers(start, start + len)) {
      const src = ctx.createBufferSource(); src.buffer = buffer; src.connect(ctx.destination);
      const at = timestamp - start; if (at >= 0) src.start(at); else src.start(0, -at);
    }
    return (await ctx.startRendering()).getChannelData(0);
  }

  // Pre-drawn layers for the lo-fi look: 3 grain frames (cycled), scanlines every 4 px, a dark vignette.
  function lofiLayers(W, H) {
    const gw = Math.max(2, W >> 1), gh = Math.max(2, H >> 1);
    const grain = [0, 1, 2].map((k) => {
      const c = new OffscreenCanvas(gw, gh), x = c.getContext('2d'), im = x.createImageData(gw, gh);
      let r = 2463534242 + k * 977;
      for (let i = 0; i < im.data.length; i += 4) { r ^= r << 13; r ^= r >>> 17; r ^= r << 5; const v = 128 + (((r >>> 0) % 70) - 35); im.data[i] = im.data[i + 1] = im.data[i + 2] = v; im.data[i + 3] = 255; }
      x.putImageData(im, 0, 0); return c;
    });
    const lines = new OffscreenCanvas(W, H), lx = lines.getContext('2d');
    lx.fillStyle = '#fff'; lx.fillRect(0, 0, W, H); lx.fillStyle = 'rgba(0,0,0,0.16)';
    for (let y = 0; y < H; y += 4) lx.fillRect(0, y, W, 1);
    const vignette = new OffscreenCanvas(W, H), vx = vignette.getContext('2d');
    const gr = vx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.max(W, H) * 0.75);
    gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,0.55)'); vx.fillStyle = gr; vx.fillRect(0, 0, W, H);
    return { grain, lines, vignette };
  }

  /* Render one clip. o = { start, len, P:{w,h}, fit:'fill'|'blur', fx, punch, bar, hook:canvas|null, hookSecs,
     captions:[{ from, to, canvas }], capY:(canvasHeight)=>y, kbps, onProgress }. Returns an MP4 Blob. */
  async function render(h, o) {
    const M = await lib();
    const { w: W, h: H } = o.P;
    const cv = new OffscreenCanvas(W, H), g = cv.getContext('2d', { alpha: false });
    const small = o.fit === 'blur' ? new OffscreenCanvas(Math.max(2, W >> 4), Math.max(2, H >> 4)) : null, sg = small?.getContext('2d', { alpha: false });
    let t0 = null, ci = 0;
    const caps = o.captions || [];
    const lofi = o.look === 'lofi' ? lofiLayers(W, H) : null;
    const process = (sample) => {
      if (t0 == null) t0 = sample.timestamp;
      const t = Math.max(0, sample.timestamp - t0), sw = sample.displayWidth, sh = sample.displayHeight;
      const zoom = o.punch ? Math.min(1.08, 1 + 0.018 * t) : 1; // the same slow push-in as the ffmpeg engine
      g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
      if (small) {
        // whole picture over a blurred copy of itself: shrink to 1/16 and stretch back = a cheap, even blur
        const s0 = Math.max(small.width / sw, small.height / sh); sample.draw(sg, (small.width - sw * s0) / 2, (small.height - sh * s0) / 2, sw * s0, sh * s0);
        g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'low'; g.drawImage(small, 0, 0, W, H);
        g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(0, 0, W, H);
        const s = Math.min(W / sw, H / sh) * zoom; g.imageSmoothingQuality = 'high'; sample.draw(g, (W - sw * s) / 2, (H - sh * s) / 2, sw * s, sh * s);
      } else {
        const s = Math.max(W / sw, H / sh) * zoom, dw = sw * s, dh = sh * s;
        g.imageSmoothingQuality = 'high'; sample.draw(g, -(dw - W) * Math.min(1, Math.max(0, o.fx ?? 0.5)), -(dh - H) / 2, dw, dh);
      }
      if (lofi) { // the camcorder look (same idea as LOOKS.lofi in build.js): fringe, grain, scanlines, vignette
        g.globalCompositeOperation = 'screen'; g.globalAlpha = 0.16; g.drawImage(cv, 3, 0); g.drawImage(cv, -3, 0);
        g.globalCompositeOperation = 'overlay'; g.globalAlpha = 0.5; g.drawImage(lofi.grain[Math.floor(t * 24) % lofi.grain.length], 0, 0, W, H);
        g.globalCompositeOperation = 'multiply'; g.globalAlpha = 1; g.drawImage(lofi.lines, 0, 0);
        g.globalCompositeOperation = 'source-over'; g.drawImage(lofi.vignette, 0, 0);
      }
      if (o.hook && t < (o.hookSecs ?? 4)) g.drawImage(o.hook, (W - o.hook.width) / 2, H * 0.09);
      while (ci < caps.length && t >= caps[ci].to) ci++;
      const c = caps[ci];
      if (c && t >= c.from) {
        // a short pop when a caption appears: starts at 94% size and settles in 90 ms
        const k = Math.min(1, (t - c.from) / 0.09), sc = 0.94 + 0.06 * k, cw = c.canvas.width * sc, ch = c.canvas.height * sc;
        g.drawImage(c.canvas, (W - cw) / 2, o.capY(c.canvas.height) + (c.canvas.height - ch) / 2, cw, ch);
      }
      if (o.bar) { const bh = Math.max(2, Math.round(H * 0.008)); g.fillStyle = '#e5383b'; g.fillRect(0, H - bh, W * Math.min(1, t / o.len), bh); }
      return cv;
    };
    const input = new M.Input({ source: new M.BlobSource(h.file), formats: M.ALL_FORMATS });
    const output = new M.Output({ format: new M.Mp4OutputFormat({ fastStart: 'in-memory' }), target: new M.BufferTarget() });
    const conv = await M.Conversion.init({
      input, output, tracks: 'primary',
      trim: { start: o.start, end: Math.min(h.duration, o.start + o.len) },
      video: { codec: 'avc', frameRate: 30, bitrate: Math.round((o.kbps || 3500) * 1000), keyFrameInterval: 2, forceTranscode: true, allowTransformationMetadata: false, process, processedWidth: W, processedHeight: H },
      // Sound: copied untouched when it is already AAC (no re-encode: faster, no quality loss). Other sound codecs are
      // converted to AAC where the browser can encode it; if it cannot, the compatibility engine takes over.
      audio: { codec: 'aac' },
      showWarnings: false,
    });
    const lost = (conv.discardedTracks || []).filter((d) => d.reason !== 'discarded_by_user');
    if (!conv.isValid || lost.some((d) => d.track === undefined || d.track.type === 'video') || (h.audio && lost.some((d) => d.track.type === 'audio'))) {
      try { await conv.cancel?.(); } catch {}
      throw new Error(`fast engine cannot convert this file here (${lost.map((d) => `${d.track?.type}: ${d.reason}`).join(', ') || 'invalid'})`);
    }
    if (o.onProgress) conv.onProgress = (p) => o.onProgress(p);
    o.cancelRef && (o.cancelRef.cancel = () => conv.cancel().catch(() => {}));
    await conv.execute();
    const buf = output.target.buffer;
    if (!buf || buf.byteLength < 2000) throw new Error('fast engine produced an empty file');
    return new Blob([buf], { type: 'video/mp4' });
  }

  window.ClipFast = { available, open, envelope, clipAudio16k, render };
})();
