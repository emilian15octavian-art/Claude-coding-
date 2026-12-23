/* =====================================================================
   CHAPTER 5 — Guitar & 4-String Bass Fretboard Lab
   ===================================================================== */
const TUNINGS = {
  g6E: { name: '6-String Guitar — Standard E (E2 A2 D3 G3 B3 E4)', notes: [40, 45, 50, 55, 59, 64], kind: 'guitar' },
  g6D: { name: '6-String Guitar — Drop D (D2 A2 D3 G3 B3 E4)', notes: [38, 45, 50, 55, 59, 64], kind: 'guitar' },
  g6Eb: { name: '6-String Guitar — Half-Step Down Eb (Eb2 Ab2 Db3 Gb3 Bb3 Eb4)', notes: [39, 44, 49, 54, 58, 63], kind: 'guitar' },
  b4E: { name: '4-String Bass — Standard E (E1 A1 D2 G2)', notes: [28, 33, 38, 43], kind: 'bass' },
  b4D: { name: '4-String Bass — Drop D (D1 A1 D2 G2)', notes: [26, 33, 38, 43], kind: 'bass' },
  b4Eb: { name: '4-String Bass — Half-Step Down Eb (Eb1 Ab1 Db2 Gb2)', notes: [27, 32, 37, 42], kind: 'bass' }
};
const EXT_TUNINGS = {
  gDropC: { name: '6-String Guitar — Drop C (C2 G2 C3 F3 A3 D4)', notes: [36, 43, 48, 53, 57, 62], kind: 'guitar' },
  b6D: { name: '6-String Bass — Standard D (D1 G1 C2 F2 Bb2 Eb3)', notes: [26, 31, 36, 41, 46, 51], kind: 'bass' },
  b6C: { name: '6-String Bass — Drop C (C1 G1 C2 F2 Bb2 Eb3)', notes: [24, 31, 36, 41, 46, 51], kind: 'bass' },
  b6B: { name: '6-String Bass — Standard B (B0 E1 A1 D2 G2 C3)', notes: [23, 28, 33, 38, 43, 48], kind: 'bass' }
};
function allTunings() { return Object.assign({}, TUNINGS, EXT_TUNINGS); }
function stringNames(t) { const m = t.name.match(/\(([^)]+)\)/); return m ? m[1].split(' ') : t.notes.map((m) => noteName(m)); }
function renderTuningSel() {
  const s = $('tuningSel'); s.innerHTML = '';
  const g1 = el('optgroup', { label: 'Standard project tunings' }); for (const k in TUNINGS) g1.appendChild(el('option', { value: k }, esc(TUNINGS[k].name))); s.appendChild(g1);
  if (S.extended) { const g2 = el('optgroup', { label: 'Extended / Heavy tunings' }); for (const k in EXT_TUNINGS) g2.appendChild(el('option', { value: k }, esc(EXT_TUNINGS[k].name))); s.appendChild(g2); }
  if (!S.extended && EXT_TUNINGS[S.tuning]) S.tuning = 'g6E';
  s.value = S.tuning;
}
function renderFretboard() {
  const T = allTunings()[S.tuning] || TUNINGS.g6E, names = stringNames(T);
  const ch = S.chord5 === 'none' ? null : getChord(S.chord5);
  const scale = SCALES[S.scale].iv.map((i) => pc(S.root + i));
  const rootPc = ch ? ch.root : S.root, chordPcs = ch ? ch.tones.map((t) => pc(ch.root + t)) : [];
  const marks = $('fbMarks'); marks.innerHTML = ''; marks.appendChild(el('span'));
  for (let f = 0; f <= 15; f++) marks.appendChild(el('span', { class: [3, 5, 7, 9, 12, 15].includes(f) ? 'dot' : '' }, f === 12 ? '●● 12' : [3, 5, 7, 9, 15].includes(f) ? '● ' + f : String(f)));
  const fb = $('fretboard'); fb.innerHTML = '';
  for (let s = T.notes.length - 1; s >= 0; s--) {
    const row = el('div', { class: 'fstring' });
    row.appendChild(el('div', { class: 'sname', text: names[s] }));
    for (let f = 0; f <= 15; f++) {
      const m = T.notes[s] + f, p = pc(m);
      let cls = 'fret' + (f === 0 ? ' open' : '');
      if (p === rootPc) cls += ' root'; else if (chordPcs.includes(p)) cls += ' chord'; else if (scale.includes(p)) cls += ' scale';
      const label = S.fretLabel === 'degrees' ? DEGREE_NAMES[pc(m - S.root)] : SPELL[p];
      const b = el('button', { class: cls, 'data-m': String(m), 'aria-label': names[s] + ' string fret ' + f + ' ' + noteName(m) }, label);
      b.addEventListener('click', () => {
        pluck(m, undefined, T.kind, 0.7); buzz('tap');
        b.classList.add('ping'); setTimeout(() => b.classList.remove('ping'), 250);
        $('fbInfo').innerHTML = '<b>' + esc(names[s]) + ' string, fret ' + f + '</b> = ' + noteName(m) + ' · scale degree ' + DEGREE_NAMES[pc(m - S.root)] + ' in ' + SPELL[S.root] + ' ' + esc(SCALES[S.scale].name) + ' · ' + mtof(m).toFixed(2) + ' Hz' + (scale.includes(p) ? '' : ' <span class="chip red">outside the scale</span>');
      });
      row.appendChild(b);
    }
    fb.appendChild(row);
  }
}
const COACH = [
  ['1 · Find the breaking point', 'Play the riff exactly as written while <b>speaking</b> the lyrics in rhythm. Mark the bar where your hands or words stumble. That bar gets simplified first.'],
  ['2 · Roots only', 'Replace the riff with the chord root on beat 1, held for the whole bar. Sing the full melody over it. If this fails, it is a vocal problem, not a hand problem.'],
  ['3 · Root–fifth anchor', 'Root on beat 1, fifth on beat 3. This is your anchor: it carries the harmony and the pulse with almost no attention needed.'],
  ['4 · Lock to the kick', 'Move your anchor notes onto the kick-drum hits of your Chapter 2 groove. Bass and guitar now breathe with the drummer.'],
  ['5 · Add back one signature lick', 'Bring back the most recognisable piece of the original riff, only in the gaps where you are not singing (ends of phrases, between lines).'],
  ['6 · Prove it under pressure', 'Run the Mute-Bar Trainer (3+1) while singing and playing the anchor. PASS = Beat 1 held for 4 full cycles with clear words.']
];
function renderCoach() {
  const w = $('coachSteps'); w.innerHTML = '';
  COACH.forEach(([h, p], i) => {
    const d = el('div', { class: 'phase' + (i === S.coachStep ? ' cur' : '') + (i < S.coachStep ? ' done' : '') }, '<h4>' + h + '</h4><div>' + p + '</div>');
    d.addEventListener('click', () => { S.coachStep = i; renderCoach(); save(); });
    w.appendChild(d);
  });
}
function coachDemo(busy) {
  if (!audio()) return;
  const ch = S.progression[0] || deckChords()[0], r = 28 + pc(ch.root - 4), beat = 60 / S.bpm, t0 = ctx.currentTime + 0.06;
  for (let i = 0; i < 16; i++) {
    const t = t0 + i * beat / 2;
    if (i % 4 === 0) Drums.kick(t, 0.8); if (i % 4 === 2) Drums.snare(t, 0.7); Drums.hatC(t, 0.35);
  }
  if (busy) {
    const third = ch.tones[1];
    [0, 12, 7, 12, 10, 7, 5, 7, 0, 12, 7, 12, third + 12, 12, 10, 7].forEach((o, i) => pluck(r + o, t0 + i * beat / 2, 'bass', 0.65, beat * 0.5));
    toast('Busy riff: 16 notes in 2 bars. Hard to sing over.');
  } else {
    [[0, 0], [7, 2], [0, 4], [7, 6]].forEach(([o, b]) => pluck(r + o, t0 + b * beat, 'bass', 0.75, beat * 1.9));
    toast('Anchor: root on 1, fifth on 3. Your voice gets the space.');
  }
}
function initCh5() {
  $('extChk').checked = S.extended; $('labelSel').value = S.fretLabel;
  renderTuningSel();
  $('tuningSel').addEventListener('change', (e) => { S.tuning = e.target.value; renderFretboard(); save(); });
  $('extChk').addEventListener('change', (e) => { S.extended = e.target.checked; renderTuningSel(); renderFretboard(); save(); });
  $('labelSel').addEventListener('change', (e) => { S.fretLabel = e.target.value; renderFretboard(); save(); });
  $('chordSel5').addEventListener('change', (e) => { S.chord5 = e.target.value; renderFretboard(); save(); });
  $('coachPrev').addEventListener('click', () => { S.coachStep = Math.max(0, S.coachStep - 1); renderCoach(); save(); });
  $('coachNext').addEventListener('click', () => { S.coachStep = Math.min(COACH.length - 1, S.coachStep + 1); renderCoach(); save(); });
  $('coachBusy').addEventListener('click', () => coachDemo(true));
  $('coachAnchor').addEventListener('click', () => coachDemo(false));
  $('fbPos').addEventListener('input', (e) => { S.fbPos = +e.target.value; applyFbWindow(true); save(); });
  $('fbLeft').addEventListener('click', () => { S.fbPos = Math.max(0, S.fbPos - 3); applyFbWindow(true); save(); });
  $('fbRight').addEventListener('click', () => { S.fbPos = Math.min(10, S.fbPos + 3); applyFbWindow(true); save(); });
  let scrollT = 0;
  $('fbWrap').addEventListener('scroll', () => {
    if (fbAutoScroll) return;
    clearTimeout(scrollT);
    scrollT = setTimeout(() => { const p = fbPosFromScroll(); if (p !== S.fbPos) { S.fbPos = p; updateFbNav(); save(); } }, 120);
  }, { passive: true });
  window.matchMedia('(max-width: 599px)').addEventListener('change', () => applyFbWindow(false));
  renderChordSelects(); renderFretboard(); renderCoach();
  requestAnimationFrame(() => applyFbWindow(false));
}
/* Phones show a 6-fret window (open + 5 frets) that you swipe or step along; landscape and tablets show frets 0-15. */
const fbPhone = () => window.matchMedia('(max-width: 599px)').matches;
let fbAutoScroll = false;
function fretWidth() { const fb = $('fretboard'); return (fb.scrollWidth - 57) / 16; }
function fbPosFromScroll() {
  const w = $('fbWrap'), max = w.scrollWidth - w.clientWidth, x = S.lefty ? max - w.scrollLeft : w.scrollLeft;
  return clamp(Math.round(x / fretWidth()), 0, 10);
}
function updateFbNav() { $('fbPos').value = S.fbPos; $('fbRange').textContent = S.fbPos + '–' + (S.fbPos + 5); }
function applyFbWindow(smooth) {
  const w = $('fbWrap'); if (!w) return;
  w.classList.toggle('lefty', !!S.lefty);
  updateFbNav();
  if (!fbPhone()) return;
  const max = w.scrollWidth - w.clientWidth, x = clamp(S.fbPos * fretWidth(), 0, max);
  fbAutoScroll = true;
  w.scrollTo({ left: S.lefty ? max - x : x, behavior: smooth ? 'smooth' : 'auto' });
  setTimeout(() => { fbAutoScroll = false; }, smooth ? 450 : 50);
}
