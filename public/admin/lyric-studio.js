// 🎤 Lyric Studio (AS-4): timing tools for the Hook Reel's lyric rows (#rl-lyrics stays the single source of truth,
// so reel.js renders exactly what is shown here). Tap-to-time while the song plays, ±50 ms nudges (one line or every
// line after it), a waveform of the reel's sound window with the line markers, .lrc/.srt import + export, and a
// warning for any line that is not on the band's sheet (hooks.json). Pure logic lives in lyric-core.mjs (tested).
import { fromRows, toRows, toLrc, fromLrc, toSrt, fromSrt, applyTaps, nudge, peaks, offSheet, detectFormat } from './lyric-core.mjs';

const $ = (id) => document.getElementById(id);
const ta = $('rl-lyrics');
if (ta) {
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const btn = (text, id, cls = 'ghost') => { const b = el('button', cls, text); b.type = 'button'; b.id = id; return b; };
  const box = el('div', 'ls-box'); box.id = 'ls-box';
  box.append(el('h4', null, '🎤 Lyric Studio'));
  const canvas = el('canvas', 'ls-wave'); canvas.id = 'ls-wave'; canvas.height = 96; canvas.setAttribute('role', 'img'); canvas.setAttribute('aria-label', 'Waveform of the reel sound with lyric line markers');
  const row1 = el('div', 'row ls-row'); const row2 = el('div', 'row ls-row'); const row3 = el('div', 'row ls-row');
  const tapStart = btn('🎯 Tap to time', 'ls-tap-start');
  const tapBig = btn('TAP', 'ls-tap', 'ls-tap'); tapBig.hidden = true;
  const tapStop = btn('■ Stop', 'ls-tap-stop'); tapStop.hidden = true;
  row1.append(tapStart, tapStop);
  const minus = btn('−50 ms', 'ls-minus'), plus = btn('+50 ms', 'ls-plus');
  const ripple = el('label', 'row ls-ripple'); const rip = el('input'); rip.type = 'checkbox'; rip.id = 'ls-ripple'; ripple.append(rip, el('span', null, ' and every line after'));
  row2.append(minus, plus, ripple);
  const imp = btn('⇩ Use pasted .lrc / .srt', 'ls-import'), lrc = btn('⬇ .lrc', 'ls-lrc'), srt = btn('⬇ .srt', 'ls-srt');
  row3.append(imp, lrc, srt);
  const msg = el('p', 'small', ''); msg.id = 'ls-msg'; msg.setAttribute('role', 'status');
  const warn = el('p', 'small ls-warn', ''); warn.id = 'ls-warn';
  box.append(canvas, row1, tapBig, row2, row3, msg, warn);
  ta.insertAdjacentElement('afterend', box);

  const lines = () => fromRows(ta.value);
  const write = (ls) => { ta.value = toRows(ls); ta.dispatchEvent(new Event('input', { bubbles: true })); refresh(); };
  const caretLine = () => { const before = ta.value.slice(0, ta.selectionStart); const idx = before.split('\n').filter((r) => r.trim() && !r.trim().startsWith('#')).length - 1; return Math.max(0, idx); };
  const start = () => +($('rl-start')?.value || 0), len = () => +($('rl-len')?.value || 15);
  const audioFile = () => $('rl-audio')?.files?.[0] || null;

  // ---------- waveform ----------
  let wave = null, waveKey = '';
  async function loadWave() {
    const f = audioFile(); const key = f ? `${f.name}:${f.size}:${start()}:${len()}` : '';
    if (!f) { wave = null; waveKey = ''; return; }
    if (key === waveKey) return;
    waveKey = key;
    try {
      const AC = window.OfflineAudioContext || window.webkitOfflineAudioContext; if (!AC) return;
      const buf = await new AC(1, 44100, 44100).decodeAudioData(await f.arrayBuffer());
      const sr = buf.sampleRate, ch = buf.getChannelData(0);
      const a = Math.floor(start() * sr), b = Math.min(ch.length, Math.floor((start() + len()) * sr));
      wave = peaks(ch.subarray(a, Math.max(a + 1, b)), 400);
    } catch { wave = null; msg.textContent = 'This browser could not read the sound for the waveform; timing still works.'; }
  }
  function draw() {
    const w = canvas.clientWidth || 300; canvas.width = Math.round(w * (window.devicePixelRatio || 1)); const g = canvas.getContext('2d'); const W = canvas.width, H = canvas.height;
    g.clearRect(0, 0, W, H); g.fillStyle = '#151515'; g.fillRect(0, 0, W, H);
    if (wave) { g.fillStyle = '#5a5a5a'; for (let i = 0; i < wave.length; i++) { const x = (i / wave.length) * W, h = Math.max(1, wave[i] * (H - 8)); g.fillRect(x, (H - h) / 2, Math.max(1, W / wave.length - 0.5), h); } }
    else { g.fillStyle = '#777'; g.font = `${12 * (window.devicePixelRatio || 1)}px system-ui`; g.fillText('Add the sound (2. Sound) to see its waveform', 8, H / 2); }
    g.fillStyle = '#ffd166';
    for (const l of lines()) { const x = (l.t / len()) * W; if (x >= 0 && x <= W) g.fillRect(x, 0, Math.max(2, W / 300), H); }
    const p = $('rl-player'); if (p && !p.paused) { g.fillStyle = '#e5383b'; g.fillRect(((p.currentTime - start()) / len()) * W, 0, 2, H); }
  }
  function refresh() {
    draw();
    const song = $('rl-song')?.value, h = window.HookReelHooks?.[song];
    const off = h?.lines?.length ? offSheet(lines(), h.lines.join('\n')) : [];
    warn.textContent = off.length ? `⚠️ Not on the band's sheet for this song: ${off.map((l) => `“${l.text}”`).join(', ').slice(0, 220)}. Lyrics must be word for word.` : '';
  }

  // ---------- tap to time ----------
  let tapping = null;
  function stopTap(apply = true) {
    if (!tapping) return;
    const p = $('rl-player'); p?.pause();
    if (apply && tapping.taps.length) {
      // tapped lines get their new times; lines not reached keep the time they had (if any)
      const rest = tapping.old.slice(tapping.taps.length).filter((l) => l.t > tapping.taps.at(-1));
      write(applyTaps(tapping.texts, tapping.taps).concat(rest));
      msg.textContent = `Timed ${tapping.taps.length} of ${tapping.texts.length} line(s).`;
    }
    tapping = null; tapBig.hidden = true; tapStop.hidden = true; tapStart.hidden = false;
  }
  tapStart.addEventListener('click', async () => {
    const texts = lines().map((l) => l.text).concat(ta.value.split('\n').map((r) => r.trim()).filter((r) => r && !r.startsWith('#') && !/^\d+(?:[.,]\d+)?\s*\|/.test(r)));
    if (!texts.length) { msg.textContent = 'Write or paste the lyric lines first (one per row).'; return; }
    const p = $('rl-player'), f = audioFile();
    if (!f || !p) { msg.textContent = 'Add the sound file in 2. Sound first: tapping follows the song.'; return; }
    tapping = { texts, taps: [], old: lines() };
    tapStart.hidden = true; tapStop.hidden = false; tapBig.hidden = false;
    tapBig.textContent = `TAP: ${texts[0]}`; tapBig.focus();
    p.currentTime = start(); await p.play().catch(() => { msg.textContent = 'The browser blocked playback: tap Play once, then Tap to time again.'; stopTap(false); });
    const tick = () => { if (!tapping) return; draw(); if (p.currentTime >= start() + len() || p.ended) stopTap(); else requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
  });
  const tap = () => {
    if (!tapping) return;
    const p = $('rl-player'); tapping.taps.push(+(p.currentTime - start()).toFixed(2));
    const next = tapping.texts[tapping.taps.length];
    if (next) tapBig.textContent = `TAP: ${next}`; else stopTap();
  };
  tapBig.addEventListener('pointerdown', (e) => { e.preventDefault(); tap(); });
  tapBig.addEventListener('keydown', (e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); tap(); } if (e.key === 'Escape') stopTap(); });
  tapStop.addEventListener('click', () => stopTap());

  // ---------- nudges, import, export ----------
  const nudgeBy = (ms) => { const ls = lines(); if (!ls.length) return; const i = Math.min(caretLine(), ls.length - 1); write(nudge(ls, i, ms, { ripple: rip.checked })); msg.textContent = `Line ${i + 1} ${ms > 0 ? 'later' : 'earlier'} by ${Math.abs(ms)} ms${rip.checked ? ', with every line after it' : ''}.`; };
  minus.addEventListener('click', () => nudgeBy(-50));
  plus.addEventListener('click', () => nudgeBy(50));
  imp.addEventListener('click', () => {
    const f = detectFormat(ta.value);
    const ls = f === 'lrc' ? fromLrc(ta.value) : f === 'srt' ? fromSrt(ta.value) : null;
    if (!ls) { msg.textContent = f === 'rows' ? 'These rows are already in the reel format.' : 'Paste an .lrc ([00:12.30] line) or .srt (00:00:12,300 --> …) text into the box first.'; return; }
    write(ls.map((l) => ({ t: Math.max(0, +(l.t - start()).toFixed(2)), text: l.text }))); msg.textContent = `Imported ${ls.length} line(s) from ${f.toUpperCase()} (shifted to the reel's sound window).`;
  });
  const save = (text, name, type) => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); };
  const base = () => ($('rl-song')?.value || 'reel').replace(/[^\w-]+/g, '-');
  lrc.addEventListener('click', () => { const ls = lines(); if (!ls.length) return; save(toLrc(ls.map((l) => ({ ...l, t: l.t + start() })), { title: base() }), `${base()}.lrc`, 'text/plain'); });
  srt.addEventListener('click', () => { const ls = lines(); if (!ls.length) return; save(toSrt(ls), `${base()}.srt`, 'application/x-subrip'); });

  ta.addEventListener('input', () => { if (!tapping) refresh(); });
  for (const id of ['rl-audio', 'rl-start', 'rl-len', 'rl-song']) $(id)?.addEventListener('change', async () => { await loadWave(); refresh(); });
  $('rl-start')?.addEventListener('input', () => { waveKey = ''; });
  window.addEventListener('resize', draw);
  loadWave().then(refresh);
  window.LyricStudio = { refresh, lines };
}
