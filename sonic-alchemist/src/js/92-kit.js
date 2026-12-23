/* =====================================================================
   MUSICIAN'S KIT (v2.1): Pro Metronome + Speed Trainer, Practice Recorder,
   Ear Trainer, My Songs & Setlist with Stage mode. Shares the audio engine and S.bpm.
   ===================================================================== */
function kitDefaults() {
  return {
    metro: { beats: 4, unit: 4, accents: [3, 2, 2, 2], sub: 'none', sound: 'click', countIn: false, trainer: { on: false, from: 80, to: 120, step: 4, every: 4 } },
    rec: { groove: false, countIn: true },
    takes: [],
    ear: { mode: 'interval', level: 1, dir: 'up', best: 0, right: 0, total: 0 },
    songs: [], songCur: ''
  };
}
// Called from sanitizeState(): every Kit field is checked so imports and old saves cannot break a screen.
function sanitizeKit(d, D) {
  const K = kitDefaults();
  const obj = (v) => v && typeof v === 'object' && !Array.isArray(v);
  const m = obj(d.metro) ? d.metro : {};
  const beats = clamp(Math.round(+m.beats || 4), 1, 12);
  d.metro = {
    beats, unit: +m.unit === 8 ? 8 : 4,
    accents: Array.from({ length: beats }, (_, i) => { const a = Array.isArray(m.accents) ? +m.accents[i] : NaN; return [0, 1, 2, 3].includes(a) ? a : (i === 0 ? 3 : 2); }),
    sub: ['none', '8', 'trip', '16'].includes(m.sub) ? m.sub : 'none',
    sound: ['click', 'wood', 'beep'].includes(m.sound) ? m.sound : 'click',
    countIn: !!m.countIn,
    trainer: (() => { const t = obj(m.trainer) ? m.trainer : K.metro.trainer; return { on: !!t.on, from: clamp(Math.round(+t.from || 80), 40, 260), to: clamp(Math.round(+t.to || 120), 40, 260), step: clamp(Math.round(+t.step || 4), 1, 20), every: clamp(Math.round(+t.every || 4), 1, 32) }; })()
  };
  d.rec = obj(d.rec) ? { groove: !!d.rec.groove, countIn: d.rec.countIn !== false } : K.rec;
  d.takes = (Array.isArray(d.takes) ? d.takes : []).filter((x) => obj(x) && typeof x.id === 'string').slice(0, 60)
    .map((x) => ({ id: x.id.slice(0, 40), name: String(x.name || 'Take').slice(0, 40), at: String(x.at || '').slice(0, 30), dur: Math.max(0, +x.dur || 0), mime: String(x.mime || '').slice(0, 60), bpm: clamp(Math.round(+x.bpm || 100), 40, 260), peaks: Array.isArray(x.peaks) ? x.peaks.slice(0, 96).map((v) => clamp(+v || 0, 0, 1)) : [] }));
  const e = obj(d.ear) ? d.ear : {};
  d.ear = { mode: e.mode === 'chord' ? 'chord' : 'interval', level: clamp(Math.round(+e.level || 1), 1, 3), dir: ['up', 'down', 'harm'].includes(e.dir) ? e.dir : 'up', best: Math.max(0, Math.round(+e.best || 0)), right: Math.max(0, Math.round(+e.right || 0)), total: Math.max(0, Math.round(+e.total || 0)) };
  d.songs = (Array.isArray(d.songs) ? d.songs : []).filter((x) => obj(x) && typeof x.id === 'string' && obj(x.data)).slice(0, 100)
    .map((x) => ({ id: x.id.slice(0, 40), name: String(x.name || 'Song').slice(0, 40), at: String(x.at || '').slice(0, 30), data: x.data }));
  d.songCur = typeof d.songCur === 'string' ? d.songCur.slice(0, 40) : '';
  void D;
}
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

/* ---------------- Pro Metronome ---------------- */
const metro = { on: false, timer: 0, next: 0, beat: 0, sub: 0, bar: 0, run: 0, queue: [], raf: 0, countBars: 0, trainBars: 0, lastNow: -1 };
const SUB_N = { none: 1, '8': 2, trip: 3, '16': 4 };
const METERS = [['4/4', 4, 4], ['3/4', 3, 4], ['2/4', 2, 4], ['6/8', 6, 8], ['5/4', 5, 4], ['7/8', 7, 8], ['9/8', 9, 8], ['12/8', 12, 8]];
// level: 3 accent, 2 normal, 1 soft, 0 silent, -1 subdivision tick
function metroClick(t, level) {
  if (level === 0) return;
  const snd = S.metro.sound, g = ctx.createGain(), peak = level === 3 ? 0.9 : level === 2 ? 0.6 : level === 1 ? 0.3 : 0.18;
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + 0.002);
  g.gain.exponentialRampToValueAtTime(0.0001, t + (snd === 'beep' ? 0.09 : 0.05));
  g.connect(master);
  const o = ctx.createOscillator();
  const f = { click: [2200, 1500, 1500, 1100], wood: [1250, 880, 880, 660], beep: [1320, 880, 880, 660] }[snd][level === 3 ? 0 : level === -1 ? 3 : 1];
  o.type = snd === 'click' ? 'square' : 'sine'; o.frequency.setValueAtTime(f, t);
  if (snd === 'wood') o.frequency.exponentialRampToValueAtTime(f * 0.7, t + 0.04);
  if (snd === 'click') { const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = 3; o.connect(bp); bp.connect(g); } else o.connect(g);
  o.start(t); o.stop(t + 0.12);
}
function metroBeatDur() { return 60 / S.bpm; }
function metroScheduler() {
  if (!ctx || !metro.on) return;
  if (metro.next < ctx.currentTime - 0.03) metro.next = ctx.currentTime + 0.05; // stalled timers: re-anchor, no burst
  const M = S.metro;
  while (metro.next < ctx.currentTime + 0.12 && !metro.halt) {
    const n = SUB_N[M.sub] || 1, counting = metro.countBars > 0;
    let lvl;
    if (counting) lvl = metro.sub === 0 ? (metro.beat === 0 ? 3 : 2) : 0;
    else if (metro.sub === 0) lvl = M.accents[metro.beat] !== undefined ? M.accents[metro.beat] : 2;
    else lvl = M.accents[metro.beat] === 0 ? 0 : -1;
    metroClick(metro.next, lvl);
    if (metro.sub === 0) metro.queue.push({ t: metro.next, beat: metro.beat, count: counting });
    metro.next += metroBeatDur() / n;
    if (++metro.sub >= n) {
      metro.sub = 0;
      if (++metro.beat >= M.beats) { metro.beat = 0; metroBarDone(counting); }
    }
  }
}
function metroBarDone(wasCount) {
  if (wasCount) {
    metro.countBars--;
    if (metro.countBars === 0) {
      if (metro.onCountDone) { const f = metro.onCountDone; metro.onCountDone = null; f(metro.next); }
      // Count-in only: stop scheduling now and switch off once the last click has sounded.
      if (metro.stopAfterCount) { metro.halt = true; const run = metro.run; setTimeout(() => { if (metro.run === run) { stopMetro(); if (!$('gig').hidden) renderGig(); } }, Math.max(0, (metro.next - ctx.currentTime) * 1000)); }
    }
    return;
  }
  metro.bar++;
  const T = S.metro.trainer;
  if (T.on && S.bpm < T.to && ++metro.trainBars >= T.every) { metro.trainBars = 0; setBpm(Math.min(T.to, S.bpm + T.step)); }
}
function metroDraw() {
  if (!metro.on) return;
  const now = ctx.currentTime;
  let cur = null;
  while (metro.queue.length && metro.queue[0].t <= now) cur = metro.queue.shift();
  if (cur) {
    document.querySelectorAll('#metroBeats button').forEach((b, i) => b.classList.toggle('now', i === cur.beat));
    const card = $('metroCard'); if (card && cur.beat === 0) { card.classList.add('flash'); setTimeout(() => card.classList.remove('flash'), 90); }
    if (cur.beat === 0 && S.beatHaptic) buzz('beat');
  }
  updateTrainerStatus();
  metro.raf = requestAnimationFrame(metroDraw);
}
function startMetro(opts) {
  if (!audio()) return;
  opts = opts || {};
  if (seq.playing) stopSeq();
  stopMetro(true);
  metro.on = true; metro.halt = false; metro.run++; metro.beat = 0; metro.sub = 0; metro.bar = 0; metro.queue = []; metro.trainBars = 0;
  metro.countBars = opts.countIn || (S.metro.countIn ? 1 : 0); metro.onCountDone = opts.onCountDone || null; metro.stopAfterCount = !!opts.stopAfterCount;
  const T = S.metro.trainer; if (T.on && !opts.keepTempo) setBpm(T.from);
  metro.next = ctx.currentTime + 0.08;
  metroScheduler(); metro.timer = setInterval(metroScheduler, 25);
  cancelAnimationFrame(metro.raf); metro.raf = requestAnimationFrame(metroDraw);
  renderMetroPlay();
}
function stopMetro(silent) {
  metro.on = false; clearInterval(metro.timer); metro.timer = 0; metro.queue = []; cancelAnimationFrame(metro.raf);
  metro.countBars = 0; metro.onCountDone = null; metro.stopAfterCount = false;
  document.querySelectorAll('#metroBeats button.now').forEach((b) => b.classList.remove('now'));
  if (!silent) renderMetroPlay();
}
function renderMetroPlay() { const b = $('metroPlay'); if (!b) return; b.textContent = metro.on ? '■ Stop' : '▶ Start'; b.classList.toggle('on', metro.on); b.setAttribute('aria-pressed', String(metro.on)); }
function renderMetroBeats() {
  const w = $('metroBeats'); if (!w) return;
  const M = S.metro, names = ['silent', 'soft', 'normal', 'accent'];
  w.innerHTML = M.accents.map((a, i) => '<button data-i="' + i + '" data-a="' + a + '" aria-label="Beat ' + (i + 1) + ': ' + names[a] + '">' + (i + 1) + '</button>').join('');
}
function renderMetro() {
  if (!$('metroBpm')) return;
  const M = S.metro;
  $('metroBpm').textContent = S.bpm; $('metroSlider').value = String(S.bpm);
  $('metroBeatsSel').value = String(M.beats); $('metroUnit').value = String(M.unit); $('metroSub').value = M.sub; $('metroSound').value = M.sound; $('metroCountIn').checked = M.countIn;
  const T = M.trainer; $('trOn').checked = T.on; $('trFrom').value = T.from; $('trTo').value = T.to; $('trStep').value = T.step; $('trEvery').value = T.every;
  document.querySelectorAll('#metroMeters button').forEach((b) => b.classList.toggle('on', b.dataset.b === String(M.beats) && b.dataset.u === String(M.unit)));
  renderMetroBeats(); updateTrainerStatus(); renderMetroPlay();
}
function updateTrainerStatus() {
  const s = $('trStatus'); if (!s) return;
  const T = S.metro.trainer;
  const txt = !T.on ? 'Off. Turn it on, set a start and target, and press Start.'
    : !metro.on ? 'Ready: ' + T.from + ' → ' + T.to + ' BPM, +' + T.step + ' every ' + T.every + ' bar' + (T.every > 1 ? 's' : '') + '.'
    : S.bpm >= T.to ? 'Target reached: ' + T.to + ' BPM. Hold it for 8 clean bars.'
    : 'Now ' + S.bpm + ' BPM · next +' + T.step + ' in ' + (T.every - metro.trainBars) + ' bar' + (T.every - metro.trainBars === 1 ? '' : 's') + ' · target ' + T.to + '.';
  if (s.textContent !== txt) s.textContent = txt;
}
function setMeter(beats, unit) {
  const M = S.metro; beats = clamp(beats, 1, 12);
  const old = M.accents; M.beats = beats; M.unit = unit;
  // Compound meters (6/8, 9/8, 12/8) accent every third eighth; 7/8 groups 2+2+3; otherwise beat 1.
  const groupStarts = unit === 8 && beats % 3 === 0 ? [...Array(beats).keys()].filter((i) => i % 3 === 0) : unit === 8 && beats === 7 ? [0, 2, 4] : unit === 8 && beats === 5 ? [0, 3] : [0];
  M.accents = Array.from({ length: beats }, (_, i) => (i === 0 ? 3 : groupStarts.includes(i) ? 2 : (unit === 8 ? 1 : (old[i] === 0 ? 0 : 2))));
  renderMetro(); save();
}
const metroTaps = [];
function initMetro() {
  const sel = $('metroBeatsSel'); for (let i = 1; i <= 12; i++) sel.appendChild(el('option', { value: String(i) }, String(i)));
  $('metroMeters').innerHTML = METERS.map(([n, b, u]) => '<button data-b="' + b + '" data-u="' + u + '">' + n + '</button>').join('');
  $('metroMeters').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) setMeter(+b.dataset.b, +b.dataset.u); });
  $('metroBeats').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    const i = +b.dataset.i, A = S.metro.accents; A[i] = A[i] === 0 ? 3 : A[i] - 1; buzz('tap');
    b.dataset.a = String(A[i]); b.setAttribute('aria-label', 'Beat ' + (i + 1) + ': ' + ['silent', 'soft', 'normal', 'accent'][A[i]]); save();
  });
  $('metroPlay').addEventListener('click', () => { if (metro.on) stopMetro(); else startMetro(); });
  const nudge = (d) => { setBpm(S.bpm + d); renderMetro(); save(); };
  $('metroMinus').addEventListener('click', () => nudge(-1)); $('metroPlus').addEventListener('click', () => nudge(1));
  $('metroSlider').addEventListener('input', (e) => { setBpm(+e.target.value); $('metroBpm').textContent = S.bpm; });
  $('metroSlider').addEventListener('change', save);
  $('metroTap').addEventListener('click', () => {
    const now = performance.now(); if (metroTaps.length && now - metroTaps[metroTaps.length - 1] > 2000) metroTaps.length = 0;
    metroTaps.push(now); if (metroTaps.length > 6) metroTaps.shift();
    if (metroTaps.length >= 2) { const avg = (metroTaps[metroTaps.length - 1] - metroTaps[0]) / (metroTaps.length - 1); setBpm(Math.round(60000 / avg)); renderMetro(); save(); }
  });
  $('metroBeatsSel').addEventListener('change', (e) => setMeter(+e.target.value, S.metro.unit));
  $('metroUnit').addEventListener('change', (e) => setMeter(S.metro.beats, +e.target.value));
  $('metroSub').addEventListener('change', (e) => { S.metro.sub = e.target.value; save(); });
  $('metroSound').addEventListener('change', (e) => { S.metro.sound = e.target.value; save(); if (audio()) metroClick(ctx.currentTime + 0.02, 3); });
  $('metroCountIn').addEventListener('change', (e) => { S.metro.countIn = e.target.checked; save(); });
  $('trOn').addEventListener('change', (e) => { S.metro.trainer.on = e.target.checked; updateTrainerStatus(); save(); });
  const num = (id, key, lo, hi) => $(id).addEventListener('change', (e) => { const v = clamp(Math.round(+e.target.value || S.metro.trainer[key]), lo, hi); S.metro.trainer[key] = v; e.target.value = v; updateTrainerStatus(); save(); });
  num('trFrom', 'from', 40, 260); num('trTo', 'to', 40, 260); num('trStep', 'step', 1, 20); num('trEvery', 'every', 1, 32);
  renderMetro();
}

/* ---------------- Practice Recorder ---------------- */
const rec = { mr: null, stream: null, chunks: [], t0: 0, timer: 0, an: null, src: null, buf: null, raf: 0, playing: null, urls: new Map(), state: 'idle' };
function idbTake(op, id, val) {
  return idb().then((db) => new Promise((res, rej) => {
    const tx = db.transaction('takes', op === 'get' ? 'readonly' : 'readwrite'), st = tx.objectStore('takes');
    const q = op === 'get' ? st.get(id) : op === 'put' ? st.put(val, id) : st.delete(id);
    q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error);
  }));
}
function recMime() {
  if (typeof MediaRecorder === 'undefined') return null;
  for (const m of ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus']) if (MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(m)) return m;
  return '';
}
function recLevelLoop() {
  if (rec.state === 'idle' || !rec.an) return;
  rec.an.getFloatTimeDomainData(rec.buf);
  let pk = 0; for (let i = 0; i < rec.buf.length; i++) pk = Math.max(pk, Math.abs(rec.buf[i]));
  $('recLevel').style.width = Math.min(100, Math.round(Math.sqrt(pk) * 100)) + '%';
  if (rec.state === 'rec') $('recTime').textContent = fmtTime((performance.now() - rec.t0) / 1000);
  rec.raf = requestAnimationFrame(recLevelLoop);
}
async function startRecording() {
  if (!audio()) return;
  const mime = recMime();
  if (mime === null) { toast('Recording is not supported in this browser.'); return; }
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { toast('Microphone access needs a secure page (https or the app).'); return; }
  if (tuner.on) toggleTuner();
  try { rec.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } }); }
  catch (e) { toast('Microphone unavailable: ' + (e.message || e.name)); return; }
  rec.src = ctx.createMediaStreamSource(rec.stream); rec.an = ctx.createAnalyser(); rec.an.fftSize = 1024; rec.buf = new Float32Array(rec.an.fftSize); rec.src.connect(rec.an);
  rec.state = 'count'; $('recBtn').classList.add('on'); $('recBtn').setAttribute('aria-pressed', 'true'); $('recBtn').querySelector('span').textContent = 'Stop';
  recLevelLoop();
  const go = () => {
    if (rec.state !== 'count') return;
    rec.chunks = [];
    try { rec.mr = mime ? new MediaRecorder(rec.stream, { mimeType: mime }) : new MediaRecorder(rec.stream); }
    catch (e) { toast('Recorder failed: ' + (e.message || e)); cleanupRecording(); return; }
    rec.mr.ondataavailable = (e) => { if (e.data && e.data.size) rec.chunks.push(e.data); };
    rec.mr.onstop = finishTake;
    rec.mr.start(500); rec.state = 'rec'; rec.t0 = performance.now(); $('recMsg').textContent = 'Recording…';
    if (S.rec.groove && !seq.playing) startSeq();
  };
  if (S.rec.countIn) {
    $('recMsg').textContent = 'Count-in…';
    startMetro({ countIn: 1, keepTempo: true, stopAfterCount: !S.rec.groove, onCountDone: (t) => { setTimeout(() => { if (S.rec.groove) stopMetro(); go(); }, Math.max(0, (t - ctx.currentTime) * 1000)); } });
  } else go();
}
function stopRecording() {
  if (rec.state === 'count') { stopMetro(); cleanupRecording(); $('recMsg').textContent = 'Cancelled.'; return; }
  if (rec.state !== 'rec') return;
  rec.state = 'saving'; $('recMsg').textContent = 'Saving…';
  if (S.rec.groove && seq.playing) stopSeq();
  try { rec.mr.stop(); } catch (e) { ignoreErr(e, 'recorder stop'); finishTake(); }
}
function cleanupRecording() {
  cancelAnimationFrame(rec.raf);
  if (rec.stream) rec.stream.getTracks().forEach((t) => t.stop());
  if (rec.src) try { rec.src.disconnect(); } catch (e) { ignoreErr(e); }
  rec.stream = rec.src = rec.an = rec.mr = null; rec.state = 'idle';
  $('recBtn').classList.remove('on'); $('recBtn').setAttribute('aria-pressed', 'false'); $('recBtn').querySelector('span').textContent = 'Record';
  $('recLevel').style.width = '0';
}
async function finishTake() {
  const dur = (performance.now() - rec.t0) / 1000, mime = (rec.mr && rec.mr.mimeType) || 'audio/webm';
  const blob = new Blob(rec.chunks, { type: mime }); rec.chunks = [];
  cleanupRecording();
  if (!blob.size || dur < 0.5) { $('recMsg').textContent = 'Take too short: nothing saved.'; return; }
  let peaks = [];
  try { const ab = await ctx.decodeAudioData(await blob.arrayBuffer()); peaks = takePeaks(ab); } catch (e) { ignoreErr(e, 'decode take for waveform'); }
  const id = uid(), n = S.takes.length + 1;
  const meta = { id, name: 'Take ' + n + ' · ' + S.bpm + ' BPM', at: new Date().toISOString(), dur: +dur.toFixed(1), mime, bpm: S.bpm, peaks };
  try { await idbTake('put', id, blob); } catch (e) { toast('Could not save the take: ' + (e.message || e)); return; }
  S.takes.unshift(meta); if (S.takes.length > 60) { const old = S.takes.pop(); idbTake('del', old.id).catch((e) => ignoreErr(e)); }
  practiceStat('takes', 1); save(); renderTakes();
  $('recMsg').textContent = 'Saved ' + fmtTime(dur) + '. Listen back once before the next take.';
  $('recTime').textContent = '0:00';
}
function takePeaks(ab) {
  const d = ab.getChannelData(0), N = 96, step = Math.max(1, Math.floor(d.length / N)), out = [];
  let mx = 0;
  for (let i = 0; i < N; i++) { let p = 0; for (let j = i * step; j < Math.min(d.length, (i + 1) * step); j++) p = Math.max(p, Math.abs(d[j])); out.push(p); mx = Math.max(mx, p); }
  return out.map((v) => +(mx ? v / mx : 0).toFixed(3));
}
function drawPeaks(cv, peaks, prog) {
  const r = cv.getBoundingClientRect(), W = cv.width = Math.max(1, Math.round(r.width * (devicePixelRatio || 1))), H = cv.height = Math.round(44 * (devicePixelRatio || 1));
  const g = cv.getContext('2d'); g.clearRect(0, 0, W, H);
  const n = peaks.length || 1, bw = W / n;
  peaks.forEach((p, i) => { g.fillStyle = i / n < prog ? '#eab95c' : '#6f6680'; const h = Math.max(2, p * (H - 4)); g.fillRect(i * bw + 1, (H - h) / 2, Math.max(1, bw - 2), h); });
}
async function takeUrl(id) {
  if (rec.urls.has(id)) return rec.urls.get(id);
  const blob = await idbTake('get', id); if (!blob) throw new Error('audio missing');
  const u = URL.createObjectURL(blob); rec.urls.set(id, u); return u;
}
function stopTakePlayback() {
  if (!rec.playing) return;
  rec.playing.audio.pause(); cancelAnimationFrame(rec.playing.raf);
  const row = document.querySelector('.take[data-id="' + rec.playing.id + '"]'); if (row) row.querySelector('[data-act=play]').textContent = '▶';
  rec.playing = null;
}
async function playTake(id, seekFrac) {
  if (rec.playing && rec.playing.id === id && seekFrac === undefined) { stopTakePlayback(); return; }
  stopTakePlayback();
  let url; try { url = await takeUrl(id); } catch (e) { toast('This take could not be loaded.'); return; }
  const a = new Audio(url), meta = S.takes.find((x) => x.id === id), row = document.querySelector('.take[data-id="' + id + '"]');
  if (!row || !meta) return;
  const cv = row.querySelector('canvas'), btn = row.querySelector('[data-act=play]');
  rec.playing = { id, audio: a, raf: 0 };
  a.addEventListener('loadedmetadata', () => { if (seekFrac !== undefined && isFinite(a.duration)) a.currentTime = seekFrac * a.duration; });
  a.addEventListener('ended', () => { drawPeaks(cv, meta.peaks, 0); stopTakePlayback(); });
  btn.textContent = '❚❚';
  a.play().catch((e) => { toast('Playback failed: ' + (e.message || e)); stopTakePlayback(); });
  const tick = () => { if (!rec.playing || rec.playing.audio !== a) return; const d = isFinite(a.duration) && a.duration ? a.duration : meta.dur; drawPeaks(cv, meta.peaks, d ? a.currentTime / d : 0); rec.playing.raf = requestAnimationFrame(tick); };
  tick();
}
async function shareTake(id) {
  const meta = S.takes.find((x) => x.id === id); if (!meta) return;
  let blob; try { blob = await idbTake('get', id); } catch (e) { blob = null; }
  if (!blob) { toast('This take could not be loaded.'); return; }
  const ext = /mp4/.test(meta.mime) ? 'm4a' : /ogg/.test(meta.mime) ? 'ogg' : 'webm';
  const fname = meta.name.replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-').toLowerCase() + '.' + ext;
  if (NATIVE && plug('Filesystem') && plug('Share')) {
    try {
      const b64 = await new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(String(fr.result).split(',')[1]); fr.onerror = () => rej(fr.error); fr.readAsDataURL(blob); });
      const r = await plug('Filesystem').writeFile({ path: fname, data: b64, directory: 'CACHE' });
      await plug('Share').share({ title: meta.name, url: r.uri, dialogTitle: 'Save or send this take' });
    } catch (e) { if (!/cancel/i.test(String(e && e.message))) toast('Share failed: ' + (e.message || e)); }
    return;
  }
  const u = URL.createObjectURL(blob), a = el('a', { href: u, download: fname });
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 2000);
}
async function deleteTake(id) {
  if (!confirm('Delete this take?')) return;
  if (rec.playing && rec.playing.id === id) stopTakePlayback();
  S.takes = S.takes.filter((x) => x.id !== id);
  if (rec.urls.has(id)) { URL.revokeObjectURL(rec.urls.get(id)); rec.urls.delete(id); }
  idbTake('del', id).catch((e) => ignoreErr(e, 'delete take audio'));
  save(); renderTakes();
}
function renderTakes() {
  const w = $('takeList'); if (!w) return;
  if (!S.takes.length) { w.innerHTML = '<p class="muted">No takes yet.</p>'; return; }
  w.innerHTML = S.takes.map((tk) => '<div class="take" data-id="' + esc(tk.id) + '"><div class="take-head"><input value="' + esc(tk.name) + '" aria-label="Take name" maxlength="40"></div>' +
    '<canvas aria-label="Waveform: tap to jump"></canvas><div class="take-row"><button data-act="play" aria-label="Play or pause">▶</button><small>' + fmtTime(tk.dur) + ' · ' + esc(new Date(tk.at).toLocaleString()) + '</small>' +
    '<button data-act="share" aria-label="Share or download">⇪</button><button data-act="del" class="warn" aria-label="Delete take">✕</button></div></div>').join('');
  w.querySelectorAll('.take').forEach((row) => { const tk = S.takes.find((x) => x.id === row.dataset.id); drawPeaks(row.querySelector('canvas'), tk.peaks, 0); });
}
function initRecorder() {
  $('recGroove').checked = S.rec.groove; $('recCount').checked = S.rec.countIn;
  $('recGroove').addEventListener('change', (e) => { S.rec.groove = e.target.checked; save(); });
  $('recCount').addEventListener('change', (e) => { S.rec.countIn = e.target.checked; save(); });
  $('recBtn').addEventListener('click', () => { if (rec.state === 'idle') startRecording(); else stopRecording(); });
  const list = $('takeList');
  list.addEventListener('click', (e) => {
    const row = e.target.closest('.take'); if (!row) return;
    const id = row.dataset.id, b = e.target.closest('button');
    if (e.target.tagName === 'CANVAS') { const r = e.target.getBoundingClientRect(); playTake(id, clamp((e.clientX - r.left) / r.width, 0, 0.98)); return; }
    if (!b) return;
    if (b.dataset.act === 'play') playTake(id); else if (b.dataset.act === 'share') shareTake(id); else if (b.dataset.act === 'del') deleteTake(id);
  });
  list.addEventListener('change', (e) => { if (e.target.tagName !== 'INPUT') return; const tk = S.takes.find((x) => x.id === e.target.closest('.take').dataset.id); if (tk) { tk.name = e.target.value.slice(0, 40) || tk.name; save(); } });
  if (recMime() === null) $('recMsg').textContent = 'Recording is not supported in this browser.';
  renderTakes();
}

/* ---------------- Ear Trainer ---------------- */
const INTERVALS = [['m2', 1, 'minor 2nd'], ['M2', 2, 'major 2nd'], ['m3', 3, 'minor 3rd'], ['M3', 4, 'major 3rd'], ['P4', 5, 'perfect 4th'], ['TT', 6, 'tritone'], ['P5', 7, 'perfect 5th'], ['m6', 8, 'minor 6th'], ['M6', 9, 'major 6th'], ['m7', 10, 'minor 7th'], ['M7', 11, 'major 7th'], ['P8', 12, 'octave']];
const EAR_CHORDS = [['maj', [0, 4, 7], 'major'], ['min', [0, 3, 7], 'minor'], ['dim', [0, 3, 6], 'diminished'], ['aug', [0, 4, 8], 'augmented'], ['7', [0, 4, 7, 10], 'dominant 7'], ['m7', [0, 3, 7, 10], 'minor 7'], ['maj7', [0, 4, 7, 11], 'major 7']];
const EAR_SETS = { interval: { 1: ['P4', 'P5', 'P8'], 2: ['M2', 'm3', 'M3', 'P4', 'P5', 'P8'], 3: INTERVALS.map((x) => x[0]) }, chord: { 1: ['maj', 'min'], 2: ['maj', 'min', 'dim', 'aug'], 3: EAR_CHORDS.map((x) => x[0]) } };
const ear = { q: null, answered: false, streak: 0, right: 0, total: 0 };
function earChoices() { return EAR_SETS[S.ear.mode][S.ear.level]; }
function earPlayQ() {
  const q = ear.q; if (!q || !audio()) return;
  const t = ctx.currentTime + 0.05;
  if (S.ear.mode === 'interval') {
    const a = q.root, b = q.root + (S.ear.dir === 'down' ? -q.semi : q.semi);
    if (S.ear.dir === 'harm') playNotes([a, b], t, 1.4, 0.7, 'piano'); else { playNote(a, t, 0.8, 0.7, 'piano'); playNote(b, t + 0.75, 1.1, 0.7, 'piano'); }
  } else playNotes(q.tones.map((x) => q.root + x), t, 1.6, 0.6, 'piano');
}
function earNew() {
  const set = earChoices(), id = set[Math.floor(Math.random() * set.length)];
  const root = 52 + Math.floor(Math.random() * 12);
  if (S.ear.mode === 'interval') { const iv = INTERVALS.find((x) => x[0] === id); ear.q = { id, semi: iv[1], root: S.ear.dir === 'down' ? root + 12 : root }; }
  else { const c = EAR_CHORDS.find((x) => x[0] === id); ear.q = { id, tones: c[1], root }; }
  ear.answered = false; renderEarAnswers(); $('earMsg').textContent = 'Listen… which one is it?';
  earPlayQ();
}
function earAnswer(id, btn) {
  if (!ear.q || ear.answered) return;
  ear.answered = true; ear.total++; S.ear.total++;
  const ok = id === ear.q.id;
  const label = (k) => (S.ear.mode === 'interval' ? INTERVALS.find((x) => x[0] === k)[2] : EAR_CHORDS.find((x) => x[0] === k)[2]);
  if (ok) { ear.right++; ear.streak++; S.ear.right++; if (ear.streak > S.ear.best) S.ear.best = ear.streak; btn.classList.add('right'); buzz('success'); $('earMsg').textContent = 'Yes: ' + label(id) + '. Next one coming…'; setTimeout(() => { if (ear.answered && isEarVisible()) earNew(); }, 1100); }
  else {
    ear.streak = 0; btn.classList.add('wrong');
    const good = document.querySelector('#earAnswers button[data-id="' + ear.q.id + '"]'); if (good) good.classList.add('right');
    $('earMsg').textContent = 'That was a ' + label(ear.q.id) + ', not a ' + label(id) + '. Replay it, sing it, then press New question.';
    buzz('tap');
  }
  practiceStat('earAnswers', 1); renderEarScore(); save();
}
function isEarVisible() { return S.screen.name === 'tool' && S.screen.arg === 'ear'; }
function renderEarScore() { $('earStreak').textContent = 'streak ' + ear.streak; $('earSession').textContent = ear.right + ' / ' + ear.total; $('earBest').textContent = 'best ' + S.ear.best; }
function renderEarAnswers() {
  const set = earChoices();
  const lab = (k) => (S.ear.mode === 'interval' ? INTERVALS.find((x) => x[0] === k) : EAR_CHORDS.find((x) => x[0] === k));
  $('earAnswers').innerHTML = set.map((k) => '<button data-id="' + k + '" title="' + lab(k)[2] + '">' + (S.ear.mode === 'interval' ? k : lab(k)[2]) + '</button>').join('');
}
function renderEar() {
  if (!$('earMode')) return;
  document.querySelectorAll('#earMode button').forEach((b) => { const on = b.dataset.v === S.ear.mode; b.classList.toggle('on', on); b.setAttribute('aria-checked', String(on)); });
  $('earLevel').value = String(S.ear.level); $('earDir').value = S.ear.dir; $('earDirWrap').hidden = S.ear.mode !== 'interval';
  renderEarAnswers(); renderEarScore();
}
function initEar() {
  $('earMode').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; S.ear.mode = b.dataset.v; ear.q = null; renderEar(); save(); });
  $('earLevel').addEventListener('change', (e) => { S.ear.level = +e.target.value; ear.q = null; renderEar(); save(); });
  $('earDir').addEventListener('change', (e) => { S.ear.dir = e.target.value; ear.q = null; save(); });
  $('earPlay').addEventListener('click', earNew);
  $('earReplay').addEventListener('click', () => { if (ear.q) earPlayQ(); else earNew(); });
  $('earAnswers').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; if (!ear.q) { earNew(); return; } earAnswer(b.dataset.id, b); });
  renderEar();
}

/* ---------------- My Songs & Setlist ---------------- */
const SONG_FIELDS = ['bpm', 'root', 'scale', 'progression', 'songMap', 'meter', 'lyrics', 'pattern', 'drumPreset', 'subdiv', 'swing', 'cym', 'voicing', 'timbre', 'tuning', 'metro'];
function snapshotSong() { const o = {}; for (const k of SONG_FIELDS) o[k] = JSON.parse(JSON.stringify(S[k])); return o; }
function songSummary(d) {
  const key = (spellFor(d.root, d.scale)[d.root] || '?') + ' ' + ((typeof SCALES !== 'undefined' && SCALES[d.scale]) ? SCALES[d.scale].name.split(' / ')[0] : d.scale);
  const bars = (d.songMap || []).reduce((a, s) => a + (+s.bars || 0), 0), sec = bars * (PULSES[d.meter] || 4) * 60 / (d.bpm || 100);
  return { key, bars, len: fmtTime(sec) };
}
function loadSong(id, quiet) {
  const song = S.songs.find((x) => x.id === id); if (!song) return;
  stopSeq(); stopMetro();
  const merged = mergeState(Object.assign(JSON.parse(JSON.stringify(S)), song.data));
  for (const k of SONG_FIELDS) S[k] = merged[k];
  S.songCur = id; refreshAll(); save(); renderSongs();
  if (!quiet) toast('Loaded "' + song.name + '".');
}
function renderSongs() {
  const w = $('songList'); if (!w) return;
  if (!S.songs.length) { w.innerHTML = '<p class="muted">No saved songs yet. Build something in the Studio, name it here and press Save.</p>'; return; }
  w.innerHTML = S.songs.map((s, i) => { const m = songSummary(s.data); return '<div class="song' + (s.id === S.songCur ? ' current' : '') + '" data-id="' + esc(s.id) + '"><div class="song-main"><b>' + (i + 1) + '. ' + esc(s.name) + '</b><small>' + esc(m.key) + ' · ' + s.data.bpm + ' BPM · ' + m.len + '</small></div>' +
    '<button data-act="load" class="go">Load</button><button data-act="update" aria-label="Overwrite with the current song" title="Overwrite with the current song">⟳</button><button data-act="up" aria-label="Move up">↑</button><button data-act="down" aria-label="Move down">↓</button><button data-act="del" class="warn" aria-label="Delete song">✕</button></div>'; }).join('');
}
function initSongs() {
  $('songSave').addEventListener('click', () => {
    const name = ($('songName').value || '').trim() || 'Song ' + (S.songs.length + 1);
    const existing = S.songs.find((x) => x.name.toLowerCase() === name.toLowerCase());
    if (existing) { if (!confirm('Replace the saved song "' + existing.name + '"?')) return; existing.data = snapshotSong(); existing.at = new Date().toISOString(); S.songCur = existing.id; }
    else { const s = { id: uid(), name: name.slice(0, 40), at: new Date().toISOString(), data: snapshotSong() }; S.songs.push(s); S.songCur = s.id; }
    $('songName').value = ''; save(); renderSongs(); toast('Saved "' + name + '".');
  });
  $('songList').addEventListener('click', (e) => {
    const b = e.target.closest('button'), row = e.target.closest('.song'); if (!b || !row) return;
    const i = S.songs.findIndex((x) => x.id === row.dataset.id); if (i < 0) return;
    const act = b.dataset.act;
    if (act === 'load') loadSong(S.songs[i].id);
    else if (act === 'update') { if (confirm('Overwrite "' + S.songs[i].name + '" with what is in the Studio now?')) { S.songs[i].data = snapshotSong(); S.songs[i].at = new Date().toISOString(); S.songCur = S.songs[i].id; save(); renderSongs(); } }
    else if (act === 'up' && i > 0) { [S.songs[i - 1], S.songs[i]] = [S.songs[i], S.songs[i - 1]]; save(); renderSongs(); }
    else if (act === 'down' && i < S.songs.length - 1) { [S.songs[i + 1], S.songs[i]] = [S.songs[i], S.songs[i + 1]]; save(); renderSongs(); }
    else if (act === 'del') { if (confirm('Delete "' + S.songs[i].name + '" from My Songs?')) { if (S.songCur === S.songs[i].id) S.songCur = ''; S.songs.splice(i, 1); save(); renderSongs(); } }
  });
  $('gigOpen').addEventListener('click', openGig);
  $('gigClose').addEventListener('click', closeGig);
  $('gigPrev').addEventListener('click', () => gigStep(-1));
  $('gigNext').addEventListener('click', () => gigStep(1));
  $('gigCount').addEventListener('click', () => { if (metro.on) { stopMetro(); renderGig(); return; } startMetro({ countIn: 1, keepTempo: true, stopAfterCount: true }); $('gigCount').textContent = 'Counting…'; setTimeout(renderGig, (60 / S.bpm) * S.metro.beats * 1000 + 300); });
  renderSongs();
}
let gigWake = false;
function openGig() {
  if (!S.songs.length) { toast('Save at least one song first.'); return; }
  if (!S.songs.find((x) => x.id === S.songCur)) loadSong(S.songs[0].id, true);
  $('gig').hidden = false; document.body.classList.add('gig-open'); renderGig();
  if (!wakeLock) { gigWake = true; setWake(true, true); }
  $('gigClose').focus();
}
function closeGig() { $('gig').hidden = true; document.body.classList.remove('gig-open'); stopMetro(); if (gigWake) { gigWake = false; setWake(false, true); } }
function gigStep(d) { const i = S.songs.findIndex((x) => x.id === S.songCur), j = clamp(i + d, 0, S.songs.length - 1); if (j !== i) { loadSong(S.songs[j].id, true); renderGig(); buzz('tap'); } }
function renderGig() {
  const i = Math.max(0, S.songs.findIndex((x) => x.id === S.songCur)), s = S.songs[i]; if (!s) return;
  const m = songSummary(s.data);
  $('gigPos').textContent = (i + 1) + ' / ' + S.songs.length; $('gigTitle').textContent = s.name; $('gigKey').textContent = m.key; $('gigBpm').textContent = s.data.bpm; $('gigLen').textContent = m.len;
  $('gigMap').innerHTML = (s.data.songMap || []).map((x) => '<div style="border-left-color:' + secColor(x.name) + '"><span>' + esc(x.name) + '</span><b>' + x.bars + '</b></div>').join('') || '<p class="muted">No song map saved for this song.</p>';
  $('gigPrev').disabled = i === 0; $('gigNext').disabled = i === S.songs.length - 1;
  $('gigCount').textContent = metro.on ? '■ Stop' : 'Count in';
}

function initKit() { initMetro(); initRecorder(); initEar(); initSongs(); }
