/* 🎬 Hook Reel studio (admin): the band makes a fully edited reel by hand, in the browser, with the same look as the
   hive's reels (scripts/tools/lyric-reel.mjs): clips scaled/cropped to the format and cut evenly, photos with a slow
   zoom, the song's colour grade (ClipLooks from /tools/clipper/looks.js), lemon-yellow Nunito lyric lines that appear
   as they are sung with a short fade, an optional gold hook on frame 1, the sound faded in/out and normalised to
   -14 LUFS. Rendering is ffmpeg.wasm from the Clipper (/tools/clipper/vendor). Nothing is uploaded: Download only.
   Text is drawn on canvases in Nunito and laid over the video as PNG overlays timed with enable=between(t,a,b): the
   same approach the Clipper uses for captions (ffmpeg.wasm has no libass). Rules from build.js: args go to ffmpeg
   without a shell, so no single quotes in filters, and commas inside a filter parameter are escaped as "\,". */
(() => {
  const $ = (id) => document.getElementById(id);
  if (!$('rl-box')) return;
  const LK = window.ClipLooks || { LOOKS: { none: { label: 'No grade', vf: 'null' } }, LYRIC_STYLE: { font: 'Nunito', weight: 900, color: '#E9F23A', size: 66, lowMargin: 470 }, lookFor: () => 'null' };
  const LS = LK.LYRIC_STYLE;
  const el = (tag, text, cls) => { const e = document.createElement(tag); if (text != null) e.textContent = text; if (cls) e.className = cls; return e; };
  const even = (n) => Math.max(2, Math.round(n / 2) * 2);
  const sec = (n) => `${(+n).toFixed(1)} s`;
  const FORMATS = { '9:16': [1080, 1920], '4:5': [1080, 1350], '1:1': [1080, 1080] };
  const MOTIONS = ['fade', 'karaoke', 'pop', 'typewriter', 'bounce'];
  const IMG_SECS = 2.5, HOOK_SECS = 1.6, MAX_HOOK_WORDS = 14, GOLD = '#ffd166';
  const isAudio = (f) => /^audio\//.test(f.type) || /\.(flac|mp3|wav|m4a|aac|ogg|opus)$/i.test(f.name);
  const isVideo = (f) => /^video\//.test(f.type) || /\.(mp4|mov|webm|mkv|m4v|3gp|avi)$/i.test(f.name);
  const isImage = (f) => /^image\//.test(f.type) || /\.(jpe?g|png|webp|gif|avif|heic)$/i.test(f.name);

  let clips = [], seq = 0, audioFile = null, audioDur = 0, hooks = {}, ffmpeg = null, busy = false, stopped = false, outUrl = null, logoImg = null;
  const msg = (t) => { $('rl-msg').textContent = t || ''; };
  const phase = (t) => { $('rl-phase').textContent = t || ''; };

  // ---------- looks and song hooks ----------
  for (const [k, v] of Object.entries(LK.LOOKS)) { const o = el('option', v.label); o.value = k; $('rl-look').append(o); }
  $('rl-look').value = 'none';
  fetch('/tools/clipper/hooks.json').then((r) => (r.ok ? r.json() : {})).then((d) => {
    hooks = Object.fromEntries(Object.entries(d || {}).filter(([k, v]) => !k.startsWith('_') && v && Array.isArray(v.lines)));
    window.HookReelHooks = hooks; // the Lyric Studio checks lines against these official sheets
    for (const k of Object.keys(hooks)) { const o = el('option', LK.LOOKS[k]?.label?.replace(/\s*\(.*\)$/, '') || k); o.value = k; $('rl-song').append(o); }
  }).catch(() => { /* the band can still use its own sound */ });

  // White band logo (same source as the video editor's watermark)
  fetch('/logo.svg').then((r) => r.text()).then((svg) => {
    const vb = (svg.match(/viewBox="([^"]+)"/) || [])[1] || '0 0 1224 616';
    const inner = svg.replace(/^[\s\S]*?<symbol[^>]*>/, '').replace(/<\/symbol>[\s\S]*$/, '').replace(/currentColor/g, '#fff');
    const img = new Image(); img.onload = () => { logoImg = img; };
    img.src = URL.createObjectURL(new Blob([`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}">${inner}</svg>`], { type: 'image/svg+xml' }));
  }).catch(() => {});

  // ---------- clips: add, reorder (drag on a computer, ▲ ▼ everywhere), remove ----------
  function addFiles(list) {
    const skipped = [];
    for (const f of list) {
      if (isAudio(f) && !isVideo(f)) { setAudio(f); continue; }
      const kind = isVideo(f) ? 'video' : isImage(f) ? 'image' : null;
      if (!kind) { skipped.push(f.name); continue; }
      clips.push({ id: ++seq, file: f, kind, url: URL.createObjectURL(f), from: 0 });
    }
    msg(skipped.length ? `Not a video, photo or sound: ${skipped.join(', ')}` : '');
    drawList();
  }
  function move(i, d) { const j = i + d; if (j < 0 || j >= clips.length) return; [clips[i], clips[j]] = [clips[j], clips[i]]; drawList(); }
  let dragFrom = -1;
  function drawList() {
    const box = $('rl-list'); box.replaceChildren();
    clips.forEach((c, i) => {
      const li = el('li', null, 'rl-item'); li.draggable = true;
      const th = el(c.kind === 'video' ? 'video' : 'img', null, 'rl-thumb');
      th.src = c.kind === 'video' ? `${c.url}#t=0.1` : c.url; if (c.kind === 'video') { th.muted = true; th.preload = 'metadata'; th.playsInline = true; } else th.alt = '';
      const info = el('div', null, 'rl-info');
      info.append(el('span', `${i + 1}. ${c.file.name}`, 'rl-name'), el('span', c.kind === 'video' ? '🎞️ Video' : '🖼️ Photo', 'small muted'));
      if (c.kind === 'video') {
        const lab = el('label', 'From second', 'rl-from'); const inp = el('input'); inp.type = 'number'; inp.min = '0'; inp.step = '0.5'; inp.value = String(c.from);
        inp.setAttribute('aria-label', `Clip ${i + 1} starts from second`);
        inp.addEventListener('change', () => { c.from = Math.max(0, +inp.value || 0); });
        lab.append(inp); info.append(lab);
      }
      const btns = el('div', null, 'rl-btns');
      const b = (t, label, fn) => { const x = el('button', t, 'ghost'); x.type = 'button'; x.setAttribute('aria-label', label); x.addEventListener('click', fn); btns.append(x); return x; };
      b('▲', `Move clip ${i + 1} up`, () => move(i, -1)).disabled = i === 0;
      b('▼', `Move clip ${i + 1} down`, () => move(i, 1)).disabled = i === clips.length - 1;
      b('✕', `Remove clip ${i + 1}`, () => { URL.revokeObjectURL(c.url); clips.splice(i, 1); drawList(); });
      li.addEventListener('dragstart', (e) => { dragFrom = i; li.classList.add('drag'); try { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', String(i)); } catch { /* old browsers */ } });
      li.addEventListener('dragend', () => { dragFrom = -1; li.classList.remove('drag'); });
      li.addEventListener('dragover', (e) => { if (dragFrom < 0) return; e.preventDefault(); li.classList.add('target'); });
      li.addEventListener('dragleave', () => li.classList.remove('target'));
      li.addEventListener('drop', (e) => { if (dragFrom < 0) return; e.preventDefault(); e.stopPropagation(); const [c2] = clips.splice(dragFrom, 1); clips.splice(i, 0, c2); dragFrom = -1; drawList(); });
      li.append(th, info, btns); box.append(li);
    });
    const v = clips.filter((c) => c.kind === 'video').length;
    $('rl-droptext').textContent = clips.length ? `${clips.length} clip(s): ${v} video(s), ${clips.length - v} photo(s). Tap or drop to add more.` : 'Tap to add videos and photos, or drop them here (also the sound file)';
  }
  $('rl-files').addEventListener('change', (e) => { addFiles([...e.target.files]); e.target.value = ''; });
  const drop = $('rl-drop');
  const hasFiles = (e) => [...(e.dataTransfer?.types || [])].includes('Files');
  ['dragenter', 'dragover'].forEach((t) => drop.addEventListener(t, (e) => { if (!hasFiles(e)) return; e.preventDefault(); drop.classList.add('over'); }));
  ['dragleave', 'drop'].forEach((t) => drop.addEventListener(t, (e) => { e.preventDefault(); drop.classList.remove('over'); }));
  drop.addEventListener('drop', (e) => { if (e.dataTransfer?.files?.length) addFiles([...e.dataTransfer.files]); });

  // ---------- sound ----------
  const player = $('rl-player');
  const sliders = () => { $('rl-o-start').textContent = sec($('rl-start').value); $('rl-o-len').textContent = sec($('rl-len').value); };
  const setRange = (start, len) => {
    const s = $('rl-start');
    if (+s.max < start + 1) s.max = String(Math.ceil(start + len + 1));
    s.value = String(start); $('rl-len').value = String(Math.min(60, Math.max(3, len))); sliders();
  };
  function setAudio(f) {
    audioFile = f; audioDur = 0;
    const mbs = (f.size / 1048576).toFixed(1);
    $('rl-audio-meta').textContent = `🎵 ${f.name} · ${mbs} MB`;
    try { player.src = URL.createObjectURL(f); } catch { /* still used for the render */ }
    player.onloadedmetadata = () => {
      audioDur = player.duration || 0;
      if (audioDur && isFinite(audioDur)) {
        $('rl-start').max = String(Math.max(0, Math.floor((audioDur - 1) * 10) / 10));
        $('rl-audio-meta').textContent = `🎵 ${f.name} · ${Math.floor(audioDur / 60)}:${String(Math.floor(audioDur % 60)).padStart(2, '0')} · ${mbs} MB`;
      }
    };
    player.onerror = () => { $('rl-audio-meta').textContent = `🎵 ${f.name} · ${mbs} MB · this browser cannot play it here, but the reel will still use it.`; };
  }
  $('rl-audio').addEventListener('change', (e) => { const f = e.target.files[0]; if (f) setAudio(f); });
  $('rl-start').addEventListener('input', sliders); $('rl-len').addEventListener('input', sliders); sliders();
  let stopAt = null;
  player.addEventListener('timeupdate', () => { if (stopAt != null && player.currentTime >= stopAt) { player.pause(); stopAt = null; } });
  $('rl-listen').addEventListener('click', () => {
    if (!audioFile) { msg('Add a sound or song file first.'); return; }
    player.currentTime = +$('rl-start').value; stopAt = +$('rl-start').value + +$('rl-len').value; player.play().catch(() => msg('This browser cannot play this file here; the reel will still use it.'));
  });

  // Band song: jump to the hook window (or the short loop), fill the lyrics, pick the song's look
  function applySong() {
    const k = $('rl-song').value, h = hooks[k]; if (!h) return;
    const loop = $('rl-loop').checked && h.loopDur > 0;
    const at = loop ? h.loopAt : h.at, dur = loop ? h.loopDur : h.dur;
    setRange(at, dur);
    const shift = h.at - at;
    $('rl-lyrics').value = h.lines.map((t, i) => [+(h.lineStarts?.[i] ?? (i * dur) / h.lines.length) + shift, t]).filter(([t]) => t >= 0 && t < dur).map(([t, line]) => `${t.toFixed(2)} | ${line}`).join('\n');
    if (LK.LOOKS[k]) $('rl-look').value = k;
    $('rl-audio-meta').textContent = audioFile ? `🎵 ${audioFile.name} · the reel uses ${sec(at)} to ${sec(at + dur)} (check it is the master of this song: ${h.audio || 'FLAC/MP3/WAV'})` : `Drop the master file of this song (${h.audio || 'FLAC/MP3/WAV'}). The reel uses ${sec(at)} to ${sec(at + dur)}.`;
  }
  $('rl-song').addEventListener('change', applySong);
  $('rl-loop').addEventListener('change', applySong);
  $('rl-hook').addEventListener('input', () => { const n = $('rl-hook').value.trim().split(/\s+/).filter(Boolean).length; $('rl-hook-msg').textContent = n > MAX_HOOK_WORDS ? `${n} words: only the first ${MAX_HOOK_WORDS} are shown.` : ''; });

  // ---------- lyrics ----------
  function parseLyrics(len) {
    const rows = $('rl-lyrics').value.split('\n').map((r) => r.trim()).filter((r) => r && !r.startsWith('#'));
    const out = [], bad = [];
    rows.forEach((r, i) => { const m = /^(\d+(?:[.,]\d+)?)\s*\|\s*(.+)$/.exec(r); if (m) out.push({ t: +m[1].replace(',', '.'), text: m[2].trim() }); else bad.push(i + 1); });
    if (bad.length) throw new Error(`Lyrics row ${bad.join(', ')}: write it as "seconds | line", e.g. "2.5 | Cutting winds approaching".`);
    return out.filter((l) => l.t < len).sort((a, b) => a.t - b.t);
  }
  const sentence = (t) => t.charAt(0).toLocaleUpperCase() + t.slice(1);

  // ---------- drawing text (canvas -> PNG) ----------
  const FONT = (px) => `${LS.weight || 900} ${px}px ${LS.font || 'Nunito'}, "Arial Black", system-ui, sans-serif`;
  function wrap(g, words, maxW) {
    const sp = g.measureText(' ').width, lines = []; let cur = [], cw = 0;
    words.forEach((t, i) => { const w = g.measureText(t).width; if (cur.length && cw + sp + w > maxW) { lines.push({ items: cur, w: cw }); cur = []; cw = 0; } cw += (cur.length ? sp : 0) + w; cur.push({ t, i, w }); });
    if (cur.length) lines.push({ items: cur, w: cw });
    return { lines, sp };
  }
  // words: strings; lit: how many words are already sung (karaoke), -1 = whole line in the lyric colour
  // shown: how many words are drawn (typewriter; the layout stays fixed), up: index of the word lifted (bounce)
  function textCanvas(words, { W, size, color, outline, shadow, lit = -1, margin, shown = Infinity, up = -1 }) {
    const pad = Math.ceil(size * 0.35 + outline + shadow), lineH = Math.round(size * 1.22);
    const c = document.createElement('canvas'); let g = c.getContext('2d'); g.font = FONT(size);
    const { lines, sp } = wrap(g, words, W - margin * 2);
    c.width = W; c.height = lines.length * lineH + pad * 2;
    g = c.getContext('2d'); g.font = FONT(size); g.textBaseline = 'middle'; g.lineJoin = 'round';
    lines.forEach((ln, li) => {
      let x = (W - ln.w) / 2; const y = pad + li * lineH + lineH / 2;
      for (const it of ln.items) {
        if (it.i >= shown) break;
        const yy = it.i === up ? y - Math.round(size * 0.14) : y;
        g.save();
        g.shadowColor = 'rgba(0,0,0,0.45)'; g.shadowOffsetX = shadow; g.shadowOffsetY = shadow; g.shadowBlur = shadow;
        if (outline) { g.lineWidth = outline * 2; g.strokeStyle = 'rgba(0,0,0,0.7)'; g.strokeText(it.t, x, yy); g.shadowColor = 'transparent'; }
        g.fillStyle = lit < 0 || it.i < lit ? color : '#ffffff'; g.fillText(it.t, x, yy);
        g.restore();
        x += it.w + sp;
      }
    });
    return { canvas: c, pad };
  }
  function faded(c, a) { const o = document.createElement('canvas'); o.width = c.width; o.height = c.height; const g = o.getContext('2d'); g.globalAlpha = a; g.drawImage(c, 0, 0); return o; }
  const png = async (c) => new Uint8Array(await (await new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('Could not draw the text'))), 'image/png'))).arrayBuffer());
  // A photo, covered and centred on a frame of the reel's size (any format the browser can open, rotated correctly)
  async function photoPng(file, P) {
    let bmp;
    try { bmp = await createImageBitmap(file); } catch {
      bmp = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error(`This photo cannot be opened: ${file.name}`)); i.src = URL.createObjectURL(file); });
    }
    const iw = bmp.width || bmp.naturalWidth, ih = bmp.height || bmp.naturalHeight, s = Math.max(P.w / iw, P.h / ih);
    const c = document.createElement('canvas'); c.width = P.w; c.height = P.h;
    const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, P.w, P.h);
    g.drawImage(bmp, (P.w - iw * s) / 2, (P.h - ih * s) / 2, iw * s, ih * s);
    try { bmp.close?.(); } catch { /* an <img> */ }
    return png(c);
  }

  // ---------- ffmpeg.wasm (the Clipper's engine, loaded only when needed) ----------
  const loadScript = (src) => new Promise((res, rej) => { if (document.querySelector(`script[data-rl="${src}"]`)) return res(); const s = document.createElement('script'); s.src = src; s.dataset.rl = src; s.onload = res; s.onerror = () => rej(new Error('The video engine files did not load. Check the connection and try again.')); document.head.append(s); });
  const logTail = [];
  let onTime = null;
  async function loadFfmpeg() {
    if (ffmpeg) return ffmpeg;
    phase('Loading the video engine (one time, about 10 MB)…');
    await loadScript('/tools/clipper/vendor/util.js'); await loadScript('/tools/clipper/vendor/ffmpeg.js');
    if (typeof FFmpegWASM === 'undefined' || typeof FFmpegUtil === 'undefined') throw new Error('The video engine did not start. Refresh the page, or try Chrome or Firefox.');
    const f = new FFmpegWASM.FFmpeg();
    f.on('log', ({ message }) => {
      logTail.push(message); if (logTail.length > 12) logTail.shift();
      if (window.__rlDebug) console.log(message); // set by the automated test to see the engine's log
      const m = /time=(\d+):(\d+):(\d+(?:\.\d+)?)/.exec(message); if (m && onTime) onTime(+m[1] * 3600 + +m[2] * 60 + +m[3]);
    });
    const base = new URL('/tools/clipper/vendor/', location.href).href;
    const coreURL = await FFmpegUtil.toBlobURL(base + 'ffmpeg-core.js', 'text/javascript');
    phase('Unpacking the video engine…');
    const resp = await fetch(base + 'ffmpeg-core.wasm.gz');
    if (!resp.ok) throw new Error(`Engine file missing (${resp.status}). Refresh the page.`);
    let bytes = new Uint8Array(await resp.arrayBuffer());
    if (bytes[0] === 0x1f && bytes[1] === 0x8b) {
      if (typeof DecompressionStream === 'undefined') throw new Error('This browser is too old to unpack the video engine. Try Chrome or Firefox.');
      bytes = new Uint8Array(await new Response(new Response(bytes).body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
    }
    await f.load({ coreURL, wasmURL: URL.createObjectURL(new Blob([bytes], { type: 'application/wasm' })) });
    ffmpeg = f; return f;
  }

  // ---------- render ----------
  const btn = $('rl-render'), prog = $('rl-progress');
  async function render() {
    if (busy) return;
    msg('');
    if (!clips.length) { msg('Add at least one video or photo.'); return; }
    const len = Math.max(1, +$('rl-len').value), start = Math.max(0, +$('rl-start').value);
    let lyr = [];
    try { lyr = $('rl-lyr-on').checked ? parseLyrics(len) : []; } catch (e) { msg(e.message); return; }
    if (!audioFile && $('rl-song').value) { msg('Drop the master file of the song (FLAC, MP3 or WAV) in step 2 first, or pick "My own sound".'); return; }
    busy = true; stopped = false; btn.disabled = true; $('rl-stop').hidden = false; prog.hidden = false; prog.value = 0; $('rl-result').hidden = true;
    const written = [];
    let mounted = false;
    try {
      const [bw, bh] = FORMATS[$('rl-format').value] || FORMATS['9:16'];
      const q = $('rl-quality').value === 'best' ? 1 : 2 / 3;
      const P = { w: even(bw * q), h: even(bh * q) }, s = P.w / 1080, tall = P.h / P.w > 1.6;
      try { await document.fonts.load(FONT(Math.round(LS.size * s)), 'Aăîșț'); } catch { /* fallback font */ }
      const f = await loadFfmpeg();
      if (stopped) throw new Error('stopped');

      // inputs: videos and the sound are mounted (read from disk on demand, not copied into memory)
      phase('Preparing the clips…');
      const files = [], name = (fl, i, p) => `${p}${i}${(/\.[a-z0-9]{2,5}$/i.exec(fl.name)?.[0] || '').toLowerCase()}`;
      clips.forEach((c, i) => { if (c.kind === 'video') { c.path = `/rl/${name(c.file, i, 'v')}`; files.push(new File([c.file], c.path.slice(4))); } });
      const apath = audioFile ? `/rl/${name(audioFile, 0, 'a')}` : null;
      if (audioFile) files.push(new File([audioFile], apath.slice(4)));
      try { await f.unmount('/rl'); } catch { /* not mounted */ }
      if (files.length) {
        try { try { await f.createDir('/rl'); } catch { /* exists */ } await f.mount('WORKERFS', { files }, '/rl'); mounted = true; } catch {
          for (const fl of files) { const p = fl.name; await f.writeFile(p, new Uint8Array(await fl.arrayBuffer())); written.push(p); }
          clips.forEach((c) => { if (c.path) c.path = c.path.slice(4); });
        }
      }
      const apathUsed = audioFile ? (mounted ? apath : apath.slice(4)) : null;
      for (const [i, c] of clips.entries()) if (c.kind === 'image') { c.path = `img${i}.png`; await f.writeFile(c.path, await photoPng(c.file, P)); written.push(c.path); }

      // timing: photos 2.5 s each (shorter if the reel is short), videos share the rest evenly
      const nImg = clips.filter((c) => c.kind === 'image').length, nVid = clips.length - nImg;
      const imgSecs = nVid ? Math.min(IMG_SECS, (len * 0.6) / Math.max(1, nImg)) : len / nImg;
      const vidSecs = nVid ? (len - imgSecs * nImg) / nVid : 0;
      // a template hands over exact, beat-locked shot lengths (c.dur); hand-made reels keep the even split above
      const fixedDur = clips.length > 0 && clips.every((c) => c.dur > 0);
      const args = [], parts = [], zoom = $('rl-zoom').checked;
      let k = 0;
      const fit = `scale=${P.w}:${P.h}:force_original_aspect_ratio=increase,crop=${P.w}:${P.h},setsar=1`;
      for (const c of clips) {
        const d = (fixedDur ? c.dur : (c.kind === 'image' ? imgSecs : vidSecs)).toFixed(3);
        if (c.kind === 'video') {
          args.push('-stream_loop', '-1', '-ss', String(c.from || 0), '-t', d, '-i', c.path);
          parts.push(`[${k}:v]${fit},fps=30,format=yuv420p,trim=duration=${d},setpts=PTS-STARTPTS[c${k}]`);
        } else {
          args.push('-loop', '1', '-framerate', '30', '-t', d, '-i', c.path);
          const z = zoom ? `zoompan=z=min(zoom+0.0007\\,1.1):d=1:x=iw/2-(iw/zoom/2):y=ih/2-(ih/zoom/2):s=${P.w}x${P.h}:fps=30,` : 'fps=30,';
          parts.push(`[${k}:v]${z}setsar=1,format=yuv420p,trim=duration=${d},setpts=PTS-STARTPTS[c${k}]`);
        }
        k++;
      }
      parts.push(`${clips.map((_, i) => `[c${i}]`).join('')}concat=n=${clips.length}:v=1:a=0[vc]`);
      let ai = -1;
      if (apathUsed) { args.push('-ss', String(start), '-t', String(len), '-i', apathUsed); ai = k++; }

      // overlays: lyric lines (with a short fade made of two see-through steps each way), hook, logo
      phase('Drawing the lyrics…');
      const ov = [];
      const addOv = async (canvas, x, y, from, to) => { const nm = `o${ov.length}.png`; await f.writeFile(nm, await png(canvas)); written.push(nm); ov.push({ nm, x: Math.max(0, Math.round(x)), y: Math.max(0, Math.round(y)), from, to }); };
      const size = Math.round(LS.size * s), outline = Math.max(1, Math.round(1.5 * s)), shadow = Math.max(1, Math.round(2 * s)), margin = Math.round(90 * s);
      const upper = $('rl-case').value === 'upper', motion = $('rl-motion').value, low = $('rl-pos').value === 'low';
      const lowM = tall ? Math.round((LS.lowMargin / 1920) * P.h) : Math.round(P.h * 0.11);
      const song = hooks[$('rl-song').value];
      const sungWords = song?.words?.map((w) => ({ start: w.start - start, end: w.end - start })) || null;
      const F = 1 / 30;
      for (const [i, l] of lyr.entries()) {
        const end = Math.min(len, lyr[i + 1]?.t ?? l.t + 4), text = upper ? l.text.toLocaleUpperCase() : sentence(l.text);
        const words = text.split(/\s+/).filter(Boolean);
        const style = { W: P.w, size, color: LS.color, outline, shadow, margin };
        const base = textCanvas(words, style);
        const y = low ? P.h - lowM - (base.canvas.height - base.pad) : (P.h - base.canvas.height) / 2;
        // word start times for this line: the sheet's sung times when they match, else evenly spread
        const wordTimes = (spanEnd) => {
          let ws = sungWords ? sungWords.filter((w) => w.start >= l.t - 0.15 && w.start < end) : [];
          if (ws.length !== words.length) { const st = (spanEnd - l.t) / words.length; ws = words.map((_, j) => ({ start: l.t + j * st })); }
          return ws.map((w, j) => (j ? Math.max(l.t, w.start) : l.t));
        };
        const fadeOut = async (canvas, from) => {
          if (end - from > 0.3) {
            await addOv(canvas, 0, y, from, end - 0.14 - 0.001);
            await addOv(faded(canvas, 0.66), 0, y, end - 0.14, end - 0.07 - 0.001);
            await addOv(faded(canvas, 0.33), 0, y, end - 0.07, end - 0.001);
          } else await addOv(canvas, 0, y, from, end - 0.001);
        };
        if (motion === 'pop' && end - l.t > 0.5) {
          // scale 0.86 → 1.08 → 1: the line lands on the beat
          for (const [k, a, b] of [[0.86, l.t, l.t + F], [1.08, l.t + F, l.t + 3 * F]]) {
            const c = textCanvas(words, { ...style, size: Math.round(size * k) });
            await addOv(c.canvas, 0, y + (base.canvas.height - c.canvas.height) / 2, a, b - 0.001);
          }
          await fadeOut(base.canvas, l.t + 3 * F);
        } else if (motion === 'typewriter' && end - l.t > 0.5) {
          const ts = wordTimes(l.t + Math.min(0.9, (end - l.t) * 0.6));
          for (let j = 0; j < words.length - 1; j++) await addOv(textCanvas(words, { ...style, shown: j + 1 }).canvas, 0, y, ts[j], Math.max(ts[j] + F, ts[j + 1]) - 0.001);
          await fadeOut(base.canvas, Math.max(l.t, ts[words.length - 1]));
        } else if (motion === 'bounce' && end - l.t > 0.5) {
          const ts = wordTimes(end);
          for (let j = 0; j < words.length; j++) {
            const a = ts[j], b = Math.min(end, Math.max(a + F, a + 0.16, ts[j + 1] ?? 0));
            await addOv(textCanvas(words, { ...style, up: j }).canvas, 0, y, a, b - 0.001);
            const next = ts[j + 1] ?? end;
            if (next - b > F) await addOv(base.canvas, 0, y, b, next - 0.001);
          }
        } else if (motion === 'karaoke') {
          let ws = sungWords ? sungWords.filter((w) => w.start >= l.t - 0.15 && w.start < end) : [];
          if (ws.length !== words.length) { const st = (end - l.t) / words.length; ws = words.map((_, j) => ({ start: l.t + j * st })); }
          for (let j = 0; j < words.length; j++) {
            const a = j ? Math.max(l.t, ws[j].start) : l.t, b = j + 1 < words.length ? Math.max(a + F, ws[j + 1].start) : end;
            await addOv(textCanvas(words, { ...style, lit: j + 1 }).canvas, 0, y, a, b - 0.001);
          }
        } else if (end - l.t > 0.5) {
          await addOv(faded(base.canvas, 0.4), 0, y, l.t, l.t + F - 0.001);
          await addOv(faded(base.canvas, 0.75), 0, y, l.t + F, l.t + 2 * F - 0.001);
          await addOv(base.canvas, 0, y, l.t + 2 * F, end - 0.14 - 0.001);
          await addOv(faded(base.canvas, 0.66), 0, y, end - 0.14, end - 0.07 - 0.001);
          await addOv(faded(base.canvas, 0.33), 0, y, end - 0.07, end - 0.001);
        } else await addOv(base.canvas, 0, y, l.t, end - 0.001);
        if (stopped) throw new Error('stopped');
      }
      const hookWords = $('rl-hook').value.trim().split(/\s+/).filter(Boolean).slice(0, MAX_HOOK_WORDS).map((w) => w.toLocaleUpperCase());
      if (hookWords.length) {
        const h = textCanvas(hookWords, { W: P.w, size: Math.round(118 * s), color: GOLD, outline: Math.max(2, Math.round(8 * s)), shadow: Math.max(1, Math.round(4 * s)), margin: Math.round(70 * s) });
        const y = Math.round((260 / 1920) * P.h) - h.pad, hs = Math.min(HOOK_SECS, len);
        await addOv(h.canvas, 0, y, 0, hs - 0.25 - 0.001);
        await addOv(faded(h.canvas, 0.6), 0, y, hs - 0.25, hs - 0.12 - 0.001);
        await addOv(faded(h.canvas, 0.25), 0, y, hs - 0.12, hs - 0.001);
      }
      if ($('rl-logo').checked && logoImg) {
        const w = Math.round(P.w * 0.22), h = Math.round(w * (logoImg.naturalHeight || 616) / (logoImg.naturalWidth || 1224));
        const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.globalAlpha = 0.85; g.drawImage(logoImg, 0, 0, w, h);
        await addOv(c, P.w - w - P.w * 0.04, P.h * 0.03, -1, -1);
      }
      for (const o of ov) args.push('-i', o.nm);

      const graph = (look) => {
        const g = [...parts, `[vc]${LK.lookFor(look)}[g0]`];
        let label = 'g0';
        ov.forEach((o, i) => {
          const en = o.from < 0 ? '' : `:enable=between(t\\,${o.from.toFixed(3)}\\,${o.to.toFixed(3)})`;
          g.push(`[${label}][${k + i}:v]overlay=${o.x}:${o.y}${en}[g${i + 1}]`); label = `g${i + 1}`;
        });
        g.push(`[${label}]format=yuv420p[vout]`);
        g.push(ai >= 0
          ? `[${ai}:a]afade=t=in:d=0.25,afade=t=out:st=${Math.max(0, len - 0.8).toFixed(2)}:d=0.8,loudnorm=I=-14:TP=-1.5:LRA=11,aresample=48000,aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo,apad[aout]`
          : `aevalsrc=0|0:c=stereo:s=48000:d=${len.toFixed(3)}[aout]`);
        return g.join(';');
      };
      const best = $('rl-quality').value === 'best';
      const kbps = Math.max(1200, Math.min(best ? 8000 : 4500, Math.floor((21 * 8192) / Math.max(1, len)) - 160));
      const enc = ['-c:v', 'libx264', '-preset', best ? 'veryfast' : 'ultrafast', '-crf', best ? '21' : '25', '-maxrate', `${kbps}k`, '-bufsize', `${kbps * 2}k`, '-pix_fmt', 'yuv420p', '-r', '30', '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', '-t', String(len), 'reel.mp4'];
      const look = $('rl-look').value;
      onTime = (t) => { prog.value = Math.min(1, t / len); phase(`Rendering ${Math.round(Math.min(1, t / len) * 100)}%…`); };
      let data = null;
      for (const lk of look === 'none' ? ['none'] : [look, 'none']) {
        phase('Rendering 0%…'); logTail.length = 0;
        const code = await f.exec([...args, '-filter_complex', graph(lk), '-map', '[vout]', '-map', '[aout]', ...enc]);
        if (stopped) throw new Error('stopped');
        try { data = code === 0 ? await f.readFile('reel.mp4') : null; } catch { data = null; }
        try { await f.deleteFile('reel.mp4'); } catch { /* none */ }
        if (data && data.length > 2000) { if (lk !== look) msg('The colour grade could not be applied on this device, so the reel was made without it.'); break; }
        data = null;
      }
      if (!data) throw new Error(`The video engine could not make the reel. ${logTail.filter((m) => /error|invalid|unable|not found|failed/i.test(m)).slice(-2).join(' ') || 'Try fewer or shorter clips, Fast quality, or a computer.'}`);
      const blob = new Blob([data.buffer], { type: 'video/mp4' });
      if (outUrl) URL.revokeObjectURL(outUrl);
      outUrl = URL.createObjectURL(blob);
      const v = $('rl-out'); v.src = outUrl;
      v.onloadedmetadata = () => { $('rl-out-meta').textContent = `${v.duration.toFixed(1)} s · ${v.videoWidth}×${v.videoHeight} · ${(blob.size / 1048576).toFixed(1)} MB`; };
      $('rl-download').href = outUrl;
      const file = new File([blob], 'bd316-hook-reel.mp4', { type: 'video/mp4' });
      const share = $('rl-share'); share.hidden = !(navigator.canShare && navigator.canShare({ files: [file] }));
      share.onclick = () => navigator.share({ files: [file], title: 'Bleeding Debts 316' }).catch(() => {});
      $('rl-result').hidden = false; prog.value = 1;
      phase(`Done ✅ ${(blob.size / 1048576).toFixed(1)} MB${blob.size > 24 * 1048576 ? ' (over 24 MB: choose Fast quality or a shorter reel for Instagram uploads here)' : ''}`);
      $('rl-result').scrollIntoView({ block: 'nearest' });
    } catch (e) {
      if (stopped) phase('Stopped.');
      else { phase(''); msg(String(e?.message || e)); }
    } finally {
      onTime = null;
      if (ffmpeg) {
        for (const p of written) { try { await ffmpeg.deleteFile(p); } catch { /* gone */ } }
        if (mounted) { try { await ffmpeg.unmount('/rl'); } catch { /* gone */ } }
      }
      busy = false; btn.disabled = false; $('rl-stop').hidden = true; prog.hidden = true;
    }
  }
  btn.addEventListener('click', render);

  // 🧩 Music templates → Hook Reel studio: the template's shots (file, start in the file, exact length), the song window,
  // the official lyric lines and the format arrive here; the band checks them and presses 🎬 Make the reel.
  window.HookReel = {
    load({ shots, song, start, len, lyrics, format, karaoke, motion }) {
      if (busy) throw new Error('The Hook Reel studio is busy rendering; wait for it to finish.');
      if (!FORMATS[format]) throw new Error(`The Hook Reel studio renders 9:16, 4:5 and 1:1 (not ${format}) for now.`);
      clips = shots.map((x) => ({ id: ++seq, file: x.file, kind: x.kind, url: URL.createObjectURL(x.file), from: +x.from || 0, dur: +x.dur }));
      drawList();
      if (song && hooks[song]) { $('rl-song').value = song; if (LK.LOOKS[song]) $('rl-look').value = song; }
      $('rl-format').value = format;
      setRange(start, len);
      $('rl-lyr-on').checked = lyrics.length > 0;
      $('rl-lyrics').value = lyrics.map((l) => `${l.t.toFixed(2)} | ${l.text}`).join('\n');
      $('rl-motion').value = MOTIONS.includes(motion) ? motion : karaoke ? 'karaoke' : 'fade';
      msg(audioFile ? `Template loaded: ${clips.length} shots, ${sec(len)}. Press 🎬 Make the reel.` : `Template loaded: ${clips.length} shots, ${sec(len)}. Add the song master (sound file), then press 🎬 Make the reel.`);
    },
  };
  $('rl-stop').addEventListener('click', () => { stopped = true; try { ffmpeg?.terminate(); } catch { /* already stopped */ } ffmpeg = null; phase('Stopping…'); });
})();
