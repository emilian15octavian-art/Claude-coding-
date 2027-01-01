/* Velvet & Strings Studio 4.0 — Live tab: readiness checklist, tuner + plucker, vocal warm-up, groove & mute-bar trainer,
   harmony & chorus-lift builder, song map + peak-vowel analyzer, room/mix spectrum. Timers and audio here keep running
   across tab switches and layout changes (fold/unfold) because state lives in this module, not in the DOM. */
(function (root) {
  'use strict';
  const App = root.App, T = App.T, D = App.D, C = App.C, A = App.A, ST = App.ST, S = App.S;
  const { el, $, btn, chips, seg, toast, haptic, chordSVG } = App;
  const pad2 = n => String(n).padStart(2, '0');
  const mmss = secs => Math.floor(secs / 60) + ':' + pad2(Math.max(0, Math.floor(secs % 60)));
  const SUBS = [['ready', 'Readiness'], ['tune', 'Tuner'], ['warm', 'Warm-up'], ['groove', 'Groove'], ['harm', 'Harmony'], ['map', 'Song map'], ['spec', 'Spectrum']];

  /* ============================ readiness (versioned storage) ============================ */
  const RKEY = 'velvet_readiness_v4';
  const ALL_IDS = D.READINESS.flatMap(c => c.items.map(i => i.id));
  function loadReady() {
    try {
      const raw = localStorage.getItem(RKEY);
      const d = raw ? JSON.parse(raw) : null;
      if (!d || d.v !== 4 || typeof d.checked !== 'object' || d.checked === null) throw new Error('fresh');
      const checked = {};
      Object.keys(d.checked).forEach(k => { const id = +k; if (ALL_IDS.includes(id) && d.checked[k] === true) checked[id] = true; });
      return { v: 4, checked, hideDone: d.hideDone === true, updated: +d.updated || 0 };
    } catch (e) { return { v: 4, checked: {}, hideDone: false, updated: 0 }; }   // old or corrupt data never crashes: start clean
  }
  const R = loadReady();
  const saveReady = () => { R.updated = Date.now(); try { localStorage.setItem(RKEY, JSON.stringify(R)); } catch (e) {} };
  const readyCount = () => ALL_IDS.filter(id => R.checked[id]).length;
  function setReady(id, on) { if (on) R.checked[id] = true; else delete R.checked[id]; saveReady(); }

  /* ============================ module state ============================ */
  const LV = {
    sub: ST.kv.get('liveSub', 'ready'),
    preset: ST.kv.get('pluckPreset', 'stde'), loopPluck: false, loopT: null, lastNote: null, trail: [],
    warm: { running: false, phase: 0, elapsed: 0, last: 0, timer: null, glideOn: true, glideBase: 48, glideT: null },
    g: Object.assign({ bpm: 100, meter: '4/4', kit: 'metal', mute: 'off' }, ST.kv.get('groove', {}), { on: false }),
    harm: { root: null, mode: ST.kv.get('harmMode', 'minor'), sevenths: false },
    mapSec: 0, spec: { on: false }
  };
  A.a4 = ST.kv.get('a4', 440);
  const saveGroove = () => ST.kv.set('groove', { bpm: LV.g.bpm, meter: LV.g.meter, kit: LV.g.kit, mute: LV.g.mute });

  /* ============================ shell ============================ */
  App.renderLive = function () {
    chips($('liveTabs'), SUBS, LV.sub, id => { LV.sub = id; ST.kv.set('liveSub', id); App.renderLive(); });
    const body = $('liveBody'); body.innerHTML = '';
    const panes = el('div', 'panes'), a = el('div', 'pane-a'), b = el('div', 'pane-b companion');
    ({ ready: renderReady, tune: renderTuner, warm: renderWarm, groove: renderGroove, harm: renderHarm, map: renderMap, spec: renderSpec }[LV.sub] || renderReady)(a);
    // companion pane (visible on unfolded / tablet widths >= 600px): checklist beside every tool, song map beside the checklist
    if (LV.sub === 'ready') { b.appendChild(el('div', 'h')).appendChild(el('h2', null, 'Song map at a glance')); mapSummary(b); }
    else renderReady(b, true);
    panes.append(a, b); body.appendChild(panes);
  };
  function go(sub) { LV.sub = sub; ST.kv.set('liveSub', sub); App.go('live'); }

  /* ============================ readiness UI ============================ */
  const TOOL = { 2: ['map', 'Open song map'], 3: ['map', 'Vowel analyzer'], 4: ['warm', 'Start warm-up'], 5: ['groove', 'Groove trainer'], 6: ['tune', 'Tuner'] };
  function renderReady(box, compact) {
    const done = readyCount(), total = ALL_IDS.length;
    const head = el('div', 'card readyhead');
    const top = el('div', 'row');
    top.append(el('b', 'grow readyscore', done + ' / ' + total + ' Ready'), el('span', 'small muted', Math.round(100 * done / total) + '%'));
    const bar = el('div', 'prog thick'); const bi = el('i'); bi.style.width = (100 * done / total) + '%'; bar.appendChild(bi);
    head.append(top, bar);
    if (!compact) {
      const ctl = el('div', 'row'); ctl.style.marginTop = '10px';
      const hide = el('button', 'tog' + (R.hideDone ? ' on' : ''), R.hideDone ? 'Hiding completed' : 'Hide completed');
      hide.setAttribute('aria-pressed', R.hideDone ? 'true' : 'false');
      hide.addEventListener('click', () => { haptic(); R.hideDone = !R.hideDone; saveReady(); App.renderLive(); });
      const reset = btn('Reset All', 'sm', () => App.openSheet(b => {
        b.append(el('h3', null, 'Reset readiness checklist?'), el('p', 'small muted', 'All ' + total + ' checks will be cleared. Your songs and settings are not affected.'));
        const g = el('div', 'grid2'); g.append(btn('Cancel', '', App.closeSheet), btn('Reset All', 'rose', () => { R.checked = {}; saveReady(); App.closeSheet(); App.renderLive(); toast('Checklist reset'); }));
        b.appendChild(g);
      }));
      reset.classList.add('danger');
      ctl.append(hide, el('span', 'grow'), reset); head.appendChild(ctl);
    }
    box.appendChild(head);
    let shown = 0;
    D.READINESS.forEach(cat => {
      const n = cat.items.filter(i => R.checked[i.id]).length;
      const items = cat.items.filter(i => !(R.hideDone && R.checked[i.id]));
      const h = el('div', 'h'); h.append(el('h2', null, cat.cat), el('span', 'small ' + (n === cat.items.length ? 'teal' : 'muted'), n + ' / ' + cat.items.length));
      box.appendChild(h);
      items.forEach(it => {
        shown++;
        const on = !!R.checked[it.id];
        const card = el('div', 'rcard' + (on ? ' done' : ''));
        const main = el('button', 'rmain'); main.setAttribute('role', 'checkbox'); main.setAttribute('aria-checked', on ? 'true' : 'false');
        main.append(el('span', 'ck', on ? '✓' : ''));
        const txt = el('span', 'rtxt'); txt.append(el('b', null, it.text), el('span', null, it.sub)); main.appendChild(txt);
        main.addEventListener('click', () => { haptic(); setReady(it.id, !on); if (!on && readyCount() === ALL_IDS.length) toast('All ' + ALL_IDS.length + ' checks complete — you’re ready 🎤'); App.renderLive(); });
        card.appendChild(main);
        if (TOOL[it.id] && !compact) { const t = el('button', 'rtool', TOOL[it.id][1] + ' →'); t.addEventListener('click', () => go(TOOL[it.id][0])); card.appendChild(t); }
        box.appendChild(card);
      });
      if (!items.length && cat.items.length) box.appendChild(el('p', 'tiny muted', 'All checks in this category are complete.')).style.margin = '0 2px 6px';
    });
    if (!shown && done === total) box.appendChild(el('p', 'empty', 'Every check is complete — you’re ready for the studio or stage 🎤'));
  }

  /* ============================ tuner + reference plucker ============================ */
  let tunerOn = false;
  const preset = () => D.PLUCK_PRESETS.find(p => p.id === LV.preset) || D.PLUCK_PRESETS[4];
  const refHz = m => A.a4 * Math.pow(2, (m - 69) / 12);
  function renderTuner(box) {
    const card = el('div', 'card');
    const a4row = el('div', 'row'); a4row.append(el('span', 'small muted', 'A4 reference'));
    const s4 = el('div', 'seg grow'); seg(s4, [[432, '432 Hz'], [440, '440 Hz'], [442, '442 Hz']], A.a4, v => { A.a4 = v; ST.kv.set('a4', v); App.renderLive(); toast('Reference A4 = ' + v + ' Hz'); });
    a4row.appendChild(s4); card.appendChild(a4row);
    const disp = el('div'); disp.innerHTML = '<div class="tnote" id="lvNote">' + (tunerOn ? '…' : '–') + '<small id="lvSub">' + (tunerOn ? 'Listening — play a string or sing a note' : 'Chromatic & vocal tuner') + '</small></div>' +
      '<div class="needle"><div class="scale"></div><div class="mid"></div><div class="ptr" id="lvPtr" style="left:50%"></div></div>' +
      '<div class="needlelab"><span>−50</span><span>flat</span><span>0</span><span>sharp</span><span>+50</span></div><canvas id="lvTrail" class="trail" width="600" height="90" aria-label="Pitch trail"></canvas>';
    card.appendChild(disp);
    const start = btn(tunerOn ? '■ Stop tuner' : '🎤 Start tuner', tunerOn ? 'full' : 'teal full', toggleTuner);
    card.appendChild(start); box.appendChild(card);
    box.appendChild(el('div', 'h')).appendChild(el('h2', null, 'Reference string plucker'));
    const pc = el('div', 'card');
    const pchips = el('div', 'chips wrap'); chips(pchips, D.PLUCK_PRESETS.map(p => [p.id, p.name]), LV.preset, id => { LV.preset = id; ST.kv.set('pluckPreset', id); App.renderLive(); }); pc.appendChild(pchips);
    const g = el('div', 'tuner'); g.style.marginTop = '10px';
    preset().notes.forEach((m, i) => {
      const b = el('button'); b.dataset.m = m;
      b.append(el('b', null, T.midiName(m)), el('span', null, refHz(m).toFixed(1) + ' Hz'));
      b.addEventListener('click', () => { haptic(); A.ensure(); A.pluckNow(m, 3); if (LV.loopPluck) startLoopPluck(m); });
      g.appendChild(b);
    });
    pc.appendChild(g);
    const lr = el('div', 'row'); lr.style.marginTop = '10px';
    const lt = el('button', 'tog' + (LV.loopPluck ? ' on' : ''), LV.loopPluck ? 'Repeat pluck: ON' : 'Repeat pluck: OFF');
    lt.addEventListener('click', () => { LV.loopPluck = !LV.loopPluck; if (!LV.loopPluck) clearInterval(LV.loopT); App.renderLive(); });
    lr.append(lt, el('span', 'tiny muted grow', 'Low string → high string · tuned to A4 = ' + A.a4 + ' Hz'));
    pc.appendChild(lr); box.appendChild(pc);
    drawTrail();
  }
  function startLoopPluck(m) { clearInterval(LV.loopT); LV.loopT = setInterval(() => { if (!LV.loopPluck) { clearInterval(LV.loopT); return; } A.pluckNow(m, 3); }, 2600); }
  async function toggleTuner() {
    if (tunerOn) { tunerOn = false; A.stopTuner(); App.renderLive(); return; }
    try {
      await A.startTuner(f => {
        if (f < 0) return;
        const m = 69 + 12 * Math.log2(f / A.a4), r = Math.round(m), cents = Math.round((m - r) * 100);
        LV.lastNote = { r, cents, f }; LV.trail.push(m); if (LV.trail.length > 90) LV.trail.shift();
        const n = $('lvNote'), p = $('lvPtr');
        if (n) n.innerHTML = T.midiName(r) + '<small>' + f.toFixed(2) + ' Hz · ' + (cents > 0 ? '+' : '') + cents + ' cents' + (Math.abs(cents) <= 5 ? ' · in tune ✓' : cents < 0 ? ' · tune up' : ' · tune down') + '</small>';
        if (p) { p.style.left = (50 + Math.max(-50, Math.min(50, cents)) * 0.84) + '%'; p.style.background = Math.abs(cents) <= 5 ? 'var(--teal)' : Math.abs(cents) > 25 ? 'var(--rose)' : 'var(--gold)'; }
        document.querySelectorAll('#liveBody .tuner button').forEach(b => b.classList.toggle('hit', +b.dataset.m === r));
        drawTrail();
      });
      tunerOn = true; App.renderLive();
    } catch (e) { toast('Microphone permission is needed for the tuner'); }
  }
  function drawTrail() {
    const cv = $('lvTrail'); if (!cv) return;
    const g = cv.getContext('2d'), W = cv.width, H = cv.height;
    g.clearRect(0, 0, W, H);
    g.strokeStyle = 'rgba(255,255,255,.06)'; g.lineWidth = 1;
    for (let k = 1; k < 4; k++) { g.beginPath(); g.moveTo(0, k * H / 4); g.lineTo(W, k * H / 4); g.stroke(); }
    if (LV.trail.length < 2) return;
    const last = LV.trail[LV.trail.length - 1], lo = last - 6, hi = last + 6;
    g.strokeStyle = '#38d3ad'; g.lineWidth = 3; g.beginPath();
    LV.trail.forEach((m, i) => { const x = i / 89 * W, y = H - (m - lo) / (hi - lo) * H; if (i) g.lineTo(x, y); else g.moveTo(x, y); });
    g.stroke();
    g.fillStyle = '#a89cb3'; g.font = '20px system-ui'; g.fillText(T.midiName(Math.round(last)), W - 70, 24);
  }

  /* ============================ vocal warm-up (12 min, 4 x 3 min) ============================ */
  const WTOTAL = D.WARMUP.reduce((a, p) => a + p.secs, 0);
  const W = LV.warm;
  function phaseAt(elapsed) { let acc = 0; for (let i = 0; i < D.WARMUP.length; i++) { acc += D.WARMUP[i].secs; if (elapsed < acc) return { i, left: acc - elapsed, start: acc - D.WARMUP[i].secs }; } return { i: D.WARMUP.length - 1, left: 0, start: WTOTAL - D.WARMUP[D.WARMUP.length - 1].secs }; }
  function warmTick() {
    if (!W.running) return;
    const now = performance.now(); W.elapsed += (now - W.last) / 1000; W.last = now;
    const ph = phaseAt(W.elapsed);
    if (ph.i !== W.phase) { W.phase = ph.i; haptic('heavy'); A.ensure(); A.playNotes([72, 79], 0.15, 0.4); updateGlide(); if (S.view === 'live' && LV.sub === 'warm') App.renderLive(); toast('Phase ' + (ph.i + 1) + ': ' + D.WARMUP[ph.i].name); }
    if (W.elapsed >= WTOTAL) { finishWarm(); return; }
    paintWarm();
  }
  function paintWarm() {
    const ph = phaseAt(W.elapsed);
    const set = (id, v) => { const e = $(id); if (e) e.textContent = v; };
    set('wClock', mmss(WTOTAL - W.elapsed)); set('wPhaseLeft', mmss(ph.left));
    const pb = $('wProg'); if (pb) pb.style.width = (100 * W.elapsed / WTOTAL) + '%';
    document.querySelectorAll('#liveBody .wphase').forEach((e, i) => {
      const p = D.WARMUP[i], st = D.WARMUP.slice(0, i).reduce((a, x) => a + x.secs, 0);
      const f = Math.max(0, Math.min(1, (W.elapsed - st) / p.secs));
      e.classList.toggle('on', i === ph.i && W.elapsed < WTOTAL); e.classList.toggle('done', f >= 1);
      const bar = e.querySelector('.prog i'); if (bar) bar.style.width = (f * 100) + '%';
    });
  }
  function startWarm() { if (W.elapsed >= WTOTAL) W.elapsed = 0; W.running = true; W.last = performance.now(); W.phase = phaseAt(W.elapsed).i; clearInterval(W.timer); W.timer = setInterval(warmTick, 250); ST.keepAwake(true, 'warmup'); A.ensure(); updateGlide(); App.renderLive(); }
  function pauseWarm() { W.running = false; clearInterval(W.timer); stopGlide(); ST.keepAwake(false, 'warmup'); App.renderLive(); }
  function resetWarm() { pauseWarm(); W.elapsed = 0; W.phase = 0; App.renderLive(); }
  function skipPhase() { const ph = phaseAt(W.elapsed); W.elapsed = Math.min(WTOTAL - 0.01, ph.start + D.WARMUP[ph.i].secs + 0.01); if (W.elapsed >= WTOTAL - 0.02) { finishWarm(); return; } W.phase = phaseAt(W.elapsed).i; updateGlide(); App.renderLive(); }
  function finishWarm() {
    W.running = false; W.elapsed = WTOTAL; clearInterval(W.timer); stopGlide(); ST.keepAwake(false, 'warmup');
    A.ensure(); A.playNotes([72, 76, 79, 84], 0.12, 0.6); haptic('heavy');
    setReady(4, true); toast('Warm-up complete ✓ — readiness check 4 ticked');
    if (S.view === 'live') App.renderLive();
  }
  /* synthesized octave glide for phase 3 */
  let glideNodes = null;
  function updateGlide() { if (W.running && D.WARMUP[W.phase].glide && W.glideOn) startGlide(); else stopGlide(); }
  function startGlide() {
    if (glideNodes) return;
    const c = A.ensure(), o = c.createOscillator(), o2 = c.createOscillator(), g = c.createGain(), lfo = c.createOscillator(), lg = c.createGain();
    o.type = 'triangle'; o2.type = 'sine'; g.gain.value = 0; lfo.frequency.value = 5; lg.gain.value = 3;
    lfo.connect(lg); lg.connect(o.detune); lg.connect(o2.detune);
    o.connect(g); o2.connect(g); g.connect(A.master);
    const t0 = c.currentTime + 0.05, lo = refHz(W.glideBase), hi = refHz(W.glideBase + 12), cyc = 7;
    for (let k = 0; k < 30; k++) {          // 30 cycles of 7 s cover the whole 3-minute phase
      const t = t0 + k * cyc;
      [o, o2].forEach((x, j) => { const mul = j ? 2 : 1; x.frequency.setValueAtTime(lo * mul, t); x.frequency.exponentialRampToValueAtTime(hi * mul, t + 3); x.frequency.exponentialRampToValueAtTime(lo * mul, t + 6); });
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.16, t + 0.3); g.gain.setValueAtTime(0.16, t + 5.7); g.gain.linearRampToValueAtTime(0.0001, t + 6.2);
    }
    [o, o2, lfo].forEach(x => x.start(t0));
    glideNodes = { o, o2, lfo, g };
  }
  function stopGlide() { if (!glideNodes) return; const { o, o2, lfo, g } = glideNodes; glideNodes = null; try { const t = A.ctx.currentTime; g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(g.gain.value, t); g.gain.linearRampToValueAtTime(0, t + 0.08); [o, o2, lfo].forEach(x => x.stop(t + 0.1)); } catch (e) {} }
  function renderWarm(box) {
    const ph = phaseAt(Math.min(W.elapsed, WTOTAL - 0.001));
    const card = el('div', 'card');
    card.innerHTML = '<div class="row"><div class="grow"><div class="tiny muted">ZERO-STRAIN WARM-UP · 12 MIN</div><div class="clock" id="wClock">' + mmss(WTOTAL - W.elapsed) + '</div></div>' +
      '<div style="text-align:right"><div class="tiny muted">PHASE ' + (ph.i + 1) + ' OF 4</div><div class="clock sm" id="wPhaseLeft">' + mmss(ph.left) + '</div></div></div><div class="prog thick"><i id="wProg" style="width:' + (100 * W.elapsed / WTOTAL) + '%"></i></div>';
    const ctl = el('div', 'grid3'); ctl.style.marginTop = '12px';
    ctl.append(btn(W.running ? '❚❚ Pause' : (W.elapsed > 0 && W.elapsed < WTOTAL ? '▶ Resume' : '▶ Start'), W.running ? '' : 'gold', () => W.running ? pauseWarm() : startWarm()),
      btn('Skip phase ›', '', skipPhase), btn('Reset', '', resetWarm));
    card.appendChild(ctl); box.appendChild(card);
    D.WARMUP.forEach((p, i) => {
      const e = el('div', 'card wphase');
      const hd = el('div', 'row'); hd.append(el('span', 'num', String(i + 1)), el('b', 'grow', p.name), el('span', 'small muted', mmss(p.secs)));
      const pr = el('div', 'prog'); const pi = el('i');
      const st0 = D.WARMUP.slice(0, i).reduce((a2, x2) => a2 + x2.secs, 0), f0 = Math.max(0, Math.min(1, (W.elapsed - st0) / p.secs));
      pi.style.width = (f0 * 100) + '%'; pr.appendChild(pi);
      if (i === ph.i && W.elapsed > 0 && W.elapsed < WTOTAL) e.classList.add('on'); if (f0 >= 1) e.classList.add('done');
      e.append(hd, pr, el('p', 'small', p.how));
      if (p.glide) {
        const gr = el('div', 'row');
        const tg = el('button', 'tog' + (W.glideOn ? ' on' : ''), W.glideOn ? 'Glide tone: ON' : 'Glide tone: OFF');
        tg.addEventListener('click', () => { W.glideOn = !W.glideOn; updateGlide(); App.renderLive(); });
        const sel = el('select', 'sel'); [[43, 'G2 → G3 (bass/baritone)'], [48, 'C3 → C4 (tenor/baritone)'], [53, 'F3 → F4 (alto)'], [57, 'A3 → A4 (soprano)']].forEach(([m, l]) => { const o = el('option', null, l); o.value = m; sel.appendChild(o); });
        sel.value = W.glideBase; sel.addEventListener('change', () => { W.glideBase = +sel.value; stopGlide(); updateGlide(); });
        gr.append(tg, sel); e.appendChild(gr);
        e.appendChild(btn('▶ Preview glide', 'sm', () => { const c = A.ensure(); const o = c.createOscillator(), g = c.createGain(), t = c.currentTime + 0.02; o.type = 'triangle'; o.frequency.setValueAtTime(refHz(W.glideBase), t); o.frequency.exponentialRampToValueAtTime(refHz(W.glideBase + 12), t + 3); o.frequency.exponentialRampToValueAtTime(refHz(W.glideBase), t + 6); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.16, t + 0.3); g.gain.setValueAtTime(0.16, t + 5.6); g.gain.linearRampToValueAtTime(0.0001, t + 6.1); o.connect(g); g.connect(A.master); o.start(t); o.stop(t + 6.2); })).style.marginTop = '8px';
      }
      box.appendChild(e);
    });
    box.appendChild(el('p', 'tip', 'Stop immediately if anything hurts or feels scratchy. Warm-ups should feel easy — finishing ticks readiness check 4 automatically.'));
    paintWarm();
  }

  /* ============================ groove & vocal coordination engine ============================ */
  const G = LV.g;
  const meter = () => D.METERS.find(m => m.id === G.meter) || D.METERS[0];
  const pulseDur = () => (meter().unit === 8 ? 30 : 60) / G.bpm;           // BPM is the quarter note; x/8 meters pulse in eighths
  const barSecs = (bpm, meterId) => { const m = D.METERS.find(x => x.id === meterId) || D.METERS[0]; return m.pulses * (m.unit === 8 ? 30 : 60) / bpm; };
  let gOut = null, gNext = 0, gPulse = 0, gBar = 0, gTimer = null, gQ = [];
  function gEnsure() { const c = A.ensure(); if (!gOut) { gOut = c.createGain(); gOut.gain.value = 0.9; gOut.connect(A.master); } return c; }
  function muted(bar) { const m = D.MUTE_MODES.find(x => x[0] === G.mute); if (!m || !m[2]) return false; return bar % (m[2] + m[3]) >= m[2]; }
  /* drum voices on the groove's own bus */
  function gKick(t, v) { const c = A.ctx, o = c.createOscillator(), g = c.createGain(); o.frequency.setValueAtTime(160, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.12); g.gain.setValueAtTime(0.9 * v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3); o.connect(g); g.connect(gOut); o.start(t); o.stop(t + 0.32); noise(t, 0.25 * v, 'highpass', 3000, 0.012); }
  function noise(t, v, type, f, dur, q) { const c = A.ctx, n = c.createBufferSource(), fl = c.createBiquadFilter(), g = c.createGain(); n.buffer = A.noise; fl.type = type; fl.frequency.value = f; if (q) fl.Q.value = q; g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); n.connect(fl); fl.connect(g); g.connect(gOut); n.start(t, Math.random() * 0.5); n.stop(t + dur + 0.02); }
  function gSnare(t, v) { noise(t, 0.45 * v, 'bandpass', 1800, 0.2, 0.8); const c = A.ctx, o = c.createOscillator(), g = c.createGain(); o.type = 'triangle'; o.frequency.setValueAtTime(220, t); o.frequency.exponentialRampToValueAtTime(160, t + 0.08); g.gain.setValueAtTime(0.25 * v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.1); o.connect(g); g.connect(gOut); o.start(t); o.stop(t + 0.12); }
  function gHat(t, v) { noise(t, 0.11 * v, 'highpass', 8000, 0.04); }
  function gRide(t, v) { noise(t, 0.08 * v, 'bandpass', 6000, 0.25, 2); }
  function gCrash(t, v) { noise(t, 0.3 * v, 'highpass', 5000, 1.4); }
  function gBlock(t, f, v) { const c = A.ctx, o = c.createOscillator(), o2 = c.createOscillator(), g = c.createGain(); o.type = 'sine'; o2.type = 'square'; o.frequency.value = f; o2.frequency.value = f * 2.6; const g2 = c.createGain(); g2.gain.value = 0.08; g.gain.setValueAtTime(0.6 * v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.06); o.connect(g); o2.connect(g2); g2.connect(g); g.connect(gOut); o.start(t); o2.start(t); o.stop(t + 0.07); o2.stop(t + 0.07); }
  function schedulePulse(t, p, bar) {
    const m = meter(), pd = pulseDur(), first = p === 0, group = m.groups.includes(p), mute = muted(bar);
    gQ.push({ t, p, bar, mute });
    if (mute) return;
    const quarter = m.unit === 4;
    if (G.kit === 'wood') { gBlock(t, first ? 1700 : group ? 1250 : 950, first ? 1 : group ? 0.7 : 0.45); return; }
    if (G.kit === 'metal') {
      if (first && bar % 4 === 0) gCrash(t, 1);
      if (quarter) {
        gKick(t, first ? 1 : 0.8); gKick(t + pd / 2, 0.6);                    // double-kick 8ths
        if (p % 2 === 1) gSnare(t, 1);
        gRide(t, first ? 1 : 0.7); gHat(t + pd / 2, 0.5);
      } else {
        gKick(t, group ? 0.95 : 0.6);
        if (group && p !== 0) gSnare(t, 1);
        gHat(t, group ? 1 : 0.6);
      }
      return;
    }
    // half-time breakdown: kick on 1 (+ the "and" of 2), snare only on the middle of the bar, heavy and slow-feeling
    if (first && bar % 4 === 0) gCrash(t, 0.8);
    const mid = quarter ? Math.floor(m.pulses / 2) : m.groups[Math.floor(m.groups.length / 2)];
    if (first) gKick(t, 1);
    if (quarter && p === 1) gKick(t + pd / 2, 0.75);
    if (p === mid) gSnare(t, 1);
    if (quarter || group) gHat(t, first ? 1 : 0.6);
  }
  function gTick() {
    const c = A.ctx, ahead = c.currentTime + 0.12;
    while (gNext < ahead) {
      schedulePulse(gNext, gPulse, gBar);
      gNext += pulseDur();
      if (++gPulse >= meter().pulses) { gPulse = 0; gBar++; }
    }
  }
  function gStart() { const c = gEnsure(); G.on = true; gPulse = 0; gBar = 0; gQ = []; gNext = c.currentTime + 0.08; clearInterval(gTimer); gTimer = setInterval(gTick, 25); requestAnimationFrame(gDraw); ST.keepAwake(true, 'groove'); }
  function gStop() { G.on = false; clearInterval(gTimer); gTimer = null; gQ = []; if (gOut) { const old = gOut; gOut = null; const t = A.ctx.currentTime; old.gain.setValueAtTime(old.gain.value, t); old.gain.linearRampToValueAtTime(0, t + 0.05); setTimeout(() => { try { old.disconnect(); } catch (e) {} }, 100); } ST.keepAwake(false, 'groove'); paintLeds(-1, 0, false); }
  function gRestart() { if (G.on) { gStop(); gStart(); } }
  function gDraw() {
    if (!G.on) return;
    const now = A.ctx.currentTime;
    let cur = null; while (gQ.length && gQ[0].t <= now) cur = gQ.shift();
    if (cur) paintLeds(cur.p, cur.bar, cur.mute);
    requestAnimationFrame(gDraw);
  }
  function paintLeds(p, bar, mute) {
    const leds = $('leds'); if (!leds) return;
    leds.classList.toggle('muted', !!mute);
    [...leds.children].forEach((e, i) => e.classList.toggle('on', i === p));
    const lab = $('gBar');
    if (lab) {
      const mm = D.MUTE_MODES.find(x => x[0] === G.mute);
      lab.innerHTML = p < 0 ? 'Stopped' : 'Bar <b>' + (bar + 1) + '</b> · ' + (mute ? '<span class="crim">MUTE — keep singing &amp; counting</span>' : '<span class="teal">PLAY</span>') + (mm && mm[2] ? ' · ' + mm[1] : '');
    }
  }
  let gTaps = [];
  function renderGroove(box) {
    const m = meter();
    const card = el('div', 'card');
    const leds = el('div', 'leds'); leds.id = 'leds';
    for (let i = 0; i < m.pulses; i++) leds.appendChild(el('i', i === 0 ? 'one' : m.groups.includes(i) ? 'grp' : ''));
    card.appendChild(leds);
    const lab = el('div', 'small muted'); lab.id = 'gBar'; lab.style.cssText = 'text-align:center;margin-top:8px;min-height:1.4em'; lab.textContent = G.on ? '…' : 'Stopped'; card.appendChild(lab);
    const big = el('button', 'big gbig', G.on ? '■' : '▶'); big.appendChild(el('small', null, G.on ? 'Stop groove' : 'Start · ♩ = ' + G.bpm + ' · ' + G.meter));
    big.addEventListener('click', () => { haptic(); if (G.on) gStop(); else gStart(); App.renderLive(); });
    card.appendChild(big);
    const tr = el('div', 'row'); tr.style.marginTop = '10px';
    const dn = btn('−', 'sm', () => setBpm(G.bpm - 1)), up = btn('+', 'sm', () => setBpm(G.bpm + 1));
    const r = el('input'); r.type = 'range'; r.min = 40; r.max = 240; r.value = G.bpm; r.setAttribute('aria-label', 'BPM');
    const v = el('b', null, String(G.bpm)); v.id = 'gBpm'; v.style.cssText = 'width:40px;text-align:center;color:var(--gold2)';
    r.addEventListener('input', () => { G.bpm = +r.value; v.textContent = G.bpm; saveGroove(); });
    const tap = btn('Tap', 'sm', () => { const now = performance.now(); gTaps = gTaps.filter(x => now - x < 2500); gTaps.push(now); if (gTaps.length >= 2) setBpm(Math.round(60000 / ((gTaps[gTaps.length - 1] - gTaps[0]) / (gTaps.length - 1)) / (meter().unit === 8 ? 2 : 1))); });
    tr.append(dn, r, v, up, tap); card.appendChild(tr);
    box.appendChild(card);
    box.appendChild(el('div', 'lbl', 'Time signature'));
    const ms = el('div', 'seg'); seg(ms, D.METERS.map(x => [x.id, x.id]), G.meter, id => { G.meter = id; saveGroove(); gRestart(); App.renderLive(); }); box.appendChild(ms);
    box.appendChild(el('div', 'lbl', 'Kit'));
    const ks = el('div', 'chips wrap'); chips(ks, D.KITS, G.kit, id => { G.kit = id; saveGroove(); App.renderLive(); }); box.appendChild(ks);
    box.appendChild(el('div', 'lbl', 'Mute-Bar Trainer'));
    const mt = el('div', 'seg'); seg(mt, D.MUTE_MODES.map(x => [x[0], x[1]]), G.mute, id => { G.mute = id; saveGroove(); App.renderLive(); }); box.appendChild(mt);
    box.appendChild(el('p', 'tip', 'Mute-Bar Trainer: the drums drop out for the muted bar(s) while the beat lights keep running. Keep singing and playing — if you land exactly on beat 1 when the kit returns, your internal clock is locked. Pass it at full tempo to tick readiness check 5.'));
    const sync = el('div', 'grid2');
    sync.append(btn('Use song tempo (' + S.song.tempo + ')', 'sm', () => { setBpm(S.song.tempo); }), btn('Send ' + G.bpm + ' BPM to song', 'sm', () => { App.snap(); S.song.tempo = Math.max(50, Math.min(160, G.bpm)); App.save(); App.renderAll(); toast('Song tempo ' + S.song.tempo + ' BPM'); }));
    box.appendChild(sync);
    if (G.on) paintLeds(gPulse, gBar, muted(gBar));
  }
  function setBpm(b) { G.bpm = Math.max(40, Math.min(240, Math.round(b))); saveGroove(); const v = $('gBpm'); if (v) v.textContent = G.bpm; if (S.view === 'live' && LV.sub === 'groove') App.renderLive(); }

  /* ============================ harmony & chorus lift builder ============================ */
  const DEGREE = ['1', 'b2', '2', 'b3', '3', '4', '#4', '5', 'b6', '6', 'b7', '7'];
  function triadQ(i3, i5, i7, sev) {
    if (i3 === 4 && i5 === 7) return sev ? (i7 === 11 ? 'maj7' : '7') : '';
    if (i3 === 3 && i5 === 7) return sev ? (i7 === 10 ? 'm7' : 'mmaj7') : 'm';
    if (i3 === 3 && i5 === 6) return sev ? (i7 === 10 ? 'm7b5' : 'dim7') : 'dim';
    if (i3 === 4 && i5 === 8) return 'aug';
    return '5';
  }
  function harmChords(rootPc, modeId, sev) {
    const mode = D.MODES.find(m => m.id === modeId), iv = T.SCALES[mode.scale].iv, n = iv.length;
    return iv.map((d, i) => {
      const i3 = T.mod(iv[(i + 2) % n] - d, 12), i5 = T.mod(iv[(i + 4) % n] - d, 12), i7 = T.mod(iv[(i + 6) % n] - d, 12);
      return { r: d, q: triadQ(i3, i5, i7, sev), b: null, d: 1 };
    });
  }
  function renderHarm(box) {
    const H = LV.harm; if (H.root === null) H.root = S.song.key.tonic;
    const mode = D.MODES.find(m => m.id === H.mode) || D.MODES[0];
    const key = { tonic: H.root, minor: mode.id !== 'major' && mode.id !== 'phrygDom' };
    const top = el('div', 'row');
    const rs = el('select', 'sel'); rs.setAttribute('aria-label', 'Root note');
    for (let r = 0; r < 12; r++) { const o = el('option', null, T.SHARPS[r] === T.FLATS[r] ? T.SHARPS[r] : T.SHARPS[r] + ' / ' + T.FLATS[r]); o.value = r; rs.appendChild(o); }
    rs.value = H.root; rs.addEventListener('change', () => { H.root = +rs.value; App.renderLive(); });
    const ms = el('select', 'sel grow'); ms.setAttribute('aria-label', 'Scale or mode');
    D.MODES.forEach(m => { const o = el('option', null, m.name); o.value = m.id; ms.appendChild(o); }); ms.value = H.mode;
    ms.addEventListener('change', () => { H.mode = ms.value; ST.kv.set('harmMode', H.mode); App.renderLive(); });
    top.append(rs, ms); box.appendChild(top);
    const fl = T.useFlats(key) || [1, 3, 8, 10].includes(T.mod(H.root, 12));
    const iv = T.SCALES[mode.scale].iv;
    box.appendChild(el('div', 'lbl', 'Scale degrees — tap to hear'));
    const deg = el('div', 'degrees');
    iv.forEach(d => { const b = el('button'); b.append(el('i', null, DEGREE[d]), el('b', null, T.noteName(H.root + d, fl))); b.addEventListener('click', () => { A.ensure(); A.tap(60 + T.mod(H.root, 12) + d); }); deg.appendChild(b); });
    box.appendChild(deg);
    box.appendChild(btn('▶ Play scale', 'sm', () => { A.ensure(); const base = 60 + T.mod(H.root, 12); A.playNotes([...iv.map(d => base + d), base + 12], 0.28, 0.5); })).style.marginTop = '8px';
    const hr = el('div', 'h'); hr.appendChild(el('h2', null, 'Diatonic chords'));
    const sv = el('button', 'tog' + (H.sevenths ? ' on' : ''), H.sevenths ? '7th chords' : 'Triads'); sv.addEventListener('click', () => { H.sevenths = !H.sevenths; App.renderLive(); }); hr.appendChild(sv);
    box.appendChild(hr);
    const minis = el('div', 'minis wrap');
    harmChords(H.root, H.mode, H.sevenths).forEach(c => {
      const name = T.noteName(H.root + c.r, fl) + c.q;
      const p = T.parseSym(T.SHARPS[T.mod(H.root + c.r, 12)] + c.q);
      const frets = (p && D.SHAPES[T.noteName(H.root + c.r, fl) + c.q]) || T.voicings({ r: 0, q: c.q, b: null }, T.mod(H.root + c.r, 12), 'guitar', 1)[0];
      const m = el('button', 'mini'); m.innerHTML = chordSVG(frets, { lefty: S.song.lefty });
      m.append(el('b', null, name), el('i', 'tiny muted', T.roman(c)));
      m.addEventListener('click', () => { A.ensure(); A.strumNow(frets.map((f, i) => f < 0 ? null : [40, 45, 50, 55, 59, 64][i] + f).filter(x => x !== null)); });
      minis.appendChild(m);
    });
    box.appendChild(minis);
    const loop = mode.id === 'major' ? ['I', 'vi', 'IV', 'V'] : mode.id === 'phrygian' ? ['i', 'bII', 'bIII', 'bII'] : mode.id === 'phrygDom' ? ['I', 'bII', 'iv', 'I'] : mode.id === 'dorian' ? ['i', 'IV', 'bIII', 'IV'] : mode.id === 'harmonic' ? ['i', 'iv', 'V', 'i'] : ['i', 'bVI', 'bIII', 'bVII'];
    const prog = C.fromRoman(loop);
    box.appendChild(el('div', 'h')).appendChild(el('h2', null, 'Chorus lift & arrangement'));
    const g = el('div', 'card');
    g.append(el('p', 'small', '⤴ ' + mode.lift), el('p', 'small muted', '🎛 ' + mode.arrange));
    g.appendChild(el('div', 'rn', 'Signature loop: ' + loop.join(' – ') + '  →  ' + prog.map(c => T.symOf(c, key)).join(' ')));
    const acts = el('div', 'grid2'); acts.style.marginTop = '10px';
    const sec = S.song.sections[S.sec];
    acts.append(btn('Use as song key', 'sm', () => { App.snap(); S.song.key = { tonic: T.mod(H.root, 12), minor: key.minor }; App.save(); App.renderAll(); toast('Song key: ' + T.keyName(S.song.key)); }),
      btn('Loop → ' + (sec ? sec.type : 'section'), 'sm gold', () => { if (!sec) { toast('Add a section first'); return; } App.snap(); S.song.key = { tonic: T.mod(H.root, 12), minor: key.minor }; sec.prog = prog.map(c => ({ ...c })); App.save(); App.renderAll(); toast(mode.name + ' loop → ' + sec.type); }));
    g.appendChild(acts); box.appendChild(g);
  }

  /* ============================ song map + peak-vowel analyzer ============================ */
  const secBars = s => s.loops * s.prog.reduce((a, c) => a + c.d, 0);
  function fillBars(base, n) {
    const out = []; let total = 0, i = 0;
    if (!base.length) base = [{ r: 0, q: S.song.key.minor ? 'm' : '', b: null, d: 1 }];
    while (total < n - 1e-6 && i < 400) {
      const c = { ...base[i % base.length] }; delete c.tw;
      let d = c.d, rem = n - total;
      if (d > rem) d = rem >= 4 ? 4 : rem >= 2 ? 2 : rem >= 1 ? 1 : 0.5;
      c.d = d; out.push(c); total += d; i++;
    }
    return out;
  }
  function setSecBars(s, n) { n = Math.max(1, Math.min(64, n)); const one = s.prog.length ? s.prog : []; s.prog = fillBars(one, n); s.loops = 1; }
  function mapSummary(box) {
    const s = S.song, bars = s.sections.reduce((a, x) => a + secBars(x), 0), secs = bars * barSecs(G.bpm, G.meter);
    const c = el('div', 'card');
    c.appendChild(el('div', 'row')).append(el('b', 'grow', s.title || 'Untitled romance'), el('span', 'pill sm', bars + ' bars · ' + mmss(secs)));
    const list = el('div', 'maplist');
    s.sections.forEach(x => { const r = el('div', 'maprow'); r.append(el('span', 'grow', x.type), el('span', 'small muted', secBars(x) + ' bars')); list.appendChild(r); });
    c.appendChild(list);
    c.appendChild(el('p', 'tiny muted', 'Timed at ♩ = ' + G.bpm + ' · ' + G.meter + ' (Groove engine)')).style.margin = '6px 0 0';
    box.appendChild(c);
  }
  function renderMap(box) {
    const s = S.song;
    const bars = s.sections.reduce((a, x) => a + secBars(x), 0), secs = bars * barSecs(G.bpm, G.meter);
    const tot = el('div', 'card');
    tot.innerHTML = '<div class="row"><div class="grow"><div class="tiny muted">TOTAL</div><div class="clock">' + bars + ' bars</div></div><div style="text-align:right"><div class="tiny muted">EST. DURATION</div><div class="clock" id="mapDur">' + mmss(secs) + '</div></div></div>';
    tot.appendChild(el('p', 'tiny muted', 'Synced to the Groove engine: ♩ = ' + G.bpm + ' · ' + G.meter + '. Change BPM / meter in Groove and the duration updates.')).style.margin = '6px 0 0';
    const sync = el('div', 'grid2'); sync.style.marginTop = '8px';
    sync.append(btn('Groove ← song tempo (' + s.tempo + ')', 'sm', () => { G.bpm = s.tempo; G.meter = s.groove === '68' ? '6/8' : G.meter === '6/8' ? '4/4' : G.meter; saveGroove(); App.renderLive(); }),
      btn('⬇ Export session JSON', 'sm', exportSession));
    tot.appendChild(sync); box.appendChild(tot);
    box.appendChild(el('div', 'lbl', 'Genre presets'));
    const gp = el('div', 'chips wrap');
    D.GENRE_PRESETS.forEach(p => { const b = el('button', 'chip', p.name + ' · ' + p.meter); b.addEventListener('click', () => applyPreset(p)); gp.appendChild(b); });
    box.appendChild(gp);
    box.appendChild(el('div', 'h')).appendChild(el('h2', null, 'Section map'));
    s.sections.forEach((x, i) => {
      const row = el('div', 'maprow edit');
      const sel = el('select', 'sel grow'); sel.setAttribute('aria-label', 'Section type');
      D.SECTION_TYPES.forEach(t => { const o = el('option', null, t); o.value = t; sel.appendChild(o); }); sel.value = x.type;
      sel.addEventListener('change', () => { App.snap(); x.type = sel.value; App.save(); App.renderLive(); });
      const st = el('div', 'step'); const dn = el('button', null, '−'), lab = el('span', null, secBars(x) + ' bars'), up = el('button', null, '+');
      dn.setAttribute('aria-label', 'Fewer bars'); up.setAttribute('aria-label', 'More bars');
      dn.addEventListener('click', () => { App.snap(); setSecBars(x, secBars(x) - 1); App.save(); App.renderLive(); });
      up.addEventListener('click', () => { App.snap(); setSecBars(x, secBars(x) + 1); App.save(); App.renderLive(); });
      st.append(dn, lab, up);
      const mv = (a, b) => { App.snap(); const arr = s.sections; [arr[a], arr[b]] = [arr[b], arr[a]]; App.save(); App.renderLive(); };
      const upb = el('button', 'ib', '↑'), dnb = el('button', 'ib', '↓'), del = el('button', 'ib', '✕');
      upb.setAttribute('aria-label', 'Move up'); dnb.setAttribute('aria-label', 'Move down'); del.setAttribute('aria-label', 'Delete section'); del.style.color = 'var(--rose)';
      upb.addEventListener('click', () => { if (i > 0) mv(i, i - 1); });
      dnb.addEventListener('click', () => { if (i < s.sections.length - 1) mv(i, i + 1); });
      del.addEventListener('click', () => { App.snap(); s.sections.splice(i, 1); App.save(); App.renderLive(); toast(x.type + ' removed — ↶ to undo'); });
      row.append(el('span', 'num', String(i + 1)), sel, st, upb, dnb, del);
      box.appendChild(row);
    });
    const add = el('div', 'row'); add.style.marginTop = '8px';
    const at = el('select', 'sel grow'); D.SECTION_TYPES.forEach(t => { const o = el('option', null, t); o.value = t; at.appendChild(o); });
    add.append(at, btn('+ Add', 'gold', () => { App.snap(); const g = C.generate(GEN[at.value], App.styleBase(D.STYLES.find(st => st.id === s.styleId) || D.STYLES[0]), s.key); s.sections.push(newSec(at.value, fillBars(g.prog, 8), g.shift)); App.save(); App.renderLive(); }));
    box.appendChild(add);
    renderVowels(box);
  }
  const GEN = { Intro: 'intro', Verse: 'verse', 'Pre-Chorus': 'pre', Chorus: 'chorus', 'Bridge / Breakdown': 'bridge', Solo: 'solo', 'Final Chorus': 'climax', Outro: 'outro' };
  function newSec(type, prog, shift) {
    const d = D.SEC_DEF[type];
    return { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), type, prog, shift: shift || 0, loops: 1, intensity: d[0], notes: d[1], lyrics: '', mel: !['Intro', 'Outro', 'Solo'].includes(type), melSeed: 1 + Math.floor(Math.random() * 99999) };
  }
  function applyPreset(p) {
    App.openSheet(b => {
      b.append(el('h3', null, p.name), el('p', 'small muted', p.secs.map(x => x[0] + ' ' + x[1]).join(' · ') + ' — ♩ = ' + p.bpm + ' · ' + p.meter));
      b.appendChild(el('p', 'small', 'Rebuilds the song map with these sections and bar counts from the current style’s chords. Lyrics are carried over by section type; ↶ undoes it.'));
      const g = el('div', 'grid2'); g.append(btn('Cancel', '', App.closeSheet), btn('Apply preset', 'gold', () => {
        App.snap();
        const s = S.song, base = App.styleBase(D.STYLES.find(st => st.id === s.styleId) || D.STYLES[0]);
        const pool = {}; s.sections.forEach(x => { if (x.lyrics.trim()) (pool[x.type] = pool[x.type] || []).push(x.lyrics); });
        s.sections = p.secs.map(([type, bars]) => {
          const gen = type === 'Verse' && p.id === 'blues' ? 'blues' : GEN[type];
          const g2 = C.generate(gen, base, s.key);
          const x = newSec(type, fillBars(g2.prog, bars), g2.shift);
          if (pool[type] && pool[type].length) x.lyrics = pool[type].shift();
          return x;
        });
        G.bpm = p.bpm; G.meter = p.meter; saveGroove();
        s.tempo = Math.max(50, Math.min(160, p.bpm)); if (p.meter === '6/8') s.groove = '68'; else if (s.groove === '68') s.groove = 'strum';
        App.save(); App.closeSheet(); App.renderAll(); App.renderLive(); toast(p.name + ' map applied');
      }));
      b.appendChild(g);
    });
  }
  function exportSession() {
    const data = { app: 'velvet-strings-studio', version: 4, exported: new Date().toISOString(), song: S.song, readiness: { key: RKEY, checked: R.checked, ready: readyCount() + '/' + ALL_IDS.length },
      groove: { bpm: G.bpm, meter: G.meter, kit: G.kit, mute: G.mute }, a4: A.a4, map: { bars: S.song.sections.reduce((a, x) => a + secBars(x), 0), duration: mmss(S.song.sections.reduce((a, x) => a + secBars(x), 0) * barSecs(G.bpm, G.meter)) } };
    const name = ((S.song.title || 'session').replace(/[^a-z0-9]+/gi, '-').toLowerCase() || 'session') + '-' + new Date().toISOString().slice(0, 10) + '.json';
    ST.share('velvet-' + name, JSON.stringify(data, null, 1), 'application/json', toast);
  }
  function renderVowels(box) {
    const s = S.song;
    box.appendChild(el('div', 'h')).appendChild(el('h2', null, 'Lyric syllable & peak-vowel analyzer'));
    if (!s.sections.length) { box.appendChild(el('p', 'empty', 'Add a section first.')); return; }
    if (LV.mapSec >= s.sections.length) LV.mapSec = 0;
    const sel = el('select', 'sel'); sel.style.width = '100%'; sel.setAttribute('aria-label', 'Section to analyze');
    s.sections.forEach((x, i) => { const o = el('option', null, (i + 1) + '. ' + x.type + (x.lyrics.trim() ? '' : ' (no lyrics)')); o.value = i; sel.appendChild(o); });
    sel.value = LV.mapSec; sel.addEventListener('change', () => { LV.mapSec = +sel.value; App.renderLive(); });
    box.appendChild(sel);
    const x = s.sections[LV.mapSec];
    const ta = el('textarea', 'lyrbox'); ta.placeholder = 'Type or paste lyrics — one sung line per row'; ta.value = x.lyrics;
    const out = el('div');
    const paint = () => {
      out.innerHTML = '';
      const lines = ta.value.split('\n').map(l => l.trim()).filter(Boolean);
      if (!lines.length) { out.appendChild(el('p', 'tiny muted', 'Each line shows its syllable count and the vowel you’ll sustain on its last word.')); return; }
      const tb = el('table', 'voc vow');
      let closed = 0, syl = [];
      lines.forEach((l, i) => {
        const n = T.lineSyllables(l), pv = T.peakVowel(l); syl.push(n); if (pv.open === false) closed++;
        const tr = el('tr');
        const vt = el('td'); const badge = el('span', 'vbadge ' + (pv.open === true ? 'open' : pv.open === false ? 'closed' : 'neutral'), pv.vowel || '—'); vt.appendChild(badge);
        tr.append(el('td', 'n', String(i + 1)), el('td', null, l.length > 34 ? l.slice(0, 33) + '…' : l), el('td', 'hz', n + ' syl'), vt);
        tb.appendChild(tr);
        if (pv.open === false) { const tip = el('tr'); const td = el('td', 'tiny crim'); td.colSpan = 4; td.textContent = '“' + pv.word + '” ends on ' + pv.vowel + (pv.vowel === 'EE' ? ' — on a peak note modify toward IH/EH (drop the jaw slightly) or swap for an open-vowel word.' : ' — on a peak note open toward OH, or swap for an AH/OH/EH word.'); tip.appendChild(td); tb.appendChild(tip); }
      });
      const avg = syl.reduce((a, b) => a + b, 0) / syl.length, spread = Math.max(...syl) - Math.min(...syl);
      out.appendChild(el('p', 'small ' + (closed ? 'crim' : 'teal'), lines.length + ' lines · ' + closed + ' closed peak vowel' + (closed === 1 ? '' : 's') + ' · avg ' + avg.toFixed(1) + ' syllables' + (spread > 4 ? ' · uneven line lengths (±' + spread + ')' : '')));
      out.appendChild(tb);
      out.appendChild(el('p', 'tiny muted', 'Open resonant vowels (AH / OH / EH) carry high notes; closed high vowels (EE / OO) tend to strain. Spelling-based estimate — trust your ear.')).style.marginTop = '6px';
    };
    let snapped = false;
    ta.addEventListener('input', () => { if (!snapped) { App.snap(); snapped = true; } x.lyrics = ta.value; App.save(); paint(); });
    box.append(ta, out); paint();
  }

  /* ============================ room & mix spectrum ============================ */
  const BANDS = [['Low End', 40, 250, '#eab95c'], ['Vocal Mids', 800, 3500, '#38d3ad'], ['Air / Edge', 4000, 12000, '#9b8cff']];
  let spec = null;
  function renderSpec(box) {
    const card = el('div', 'card');
    const cv = el('canvas', 'spec'); cv.id = 'specCv'; cv.width = 720; cv.height = 260; cv.setAttribute('aria-label', 'Frequency spectrum');
    card.appendChild(cv);
    const bands = el('div', 'grid3'); bands.style.marginTop = '10px';
    BANDS.forEach(([name, lo, hi, col], i) => {
      const b = el('div', 'band'); b.style.setProperty('--bc', col);
      b.innerHTML = '<div class="tiny muted">' + name + '</div><div class="tiny dim">' + (lo >= 1000 ? lo / 1000 + 'k' : lo) + '–' + (hi >= 1000 ? hi / 1000 + 'k' : hi) + ' Hz</div><b id="band' + i + '">— dB</b><div class="meter"><i id="bandm' + i + '"></i></div>';
      bands.appendChild(b);
    });
    card.appendChild(bands);
    const hint = el('p', 'small'); hint.id = 'specHint'; hint.textContent = LV.spec.on ? 'Listening…' : 'Play your mix or band in the room, then read the balance.'; card.appendChild(hint);
    card.appendChild(btn(LV.spec.on ? '■ Stop analyzer' : '🎤 Start spectrum analyzer', LV.spec.on ? 'full' : 'teal full', toggleSpec));
    box.appendChild(card);
    box.appendChild(el('p', 'tip', 'Low End = kick, bass and low guitars. Vocal Mids = intelligibility. Air / Edge = presence, cymbals, breath. If Low End sits far above the mids, cut 200–400 Hz on guitars/bass or lower the bass so the vocal can cut through. Phone microphones are not calibrated — compare relative levels, not absolute dB.'));
  }
  async function toggleSpec() {
    if (LV.spec.on) { stopSpec(); App.renderLive(); return; }
    try {
      const c = A.ensure(), stream = await A.mic();
      A.specOn = true;
      const src = c.createMediaStreamSource(stream), an = c.createAnalyser(); an.fftSize = 8192; an.smoothingTimeConstant = 0.82; an.minDecibels = -110; an.maxDecibels = -10;
      src.connect(an);
      spec = { src, an, data: new Float32Array(an.frequencyBinCount) };
      LV.spec.on = true; App.renderLive(); requestAnimationFrame(drawSpec);
    } catch (e) { A.specOn = false; toast('Microphone permission is needed for the analyzer'); }
  }
  function stopSpec() { LV.spec.on = false; A.specOn = false; if (spec) { try { spec.src.disconnect(); } catch (e) {} spec = null; } A.releaseMic(); }
  function bandDb(data, sr, n, lo, hi) {
    const binHz = sr / 2 / n; let sum = 0, cnt = 0;
    for (let k = Math.max(1, Math.floor(lo / binHz)); k <= Math.min(n - 1, Math.ceil(hi / binHz)); k++) { sum += Math.pow(10, data[k] / 10); cnt++; }
    return cnt ? 10 * Math.log10(sum / cnt) : -120;
  }
  let lastHint = 0;
  function drawSpec() {
    if (!LV.spec.on || !spec) return;
    spec.an.getFloatFrequencyData(spec.data);
    const cv = $('specCv');
    const sr = A.ctx.sampleRate, n = spec.data.length, binHz = sr / 2 / n;
    const dbs = BANDS.map(([, lo, hi]) => bandDb(spec.data, sr, n, lo, hi));
    if (cv) {
      const g = cv.getContext('2d'), W2 = cv.width, H = cv.height;
      g.fillStyle = '#0b090e'; g.fillRect(0, 0, W2, H);
      const fx = f => Math.log(f / 30) / Math.log(16000 / 30) * W2;
      BANDS.forEach(([, lo, hi, col]) => { g.fillStyle = col + '14'; g.fillRect(fx(lo), 0, fx(hi) - fx(lo), H); });
      const bars = 96;
      for (let i = 0; i < bars; i++) {
        const f0 = 30 * Math.pow(16000 / 30, i / bars), f1 = 30 * Math.pow(16000 / 30, (i + 1) / bars);
        let mx = -140; for (let k = Math.floor(f0 / binHz); k <= Math.ceil(f1 / binHz) && k < n; k++) mx = Math.max(mx, spec.data[k]);
        const h = Math.max(0, Math.min(1, (mx + 110) / 100)) * H;
        const fm = (f0 + f1) / 2; g.fillStyle = fm < 250 ? '#eab95c' : fm < 800 ? '#8a7f96' : fm < 3500 ? '#38d3ad' : fm < 4000 ? '#8a7f96' : '#9b8cff';
        g.fillRect(i * W2 / bars + 1, H - h, W2 / bars - 2, h);
      }
      g.fillStyle = '#a89cb3'; g.font = '18px system-ui';
      [[50, '50'], [100, '100'], [250, '250'], [1000, '1k'], [3500, '3.5k'], [10000, '10k']].forEach(([f, l]) => g.fillText(l, fx(f) - 8, H - 6));
    }
    dbs.forEach((d, i) => { const e = $('band' + i), m = $('bandm' + i); if (e) e.textContent = (d < -119 ? '—' : d.toFixed(1)) + ' dB'; if (m) m.style.width = Math.max(0, Math.min(100, (d + 110))) + '%'; });
    const now = performance.now();
    if (now - lastHint > 600) {
      lastHint = now;
      const h = $('specHint');
      if (h) {
        const [lowDb, midDb, airDb] = dbs;
        h.textContent = midDb < -100 ? 'Very quiet — play louder or move the phone closer.' : lowDb - midDb > 12 ? 'Low end is masking the vocal range: cut 200–400 Hz or lower the bass/kick.' : midDb - lowDb > 12 ? 'Thin low end: bring up bass/kick or add warmth around 100–200 Hz.' : airDb < midDb - 25 ? 'Dark top end: add presence/air (4–10 kHz) or brighten cymbals.' : 'Balanced: low end and vocal mids sit within 12 dB.';
      }
    }
    requestAnimationFrame(drawSpec);
  }

  /* ============================ lifecycle ============================ */
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) return;
    if (G.on) gStop(); if (W.running) pauseWarm();
    if (LV.spec.on) stopSpec(); if (tunerOn) { tunerOn = false; A.stopTuner(); }
    LV.loopPluck = false; clearInterval(LV.loopT);
  });
  App.live = { R, LV, loadReady, readyCount, setReady, RKEY, gStart, gStop, startWarm, pauseWarm, skipPhase, finishWarm, harmChords, fillBars, barSecs, secBars, applyPreset, exportSession, muted, stopSpec };
})(typeof self !== 'undefined' ? self : this);
