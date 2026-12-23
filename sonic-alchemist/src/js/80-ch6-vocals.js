/* =====================================================================
   CHAPTER 6 — Vocal Mechanics, Pitch & Lyric Phrasing
   ===================================================================== */
const tuner = { on: false, stream: null, src: null, an: null, buf: null, spare: null, raf: 0, hist: [], last: 0, lastDraw: 0, trail: [], cents: 0, active: false, lastName: '', inTuneSince: 0, buzzed: false };
function detectPitch(buf, sr) {
  let rms = 0; for (let i = 0; i < buf.length; i++) rms += buf[i] * buf[i];
  rms = Math.sqrt(rms / buf.length); if (rms < 0.008) return -1;
  const minLag = Math.floor(sr / 1200), maxLag = Math.min(Math.floor(sr / 38), Math.floor(buf.length / 2) - 2), W = buf.length - maxLag - 2;
  const c = new Float32Array(maxLag + 2);
  let e0 = 0; for (let j = 0; j < W; j++) e0 += buf[j] * buf[j];
  let gmax = 0;
  for (let lag = minLag; lag <= maxLag + 1; lag++) {
    let s = 0; for (let j = 0; j < W; j++) s += buf[j] * buf[j + lag];
    c[lag] = s; if (lag <= maxLag && s > gmax) gmax = s;
  }
  if (e0 <= 0 || gmax / e0 < 0.35) return -1;
  let pick = -1;
  for (let lag = minLag + 1; lag <= maxLag; lag++) if (c[lag] >= gmax * 0.86 && c[lag] >= c[lag - 1] && c[lag] >= c[lag + 1]) { pick = lag; break; }
  if (pick < 0) return -1;
  const a = c[pick - 1], b = c[pick], d = c[pick + 1], den = a - 2 * b + d;
  const shift = den !== 0 ? (a - d) / (2 * den) : 0;
  return sr / (pick + clamp(shift, -1, 1));
}
function drawNeedle(cents, active) {
  const cv = $('tunerCanvas'), g = cv.getContext('2d'), W = cv.width, H = cv.height, cx = W / 2, cy = H - 40, R = H - 90;
  g.clearRect(0, 0, W, H);
  g.lineWidth = 4; g.strokeStyle = '#2c2437'; g.beginPath(); g.arc(cx, cy, R, Math.PI * 1.17, Math.PI * 1.83); g.stroke();
  const ang = (c) => -Math.PI / 2 + (clamp(c, -50, 50) / 50) * (Math.PI / 3);
  g.strokeStyle = 'rgba(56,211,173,.35)'; g.lineWidth = 26; g.beginPath(); g.arc(cx, cy, R, ang(-5), ang(5)); g.stroke();
  for (let c = -50; c <= 50; c += 10) {
    const a = ang(c), r1 = R - (c % 50 === 0 || c === 0 ? 34 : 20);
    g.strokeStyle = c === 0 ? '#38d3ad' : '#6f6680'; g.lineWidth = c === 0 ? 5 : 3;
    g.beginPath(); g.moveTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1); g.lineTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R); g.stroke();
    g.fillStyle = '#a097ad'; g.font = '26px system-ui, sans-serif'; g.textAlign = 'center';
    if (c % 25 === 0 || c === -50 || c === 50) g.fillText((c > 0 ? '+' : '') + c, cx + Math.cos(a) * (R + 30), cy + Math.sin(a) * (R + 30) + 8);
  }
  if (active) {
    const a = ang(cents), ab = Math.abs(cents);
    g.strokeStyle = ab < 5 ? '#38d3ad' : ab < 15 ? '#eab95c' : '#e04f5f'; g.lineWidth = 8; g.lineCap = 'round';
    g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.cos(a) * (R - 10), cy + Math.sin(a) * (R - 10)); g.stroke();
  }
  g.fillStyle = '#eab95c'; g.beginPath(); g.arc(cx, cy, 14, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#a097ad'; g.font = '24px system-ui, sans-serif'; g.textAlign = 'left'; g.fillText('flat', 30, H - 14); g.textAlign = 'right'; g.fillText('sharp', W - 30, H - 14);
}
/* Pitch detection runs in a Web Worker (pitchy / McLeod method) so the screen never stutters.
   The main thread only copies the analyser buffer (cheap) and draws. Falls back to detectPitch() if workers are blocked. */
let pitchWorker = null, pitchBusy = false, pitchFailed = false;
function getPitchWorker() {
  if (pitchWorker || pitchFailed) return pitchWorker;
  try {
    const url = URL.createObjectURL(new Blob([WORKER_SRC.pitch], { type: 'text/javascript' }));
    pitchWorker = new Worker(url);
    pitchWorker.onmessage = (e) => { pitchBusy = false; const d = e.data; tuner.spare = d.buf; onPitch(d.clarity > 0.88 && d.rms > 0.006 ? d.pitch : -1); };
    pitchWorker.onerror = () => { pitchFailed = true; pitchWorker = null; pitchBusy = false; };
  } catch (e) { pitchFailed = true; pitchWorker = null; }
  return pitchWorker;
}
function onPitch(f) {
  if (!tuner.on) return;
  if (f > 30 && f < 1500) {
    tuner.hist.push(f); if (tuner.hist.length > 5) tuner.hist.shift();
    const sorted = tuner.hist.slice().sort((a, b) => a - b), fm = sorted[Math.floor(sorted.length / 2)];
    const midiF = 69 + 12 * Math.log2(fm / S.a4), n = Math.round(midiF), cents = Math.round((midiF - n) * 100);
    // Tuner names stay neutral (C# / Eb style), whatever key the student is working in.
    const name = NOTE_NAMES[pc(n)] + '<sub>' + (Math.floor(n / 12) - 1) + '</sub>';
    if (name !== tuner.lastName) { $('tNote').innerHTML = name; tuner.lastName = name; tuner.inTuneSince = 0; tuner.buzzed = false; }
    $('tHz').textContent = fm.toFixed(1) + ' Hz';
    $('tCents').textContent = (cents > 0 ? '+' : '') + cents + ' cents';
    $('tCents').className = 'chip ' + (Math.abs(cents) < 5 ? 'teal' : Math.abs(cents) < 15 ? 'gold' : 'red');
    $('tunerMsg').textContent = Math.abs(cents) < 5 ? t('tunerIn') : cents < 0 ? t('tunerFlat') : t('tunerSharp');
    tuner.cents = cents; tuner.active = true;
    if (Math.abs(cents) < 5) {
      const now = performance.now();
      if (!tuner.inTuneSince) tuner.inTuneSince = now;
      else if (!tuner.buzzed && now - tuner.inTuneSince > 500) { tuner.buzzed = true; buzz('success'); practiceStat('tunerHits', 1); }
    } else tuner.inTuneSince = 0;
    tuner.trail.push(cents);
  } else {
    tuner.hist.length = 0; tuner.active = false; tuner.trail.push(null);
    $('tunerMsg').textContent = t('tunerListen');
  }
  if (tuner.trail.length > 150) tuner.trail.shift();
}
function drawTrail() {
  const cv = $('tunerTrail'); if (!cv || !cv.offsetParent) return;
  const g = cv.getContext('2d'), W = cv.width, H = cv.height, mid = H / 2;
  g.clearRect(0, 0, W, H);
  g.fillStyle = 'rgba(56,211,173,.14)'; g.fillRect(0, mid - H * 0.05, W, H * 0.1);
  g.strokeStyle = '#2c2437'; g.lineWidth = 1; g.beginPath(); g.moveTo(0, mid); g.lineTo(W, mid); g.stroke();
  g.lineWidth = 3; g.lineJoin = 'round';
  let started = false; const step = W / 150;
  tuner.trail.forEach((c, i) => {
    if (c === null) { if (started) g.stroke(); started = false; return; }
    const x = i * step, y = mid - (clamp(c, -50, 50) / 50) * (mid - 4);
    if (!started) { g.beginPath(); g.strokeStyle = '#eab95c'; g.moveTo(x, y); started = true; } else g.lineTo(x, y);
  });
  if (started) g.stroke();
}
function tunerLoop() {
  if (!tuner.on) return;
  const now = performance.now();
  if (now - tuner.last > 40) {
    tuner.last = now;
    const w = getPitchWorker();
    if (w) {
      if (!pitchBusy) {
        const buf = tuner.spare && tuner.spare.length === tuner.an.fftSize ? tuner.spare : new Float32Array(tuner.an.fftSize);
        tuner.spare = null;
        tuner.an.getFloatTimeDomainData(buf);
        pitchBusy = true; w.postMessage({ buf, sr: ctx.sampleRate }, [buf.buffer]);
      }
    } else {
      tuner.an.getFloatTimeDomainData(tuner.buf);
      onPitch(detectPitch(tuner.buf, ctx.sampleRate));
    }
  }
  if (now - tuner.lastDraw > 33) { tuner.lastDraw = now; drawNeedle(tuner.cents || 0, tuner.active); drawTrail(); }
  tuner.raf = requestAnimationFrame(tunerLoop);
}
async function toggleTuner() {
  if (tuner.on) {
    tuner.on = false; cancelAnimationFrame(tuner.raf);
    if (tuner.stream) tuner.stream.getTracks().forEach((t) => t.stop());
    if (tuner.src) try { tuner.src.disconnect(); } catch (e) { ignoreErr(e); }
    tuner.stream = tuner.src = null;
    $('tunerStart').textContent = t('tunerStart'); $('tunerStart').classList.remove('on');
    $('tunerMsg').textContent = t('tunerOff'); drawNeedle(0, false); return;
  }
  if (!audio()) return;
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { toast('Microphone access needs a secure page (https or a local file) and a modern browser.'); return; }
  try {
    tuner.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
    tuner.src = ctx.createMediaStreamSource(tuner.stream);
    tuner.an = ctx.createAnalyser(); tuner.an.fftSize = 4096; tuner.buf = new Float32Array(tuner.an.fftSize);
    tuner.src.connect(tuner.an);
    tuner.on = true; tuner.hist = []; tuner.trail = []; tuner.active = false; pitchBusy = false;
    $('tunerStart').textContent = t('tunerStop'); $('tunerStart').classList.add('on');
    $('tunerMsg').textContent = t('tunerListen');
    tunerLoop();
  } catch (e) { toast('Microphone unavailable: ' + (e.message || e.name)); }
}
function renderRefButtons() {
  const gW = $('refGuitar'), bW = $('refBass'), pW = $('refPiano'); gW.innerHTML = bW.innerHTML = pW.innerHTML = '';
  TUNINGS.g6E.notes.forEach((m) => gW.appendChild(el('button', { class: 'small', onclick: () => pluck(m, undefined, 'guitar', 0.75) }, noteName(m, NOTE_NAMES))));
  TUNINGS.b4E.notes.forEach((m) => bW.appendChild(el('button', { class: 'small', onclick: () => pluck(m, undefined, 'bass', 0.8) }, noteName(m, NOTE_NAMES))));
  [[48, 'C3'], [60, 'C4'], [64, 'E4'], [67, 'G4']].forEach(([m, l]) => pW.appendChild(el('button', { class: 'small', onclick: () => playNote(m, undefined, 1.5, 0.6, 'piano') }, l + ' piano')));
  pW.appendChild(el('button', { class: 'small primary', onclick: () => refTone(69, 3) }, 'A4 tone · ' + S.a4 + ' Hz'));
  pW.appendChild(el('button', { class: 'small', onclick: () => refTone(57, 3) }, 'A3 tone'));
}
const WU_TOTAL = 720, WU_PHASE = 180;
const WU_PHASES = [
  ['1. Lip Trills / Straw SOVT', 'Loose lips, gentle "brrr" (or hum through a straw into a glass of water). Slide slowly through your comfortable range. Shoulders down, jaw loose. No pushing: if the trill stops, you are using too much pressure.'],
  ['2. Forward Mask Hum "NG-AH"', 'Hum on "NG" (as at the end of "sing"). Feel a buzz in your lips and nose. Open to "AH" without losing the buzz. Use 5-note patterns (1-2-3-4-5-4-3-2-1), moving up a semitone each time.'],
  ['3. Octave Bridge Glide', 'Use the reference glide: siren on "OO" or "NG" from your low note to the octave and back. Stay light through the break. Don\'t pull chest voice up. Let it blend.'],
  ['4. Open Vowel Peak Placement', 'Sing "AH", "OH" and "EH" on a 1-3-5-8-5-3-1 arpeggio. At the top note, keep the jaw dropped and the vowel tall. Finish with your song\'s highest phrase at 70% volume.']
];
const wu = { running: false, startedAt: 0, base: 0, timer: 0, lastPhase: -1 };
function wuElapsed() { return Math.min(WU_TOTAL, wu.base + (wu.running ? (performance.now() - wu.startedAt) / 1000 : 0)); }
function fmtTime(s) { s = Math.max(0, Math.round(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); }
function renderWarmup() {
  const e = wuElapsed(), ph = Math.min(3, Math.floor(e / WU_PHASE));
  $('wuTimer').textContent = fmtTime(WU_TOTAL - e);
  $('wuBar').style.width = (e / WU_TOTAL * 100) + '%';
  const w = $('wuPhases');
  if (w.childElementCount !== 4) { w.innerHTML = ''; WU_PHASES.forEach(([h, p]) => w.appendChild(el('div', { class: 'phase' }, '<h4>' + esc(h) + ' <small class="muted"></small></h4><div>' + esc(p) + '</div>'))); }
  [...w.children].forEach((d, i) => {
    const done = e >= (i + 1) * WU_PHASE, cur = !done && i === ph && (wu.running || e > 0);
    d.className = 'phase' + (done ? ' done' : '') + (cur ? ' cur' : '');
    d.querySelector('small').textContent = done ? '✓ done' : cur ? fmtTime((i + 1) * WU_PHASE - e) + ' left' : '3:00';
  });
  if (S.warmup.done && e >= WU_TOTAL) $('wuTimer').textContent = 'Done ✓';
}
function wuTick() {
  const e = wuElapsed(), ph = Math.min(3, Math.floor(e / WU_PHASE));
  if (wu.running && ph !== wu.lastPhase) {
    if (wu.lastPhase !== -1) { playNotes([72, 76, 79], undefined, 0.6, 0.25, 'piano'); toast('Next: ' + WU_PHASES[ph][0]); }
    if (ph === 2) setTimeout(() => playGlide(), 900);
    wu.lastPhase = ph;
  }
  if (e >= WU_TOTAL && wu.running) {
    wu.running = false; wu.base = WU_TOTAL; clearInterval(wu.timer);
    S.warmup = { elapsed: WU_TOTAL, done: true, doneAt: new Date().toISOString().slice(0, 10) };
    playNotes([60, 64, 67, 72], undefined, 1.5, 0.3, 'piano');
    toast('Warm-up complete. Zero strain? Tick it in Chapter 8.');
    practiceStat('warmups', 1); buzz('success'); planAutoDone('warm');
    $('wuStart').textContent = '▶ Start'; $('wuStart').classList.remove('on');
    save();
  } else S.warmup.elapsed = e;
  renderWarmup();
}
function wuToggle() {
  audio();
  if (wu.running) { wu.base = wuElapsed(); wu.running = false; clearInterval(wu.timer); S.warmup.elapsed = wu.base; $('wuStart').textContent = '▶ Resume'; $('wuStart').classList.remove('on'); save(); renderWarmup(); return; }
  if (wuElapsed() >= WU_TOTAL) { wu.base = 0; S.warmup.elapsed = 0; }
  wu.running = true; wu.startedAt = performance.now(); wu.lastPhase = Math.min(3, Math.floor(wu.base / WU_PHASE)) - (wu.base === 0 ? 1 : 0);
  if (wu.base === 0) wu.lastPhase = -2;
  clearInterval(wu.timer); wu.timer = setInterval(wuTick, 250);
  $('wuStart').textContent = '❚❚ Pause'; $('wuStart').classList.add('on'); wuTick();
}
function playGlide() { const r = { low: [52, 64], mid: [57, 69], high: [60, 72] }[S.glideRange] || [57, 69]; vocalGlide(r[0], r[1], 6); }

/* ---- lyric analyzer ----
   Words are looked up in the CMU Pronouncing Dictionary (www/data/words.txt, loaded by a worker the first
   time lyrics are analysed). Words it does not know fall back to the spelling rules below. */
const dict = { cache: new Map(), worker: null, off: false, pending: new Map(), seq: 0 };
const normWord = (w) => w.toLowerCase().replace(/[\u2019`]/g, "'").replace(/[^a-z']/g, '').replace(/^'+|'+$/g, '');
const DICT_VOWEL = {
  a: { cls: 'open', v: 'AH' }, e: { cls: 'open', v: 'AH', mod: 'drop the jaw from "a" (cat) toward AH' }, u: { cls: 'open', v: 'UH' },
  o: { cls: 'open', v: 'AW' }, w: { cls: 'open', v: 'AH-oo', mod: 'hold AH, close to "oo" only at the release', diph: true },
  y: { cls: 'open', v: 'AH-ee', mod: 'hold AH, close to "ee" only at the release', diph: true }, h: { cls: 'open', v: 'EH' },
  r: { cls: 'closed', v: 'ER', mod: 'uh (as in "but"), add the R only at the very end' },
  j: { cls: 'open', v: 'EH-ee', mod: 'stay on EH, add "ee" only at the end', diph: true },
  i: { cls: 'closed', v: 'I', mod: 'eh (as in "bed"), keep the jaw dropped' }, E: { cls: 'closed', v: 'EE', mod: 'ih / eh (as in "fit" or "bed")' },
  O: { cls: 'open', v: 'OH' }, Y: { cls: 'open', v: 'AW-ee', mod: 'hold AW, add "ee" only at the end', diph: true },
  k: { cls: 'open', v: 'UH (book)' }, U: { cls: 'closed', v: 'OO', mod: 'oh / uh (as in "book")' }
};
function dictWorker() {
  if (dict.worker || dict.off) return dict.worker;
  try {
    const url = URL.createObjectURL(new Blob([WORKER_SRC.words], { type: 'text/javascript' }));
    dict.worker = new Worker(url);
    dict.worker.onmessage = (e) => { const cb = dict.pending.get(e.data.id); dict.pending.delete(e.data.id); if (cb) cb(e.data); };
    dict.worker.onerror = () => { dict.off = true; dict.worker = null; dict.pending.forEach((cb) => cb({ error: 'worker failed' })); dict.pending.clear(); };
  } catch (e) { dict.off = true; dict.worker = null; }
  return dict.worker;
}
// Looks words up and caches the answers ('' = not in the dictionary). Resolves to the number of new answers.
function lookupWords(words) {
  const want = [...new Set(words.map(normWord).filter((w) => w && !dict.cache.has(w)))];
  if (!want.length) return Promise.resolve(0);
  const w = dictWorker(); if (!w) return Promise.resolve(0);
  return new Promise((res) => {
    const id = ++dict.seq;
    dict.pending.set(id, (d) => {
      if (d.error) { dict.off = true; return res(0); }
      want.forEach((x, i) => dict.cache.set(x, d.codes[i] || ''));
      res(want.length);
    });
    w.postMessage({ id, url: new URL('data/words.txt', location.href).href, words: want });
  });
}
// Spelling rules for words the dictionary does not know (names, slang). 89% exact on the CMU word list.
function syllablesRule(word) {
  let w = normWord(word).replace(/'(s|t|m|re|ve|ll|d)$/, '').replace(/'/g, '');
  if (!w) return 0; if (w.length <= 3) return 1;
  w = w.replace(/^y/, '').replace(/([^aeiouy])y(?=[aeiou])/g, '$1');
  let n = (w.match(/[aeiouy]+/g) || []).length;
  if (/[^aeiouy]e$/.test(w) && !/[^aeiouy]le$/.test(w) && n > 1) n--;                       // make, but little
  if (/[^aeiouy]es$/.test(w) && !/(ses|xes|zes|ches|shes|ces|ges)$/.test(w) && n > 1) n--;  // makes, but boxes
  if (/[^aeiouytd]ed$/.test(w) && n > 1) n--;                                                // loved, but wanted
  n += (w.match(/(?:[^cgst]i[ao]|eo|[^q]ua|uo|ii|io(?=n?$)|ia(?=l?$)|eon|uity|ier$|iet|ism$|eous$|uous$|ying|ae[^s])/g) || []).length; // idea, video, quiet
  if (/(ire|yre|our|ower)$/.test(w)) n++;                                                    // fire, power
  if (/[^aeiouy]l(ed|es)$/.test(w)) n++;                                                     // buckled, nobles
  if (/[^aeiouy]e(ness|less|ful|ment)$/.test(w)) n--;                                         // homeless, careful
  return Math.max(1, n);
}
function syllables(word) { const c = dict.cache.get(normWord(word)); return c ? +c[0] : syllablesRule(word); }
function vowelOf(word) {
  const c = dict.cache.get(normWord(word));
  if (c) return DICT_VOWEL[c[1]] || null;
  return vowelRule(word);
}
function vowelRule(word) {
  const w = word.toLowerCase().replace(/[^a-z']/g, '');
  if (!w || !/[aeiouy]/.test(w)) return null;
  if (/^i('|$)|igh|[^aeiou]y$|^[^aeiou]+y$|i[^aeiou]e$|ire|ind$|ild$|ight/.test(w) && !/[aeiou]{2}/.test(w.replace(/igh/, ''))) {
    if (/^[^aeiou]*[aeiou]*[^aeiou]+y$/.test(w) && w.length > 4 && !/igh/.test(w)) return { cls: 'closed', v: 'EE', mod: 'ih/eh' };
    return { cls: 'open', v: 'AH-ee', mod: 'hold AH, close to "ee" only at the release', diph: true };
  }
  if (/^you|oo|ew|ue$|ough$|^(do|to|who|two|through|lose|move|prove)$|u[^aeiou]e$/.test(w)) return { cls: 'closed', v: 'OO', mod: 'oh / uh (as in "book")' };
  if (/ee|ie(?!r)|ea(?!r)|ei|ey$|^(me|be|we|he|she|see|free)$/.test(w) || (/[^aeiou]y$/.test(w) && w.length > 4)) return { cls: 'closed', v: 'EE', mod: 'ih / eh (as in "fit" or "bed")' };
  const vs = (w.match(/[aeiou]/g) || []).join('');
  if (/^i+$/.test(vs)) return { cls: 'closed', v: 'I', mod: 'eh (as in "bed"), keep the jaw dropped' };
  if (/aw|au|all|alk|ought/.test(w)) return { cls: 'open', v: 'AW' };
  if (/ay|ai|ei|a[^aeiou]e$/.test(w)) return { cls: 'open', v: 'EH', mod: 'stay on EH, add "ee" only at the end' };
  if (/ow$|oa|o[^aeiou]e$|old|^o|oh/.test(w)) return { cls: 'open', v: 'OH' };
  if (/a/.test(vs)) return { cls: 'open', v: 'AH' };
  if (/o/.test(vs)) return { cls: 'open', v: 'AW' };
  if (/e/.test(vs)) return { cls: 'open', v: 'EH' };
  if (/u/.test(vs)) return { cls: 'open', v: 'AH' };
  return { cls: 'closed', v: 'I', mod: 'eh' };
}
function analyzeLyrics() {
  const lines = S.lyrics.split(/\r?\n/).map((l) => l.trim()).filter((l) => l.length);
  const out = $('lyricOut'), rows = [];
  const counts = lines.map((l) => l.split(/\s+/).reduce((a, w) => a + syllables(w), 0));
  let closedEnds = 0, offPairs = 0;
  lines.forEach((line, i) => {
    const partner = i % 2 === 0 ? i + 1 : i - 1, pc2 = counts[partner];
    const off = pc2 !== undefined && Math.abs(counts[i] - pc2) > 2; if (off && i % 2 === 0) offPairs++;
    const words = line.split(/\s+/);
    let lastInfo = null, lastWord = '';
    const html = words.map((w, wi) => {
      const v = vowelOf(w); if (wi === words.length - 1) { lastInfo = v; lastWord = w.replace(/[^A-Za-z']/g, ''); }
      if (!v) return esc(w);
      return '<span class="' + (v.cls === 'closed' ? 'w-closed' : 'w-open') + '" title="' + v.v + '">' + esc(w) + '</span>';
    }).join(' ');
    let tips = '';
    if (lastInfo && lastInfo.cls === 'closed') { closedEnds++; tips += 'Line ends on a closed <b style="color:var(--red)">' + lastInfo.v + '</b> ("' + esc(lastWord) + '"). If this note is high or held, modify toward <b style="color:var(--teal)">' + esc(lastInfo.mod) + '</b>.'; }
    else if (lastInfo && lastInfo.diph) tips += 'Ends on the "eye" diphthong ("' + esc(lastWord) + '"): ' + esc(lastInfo.mod) + '.';
    else if (lastInfo) tips += 'Ends on an open <b style="color:var(--teal)">' + lastInfo.v + '</b>: great for a held or high note.';
    if (off) tips += (tips ? ' ' : '') + '<span style="color:var(--red)">Syllables ' + counts[i] + ' vs ' + pc2 + ' in its partner line: trim or extend for symmetry.</span>';
    rows.push('<div class="lyline' + (off ? ' off' : '') + '"><div class="cnt">' + counts[i] + '<small>syll.</small></div><div><div>' + html + '</div><div class="lytips">' + tips + '</div></div></div>');
  });
  out.innerHTML = rows.join('');
  const avg = counts.length ? (counts.reduce((a, b) => a + b, 0) / counts.length).toFixed(1) : '0';
  $('lyricSummary').innerHTML = '<span class="chip gold">' + lines.length + ' lines</span><span class="chip">avg ' + avg + ' syllables</span>' +
    '<span class="chip ' + (offPairs ? 'red' : 'teal') + '">' + offPairs + ' uneven line pairs</span><span class="chip ' + (closedEnds ? 'red' : 'teal') + '">' + closedEnds + ' closed line endings</span>';
  S.lyricStats = { lines: lines.length, offPairs, closedEnds };
  $('lyricSource').textContent = dict.off ? 'Syllables and vowels: spelling rules (dictionary unavailable here).' : dict.cache.size ? 'Syllables and vowels: CMU Pronouncing Dictionary, 122,000 words.' : 'Loading the pronouncing dictionary…';
  const words = lines.join(' ').split(/\s+/);
  lookupWords(words).then((n) => { if (n) analyzeLyrics(); else if (dict.off) $('lyricSource').textContent = 'Syllables and vowels: spelling rules (dictionary unavailable here).'; });
}
function initCh6() {
  $('tunerStart').addEventListener('click', toggleTuner);
  $('a4Sel').value = String(S.a4);
  $('a4Sel').addEventListener('change', (e) => { S.a4 = +e.target.value; pluckCache.clear(); renderRefButtons(); save(); toast('Reference set to A4 = ' + S.a4 + ' Hz'); });
  renderRefButtons(); drawNeedle(0, false);
  wu.base = S.warmup.elapsed || 0;
  if (wu.base > 0 && wu.base < WU_TOTAL) $('wuStart').textContent = '▶ Resume';
  $('wuStart').addEventListener('click', wuToggle);
  $('wuReset').addEventListener('click', () => { wu.running = false; clearInterval(wu.timer); wu.base = 0; S.warmup.elapsed = 0; $('wuStart').textContent = '▶ Start'; $('wuStart').classList.remove('on'); renderWarmup(); save(); });
  $('rangeSel').value = S.glideRange;
  $('rangeSel').addEventListener('change', (e) => { S.glideRange = e.target.value; save(); });
  $('glideBtn').addEventListener('click', playGlide);
  renderWarmup();
  $('lyricIn').value = S.lyrics;
  let lt = 0; $('lyricIn').addEventListener('input', (e) => { S.lyrics = e.target.value; clearTimeout(lt); lt = setTimeout(() => { analyzeLyrics(); save(); }, 450); });
  analyzeLyrics();
}
