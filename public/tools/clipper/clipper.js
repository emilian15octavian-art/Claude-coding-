/* Clipper Studio: in-browser video clipping with hook detection, 9:16 reframe, beat punch and captions.
   Everything runs locally (ffmpeg.wasm + a local speech model). Nothing is uploaded. */
(() => {
  const $ = (id) => document.getElementById(id);
  const fmt = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

  // Render styled text to a PNG (Uint8Array) with a canvas — no fonts needed inside ffmpeg, full lyric-style control.
  async function textPNG(text, { W, size, bold = true, upper = false, fill = '#ffffff', stroke = '#000000', strokeW = 0, band = false }) {
    text = (upper ? text.toUpperCase() : text).trim();
    const pad = Math.round(size * 0.5), lineH = Math.round(size * 1.18), maxW = W - pad * 2;
    const c = document.createElement('canvas'); const x = c.getContext('2d');
    const font = `${bold ? '800' : '600'} ${size}px system-ui, -apple-system, Segoe UI, Roboto, sans-serif`;
    x.font = font;
    // word-wrap
    const words = text.split(/\s+/); const lines = []; let cur = '';
    for (const w of words) { const t = cur ? cur + ' ' + w : w; if (x.measureText(t).width > maxW && cur) { lines.push(cur); cur = w; } else cur = t; }
    if (cur) lines.push(cur);
    c.width = W; c.height = lines.length * lineH + pad * 2;
    const g = c.getContext('2d'); g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
    if (band) { g.fillStyle = 'rgba(0,0,0,0.55)'; lines.forEach((ln, i) => { const w = g.measureText(ln).width + pad; const y = pad + i * lineH + lineH / 2; roundRect(g, (W - w) / 2, y - lineH / 2 + 4, w, lineH - 6, 12); }); }
    lines.forEach((ln, i) => {
      const y = pad + i * lineH + lineH / 2;
      if (strokeW) { g.lineWidth = strokeW; g.strokeStyle = stroke; g.strokeText(ln, W / 2, y); }
      g.fillStyle = fill; g.fillText(ln, W / 2, y);
    });
    const blob = await new Promise((res) => c.toBlob(res, 'image/png'));
    return { bytes: new Uint8Array(await blob.arrayBuffer()), h: c.height };
  }
  function roundRect(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); g.fill(); }
  let file = null, dur = 0, ffmpeg = null, cancelled = false, hasSpeech = false;

  // Platform export presets: target size and the "safe" caption margin from the bottom (room for the app's UI).
  const PRESETS = {
    reel:   { w: 1080, h: 1920, marginV: 230, name: 'Reels/TikTok/Shorts' },
    feed:   { w: 1080, h: 1350, marginV: 90,  name: 'Instagram feed' },
    square: { w: 1080, h: 1080, marginV: 70,  name: 'Square' },
    wide:   { w: 1920, h: 1080, marginV: 60,  name: 'Landscape' },
  };
  // Templates: how captions and the hook look.
  const TEMPLATES = {
    bold:     { capSize: 17, capBold: 1, hook: true,  punch: true,  note: 'Big bold words + your hook on top. Best for talking clips and strong statements.' },
    captions: { capSize: 15, capBold: 1, hook: false, punch: false, note: 'Clean spoken captions, no extra text. Safe everywhere.' },
    lyric:    { capSize: 20, capBold: 1, hook: false, punch: true,  note: 'Large centred words with a beat punch. Made for music and lyric moments.' },
    minimal:  { capSize: 0,  capBold: 0, hook: false, punch: false, note: 'Just the clip, reframed. You add text when you post.' },
  };
  const recommend = () => (hasSpeech ? 'bold' : 'lyric'); // talking -> bold hook; music -> lyric/beat

  // ---------- pick a file ----------
  const drop = $('drop'), fileInput = $('file'), preview = $('preview');
  const onFile = (f) => {
    if (!f) return;
    if (!f.type.startsWith('video/') && !/\.(mp4|mov|webm|mkv|avi|m4v|3gp|flv|wmv|mpg|mpeg|ts)$/i.test(f.name)) { $('meta').textContent = 'That does not look like a video file.'; return; }
    file = f; cancelled = false; dur = 0;
    $('droptext').textContent = f.name;
    try { preview.src = URL.createObjectURL(f); preview.hidden = false; } catch {}
    const mb = f.size / 1048576;
    const ready = () => {
      $('opts').hidden = false; estimate();
      const warn = $('sizewarn');
      if (warn) { warn.hidden = mb < 150; warn.textContent = mb >= 150 ? `⚠️ This video is ${mb.toFixed(0)} MB. Big files can run out of memory on a phone — if it stalls, use a computer or trim the video first. Fewer, shorter clips help.` : ''; }
    };
    preview.onloadedmetadata = () => { dur = preview.duration || 0; $('meta').textContent = `${f.name} · ${dur ? fmt(dur) + ' · ' : ''}${(f.size / 1048576).toFixed(0)} MB`; ready(); };
    preview.onerror = () => { preview.hidden = true; $('meta').textContent = `${f.name} · ${(f.size / 1048576).toFixed(0)} MB · the browser can't preview this format, but it will still be processed.`; ready(); };
    // safety net: if neither event fires quickly, still show the options
    setTimeout(() => { if ($('opts').hidden) { $('meta').textContent = `${f.name} · ${(f.size / 1048576).toFixed(0)} MB`; ready(); } }, 2500);
  };
  fileInput.addEventListener('change', (e) => onFile(e.target.files[0]));
  ['dragenter', 'dragover'].forEach((e) => drop.addEventListener(e, (ev) => { ev.preventDefault(); drop.classList.add('over'); }));
  ['dragleave', 'drop'].forEach((e) => drop.addEventListener(e, (ev) => { ev.preventDefault(); drop.classList.remove('over'); }));
  drop.addEventListener('drop', (ev) => onFile(ev.dataTransfer.files[0]));
  $('cap').addEventListener('change', () => { document.querySelector('.caplang').hidden = !$('cap').checked; });
  const tplNote = () => { const v = $('template').value; const t = v === 'auto' ? TEMPLATES[recommend()] : TEMPLATES[v]; $('tpl-note').textContent = (v === 'auto' ? `✨ Recommended: ${t.note}` : t.note) + ` · Export: ${PRESETS[$('platform').value].name}`; };
  $('template').addEventListener('change', tplNote); $('platform').addEventListener('change', tplNote); tplNote();
  ['len', 'max'].forEach((id) => $(id).addEventListener('input', estimate));
  document.querySelectorAll('[name=mode]').forEach((r) => r.addEventListener('change', estimate));
  function estimate() {
    const len = +$('len').value, max = +$('max').value;
    const fit = Math.min(max, Math.max(1, Math.floor(dur / len)));
    $('estimate') && ($('estimate').textContent = '');
    $('go').textContent = `Make ${fit} clip${fit > 1 ? 's' : ''}`;
  }

  // ---------- progress ----------
  const setPhase = (t) => { $('phase').textContent = t; };
  const setFill = (p) => { $('fill').style.width = `${Math.round(p * 100)}%`; };
  const log = (t) => { $('plog').textContent = t; };
  $('cancel').addEventListener('click', () => { cancelled = true; log('Stopping after this clip…'); });

  // ---------- 1. find hook moments by audio energy ----------
  async function findMoments(len, want) {
    setPhase('Listening for the best moments…'); setFill(0.05);
    const buf = await file.arrayBuffer();
    const ac = new (window.AudioContext || window.webkitAudioContext)();
    let audio;
    try { audio = await ac.decodeAudioData(buf.slice(0)); } catch { ac.close(); return evenMoments(len, want); }
    const ch = audio.getChannelData(0), sr = audio.sampleRate;
    const win = Math.floor(sr * 0.5); // half-second windows
    const energy = [];
    for (let i = 0; i + win < ch.length; i += win) {
      let sum = 0; for (let j = i; j < i + win; j++) sum += ch[j] * ch[j];
      energy.push({ t: i / sr, e: Math.sqrt(sum / win) });
    }
    ac.close();
    // Score each possible start by the average energy over the clip window (the "hook" is where it hits hardest)
    const perWin = Math.max(1, Math.round(len / 0.5));
    const scored = [];
    for (let i = 0; i + perWin < energy.length; i++) {
      let s = 0; for (let j = i; j < i + perWin; j++) s += energy[j].e;
      scored.push({ t: energy[i].t, score: s / perWin });
    }
    scored.sort((a, b) => b.score - a.score);
    // Take the strongest, non-overlapping starts
    const picks = [];
    for (const c of scored) {
      if (c.t + len > dur + 0.5) continue;
      if (picks.every((p) => Math.abs(p.t - c.t) >= len * 0.8)) picks.push(c);
      if (picks.length >= want) break;
    }
    const max = scored[0]?.score || 1;
    return picks.map((p) => ({ start: p.t, score: p.score / max }));
  }
  function evenMoments(len, want) {
    const fit = Math.min(want, Math.max(1, Math.floor(dur / len)));
    const step = (dur - len) / Math.max(1, fit - 1 || 1);
    return Array.from({ length: fit }, (_, i) => ({ start: Math.min(dur - len, i * step), score: 1 - i / fit }));
  }

  // ---------- 2. optional captions via a local Whisper model (transformers.js) ----------
  let transcriber = null;
  async function loadWhisper() {
    if (transcriber) return transcriber;
    setPhase('Loading the speech model (one time)…');
    const { pipeline } = await import('https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.0.2/dist/transformers.min.js');
    transcriber = await pipeline('automatic-speech-recognition', 'Xenova/whisper-tiny', { progress_callback: (p) => { if (p.progress) log(`Speech model ${Math.round(p.progress)}%`); } });
    return transcriber;
  }
  // Decode the clip's audio to 16kHz mono Float32 for the model
  async function clipAudio(blob) {
    const ac = new (window.AudioContext || window.webkitAudioContext)({ sampleRate: 16000 });
    const audio = await ac.decodeAudioData(await blob.arrayBuffer());
    const data = audio.getChannelData(0); ac.close(); return data;
  }
  function toSrt(chunks) {
    const ts = (s) => { const d = new Date(Math.max(0, s) * 1000).toISOString().substr(11, 12); return d.replace('.', ','); };
    return chunks.map((c, i) => `${i + 1}\n${ts(c.timestamp[0])} --> ${ts(c.timestamp[1] ?? c.timestamp[0] + 2)}\n${c.text.trim()}\n`).join('\n');
  }

  // ---------- 3. ffmpeg: cut, reframe, punch, burn captions ----------
  async function loadFfmpeg() {
    if (ffmpeg) return ffmpeg;
    if (typeof FFmpegWASM === 'undefined' || typeof FFmpegUtil === 'undefined') throw new Error('The video engine files did not load. Refresh the page, or try another browser (Chrome or Firefox).');
    setPhase('Loading the video engine (one time, ~30 MB)…');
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
    // If it arrived still gzipped (magic 1f 8b), unpack it; if the server already unpacked it, use as-is.
    if (bytes[0] === 0x1f && bytes[1] === 0x8b) {
      if (typeof DecompressionStream === 'undefined') throw new Error('This browser is too old to unpack the engine. Try Chrome or Firefox.');
      const ds = new Response(new Response(bytes).body.pipeThrough(new DecompressionStream('gzip')));
      bytes = new Uint8Array(await ds.arrayBuffer());
    }
    const wasmURL = URL.createObjectURL(new Blob([bytes], { type: 'application/wasm' }));
    await ffmpeg.load({ coreURL, wasmURL });
    return ffmpeg;
  }

  // Duration/format robustness: use the browser first, fall back to ffmpeg for formats it cannot preview.
  async function ensureDuration() {
    if (dur && isFinite(dur) && dur > 0) return dur;
    try {
      const f = await loadFfmpeg();
      await f.writeFile('probe', new Uint8Array(await file.arrayBuffer()));
      let d = 0;
      const onLog = ({ message }) => { const m = /Duration:\s*(\d+):(\d+):(\d+\.?\d*)/.exec(message); if (m) d = (+m[1]) * 3600 + (+m[2]) * 60 + parseFloat(m[3]); };
      f.on('log', onLog);
      try { await f.exec(['-i', 'probe', '-f', 'null', '-']); } catch {}
      f.off && f.off('log', onLog);
      try { await f.deleteFile('probe'); } catch {}
      if (d > 0) { dur = d; $('meta').textContent = `${file.name} · ${fmt(dur)} · processed with the video engine (format needs conversion to preview)`; }
    } catch (e) { /* keep going; moments will handle */ }
    return dur;
  }
  const esc = (t) => t.replace(/[\\':]/g, (m) => '\\' + m).replace(/,/g, '\\,');

  async function run() {
    const len = +$('len').value, want = +$('max').value;
    const P = PRESETS[$('platform').value] || PRESETS.reel;
    const T = $('template').value === 'auto' ? TEMPLATES[recommend()] : (TEMPLATES[$('template').value] || TEMPLATES.bold);
    const punch = $('punch').checked && T.punch, wantCap = $('cap').checked && T.capSize > 0;
    const hook = (T.hook ? $('hook').value.trim() : $('hook').value.trim()); // hook text is always honoured if typed
    $('progress').hidden = false; $('results').hidden = false; $('grid').replaceChildren(); $('count').textContent = '0';
    $('go').disabled = true; cancelled = false;
    try {
      await ensureDuration();
      if (!dur || !isFinite(dur)) { throw new Error('Could not read the video length. Try a different file or browser.'); }
      const moments = $('opts').querySelector('[name=mode]:checked').value === 'hooks' ? await findMoments(len, want) : evenMoments(len, want);
      const f = await loadFfmpeg();
      await f.writeFile('in', new Uint8Array(await file.arrayBuffer()));
      if (wantCap) await loadWhisper();
      let done = 0;
      for (const m of moments) {
        if (cancelled) break;
        setPhase(`Clip ${done + 1} of ${moments.length}`); setFill(done / moments.length);
        const out = `c${done}.mp4`;
        const tmp = [];               // ffmpeg FS files to clean up
        const overlays = [], files = [];
        let ovi = 0;

        // Hook text on top (as an image overlay — no fonts needed)
        if (hook) {
          try {
            const png = await textPNG(hook, { W: Math.round(P.w * 0.9), size: Math.round(P.w * 0.058), upper: true, strokeW: Math.round(P.w * 0.008), band: false });
            const name = `oh${done}.png`; await f.writeFile(name, png.bytes); files.push(name); tmp.push(name);
            overlays.push({ from: 0, to: len, x: '(main_w-overlay_w)/2', y: `main_h*0.09` });
          } catch (e) { /* skip hook */ }
        }

        // Lyric-style captions: transcribe the clip audio, draw each line as a PNG, time it in
        if (wantCap) {
          try {
            await f.exec(['-ss', String(m.start), '-i', 'in', '-t', String(len), '-vn', '-ac', '1', '-ar', '16000', '-f', 'wav', 'a.wav']); tmp.push('a.wav');
            const pcm = await clipAudio(new Blob([(await f.readFile('a.wav')).buffer], { type: 'audio/wav' }));
            const tr = await transcriber(pcm, { return_timestamps: true, chunk_length_s: 30, language: $('caplang').value === 'auto' ? null : $('caplang').value });
            const chunks = (tr.chunks && tr.chunks.length ? tr.chunks : [{ timestamp: [0, len], text: tr.text || '' }]).filter((c) => (c.text || '').trim());
            if (chunks.length) hasSpeech = true;
            for (const c of chunks.slice(0, 16)) {
              const from = Math.max(0, +c.timestamp[0] || 0), to = Math.min(len, +c.timestamp[1] || from + 2);
              if (to <= from) continue;
              const png = await textPNG(c.text, { W: Math.round(P.w * 0.92), size: Math.round(P.w * (T.capSize ? T.capSize / 320 : 0.052)), upper: $('template').value === 'lyric' || (($('template').value === 'auto') && !hasSpeech), strokeW: Math.round(P.w * 0.006), band: true });
              const name = `oc${done}_${ovi}.png`; await f.writeFile(name, png.bytes); files.push(name); tmp.push(name); ovi++;
              overlays.push({ from, to, x: '(main_w-overlay_w)/2', y: `main_h-overlay_h-${P.marginV}` });
            }
          } catch (e) { log('Captions skipped for this clip: ' + (e.message || e)); }
        }

        // Render: try the full version (reframe + overlays + punch); if anything fails, fall back to a plain reframed clip
        let data;
        try {
          await f.exec(ClipBuild.argsFor({ start: m.start, len, P, overlays, overlayFiles: files, punch, out }));
          data = await f.readFile(out);
        } catch (e) {
          log('Falling back to a plain cut for this clip…');
          try { await f.deleteFile(out); } catch {}
          await f.exec(ClipBuild.baseArgs({ start: m.start, len, P, out }));
          data = await f.readFile(out);
        }
        addClip(new Blob([data.buffer], { type: 'video/mp4' }), done + 1, m.score, m.start);
        for (const t of [out, ...tmp]) { try { await f.deleteFile(t); } catch {} }
        done++; $('count').textContent = String(done); setFill(done / moments.length);
      }
      setPhase(cancelled ? `Stopped — ${done} clips ready` : `Done — ${done} clips ready`); setFill(1); log('');
    } catch (e) {
      setPhase('Something went wrong'); log(String(e && e.message || e));
    } finally { $('go').disabled = false; }
  }
  $('go').addEventListener('click', run);

  // ---------- result cards ----------
  function addClip(blob, n, score, start) {
    const url = URL.createObjectURL(blob);
    const card = document.createElement('div'); card.className = 'clip';
    const v = document.createElement('video'); v.src = url; v.controls = true; v.playsInline = true; v.preload = 'metadata';
    const s = document.createElement('div'); s.className = 'score'; s.textContent = `#${n} · at ${fmt(start)} · hook ${Math.round(score * 100)}%`;
    const btns = document.createElement('div'); btns.className = 'btns';
    const dl = document.createElement('a'); dl.className = 'button'; dl.textContent = '⬇ Save'; dl.href = url; dl.download = `clip-${String(n).padStart(2, '0')}.mp4`;
    const send = document.createElement('button'); send.textContent = '📤 To Studio'; send.type = 'button';
    send.addEventListener('click', () => sendToStudio(blob, send));
    btns.append(dl, send);
    // Share straight to any app (Instagram, TikTok, WhatsApp, Telegram…) where the phone supports it
    const fileObj = new File([blob], `clip-${String(n).padStart(2, '0')}.mp4`, { type: 'video/mp4' });
    if (navigator.canShare && navigator.canShare({ files: [fileObj] })) {
      const sh = document.createElement('button'); sh.textContent = '🔗 Share'; sh.type = 'button';
      sh.addEventListener('click', async () => { try { await navigator.share({ files: [fileObj], title: 'Bleeding Debts 316' }); } catch {} });
      btns.append(sh);
    }
    card.append(v, s, btns); $('grid').append(card);
  }

  // ---------- send a clip to the Studio: upload it, copy its URL to paste into the Studio (never auto-posts) ----------
  async function sendToStudio(blob, btn) {
    if (blob.size > 24 * 1048576) { btn.textContent = 'Too big (max 24 MB)'; return; }
    let key = '';
    try { key = localStorage.getItem('bd316-admin') || ''; } catch {}
    if (!key) { key = prompt('Admin key (to upload this clip):') || ''; if (key) { try { localStorage.setItem('bd316-admin', key); } catch {} } }
    if (!key) return;
    btn.disabled = true; btn.textContent = 'Uploading…';
    try {
      const r = await fetch('/api/fans/admin/studio-media', { method: 'PUT', headers: { 'Content-Type': 'video/mp4', Authorization: `Bearer ${key}` }, body: blob });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) { btn.textContent = d.error || 'Failed'; btn.disabled = false; return; }
      try { await navigator.clipboard.writeText(d.url); } catch {}
      btn.textContent = '✓ URL copied';
      btn.title = d.url;
      const hint = document.createElement('div'); hint.className = 'score'; hint.textContent = 'Paste this in the Studio → media from URL, then schedule.'; btn.closest('.clip').append(hint);
    } catch (e) { btn.textContent = 'Failed'; btn.disabled = false; }
  }
})();
