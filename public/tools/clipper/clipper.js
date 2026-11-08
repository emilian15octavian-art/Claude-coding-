/* Clipper Studio: in-browser video clipping with hook detection, 9:16 reframe, beat punch and captions.
   Everything runs locally (ffmpeg.wasm + a local speech model). Nothing is uploaded. */
(() => {
  const $ = (id) => document.getElementById(id);
  const fmt = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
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
    if (!f || !f.type.startsWith('video/')) return;
    file = f; cancelled = false;
    const url = URL.createObjectURL(f);
    preview.src = url; preview.hidden = false; $('droptext').textContent = f.name;
    preview.onloadedmetadata = () => { dur = preview.duration; $('meta').textContent = `${f.name} · ${fmt(dur)} · ${(f.size / 1048576).toFixed(0)} MB`; $('opts').hidden = false; estimate(); };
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
    setPhase('Loading the video engine (one time)…');
    const { FFmpeg } = FFmpegWASM; const { toBlobURL } = FFmpegUtil;
    ffmpeg = new FFmpeg();
    ffmpeg.on('progress', ({ progress }) => { if (progress >= 0 && progress <= 1) log(`Rendering ${Math.round(progress * 100)}%`); });
    const base = 'https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.12.6/dist/umd';
    await ffmpeg.load({ coreURL: await toBlobURL(`${base}/ffmpeg-core.js`, 'text/javascript'), wasmURL: await toBlobURL(`${base}/ffmpeg-core.wasm`, 'application/wasm') });
    return ffmpeg;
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
      const moments = $('opts').querySelector('[name=mode]:checked').value === 'hooks' ? await findMoments(len, want) : evenMoments(len, want);
      const f = await loadFfmpeg();
      await f.writeFile('in', new Uint8Array(await file.arrayBuffer()));
      if (wantCap) await loadWhisper();
      let done = 0;
      for (const m of moments) {
        if (cancelled) break;
        setPhase(`Clip ${done + 1} of ${moments.length}`); setFill(done / moments.length);
        const out = `c${done}.mp4`;
        // Build the video filter for the chosen platform size
        const vf = [];
        const ar = P.w / P.h;
        vf.push(`crop='min(iw,ih*${ar.toFixed(5)})':'min(ih,iw/${ar.toFixed(5)})'`, `scale=${P.w}:${P.h}`, 'setsar=1');
        if (punch) vf.push(`zoompan=z='min(zoom+0.0005,1.08)':d=1:x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':s=${P.w}x${P.h}`);
        // Spoken captions (burned) if asked
        let subName = null;
        if (wantCap) {
          try {
            const rawArgs = ['-ss', String(m.start), '-i', 'in', '-t', String(len), '-vn', '-ac', '1', '-ar', '16000', '-f', 'wav', 'a.wav'];
            await f.exec(rawArgs);
            const wav = await f.readFile('a.wav');
            const pcm = await clipAudio(new Blob([wav], { type: 'audio/wav' }));
            const r = await transcriber(pcm, { return_timestamps: true, chunk_length_s: 30, language: $('caplang').value === 'auto' ? null : $('caplang').value });
            if ((r.text || '').trim().length > 4) hasSpeech = true;
            const srt = toSrt(r.chunks && r.chunks.length ? r.chunks : [{ timestamp: [0, len], text: r.text || '' }]);
            subName = `s${done}.srt`; await f.writeFile(subName, new TextEncoder().encode(srt));
          } catch (e) { log('Captions skipped for this clip: ' + e.message); subName = null; }
        }
        if (subName) vf.push(`subtitles=${subName}:force_style='FontName=Sans,Fontsize=${T.capSize || 16},Bold=${T.capBold},PrimaryColour=&Hffffff&,OutlineColour=&H000000&,BorderStyle=1,Outline=2,Shadow=1,Alignment=2,MarginV=${P.marginV}'`);
        if (hook) vf.push(`drawtext=text='${esc(hook)}':fontcolor=white:fontsize=54:borderw=4:bordercolor=black:x=(w-text_w)/2:y=h*0.12:line_spacing=8`);
        const args = ['-ss', String(m.start), '-i', 'in', '-t', String(len)];
        if (vf.length) args.push('-vf', vf.join(','));
        args.push('-c:v', 'libx264', '-preset', 'veryfast', '-crf', '23', '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', out);
        // (we always reframe to the chosen size, so no stream-copy shortcut here)
        await f.exec(args);
        const data = await f.readFile(out);
        addClip(new Blob([data.buffer], { type: 'video/mp4' }), done + 1, m.score, m.start);
        try { await f.deleteFile(out); if (subName) await f.deleteFile(subName); await f.deleteFile('a.wav').catch(() => {}); } catch {}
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
    btns.append(dl, send); card.append(v, s, btns); $('grid').append(card);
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
