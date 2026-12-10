/* =====================================================================
   CHAPTER 3 — Harmonic Map
   ===================================================================== */
const SCALES = {
  aeolian: { name: 'Natural Minor / Aeolian', iv: [0, 2, 3, 5, 7, 8, 10], color: 'Sad, serious, cinematic, honest. The default for rock and metal ballads.', tension: [8], tip: 'The b6 gives the minor key its weight and longing. Land on it on a strong beat and resolve down to the 5th.' },
  ionian: { name: 'Major / Ionian', iv: [0, 2, 4, 5, 7, 9, 11], color: 'Bright, open, hopeful, anthemic. Pop choruses and worship anthems.', tension: [5, 11], tip: 'The 4th and the major 7th are the leaning notes. The 7th pulls up to the root and the 4th falls to the 3rd.' },
  dorian: { name: 'Dorian', iv: [0, 2, 3, 5, 7, 9, 10], color: 'Minor but cool and soulful, with a hopeful twist. Funk, alt-rock, Celtic.', tension: [9], tip: 'The natural 6 is Dorian\'s signature. The i–IV (minor to major) vamp shows it off.' },
  mixolydian: { name: 'Mixolydian', iv: [0, 2, 4, 5, 7, 9, 10], color: 'Major with swagger. Classic rock, blues-rock, jam bands.', tension: [10], tip: 'The b7 removes the leading tone. The I–bVII–IV move is the sound of stadium rock.' },
  phrygian: { name: 'Phrygian', iv: [0, 1, 3, 5, 7, 8, 10], color: 'Dark, menacing, Spanish-tinged. Metal riffs and flamenco.', tension: [1], tip: 'The b2 half-step above the root is pure menace. Riff root → b2 → root on the low string.' },
  phrygdom: { name: 'Phrygian Dominant', iv: [0, 1, 4, 5, 7, 8, 10], color: 'Exotic, dramatic, Middle-Eastern. Neo-classical and heavy metal.', tension: [1, 4], tip: 'The b2 plus a major 3rd gives an augmented-2nd leap (b2 → 3). Play it slowly for drama.' },
  harmonic: { name: 'Harmonic Minor', iv: [0, 2, 3, 5, 7, 8, 11], color: 'Minor with a classical, gothic pull home. Neo-classical metal, film.', tension: [11, 8], tip: 'The raised 7 creates a major V chord that pulls hard to i. The b6–7 gap is the signature leap.' },
  blues: { name: 'Minor Blues / Pentatonic', iv: [0, 3, 5, 6, 7, 10], color: 'Raw, vocal, gritty, universal. Blues, rock solos, riffs.', tension: [6], tip: 'The b5 "blue note" is a passing tension. Bend into it or slide through it, but don\'t sit on it.' }
};
const MAJOR_REF = [0, 2, 4, 5, 7, 9, 11];
const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];
const QUAL = { maj: { t: [0, 4, 7], s: '' }, min: { t: [0, 3, 7], s: 'm' }, dim: { t: [0, 3, 6], s: 'dim' }, aug: { t: [0, 4, 8], s: 'aug' }, '7': { t: [0, 4, 7, 10], s: '7' }, m7: { t: [0, 3, 7, 10], s: 'm7' } };
const FUNC = ['Tonic · Home', 'Pre-dominant', 'Tonic colour', 'Pre-dominant · Lift', 'Dominant · Tension', 'Tonic sub · Relative', 'Dominant · Leading'];
function makeChord(root, q, rn, fn, sev, names) {
  const tones = QUAL[q].t.slice();
  return { root: pc(root), q, tones, sev: sev === undefined ? (tones[3] !== undefined ? tones[3] : null) : sev, rn, fn, name: (names || SPELL)[pc(root)] + QUAL[q].s };
}
function deckChords(root, scale) {
  root = root === undefined ? S.root : root; scale = scale || S.scale;
  const sc = SCALES[scale], nm = spellFor(root, scale);
  if (scale === 'blues') {
    return [
      makeChord(root, 'm7', 'i7', 'Tonic · Home', undefined, nm), makeChord(root + 5, 'm7', 'iv7', 'Pre-dominant', undefined, nm), makeChord(root + 7, '7', 'V7', 'Dominant · Tension', undefined, nm),
      makeChord(root + 3, 'maj', 'bIII', 'Tonic colour · Lift', undefined, nm), makeChord(root + 10, 'maj', 'bVII', 'Rock lift', undefined, nm), makeChord(root + 5, '7', 'IV7', 'Pre-dominant · Bright', undefined, nm)
    ];
  }
  const iv = sc.iv;
  return iv.map((deg, i) => {
    const third = pc(iv[(i + 2) % 7] - deg), fifth = pc(iv[(i + 4) % 7] - deg), sev = pc(iv[(i + 6) % 7] - deg);
    let q = 'maj';
    if (third === 3 && fifth === 7) q = 'min'; else if (third === 3 && fifth === 6) q = 'dim'; else if (third === 4 && fifth === 8) q = 'aug';
    let rn = ROMAN[i]; if (q === 'min' || q === 'dim') rn = rn.toLowerCase();
    if (q === 'dim') rn += '°'; if (q === 'aug') rn += '+';
    const acc = deg - MAJOR_REF[i]; if (acc < 0) rn = 'b' + rn; else if (acc > 0) rn = '#' + rn;
    let fn = FUNC[i]; if (i === 6 && acc < 0) fn = 'Rock lift · bVII'; if (i === 1 && acc < 0) fn = 'Dark pull · bII';
    return makeChord(root + deg, q, rn, fn, sev, nm);
  });
}
const QUICK = { aeolian: [0, 5, 2, 6], ionian: [0, 4, 5, 3], dorian: [0, 3, 6, 3], mixolydian: [0, 6, 3, 0], phrygian: [0, 1, 6, 0], phrygdom: [0, 1, 6, 0], harmonic: [0, 3, 4, 0], blues: [0, 0, 1, 0, 2, 1, 0, 2] };
function chordMidis(ch, base) { const r = base + pc(ch.root - pc(base)); return ch.tones.slice(0, 3).map((t) => r + t); }
function previewChord(ch) {
  if (!audio()) return; const t = ctx.currentTime + 0.02;
  const v = voicing(ch, S.voicing, S.bassOn); playVoicing(v, t, 1.6);
  const b = 28 + pc(ch.root - 4); pluck(b, t, 'bass', 0.6, 1.6);
}
function renderScale() {
  const sc = SCALES[S.scale], w = $('scaleNotes'); w.innerHTML = '';
  sc.iv.forEach((iv) => {
    const isT = sc.tension.includes(iv);
    const d = el('button', { class: 'note' + (iv === 0 ? ' root' : '') + (isT ? ' tension' : ''), title: 'Play' }, '<b>' + SPELL[pc(S.root + iv)] + '</b><small>' + DEGREE_NAMES[iv] + '</small>');
    d.addEventListener('click', () => playNote(60 + pc(S.root) + iv, undefined, 0.7, 0.5));
    w.appendChild(d);
  });
  $('scaleInfo').innerHTML = '<dl class="kv"><dt>Intervals</dt><dd class="mono">' + sc.iv.map((i) => DEGREE_NAMES[i]).join(' – ') + '</dd>' +
    '<dt>Semitone steps</dt><dd class="mono">' + sc.iv.map((v, i) => ((sc.iv[i + 1] === undefined ? 12 : sc.iv[i + 1]) - v)).join('-') + '</dd>' +
    '<dt>Emotional colour</dt><dd>' + esc(sc.color) + '</dd>' +
    '<dt>Tension tone</dt><dd><span class="chip red">' + sc.tension.map((t) => DEGREE_NAMES[t] + ' (' + SPELL[pc(S.root + t)] + ')').join(', ') + '</span></dd>' +
    '<dt>Teacher tip</dt><dd>' + esc(sc.tip) + '</dd></dl>';
}
function renderDeck() {
  const w = $('chordDeck'); w.innerHTML = '';
  deckChords().forEach((ch) => {
    const tile = el('div', { class: 'dtile' });
    const b = el('button', { class: 'dk', title: 'Play ' + ch.name }, '<span class="rn">' + esc(ch.rn) + '</span><span class="nm">' + esc(ch.name) + '</span><span class="fn">' + esc(ch.fn) + '</span>');
    b.addEventListener('click', () => previewChord(ch));
    const a = el('button', { class: 'small add', 'aria-label': 'Add ' + ch.name + ' to progression' }, '+ Add');
    a.addEventListener('click', () => {
      if (S.progression.length >= 8) { toast('Maximum 8 bars. Delete a chord first.'); return; }
      S.progression.push(Object.assign({}, ch, { tones: ch.tones.slice() })); renderProgression(); save();
    });
    tile.appendChild(b); tile.appendChild(a); w.appendChild(tile);
  });
}
function renderProgression() {
  const w = $('progList'); w.innerHTML = '';
  if (!S.progression.length) w.appendChild(el('p', { class: 'muted', text: 'Empty. Add chords from the deck, or tap Quick-start progression.' }));
  S.progression.forEach((ch, i) => {
    const c = el('div', { class: 'pchip' });
    const play = el('button', { class: 'small', style: 'min-width:80px', title: 'Play bar ' + (i + 1) }, '<span class="nm">' + esc(ch.name) + '</span>');
    play.addEventListener('click', () => previewChord(ch));
    c.appendChild(el('span', { class: 'rn', text: 'Bar ' + (i + 1) + ' · ' + ch.rn }));
    c.appendChild(play);
    const r = el('div', { class: 'row tight' });
    const mv = (d) => { const j = i + d; if (j < 0 || j >= S.progression.length) return; const tmp = S.progression[i]; S.progression[i] = S.progression[j]; S.progression[j] = tmp; renderProgression(); save(); };
    r.appendChild(el('button', { 'aria-label': 'Move left', onclick: () => mv(-1) }, '◀'));
    r.appendChild(el('button', { 'aria-label': 'Move right', onclick: () => mv(1) }, '▶'));
    r.appendChild(el('button', { 'aria-label': 'Delete', class: 'warn', onclick: () => { S.progression.splice(i, 1); renderProgression(); save(); } }, '✕'));
    c.appendChild(r); w.appendChild(c);
  });
  const n = S.progression.length;
  $('progCount').textContent = n + ' / 8 bars'; $('progCount').className = 'chip ' + (n >= 4 ? 'teal' : 'red');
  $('progSend').disabled = n < 4;
  renderChordSelects();
}
function renderProgTarget() {
  const s = $('progTarget'), prev = s.value; s.innerHTML = '';
  S.songMap.forEach((sec, i) => s.appendChild(el('option', { value: String(i) }, (i + 1) + '. ' + esc(sec.name) + (sec.prog ? ' ✓' : ''))));
  if (prev && +prev < S.songMap.length) s.value = prev;
  else { const ci = S.songMap.findIndex((x) => /Chorus/.test(x.name)); if (ci >= 0) s.value = String(ci); }
}
function setRootScale(root, scale) {
  if (root !== undefined) S.root = pc(root); if (scale) S.scale = scale; updateSpell();
  $('rootSel').value = String(S.root); $('scaleSel').value = S.scale;
  renderScale(); renderDeck(); renderChordSelects(); save();
}
function initCh3() {
  const rs = $('rootSel'); NOTE_NAMES.forEach((n, i) => rs.appendChild(el('option', { value: String(i) }, n)));
  const ss = $('scaleSel'); for (const k in SCALES) ss.appendChild(el('option', { value: k }, esc(SCALES[k].name)));
  rs.addEventListener('change', () => setRootScale(+rs.value));
  ss.addEventListener('change', () => setRootScale(undefined, ss.value));
  $('playScaleBtn').addEventListener('click', () => {
    if (!audio()) return; const iv = SCALES[S.scale].iv.concat([12]), base = 60 + S.root - (S.root > 6 ? 12 : 0), seqn = iv.concat(iv.slice(0, -1).reverse());
    const dur = 60 / Math.max(S.bpm, 90) / 1.2; const t0 = ctx.currentTime + 0.05;
    seqn.forEach((v, i) => playNote(base + v, t0 + i * dur, dur * 0.95, 0.5));
  });
  $('progPlayBtn').addEventListener('click', () => {
    if (S.progression.length < 1) { toast('Add at least one chord first.'); return; }
    if (seq.playing && seq.demo) stopSeq();
    if (seq.playing) { seq.progLoop = true; $('progPlayBtn').classList.add('on'); } else startSeq({ progLoop: true });
  });
  $('progStopBtn').addEventListener('click', stopSeq);
  $('progClear').addEventListener('click', () => { S.progression = []; renderProgression(); save(); });
  $('progQuick').addEventListener('click', () => {
    const d = deckChords(); S.progression = QUICK[S.scale].map((i) => Object.assign({}, d[i], { tones: d[i].tones.slice() })); renderProgression(); save();
    toast('Loaded ' + S.progression.map((c) => c.rn).join(' – '));
  });
  $('progSend').addEventListener('click', () => {
    if (S.progression.length < 4) { toast('A progression needs at least 4 bars.'); return; }
    const i = +$('progTarget').value; if (!S.songMap[i]) { toast('Add a section to the Song Map first (Chapter 7).'); return; }
    S.songMap[i].prog = S.progression.map((c) => c.name).join(' – ') + '  (' + S.progression.map((c) => c.rn).join(' – ') + ')';
    renderSongMap(); renderProgTarget(); save();
    toast('Sent to "' + S.songMap[i].name + '" in the Chapter 7 Song Map.');
  });
  rs.value = String(S.root); ss.value = S.scale;
  renderScale(); renderDeck(); renderProgression(); renderProgTarget();
}
