/* =====================================================================
   CHAPTER 2 — Pulse, Pocket & Drums Lab (sequencer)
   ===================================================================== */
const seq = { playing: false, timer: 0, next: 0, step: 0, bar: 0, queue: [], demo: null, demoStart: 0, progLoop: false, muted: false, cur: null, lastMuted: false, raf: 0 };
const DEMO_PATTERNS = {
  verse: { kick: 'x.........x.....', snare: '........x.......', ghost: '................', hatC: 'x.x.x.x.x.x.x.x.', hatO: '................', cym: '................' },
  drop: { kick: 'x...............', snare: '................', ghost: '................', hatC: '................', hatO: '................', cym: '................' },
  fill: { kick: 'x...............', snare: '........x.xxxxxx', ghost: '..x...x.........', hatC: 'x.x.x...........', hatO: '................', cym: '................' },
  chorus: { kick: 'x.x.....x.x.....', snare: '....x.......x...', ghost: '................', hatC: '................', hatO: '..x...x...x...x.', cym: 'x...............' }
};
function demoPat(k) { const p = DEMO_PATTERNS[k], o = {}; for (const l of LANES) o[l.id] = str16(p[l.id]); return o; }
function stepsFor(sd) { return sd === '16' ? 16 : sd === '8' ? 8 : 12; }
function stepDurFor(sd) { const beat = 60 / S.bpm; return sd === '16' ? beat / 4 : sd === '8' ? beat / 2 : beat / 3; }
function curSubdiv() { return seq.cur && seq.cur.sd ? seq.cur.sd : S.subdiv; }
function curPattern() { return seq.cur && seq.cur.pattern ? seq.cur.pattern : S.pattern; }
function barIsMuted(bar) {
  if (seq.demo) return false;
  if (S.muteMode === '3-1') return bar % 4 === 3;
  if (S.muteMode === '2-2') return bar % 4 >= 2;
  return false;
}
const LANE_VEL = { kick: () => 1, snare: () => 0.9, ghost: () => 1, hatC: (s, n) => (s % (n / 4) === 0 ? 0.9 : 0.55), hatO: () => 0.8, cym: (s, n) => (S.cym === 'ride' ? (s % (n / 4) === 0 ? 0.9 : 0.65) : 0.85) };
function onBarStart(t) {
  if (seq.demo) {
    const idx = seq.bar - seq.demoStart;
    if (idx >= seq.demo.length) { seq.demo = null; seq.cur = null; const run = seq.run, stopAt = (t - ctx.currentTime) * 1000; setTimeout(() => { if (seq.run === run) stopSeq(); }, Math.max(0, stopAt)); seq.halt = true; return; }
    seq.cur = { pattern: demoPat(seq.demo[idx]), sd: '16', label: seq.demo[idx] };
  } else seq.cur = null;
  seq.muted = barIsMuted(seq.bar);
  if (seq.progLoop && S.progression.length && !seq.muted) {
    const ch = S.progression[seq.bar % S.progression.length];
    playChordVoiced(ch, t, stepDurFor(curSubdiv()) * stepsFor(curSubdiv()), true);
    seq.progIdx = seq.bar % S.progression.length;
  }
}
function scheduler() {
  if (!ctx) return;
  while (seq.next < ctx.currentTime + 0.12 && !seq.halt) {
    if (seq.step === 0) { onBarStart(seq.next); if (seq.halt) break; }
    const sd = curSubdiv(), n = stepsFor(sd), dur = stepDurFor(sd), pat = curPattern();
    let t = seq.next;
    if (sd !== 'trip' && seq.step % 2 === 1 && S.swing > 0) t += (S.swing / 100) * dur / 3;
    if (!seq.muted) for (const l of LANES) if (pat[l.id][seq.step]) Drums[l.id](t, LANE_VEL[l.id](seq.step, n));
    seq.queue.push({ t, step: seq.step, bar: seq.bar, muted: seq.muted, n, prog: seq.progIdx, label: seq.cur ? seq.cur.label : '' });
    seq.next += dur; seq.step++;
    if (seq.step >= n) { seq.step = 0; seq.bar++; }
  }
}
function startSeq(opts) {
  if (!audio()) return;
  opts = opts || {};
  if (seq.playing) { if (opts.progLoop) seq.progLoop = true; return; }
  seq.playing = true; seq.run = (seq.run || 0) + 1; seq.halt = false; seq.step = 0; seq.bar = 0; seq.queue = []; seq.progIdx = -1;
  seq.demo = opts.demo || null; seq.demoStart = 0; seq.progLoop = !!opts.progLoop;
  seq.next = ctx.currentTime + 0.08;
  scheduler(); seq.timer = setInterval(scheduler, 25);
  cancelAnimationFrame(seq.raf); seq.raf = requestAnimationFrame(drawSeq);
  $('playBtn').classList.add('on'); $('progPlayBtn').classList.toggle('on', seq.progLoop);
}
function stopSeq() {
  seq.playing = false; seq.halt = false; clearInterval(seq.timer); seq.timer = 0; seq.queue = []; seq.demo = null; seq.cur = null; seq.progLoop = false;
  cancelAnimationFrame(seq.raf);
  document.querySelectorAll('.seq .cell.now').forEach((c) => c.classList.remove('now'));
  document.querySelectorAll('.pchip.now').forEach((c) => c.classList.remove('now'));
  $('muteBanner').className = 'mute-banner'; $('muteBanner').innerHTML = 'Stopped · Bar <span id="barCount">0</span>';
  document.querySelectorAll('#beatDots i').forEach((d) => d.className = '');
  $('playBtn').classList.remove('on'); $('progPlayBtn').classList.remove('on');
}
let lastDrawStep = -1;
function drawSeq() {
  if (!seq.playing) return;
  let cur = null;
  while (seq.queue.length && seq.queue[0].t <= ctx.currentTime) cur = seq.queue.shift();
  if (cur) {
    const n = cur.n;
    if (n !== stepsFor(S.subdiv) && !cur.label) renderSeqGrid();
    document.querySelectorAll('.seq .cell.now').forEach((c) => c.classList.remove('now'));
    if (!cur.label) document.querySelectorAll('.seq .cell[data-s="' + cur.step + '"]').forEach((c) => c.classList.add('now'));
    const banner = $('muteBanner');
    const perBeat = n / 4, beat = Math.floor(cur.step / perBeat);
    document.querySelectorAll('#beatDots i').forEach((d, i) => { d.className = i === beat ? (i === 0 ? 'lit first' : 'lit') : ''; });
    if (cur.step === 0 || lastDrawStep === -1) {
      if (cur.muted) { banner.className = 'mute-banner muted'; banner.textContent = 'SILENT BAR — keep counting 1-2-3-4 · Bar ' + (cur.bar + 1); }
      else if (seq.lastMuted && cur.step === 0) { banner.className = 'mute-banner one'; banner.textContent = 'BEAT 1 — did you land exactly here? · Bar ' + (cur.bar + 1); }
      else if (cur.label) { banner.className = 'mute-banner one'; banner.textContent = 'Arrangement demo: ' + cur.label.toUpperCase() + ' · Bar ' + (cur.bar + 1); }
      else { banner.className = 'mute-banner'; banner.innerHTML = 'Playing · Bar <span id="barCount">' + (cur.bar + 1) + '</span>' + (S.muteMode !== 'off' ? ' · Mute-Bar Trainer ' + (S.muteMode === '3-1' ? '3+1' : '2+2') : ''); }
      if (cur.step === 0) seq.lastMuted = cur.muted;
      document.querySelectorAll('.pchip').forEach((c, i) => c.classList.toggle('now', seq.progLoop && i === cur.prog && !cur.muted));
    }
    lastDrawStep = cur.step;
  }
  seq.raf = requestAnimationFrame(drawSeq);
}
function renderSeqGrid() {
  const n = stepsFor(S.subdiv), perBeat = n / 4;
  const cols = '96px repeat(' + n + ', minmax(0,1fr))';
  const head = $('seqHead'); head.innerHTML = ''; head.style.gridTemplateColumns = cols; head.style.minWidth = '560px';
  head.appendChild(el('span'));
  for (let i = 0; i < n; i++) {
    const b = Math.floor(i / perBeat) + 1, sub = i % perBeat;
    const lab = sub === 0 ? String(b) : (S.subdiv === '16' ? ['', 'e', '&', 'a'][sub] : S.subdiv === '8' ? '&' : ['', 'trip', 'let'][sub]);
    head.appendChild(el('span', { text: lab }));
  }
  const g = $('seqGrid'); g.innerHTML = '';
  LANES.forEach((l) => {
    const lane = el('div', { class: 'lane ' + l.id }); lane.style.gridTemplateColumns = cols;
    lane.appendChild(el('div', { class: 'lname', text: l.id === 'cym' ? (S.cym === 'ride' ? 'Ride' : 'Crash') : l.name }));
    for (let i = 0; i < n; i++) {
      const c = el('button', { class: 'cell' + (i % perBeat === 0 ? ' beat' : '') + (S.pattern[l.id][i] ? ' hit' : ''), 'data-s': String(i), 'aria-label': l.name + ' step ' + (i + 1), 'aria-pressed': String(!!S.pattern[l.id][i]) });
      c.addEventListener('click', () => {
        S.pattern[l.id][i] = !S.pattern[l.id][i]; c.classList.toggle('hit', S.pattern[l.id][i]); c.setAttribute('aria-pressed', String(S.pattern[l.id][i]));
        if (S.pattern[l.id][i] && !seq.playing) hitDrum(l.id, undefined, LANE_VEL[l.id](i, n));
        save();
      });
      lane.appendChild(c);
    }
    g.appendChild(lane);
  });
}
function setBpm(v, from) {
  S.bpm = clamp(Math.round(+v || 100), 40, 260);
  if (from !== 'range') $('bpmRange').value = S.bpm;
  if (from !== 'num') $('bpmNum').value = S.bpm;
  if (from !== 'sm') $('smBpm').value = S.bpm;
  $('bpmOut').textContent = S.bpm;
  renderSongTotals(); save();
}
function loadDrumPreset(key, keepTempo) {
  const p = DRUM_PRESETS[key]; if (!p) return;
  S.drumPreset = key; S.pattern = patternFromPreset(key); S.subdiv = p.subdiv; S.swing = p.swing; S.cym = p.cym;
  if (!keepTempo) setBpm(p.bpm);
  syncCh2Controls(); renderSeqGrid(); save();
}
function syncCh2Controls() {
  $('presetSel').value = S.drumPreset; $('subdivSel').value = S.subdiv; $('swingRange').value = S.swing; $('swingOut').textContent = S.swing;
  $('muteSel').value = S.muteMode; $('cymSel').value = S.cym; $('bpmRange').value = S.bpm; $('bpmNum').value = S.bpm; $('bpmOut').textContent = S.bpm;
}
const taps = [];
function tapTempo() {
  const now = performance.now();
  if (taps.length && now - taps[taps.length - 1] > 2000) taps.length = 0;
  taps.push(now); if (taps.length > 5) taps.shift();
  if (taps.length >= 2) {
    let sum = 0; for (let i = 1; i < taps.length; i++) sum += taps[i] - taps[i - 1];
    setBpm(60000 / (sum / (taps.length - 1)));
    $('tapBtn').textContent = 'Tap Tempo · ' + S.bpm;
  } else $('tapBtn').textContent = 'Tap again…';
  hitDrum('hatC', undefined, 0.6);
}
function initCh2() {
  $('playBtn').addEventListener('click', () => startSeq());
  $('stopBtn').addEventListener('click', stopSeq);
  $('presetSel').addEventListener('change', (e) => loadDrumPreset(e.target.value));
  $('clearBtn').addEventListener('click', () => { for (const l of LANES) S.pattern[l.id] = new Array(16).fill(false); renderSeqGrid(); save(); });
  $('bpmRange').addEventListener('input', (e) => setBpm(e.target.value, 'range'));
  $('bpmNum').addEventListener('change', (e) => setBpm(e.target.value, 'num'));
  $('tapBtn').addEventListener('click', tapTempo);
  $('swingRange').addEventListener('input', (e) => { S.swing = +e.target.value; $('swingOut').textContent = S.swing; save(); });
  $('subdivSel').addEventListener('change', (e) => { S.subdiv = e.target.value; renderSeqGrid(); save(); });
  $('muteSel').addEventListener('change', (e) => { S.muteMode = e.target.value; save(); });
  $('cymSel').addEventListener('change', (e) => { S.cym = e.target.value; renderSeqGrid(); save(); });
  $('demoLiftBtn').addEventListener('click', () => { stopSeq(); startSeq({ demo: ['verse', 'verse', 'drop', 'fill', 'chorus', 'chorus'] }); });
  document.querySelectorAll('#kitTest [data-drum]').forEach((b) => b.addEventListener('click', () => hitDrum(b.dataset.drum)));
  syncCh2Controls(); renderSeqGrid();
}
