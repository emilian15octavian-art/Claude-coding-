/* Clipper Studio: in-browser video clipping.
   Flow: video -> ranked moments (score + reasons) -> style -> clips with word-by-word captions, post text and scheduling.
   Everything heavy runs locally (ffmpeg.wasm + a local speech model). The video is only uploaded if you press Schedule. */
(() => {
  const $ = (id) => document.getElementById(id);
  const B = window.ClipBuild;
  const fmt = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const even = (n) => Math.max(2, Math.round(n / 2) * 2);

  let file = null, dur = 0, ffmpeg = null, cancelled = false, moments = [], clips = [], slot = 0;
  // Two engines. FAST: the browser's own (hardware) video encoder via Mediabunny, reading the file in pieces.
  // COMPAT: ffmpeg.wasm, slower but works everywhere. The fast one is tried first; any failure falls back.
  let fast = null;            // null = not tried yet, false = not usable for this file/browser, object = open handle
  let ffSrc = null, ffFor = null, cancelRef = {};
  const forceCompat = new URLSearchParams(location.search).get('engine') === 'ffmpeg';
  async function fastHandle() {
    if (forceCompat || $('engine').value === 'compat' || !window.ClipFast) return null;
    if (fast === null) { try { fast = (await ClipFast.available()) ? await ClipFast.open(file) : false; } catch { fast = false; } }
    if (fast && (!dur || !isFinite(dur))) dur = fast.duration;
    return fast || null;
  }

  // Platform export presets (at 1080p) and the caption margin from the bottom (room for the app's buttons).
  const PRESETS = {
    reel:   { w: 1080, h: 1920, marginV: 0.2,  name: 'Reels/TikTok/Shorts' },
    feed:   { w: 1080, h: 1350, marginV: 0.09, name: 'Instagram feed' },
    square: { w: 1080, h: 1080, marginV: 0.08, name: 'Square' },
    wide:   { w: 1920, h: 1080, marginV: 0.07, name: 'Landscape' },
  };
  // Caption looks. size is a share of the frame width; words/chars set how much text is on screen at once: never more
  // than 3 words (rule from the video-captions skill: 2-3 words a screen read best on a phone).
  const CAPS = {
    karaoke: { size: 0.068, upper: true,  words: 3, chars: 18, hi: '#ffe14d', stroke: 0.011, perWord: true },
    box:     { size: 0.062, upper: true,  words: 3, chars: 18, hi: '#ffffff', box: '#e5383b', stroke: 0.009, perWord: true },
    pop:     { size: 0.11,  upper: true,  words: 1, chars: 14, hi: '#ffe14d', stroke: 0.014, perWord: true },
    clean:   { size: 0.05,  upper: false, words: 3, chars: 22, band: true, stroke: 0, perWord: false },
    lyric:   { size: 0.075, upper: true,  words: 3, chars: 20, stroke: 0.011, perWord: false },
  };
  const FONT = (px, w = 900) => `${w} ${px}px Inter, "Arial Black", "Helvetica Neue", system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`;

  // ---------- text rendering (canvas -> PNG): no fonts needed inside ffmpeg ----------
  // Draws a caption phrase; the word at index `active` is highlighted. Returns a canvas.
  function captionCanvas(words, active, S, W) {
    const size = Math.round(W * S.size), pad = Math.round(size * 0.45), lineH = Math.round(size * 1.22), maxW = W - pad * 2;
    const c = document.createElement('canvas'); let g = c.getContext('2d'); g.font = FONT(size);
    const toks = words.map((w) => String(w).trim()).filter(Boolean).map((w) => (S.upper ? w.toUpperCase() : w));
    const sp = g.measureText(' ').width;
    const lines = []; let cur = [], cw = 0;
    toks.forEach((t, i) => { const w = g.measureText(t).width; if (cur.length && cw + sp + w > maxW) { lines.push({ items: cur, w: cw }); cur = []; cw = 0; } cw += (cur.length ? sp : 0) + w; cur.push({ t, i, w }); });
    if (cur.length) lines.push({ items: cur, w: cw });
    c.width = W; c.height = lines.length * lineH + pad * 2;
    g = c.getContext('2d'); g.font = FONT(size); g.textAlign = 'left'; g.textBaseline = 'middle'; g.lineJoin = 'round';
    lines.forEach((ln, li) => {
      // centre on the visible ink (the measured advance width includes side bearings and stray spaces/punctuation)
      const m = g.measureText(ln.items.map((it) => it.t).join(' '));
      const inkL = Number.isFinite(m.actualBoundingBoxLeft) ? m.actualBoundingBoxLeft : 0, inkR = Number.isFinite(m.actualBoundingBoxRight) ? m.actualBoundingBoxRight : ln.w;
      const y = pad + li * lineH + lineH / 2; let x = (W - (inkL + inkR)) / 2 + inkL;
      if (S.band) { g.fillStyle = 'rgba(0,0,0,0.6)'; rr(g, x - pad * 0.6, y - lineH / 2 + 3, ln.w + pad * 1.2, lineH - 6, size * 0.25); }
      for (const it of ln.items) {
        const on = it.i === active;
        if (on && S.box) { g.fillStyle = S.box; rr(g, x - size * 0.14, y - lineH / 2 + 2, it.w + size * 0.28, lineH - 4, size * 0.2); }
        if (S.stroke) { g.lineWidth = Math.max(2, W * S.stroke); g.strokeStyle = '#000'; g.strokeText(it.t, x, y); }
        g.fillStyle = on && S.hi ? S.hi : '#fff'; g.fillText(it.t, x, y);
        x += it.w + sp;
      }
    });
    return c;
  }
  function rr(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); g.fill(); }
  const pngBytes = async (c) => new Uint8Array(await (await new Promise((res) => c.toBlob(res, 'image/png'))).arrayBuffer());
  const HOOK_STYLE = { size: 0.06, upper: true, stroke: 0.01 };

  // Live preview of the chosen caption style
  function demo() {
    const cv = $('capdemo'), g = cv.getContext('2d'); g.clearRect(0, 0, cv.width, cv.height);
    const S = CAPS[$('capstyle').value]; document.querySelectorAll('.caplang').forEach((e) => { e.hidden = !S; });
    if (!S) { g.fillStyle = '#a0a0a8'; g.font = '600 20px system-ui, sans-serif'; g.textAlign = 'center'; g.fillText('No captions', cv.width / 2, cv.height / 2); return; }
    const sample = S.words === 1 ? ['Listen'] : ['We', 'wrote', 'this'].concat(S.words > 3 ? ['after', 'work'] : []);
    const c = captionCanvas(sample.slice(0, S.words), S.perWord ? Math.min(1, S.words - 1) : -1, S, cv.width);
    g.drawImage(c, 0, Math.max(0, (cv.height - c.height) / 2));
  }

  // ---------- pick a file ----------
  const drop = $('drop'), fileInput = $('file'), preview = $('preview');
  const step = (n) => { for (let i = 1; i <= 4; i++) $('st' + i).classList.toggle('on', i <= n); };
  const onFile = (f) => {
    if (!f) return;
    if (!f.type.startsWith('video/') && !/\.(mp4|mov|webm|mkv|avi|m4v|3gp|flv|wmv|mpg|mpeg|ts)$/i.test(f.name)) { $('meta').textContent = 'That does not look like a video file.'; return; }
    file = f; cancelled = false; dur = 0; moments = []; fast = null; probe = null;
    $('pick').hidden = true; $('style').hidden = true;
    $('droptext').textContent = f.name;
    try { preview.src = URL.createObjectURL(f); preview.hidden = false; } catch {}
    const mb = f.size / 1048576;
    const ready = () => {
      $('opts').hidden = false; step(1);
      const warn = $('sizewarn');
      warn.hidden = mb < 150; warn.textContent = mb >= 150 ? `⚠️ This video is ${mb.toFixed(0)} MB. Big files can run out of memory on a phone — if it stalls, use a computer or trim the video first. Fewer, shorter clips help.` : '';
    };
    preview.onloadedmetadata = () => { dur = preview.duration || 0; $('meta').textContent = `${f.name} · ${dur ? fmt(dur) + ' · ' : ''}${mb.toFixed(0)} MB`; ready(); };
    preview.onerror = () => { preview.hidden = true; $('meta').textContent = `${f.name} · ${mb.toFixed(0)} MB · the browser can't preview this format, but it will still be processed.`; ready(); };
    setTimeout(() => { if ($('opts').hidden) { $('meta').textContent = `${f.name} · ${mb.toFixed(0)} MB`; ready(); } }, 2500); // safety net
  };
  fileInput.addEventListener('change', (e) => onFile(e.target.files[0]));
  ['dragenter', 'dragover'].forEach((e) => drop.addEventListener(e, (ev) => { ev.preventDefault(); drop.classList.add('over'); }));
  ['dragleave', 'drop'].forEach((e) => drop.addEventListener(e, (ev) => { ev.preventDefault(); drop.classList.remove('over'); }));
  drop.addEventListener('drop', (ev) => onFile(ev.dataTransfer.files[0]));
  $('capstyle').addEventListener('change', demo); demo();
  // Phones and low-memory devices default to 720p (much faster in the browser); computers to 1080p.
  $('quality').value = (/Android|iPhone|iPad|Mobile/i.test(navigator.userAgent) || (navigator.deviceMemory && navigator.deviceMemory <= 4)) ? '720' : '1080';
  { const d = new Date(Date.now() + 864e5); d.setHours(19, 0, 0, 0); $('when').value = new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 16); }

  // ---------- progress ----------
  const setPhase = (t) => { $('phase').textContent = t; };
  const setFill = (p) => { $('fill').style.width = `${Math.round(p * 100)}%`; };
  const log = (t) => { $('plog').textContent = t; };
  $('cancel').addEventListener('click', () => { cancelled = true; log('Stopping…'); try { cancelRef.cancel?.(); } catch {} });

  // ---------- 1. analyse: loudness envelope -> ranked, snapped moments ----------
  const HOP = 0.25;
  const rms = (ch, sr) => { const win = Math.max(1, Math.floor(sr * HOP)), env = new Float32Array(Math.floor(ch.length / win)); for (let k = 0; k < env.length; k++) { let t = 0; const o = k * win; for (let x = 0; x < win; x++) t += ch[o + x] * ch[o + x]; env[k] = Math.sqrt(t / win); } return env; };
  // Loudness of the whole video, cheapest way first:
  // 1) fast engine: decoded in a stream, constant memory; 2) small files: the browser's audio decoder;
  // 3) anything else: ffmpeg pulls out a tiny 4 kHz mono track (works for every format, never loads the video into memory).
  async function envelope(h, note) {
    if (h) { try { const env = await ClipFast.envelope(h, HOP, (p) => note(`Listening… ${Math.round(p * 100)}%`)); if (env && env.length) return env; } catch { /* next way */ } }
    if (file.size < 120 * 1048576) {
      const ac = new (window.AudioContext || window.webkitAudioContext)();
      try { const audio = await ac.decodeAudioData(await file.arrayBuffer()); if (!dur) dur = audio.duration; return rms(audio.getChannelData(0), audio.sampleRate); } catch { /* next way */ } finally { try { ac.close(); } catch {} }
    }
    try {
      note('Listening (compatibility engine)…');
      const f = await loadFfmpeg(), src = await ffInput(f);
      await f.exec(['-i', src, '-vn', '-ac', '1', '-ar', '4000', '-f', 'f32le', 'env.pcm']);
      const raw = await f.readFile('env.pcm'); try { await f.deleteFile('env.pcm'); } catch {}
      return rms(new Float32Array(raw.buffer, raw.byteOffset, Math.floor(raw.byteLength / 4)), 4000);
    } catch { return null; }
  }
  function evenMoments(len, want) {
    const fit = Math.min(want, Math.max(1, Math.floor(dur / len)));
    const gap = fit > 1 ? (dur - len) / (fit - 1) : 0;
    return Array.from({ length: fit }, (_, i) => ({ start: +Math.max(0, Math.min(dur - len, i * gap)).toFixed(2), len: Math.min(len, dur), score: null, parts: null }));
  }
  async function analyze() {
    const btn = $('analyze'); btn.disabled = true; btn.textContent = 'Listening…';
    try {
      const auto = $('len').value === 'auto', len = auto ? 20 : +$('len').value, want = Math.max(1, +$('max').value || 10);
      const mode = document.querySelector('[name=mode]:checked').value;
      const h = await fastHandle();
      await ensureDuration();
      if (!dur || !isFinite(dur)) throw new Error('Could not read the video length. Try a different file or browser.');
      $('engine-note').textContent = h ? '⚡ Fast engine: your device’s own video encoder.' : 'Compatibility engine (slower): this browser or file cannot use the fast one.';
      let list = null;
      if (mode === 'hooks') { const env = await envelope(h, (t) => { btn.textContent = t; }); if (env) list = B.scoreMoments(env, HOP, dur, Math.min(len, dur), want, { auto }); }
      if (!list || !list.length) list = evenMoments(Math.min(len, dur), want);
      moments = list.map((m) => ({ ...m, on: true }));
      drawMoments(); $('pick').hidden = false; $('style').hidden = false; step(3);
      $('pick').scrollIntoView({ behavior: 'smooth', block: 'start' });
    } catch (e) { $('meta').textContent = String(e && e.message || e); }
    finally { btn.disabled = false; btn.textContent = 'Find the moments'; }
  }
  $('analyze').addEventListener('click', analyze);
  // language: remember the band's choice (default English: the songs are in English; "Detect" guesses per chunk and
  // often guesses wrong on sung or screamed vocals)
  try { const saved = localStorage.getItem('clipper-lang'); $('caplang').value = saved || 'en'; } catch { $('caplang').value = 'en'; }
  $('caplang').addEventListener('change', () => { try { localStorage.setItem('clipper-lang', $('caplang').value); } catch { /* private mode */ } });

  const pct = (score) => (score == null ? null : Math.round(40 + 59 * Math.min(1, score)));
  let stopAt = null;
  preview.addEventListener('timeupdate', () => { if (stopAt != null && preview.currentTime >= stopAt) { preview.pause(); stopAt = null; } });
  function drawMoments() {
    const box = $('moments'); box.replaceChildren();
    moments.forEach((m, i) => {
      const row = el('div', 'moment' + (m.on ? '' : ' off'));
      const cb = el('input'); cb.type = 'checkbox'; cb.checked = m.on; cb.setAttribute('aria-label', `Use moment ${i + 1}`);
      cb.addEventListener('change', () => { m.on = cb.checked; row.classList.toggle('off', !m.on); count(); });
      const ring = el('div', 'ring'); const p = pct(m.score); ring.style.setProperty('--p', p ?? 0); ring.append(el('span', '', p == null ? '–' : String(p)));
      const info = el('div', 'info');
      const t = el('div', 't', `${fmt(m.start)} – ${fmt(m.start + m.len)} · ${Math.round(m.len)}s${m.repeat ? ' · 🔁 repeat of another section' : ''}`);
      info.append(t);
      if (m.parts) {
        const meters = el('div', 'meters');
        for (const [k, label] of [['hook', 'Hook'], ['energy', 'Energy'], ['dynamics', 'Movement']]) { const mt = el('div', 'meter', label); const bar = el('i'); const b = el('b'); b.style.width = `${Math.round(m.parts[k] * 100)}%`; bar.append(b); mt.append(bar); meters.append(mt); }
        info.append(meters);
      }
      const btns = el('div', 'btns');
      const play = el('button', '', '▶ Play'); play.type = 'button';
      play.addEventListener('click', () => { if (preview.hidden) return; preview.currentTime = m.start; stopAt = m.start + m.len; preview.play().catch(() => {}); preview.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); });
      const nudge = (d, label) => { const b = el('button', '', label); b.type = 'button'; b.addEventListener('click', () => { m.start = +Math.max(0, Math.min(dur - m.len, m.start + d)).toFixed(2); t.textContent = `${fmt(m.start)} – ${fmt(m.start + m.len)} · ${Math.round(m.len)}s`; }); return b; };
      btns.append(play, nudge(-1, '−1s'), nudge(1, '+1s'));
      info.append(btns); row.append(cb, ring, info); box.append(row);
    });
    count();
  }
  function count() { const n = moments.filter((m) => m.on).length; $('picked').textContent = `${n} of ${moments.length} selected`; $('go').textContent = `Make ${n} clip${n === 1 ? '' : 's'}`; $('go').disabled = !n; }

  // ---------- 2. captions via a local Whisper model (transformers.js) ----------
  let transcriber = null;
  async function loadWhisper() {
    if (transcriber) return transcriber;
    setPhase('Loading the speech model (one time)…');
    const { pipeline } = await import('https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.0.2/dist/transformers.min.js');
    const progress_callback = (p) => { if (p.progress) log(`Speech model ${Math.round(p.progress)}%`); };
    // With WebGPU (most new desktops and phones): the bigger "timestamped" Whisper export (onnx-community, open source),
    // which gives real word-by-word timing and fewer wrong words. Otherwise the small model on the CPU, as before.
    let gpu = false;
    try { gpu = !!(navigator.gpu && (await navigator.gpu.requestAdapter())); } catch { gpu = false; }
    if (gpu) { try { transcriber = await pipeline('automatic-speech-recognition', 'onnx-community/whisper-base_timestamped', { device: 'webgpu', dtype: 'fp32', progress_callback }); log('Speech model: Whisper base on the graphics chip'); } catch { transcriber = null; } }
    transcriber ??= await pipeline('automatic-speech-recognition', 'Xenova/whisper-tiny', { progress_callback });
    return transcriber;
  }
  async function clipAudio(blob) {
    const ac = new (window.AudioContext || window.webkitAudioContext)({ sampleRate: 16000 });
    try { return (await ac.decodeAudioData(await blob.arrayBuffer())).getChannelData(0); } finally { try { ac.close(); } catch {} }
  }
  // Words with times for one clip. Tries real word timing first; if the model can't, spreads words over each sentence.
  // The clip's sound comes from the fast engine when it is in use (no ffmpeg needed), otherwise from ffmpeg.
  async function wordsFor(m, h, ff) {
    if (window.__clipTestWords) return window.__clipTestWords; // used by the automated test only
    let pcm;
    if (h) { try { pcm = await ClipFast.clipAudio16k(h, m.start, m.len); } catch { pcm = null; } }
    if (!pcm) {
      const { f, src } = await ff();
      await f.exec(['-ss', String(m.start), '-t', String(m.len), '-i', src, '-vn', '-ac', '1', '-ar', '16000', '-f', 'wav', 'a.wav']);
      pcm = await clipAudio(new Blob([(await f.readFile('a.wav')).buffer], { type: 'audio/wav' }));
      try { await f.deleteFile('a.wav'); } catch {}
    }
    const lang = $('caplang').value === 'auto' ? null : $('caplang').value;
    const lyrics = ($('lyrics')?.value || '').trim();
    const fit = (ws) => (lyrics ? B.alignLyrics(ws, lyrics) : ws); // real lyrics, the model's timing
    const junk = (t) => /^\s*[\[(♪].*[\])♪]\s*$/.test(t) || !t.trim(); // [Music], (applause), ♪
    try {
      const tr = await transcriber(pcm, { return_timestamps: 'word', chunk_length_s: 30, language: lang });
      const ws = (tr.chunks || []).filter((c) => !junk(c.text || '')).map((c) => ({ text: c.text.trim(), start: +c.timestamp[0] || 0, end: +(c.timestamp[1] ?? (+c.timestamp[0] + 0.3)) }));
      if (ws.length) return fit(ws);
    } catch { /* this model build has no word timing: fall through */ }
    const tr = await transcriber(pcm, { return_timestamps: true, chunk_length_s: 30, language: lang });
    const chunks = (tr.chunks && tr.chunks.length ? tr.chunks : [{ timestamp: [0, m.len], text: tr.text || '' }]).filter((c) => !junk(c.text || ''));
    return fit(B.spreadWords(chunks.map((c) => ({ text: c.text, start: +c.timestamp[0] || 0, end: +(c.timestamp[1] ?? m.len) }))));
  }

  // ---------- 3. ffmpeg ----------
  async function loadFfmpeg() {
    if (ffmpeg) return ffmpeg;
    if (typeof FFmpegWASM === 'undefined' || typeof FFmpegUtil === 'undefined') throw new Error('The video engine files did not load. Refresh the page, or try another browser (Chrome or Firefox).');
    setPhase('Loading the video engine (one time)…');
    const { FFmpeg } = FFmpegWASM; const { toBlobURL } = FFmpegUtil;
    ffmpeg = new FFmpeg();
    ffmpeg.on('progress', ({ progress }) => { if (progress >= 0 && progress <= 1) log(`Rendering ${Math.round(progress * 100)}%`); });
    ffmpeg.on('log', ({ message }) => { if (/error|invalid|unable|not found/i.test(message)) log(message.slice(0, 120)); });
    // Everything is served from our own site — no CDN, works offline. The core wasm is shipped gzipped (~10 MB)
    // and unpacked here in the browser, so there is nothing external to block or go missing.
    // Do NOT pass classWorkerURL: that forces a module worker where importScripts is unavailable. Letting ffmpeg.js
    // resolve its own worker (served next to it in vendor/) keeps it a classic worker, so the core imports correctly.
    const coreURL = await toBlobURL(new URL('vendor/ffmpeg-core.js', location.href).href, 'text/javascript');
    log('Unpacking the video engine…');
    const resp = await fetch(new URL('vendor/ffmpeg-core.wasm.gz', location.href).href);
    if (!resp.ok) throw new Error(`Engine file missing (${resp.status}). Refresh the page.`);
    let bytes = new Uint8Array(await resp.arrayBuffer());
    if (bytes[0] === 0x1f && bytes[1] === 0x8b) { // still gzipped: unpack; if the server already unpacked it, use as-is
      if (typeof DecompressionStream === 'undefined') throw new Error('This browser is too old to unpack the engine. Try Chrome or Firefox.');
      bytes = new Uint8Array(await new Response(new Response(bytes).body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
    }
    const wasmURL = URL.createObjectURL(new Blob([bytes], { type: 'application/wasm' }));
    await ffmpeg.load({ coreURL, wasmURL });
    return ffmpeg;
  }

  // Duration/format robustness: use the browser first, fall back to ffmpeg for formats it cannot preview.
  // Give ffmpeg the video WITHOUT copying it into memory: the file is mounted and read from disk on demand.
  // (Older engines without mounting get a copy, as before.) Returns the path to use as the ffmpeg input.
  async function ffInput(f) {
    if (ffFor === file && ffSrc) return ffSrc;
    try { await f.unmount('/in'); } catch {} try { await f.deleteFile('in'); } catch {}
    try {
      try { await f.createDir('/in'); } catch { /* already there */ }
      await f.mount('WORKERFS', { files: [new File([file], 'v')] }, '/in');
      ffSrc = '/in/v';
    } catch {
      await f.writeFile('in', new Uint8Array(await file.arrayBuffer())); ffSrc = 'in';
    }
    ffFor = file; return ffSrc;
  }

  // Duration/format robustness: use the browser first, fall back to ffmpeg for formats it cannot preview.
  async function ensureDuration() {
    if (dur && isFinite(dur) && dur > 0) return dur;
    try {
      const f = await loadFfmpeg(), src = await ffInput(f);
      let d = 0;
      const onLog = ({ message }) => { const m = /Duration:\s*(\d+):(\d+):(\d+\.?\d*)/.exec(message); if (m) d = (+m[1]) * 3600 + (+m[2]) * 60 + parseFloat(m[3]); };
      f.on('log', onLog);
      try { await f.exec(['-i', src, '-f', 'null', '-t', '0.1', '-']); } catch {}
      f.off && f.off('log', onLog);
      if (d > 0) { dur = d; $('meta').textContent = `${file.name} · ${fmt(dur)} · processed with the video engine (format needs conversion to preview)`; }
    } catch { /* keep going */ }
    return dur;
  }

  // Smart crop: where the face is at the middle of the clip (0 = far left, 1 = far right). Falls back to centre.
  let probe = null;
  async function faceX(t, P) {
    try {
      if (!('FaceDetector' in window) || preview.hidden || !preview.videoWidth) return 0.5;
      if (!probe) { probe = document.createElement('video'); probe.muted = true; probe.playsInline = true; probe.preload = 'auto'; probe.src = preview.src; await new Promise((res) => { probe.onloadeddata = res; setTimeout(res, 3000); }); }
      await new Promise((res) => { probe.onseeked = res; probe.currentTime = t; setTimeout(res, 2500); });
      const faces = await new window.FaceDetector({ fastMode: true }).detect(probe);
      if (!faces.length) return 0.5;
      const big = faces.reduce((a, b) => (b.boundingBox.width > a.boundingBox.width ? b : a)).boundingBox;
      const vw = probe.videoWidth, vh = probe.videoHeight, s = Math.max(P.w / vw, P.h / vh), sw = vw * s;
      if (sw <= P.w + 1) return 0.5;
      return Math.min(1, Math.max(0, (((big.x + big.width / 2) / vw) * sw - P.w / 2) / (sw - P.w)));
    } catch { return 0.5; }
  }

  async function run() {
    const chosen = moments.filter((m) => m.on); if (!chosen.length) return;
    const base = PRESETS[$('platform').value] || PRESETS.reel, q = +$('quality').value / 1080;
    const P = { w: even(base.w * q), h: even(base.h * q) }, marginV = Math.round(P.h * base.marginV);
    const S = CAPS[$('capstyle').value] || null, fitSel = $('fit').value, mid = $('cappos').value === 'mid';
    const punch = $('punch').checked, bar = $('bar').checked, hook = $('hook').value.trim(), look = $('look')?.value === 'lofi' ? 'lofi' : 'clean';
    $('progress').hidden = false; $('results').hidden = false; $('grid').replaceChildren(); $('count').textContent = '0';
    for (const c of clips) { try { URL.revokeObjectURL(c.url); } catch {} }
    clips = []; slot = 0; $('go').disabled = true; cancelled = false; step(4);
    $('progress').scrollIntoView({ behavior: 'smooth', block: 'start' });
    try {
      let h = await fastHandle();
      // ffmpeg is loaded only when something actually needs it (the fast engine usually needs nothing from it)
      let ffc = null;
      const ff = async () => { if (!ffc) { const f = await loadFfmpeg(); ffc = { f, src: await ffInput(f) }; } return ffc; };
      if (!h) await ff();
      let capsOn = !!S;
      if (capsOn && !window.__clipTestWords) { try { await loadWhisper(); } catch (e) { capsOn = false; log('Captions are off for this run: the speech model could not load (' + (e.message || e) + ')'); } }
      let hookCv = null;
      if (hook) { try { hookCv = captionCanvas(hook.split(/\s+/), -1, HOOK_STYLE, Math.round(P.w * 0.92)); } catch {} }
      let done = 0;
      for (const m of chosen) {
        if (cancelled) break;
        const t0 = performance.now();
        setPhase(`Clip ${done + 1} of ${chosen.length}`); setFill(done / chosen.length);

        // Captions: one small canvas per step (a phrase with one word lit). Both engines draw from the same canvases.
        let said = ''; const caps = [];
        if (capsOn) {
          try {
            log('Listening to the words…');
            const words = await wordsFor(m, h, ff);
            said = words.map((w) => w.text).join(' ');
            const phr = B.phrases(words, { maxWords: S.words, maxChars: S.chars });
            const steps = S.perWord ? B.karaokeSteps(phr, m.len) : phr.map((p, pi) => ({ phrase: pi, active: -1, from: Math.max(0, p.start), to: Math.min(m.len, Math.max(p.end, p.start + 0.4)) })).filter((x) => x.to > x.from).slice(0, 90);
            for (const x of steps) caps.push({ from: x.from, to: x.to, canvas: captionCanvas(phr[x.phrase].words.map((w) => w.text), x.active, S, Math.round(P.w * 0.94)) });
          } catch (e) { log('Captions skipped for this clip: ' + (e.message || e)); }
        }
        const fit = fitSel === 'blur' ? 'blur' : 'fill';
        const fx = fitSel === 'left' ? 0.12 : fitSel === 'right' ? 0.88 : fitSel === 'auto' ? await faceX(m.start + m.len / 2, P) : 0.5;
        const kbps = Math.max(600, Math.min(q >= 1 ? 6000 : 3500, Math.floor((21 * 8192) / Math.max(1, m.len)) - 160));

        let blob = null, used = 'fast';
        if (h) {
          try {
            log('Rendering…'); cancelRef = {};
            blob = await ClipFast.render(h, { start: m.start, len: m.len, P, fit, fx, punch, bar, look, hook: hookCv, hookSecs: 4, captions: caps, kbps, cancelRef,
              capY: (ch) => (mid ? (P.h - ch) / 2 + P.h * 0.12 : P.h - ch - marginV), onProgress: (p) => { log(`Rendering ${Math.round(p * 100)}%`); setFill((done + p) / chosen.length); } });
          } catch (e) {
            if (cancelled) break;
            // not usable for this file or browser: switch to the compatibility engine for this and the remaining clips
            log('Fast engine could not do this one (' + String(e.message || e).slice(0, 90) + '). Switching to the compatibility engine…');
            h = null; fast = false; $('engine-note').textContent = 'Compatibility engine (slower): the fast one could not handle this file.';
          }
        }
        if (!blob) {
          used = 'compat';
          const { f, src } = await ff();
          const out = `c${done}.mp4`, tmp = [], overlays = [], files = [];
          const y = mid ? '(main_h-overlay_h)/2+main_h*0.12' : `main_h-overlay_h-${marginV}`;
          if (hookCv) { await f.writeFile('hook.png', await pngBytes(hookCv)); files.push('hook.png'); tmp.push('hook.png'); overlays.push({ from: 0, to: Math.min(m.len, 4), x: '(main_w-overlay_w)/2', y: 'main_h*0.09' }); }
          for (const [i, c] of caps.entries()) { const name = `w${i}.png`; await f.writeFile(name, await pngBytes(c.canvas)); files.push(name); tmp.push(name); overlays.push({ from: c.from, to: c.to, x: '(main_w-overlay_w)/2', y }); }
          // Render the full version; if anything fails, fall back to a plain reframed cut so a clip always comes out.
          let data;
          try {
            await f.exec(B.argsFor({ start: m.start, len: m.len, P, overlays, overlayFiles: files, punch, bar, fit, fx, look, out, src }));
            data = await f.readFile(out);
            if (!data || data.length < 2000) throw new Error('empty output');
          } catch {
            log('Falling back to a plain cut for this clip…');
            try { await f.deleteFile(out); } catch {}
            await f.exec(B.baseArgs({ start: m.start, len: m.len, P, out, src }));
            data = await f.readFile(out);
          }
          for (const t of [out, ...tmp]) { try { await f.deleteFile(t); } catch {} }
          blob = new Blob([data.buffer], { type: 'video/mp4' });
        }
        done++;
        const clip = { n: done, m, said, blob, engine: used, secs: (performance.now() - t0) / 1000, name: `bd316-clip-${String(done).padStart(2, '0')}.mp4` };
        clips.push(clip); addClip(clip);
        $('count').textContent = String(done); setFill(done / chosen.length);
        await new Promise((r) => setTimeout(r, 0)); // let the page breathe between clips (keeps scrolling smooth)
      }
      setPhase(cancelled ? `Stopped — ${done} clips ready` : `Done — ${done} clips ready`); setFill(1); log('');
    } catch (e) {
      setPhase('Something went wrong'); log(String(e && e.message || e));
    } finally { $('go').disabled = false; }
  }
  $('go').addEventListener('click', run);

  // ---------- post text: written here instantly, then improved by the band's AI writer when signed in ----------
  const TAGS = '#christianmetal #metal #newmusic #bleedingdebts316 #faith #indiemusic';
  function localCopy(c) {
    const hook = $('hook').value.trim();
    const line = c.said ? `"${c.said.split(/\s+/).slice(0, 14).join(' ')}${c.said.split(/\s+/).length > 14 ? '…' : ''}"` : 'Two guys, day jobs, no label. This is what it sounds like.';
    return `${hook || line}\n\n${hook && c.said ? line + '\n\n' : ''}Bleeding Debts 316 · Christian metal from Romania.\nOur free app goes live 10 December — link in bio.\n\n${TAGS}`;
  }
  const adminKey = (ask) => { let k = ''; try { k = localStorage.getItem('bd316-admin') || ''; } catch {} if (!k && ask) { k = prompt('Admin key (needed to upload and schedule):') || ''; if (k) { try { localStorage.setItem('bd316-admin', k); } catch {} } } return k; };
  async function api(path, opts) {
    const r = await fetch(path, opts); const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d.error || `Error ${r.status}`); return d;
  }
  async function aiCopy(c, ta) {
    const key = adminKey(false); if (!key) return;
    try {
      const d = await api('/api/fans/admin/clip-copy', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` }, body: JSON.stringify({ said: c.said.slice(0, 600), hook: $('hook').value.trim(), platform: $('platform').value, seconds: Math.round(c.m.len) }) });
      if (d.text && !ta.dataset.edited) ta.value = d.text;
    } catch { /* keep the local text */ }
  }

  // ---------- result cards ----------
  function addClip(c) {
    const url = c.url = URL.createObjectURL(c.blob);
    const card = el('div', 'clip');
    const v = el('video'); v.src = url; v.controls = true; v.playsInline = true; v.preload = 'metadata';
    const p = pct(c.m.score), mb = c.blob.size / 1048576;
    const s = el('div', 'score', `#${c.n} · ${fmt(c.m.start)} · ${Math.round(c.m.len)}s · ${mb.toFixed(1)} MB${p == null ? '' : ` · score ${p}`} · ${c.engine === 'fast' ? '⚡' : '🐢'} made in ${Math.round(c.secs)}s`);
    const ta = el('textarea'); ta.value = localCopy(c); ta.setAttribute('aria-label', `Post text for clip ${c.n}`); ta.addEventListener('input', () => { ta.dataset.edited = '1'; });
    c.text = () => ta.value.trim();
    const btns = el('div', 'btns');
    const dl = el('a', 'button', '⬇ Save'); dl.href = url; dl.download = c.name;
    const cp = el('button', 'ghost', '📋 Copy text'); cp.type = 'button'; cp.addEventListener('click', async () => { try { await navigator.clipboard.writeText(ta.value); cp.textContent = '✓ Copied'; } catch { ta.select(); } });
    const sc = el('button', '', '📅 Schedule'); sc.type = 'button'; sc.addEventListener('click', () => schedule(c, sc));
    c.btn = sc;
    btns.append(dl, sc, cp);
    // Share straight to any app (Instagram, TikTok, WhatsApp, Telegram…) where the phone supports it
    const fileObj = new File([c.blob], c.name, { type: 'video/mp4' });
    if (navigator.canShare && navigator.canShare({ files: [fileObj] })) {
      const sh = el('button', 'ghost', '🔗 Share'); sh.type = 'button';
      sh.addEventListener('click', async () => { try { await navigator.share({ files: [fileObj], title: 'Bleeding Debts 316', text: ta.value }); } catch {} });
      btns.append(sh);
    }
    card.append(v, s, ta, btns); $('grid').append(card);
    aiCopy(c, ta);
  }

  // ---------- schedule: upload the clip and put it in the Studio queue (the hive posts it at that time) ----------
  async function schedule(c, btn) {
    if (c.done) return true;
    const platforms = [...document.querySelectorAll('.plat:checked')].map((x) => x.value);
    const first = Date.parse($('when').value);
    if (!platforms.length) { $('schedlog').textContent = 'Tick at least one platform.'; return false; }
    if (!first) { $('schedlog').textContent = 'Pick the date and time of the first post.'; return false; }
    if (c.blob.size > 24 * 1048576) { btn.textContent = 'Too big (max 24 MB)'; $('schedlog').textContent = `Clip ${c.n} is over 24 MB. Make it again at 720p or shorter.`; return false; }
    const key = adminKey(true); if (!key) return false;
    btn.disabled = true; btn.textContent = 'Uploading…';
    try {
      const up = await api('/api/fans/admin/studio-media', { method: 'PUT', headers: { 'Content-Type': 'video/mp4', Authorization: `Bearer ${key}` }, body: c.blob });
      const when = new Date(Math.max(Date.now() + 15 * 6e4, first + slot * (+$('every').value) * 864e5));
      await api('/api/fans/admin/studio', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` }, body: JSON.stringify({ add: { platforms, text: c.text(), when: when.toISOString(), media: { url: up.url, type: 'video' } } }) });
      slot++; c.done = true;
      btn.textContent = `✓ ${when.toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}`;
      $('schedlog').textContent = `Clip ${c.n} is in the Studio queue for ${when.toLocaleString()}.`;
      return true;
    } catch (e) {
      if (/401|403|key/i.test(String(e.message))) { try { localStorage.removeItem('bd316-admin'); } catch {} }
      btn.disabled = false; btn.textContent = '📅 Try again'; $('schedlog').textContent = `Clip ${c.n}: ${e.message}`; return false;
    }
  }
  $('schedall').addEventListener('click', async () => {
    const b = $('schedall'); b.disabled = true; let ok = 0;
    for (const c of clips) { if (await schedule(c, c.btn)) ok++; else if (!c.done) break; }
    b.disabled = false; if (ok === clips.length && ok) $('schedlog').textContent = `All ${ok} clips are in the Studio queue.`;
  });

  // ---------- download all as one .zip (stored, no compression: MP4 does not shrink) ----------
  const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  const crc32 = (u8) => { let c = 0xffffffff; for (let i = 0; i < u8.length; i++) c = CRC[(c ^ u8[i]) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  async function zipAll() {
    const parts = [], central = []; let off = 0; const enc = new TextEncoder();
    const hdr = (sig, fields) => { const b = new DataView(new ArrayBuffer(4 + fields.reduce((s, f) => s + f[0], 0))); b.setUint32(0, sig, true); let o = 4; for (const [n, v] of fields) { n === 2 ? b.setUint16(o, v, true) : b.setUint32(o, v, true); o += n; } return new Uint8Array(b.buffer); };
    const files = [];
    for (const c of clips) { files.push([c.name, new Uint8Array(await c.blob.arrayBuffer())]); if (c.text) files.push([c.name.replace('.mp4', '.txt'), enc.encode(c.text())]); }
    for (const [name, data] of files) {
      const nm = enc.encode(name), crc = crc32(data);
      const local = hdr(0x04034b50, [[2, 20], [2, 0x0800], [2, 0], [2, 0], [2, 0x21], [4, crc], [4, data.length], [4, data.length], [2, nm.length], [2, 0]]);
      central.push(hdr(0x02014b50, [[2, 20], [2, 20], [2, 0x0800], [2, 0], [2, 0], [2, 0x21], [4, crc], [4, data.length], [4, data.length], [2, nm.length], [2, 0], [2, 0], [2, 0], [2, 0], [4, 0], [4, off]]), nm);
      parts.push(local, nm, data); off += local.length + nm.length + data.length;
    }
    const csize = central.reduce((s, b) => s + b.length, 0);
    const end = hdr(0x06054b50, [[2, 0], [2, 0], [2, files.length], [2, files.length], [4, csize], [4, off], [2, 0]]);
    return new Blob([...parts, ...central, end], { type: 'application/zip' });
  }
  $('zip').addEventListener('click', async () => {
    if (!clips.length) return; const b = $('zip'); b.disabled = true;
    try { const a = el('a'); a.href = URL.createObjectURL(await zipAll()); a.download = 'bd316-clips.zip'; document.body.append(a); a.click(); a.remove(); } finally { b.disabled = false; }
  });
  window.__clipper = { zipAll, clips: () => clips }; // for the automated test
})();
