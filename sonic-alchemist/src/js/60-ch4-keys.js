/* =====================================================================
   CHAPTER 4 — Piano & Keys Studio
   ===================================================================== */
const KB_LO = 36, KB_HI = 71;
const isBlack = (m) => [1, 3, 6, 8, 10].includes(pc(m));
function chordOptions() {
  const o = [];
  deckChords().forEach((c, i) => o.push({ v: 'd:' + i, label: c.rn + ' · ' + c.name + ' (deck)', ch: c }));
  S.progression.forEach((c, i) => o.push({ v: 'p:' + i, label: 'Bar ' + (i + 1) + ' · ' + c.name, ch: c }));
  return o;
}
function getChord(v) { const o = chordOptions(); const f = o.find((x) => x.v === v); return f ? f.ch : (o[0] ? o[0].ch : makeChord(S.root, 'min', 'i', FUNC[0])); }
function renderChordSelects() {
  const o = chordOptions();
  [['chordSel4', 'chord4'], ['chordSel5', 'chord5']].forEach(([id, key]) => {
    const s = $(id); if (!s) return; s.innerHTML = '';
    if (key === 'chord5') s.appendChild(el('option', { value: 'none' }, 'None (scale only)'));
    o.forEach((x) => s.appendChild(el('option', { value: x.v }, esc(x.label))));
    if ([...s.options].some((op) => op.value === S[key])) s.value = S[key]; else { S[key] = s.options[0] ? s.options[0].value : ''; s.value = S[key]; }
  });
  if ($('keyboard').childElementCount) { highlightKeyboard(); renderVoicingInfo(); }
  if ($('fretboard').childElementCount) renderFretboard();
}
function voicing(ch, type, bassOn) {
  const t = ch.tones, third = t[1], fifth = t[2];
  const sev = ch.sev !== null && ch.sev !== undefined ? ch.sev : (ch.q === 'dim' ? 9 : ch.q === 'maj' || ch.q === 'aug' ? 11 : 10);
  const firstAbove = (base) => base + pc(ch.root - pc(base));
  const r = firstAbove(bassOn ? 48 : 36), rLow = firstAbove(bassOn ? 43 : 36), rr = firstAbove(60);
  let lh, rh, arp = false;
  switch (type) {
    case 'inv1': lh = bassOn ? [r, r + fifth] : [r, r + 12]; rh = [rr + third, rr + fifth, rr + 12]; break;
    case 'inv2': lh = bassOn ? [r, r + fifth] : [r, r + 12]; rh = [rr + fifth, rr + 12, rr + 12 + third]; break;
    case 'shell': lh = [r, r + third, r + sev]; rh = [rr + fifth, rr + 14]; break;
    case 'spread': lh = [rLow, rLow + 12]; rh = [rr, rr + fifth, rr + 12 + third]; break;
    case 'arp': lh = [rLow, rLow + fifth, rLow + 12, rLow + 12 + third]; rh = [rr + third, rr + fifth, rr + 12]; arp = true; break;
    default: lh = bassOn ? [r, r + fifth] : [r, r + 12]; rh = [rr, rr + third, rr + fifth];
  }
  let lhMax = Math.max(...lh);
  while (Math.max(...rh) > 79 && Math.min(...rh) - 12 > lhMax) rh = rh.map((m) => m - 12);
  while (Math.min(...rh) <= lhMax) rh = rh.map((m) => m + 12);
  // Keep the top inside the keyboard (C6) without changing the inversion: move the whole right hand down an
  // octave, first moving the left hand down too if it is in the way and still clears the bass floor.
  if (Math.max(...rh) > 84) {
    const floor = bassOn ? 43 : 36;
    if (Math.min(...rh) - 12 <= Math.max(...lh) && Math.min(...lh) - 12 >= floor) lh = lh.map((m) => m - 12);
    if (Math.min(...rh) - 12 > Math.max(...lh)) rh = rh.map((m) => m - 12);
  }
  lhMax = Math.max(...lh);
  // Last resort: fold the highest note down an octave while it still clears the left hand.
  for (let k = 0; k < 4 && Math.max(...rh) > 84; k++) {
    const hi = Math.max(...rh), lower = hi - 12;
    if (lower > lhMax && !rh.includes(lower)) rh = rh.map((m) => (m === hi ? lower : m)).sort((a, b) => a - b);
    else break;
  }
  return { lh, rh, arp };
}
function mudCheck(v, bassOn) {
  const lh = v.lh.slice().sort((a, b) => a - b), probs = [];
  for (let i = 1; i < lh.length; i++) if (lh[i - 1] < 48 && lh[i] - lh[i - 1] < 7) probs.push(noteName(lh[i - 1]) + '–' + noteName(lh[i]) + ' is a ' + (lh[i] - lh[i - 1]) + '-semitone gap below C3');
  if (bassOn && lh[0] < 43) probs.push(noteName(lh[0]) + ' sits under G2, on top of the bass guitar');
  return probs;
}
function playVoicing(v, t, dur) {
  if (v.arp) {
    const step = 60 / S.bpm / 2, n = Math.max(4, Math.round(dur / step));
    for (let i = 0; i < n; i++) playNote(v.lh[i % v.lh.length], t + i * step, step * 1.6, 0.42);
    playNotes(v.rh, t, dur * 0.95, 0.3);
  } else { playNotes(v.lh, t, dur * 0.95, 0.42); playNotes(v.rh, t, dur * 0.95, 0.38); }
}
function playChordVoiced(ch, t, dur, withBass) {
  const v = voicing(ch, S.voicing, S.bassOn); playVoicing(v, t, dur);
  if (withBass) { const b = 28 + pc(ch.root - 4); pluck(b, t, 'bass', 0.65, dur * 0.9); }
}
function renderKeyboard() {
  const kb = $('keyboard'); kb.innerHTML = '';
  let whites = 0; for (let m = KB_LO; m <= KB_HI; m++) if (!isBlack(m)) whites++;
  const w = 100 / whites; let wi = 0;
  for (let m = KB_LO; m <= KB_HI; m++) {
    const k = el('div', { class: isBlack(m) ? 'bkey' : 'wkey', 'data-m': String(m), role: 'button', 'aria-label': noteName(m) });
    if (isBlack(m)) { k.style.left = (wi * w - w * 0.31) + '%'; k.style.width = (w * 0.62) + '%'; }
    else { k.style.left = (wi * w) + '%'; k.style.width = w + '%'; k.textContent = pc(m) === 0 ? noteName(m) : SPELL[pc(m)]; wi++; }
    kb.appendChild(k);
  }
  highlightKeyboard();
}
function highlightKeyboard() {
  const ch = getChord(S.chord4), v = voicing(ch, S.voicing, S.bassOn), scale = SCALES[S.scale].iv.map((i) => pc(S.root + i));
  const chordPcs = ch.tones.map((t) => pc(ch.root + t));
  document.querySelectorAll('#keyboard [data-m]').forEach((k) => {
    const m = +k.dataset.m, p = pc(m);
    k.classList.toggle('root', p === ch.root);
    k.classList.toggle('chord', p !== ch.root && chordPcs.includes(p));
    k.classList.toggle('scale', !chordPcs.includes(p) && scale.includes(p));
    k.classList.toggle('lh', v.lh.includes(m)); k.classList.toggle('rh', !v.lh.includes(m) && v.rh.includes(m));
  });
}
const VOICING_TIPS = {
  root: 'Root position: clear and stable. Best for the first chord of a section.',
  inv1: '1st inversion (3rd on the bottom of the right hand): smooth, a little lighter. Great for passing between root chords.',
  inv2: '2nd inversion (5th on the bottom): open and floating. Use it when the melody sits high.',
  shell: 'Shell 1–3–7: the essential colour notes only. Leaves room for bass and vocal. With a bass player, keep it above C3.',
  spread: 'Spread: octave bass in the left hand, open triad up top. Huge ballad sound. Drop the low octave when the bass guitar plays.',
  arp: 'Arpeggio 1–5–8–3: moves the song forward without strumming. Plays as 8th notes at the Chapter 2 tempo.'
};
function renderVoicingInfo() {
  const ch = getChord(S.chord4), v = voicing(ch, S.voicing, S.bassOn);
  $('lhNotes').textContent = v.lh.map((m) => noteName(m)).join('  ') + (v.arp ? '  (arpeggiated 1–5–8–3)' : '');
  $('rhNotes').textContent = v.rh.map((m) => noteName(m)).join('  ');
  $('voicingTip').textContent = ch.name + ' · ' + VOICING_TIPS[S.voicing];
  const probs = mudCheck(v, S.bassOn), mr = $('mudReport');
  if (probs.length) { mr.className = 'chip red'; mr.textContent = 'Mud risk: ' + probs.join('; '); }
  else { mr.className = 'chip teal'; mr.textContent = 'Low end: clear (lowest LH note ' + noteName(Math.min(...v.lh)) + ')'; }
}
const held = new Map(), sustained = [], pointers = new Map();
function keyOn(m) {
  if (held.has(m)) return; const v = startVoice(m, audio() ? ctx.currentTime + 0.005 : 0, 0.6); if (!v) return;
  buzz('tap'); held.set(m, v); const k = document.querySelector('#keyboard [data-m="' + m + '"]'); if (k) k.classList.add('down');
}
function keyOff(m) {
  const v = held.get(m); if (!v) return; held.delete(m);
  const k = document.querySelector('#keyboard [data-m="' + m + '"]'); if (k) k.classList.remove('down');
  if (S.sustain) { sustained.push(v); v.release(ctx.currentTime + 5); } else v.release();
}
function setSustain(on) {
  S.sustain = on; const b = $('sustainBtn'); b.textContent = 'Sustain: ' + (on ? 'ON' : 'OFF'); b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on));
  if (!on) { sustained.splice(0).forEach((v) => v.release()); }
  save();
}
const QWERTY = { a: 48, w: 49, s: 50, e: 51, d: 52, f: 53, t: 54, g: 55, y: 56, h: 57, u: 58, j: 59, k: 60, o: 61, l: 62, p: 63 };
function initCh4() {
  renderKeyboard();
  const kb = $('keyboard');
  kb.addEventListener('pointerdown', (e) => {
    const k = e.target.closest('[data-m]'); if (!k) return; e.preventDefault();
    if (k.hasPointerCapture && k.hasPointerCapture(e.pointerId)) k.releasePointerCapture(e.pointerId);
    const m = +k.dataset.m; pointers.set(e.pointerId, m); keyOn(m);
  });
  kb.addEventListener('pointerover', (e) => {
    if (!pointers.has(e.pointerId)) return; const k = e.target.closest('[data-m]'); if (!k) return;
    const m = +k.dataset.m, prev = pointers.get(e.pointerId); if (m === prev) return;
    pointers.set(e.pointerId, m); keyOff(prev); keyOn(m);
  });
  const end = (e) => { if (!pointers.has(e.pointerId)) return; keyOff(pointers.get(e.pointerId)); pointers.delete(e.pointerId); };
  window.addEventListener('pointerup', end); window.addEventListener('pointercancel', end);
  kb.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') end(e); });
  window.addEventListener('keydown', (e) => {
    if (!isShowing('keys') || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName)) return;
    const m = QWERTY[e.key.toLowerCase()]; if (m !== undefined) { keyOn(m); e.preventDefault(); }
  });
  window.addEventListener('keyup', (e) => { const m = QWERTY[e.key.toLowerCase()]; if (m !== undefined) keyOff(m); });
  $('sustainBtn').addEventListener('click', () => setSustain(!S.sustain));
  $('timbreSel').addEventListener('change', (e) => { S.timbre = e.target.value; const bk = bankForTimbre(S.timbre); if (bk && audio()) loadInstrument(bk); save(); });
  $('voicingSel').addEventListener('change', (e) => { S.voicing = e.target.value; highlightKeyboard(); renderVoicingInfo(); save(); });
  $('chordSel4').addEventListener('change', (e) => { S.chord4 = e.target.value; highlightKeyboard(); renderVoicingInfo(); save(); });
  $('bassOnChk').addEventListener('change', (e) => { S.bassOn = e.target.checked; highlightKeyboard(); renderVoicingInfo(); save(); });
  $('auditionBtn').addEventListener('click', () => { if (!audio()) return; const ch = getChord(S.chord4); playChordVoiced(ch, ctx.currentTime + 0.03, 2.2, S.bassOn); });
  const mudDemo = (good) => {
    if (!audio()) return; const ch = getChord(S.chord4), t = ctx.currentTime + 0.03;
    const bass = 28 + pc(ch.root - 4), first36 = 36 + pc(ch.root), first48 = 48 + pc(ch.root), rr = 60 + pc(ch.root);
    const lh = good ? [first48, first48 + ch.tones[2]] : [first36, first36 + ch.tones[1], first36 + ch.tones[2]];
    for (let i = 0; i < 2; i++) { pluck(bass, t + i * 1.2, 'bass', 0.75, 1.1); pluck(bass + 12, t + i * 1.2 + 0.6, 'bass', 0.6, 0.6); }
    playNotes(lh, t, 2.3, good ? 0.4 : 0.55, 'piano'); playNotes([rr + ch.tones[1], rr + ch.tones[2], rr + 12], t, 2.3, 0.35, 'piano');
    toast(good ? 'Fixed: LH ' + lh.map((m) => noteName(m)).join(' ') + ', bass alone owns the low root.' : 'Mud: LH ' + lh.map((m) => noteName(m)).join(' ') + ' stacked on the bass guitar.');
  };
  $('mudDemoBad').addEventListener('click', () => mudDemo(false));
  $('mudDemoGood').addEventListener('click', () => mudDemo(true));
  $('timbreSel').value = S.timbre; $('voicingSel').value = S.voicing; $('bassOnChk').checked = S.bassOn; setSustain(S.sustain);
  $('kbDown').addEventListener('click', () => { S.kbOct = Math.max(0, S.kbOct - 1); applyKbWindow(true); save(); });
  $('kbUp').addEventListener('click', () => { S.kbOct = Math.min(2, S.kbOct + 1); applyKbWindow(true); save(); });
  window.matchMedia('(max-width: 599px)').addEventListener('change', () => applyKbWindow(false));
  renderChordSelects(); renderVoicingInfo();
  requestAnimationFrame(() => applyKbWindow(false));
}
/* Phones show one octave (8 white keys) with octave buttons; landscape and tablets show all three octaves. */
function applyKbWindow(smooth) {
  const w = $('kbWrap'), kb = $('keyboard'); if (!w) return;
  const lo = KB_LO + S.kbOct * 12;
  $('kbRange').textContent = noteName(lo) + ' – ' + noteName(Math.min(lo + 12, KB_HI));
  $('kbDown').disabled = S.kbOct === 0; $('kbUp').disabled = S.kbOct === 2;
  if (!window.matchMedia('(max-width: 599px)').matches) { w.scrollLeft = 0; return; }
  w.scrollTo({ left: S.kbOct * 7 * (kb.offsetWidth / 21), behavior: smooth ? 'smooth' : 'auto' });
}

