/* =====================================================================
   CHAPTER 7 — Genre Recipes & Song Map Architect
   ===================================================================== */
const RECIPES = {
  rock: { name: 'Rock', bpm: 124, drum: 'rock', root: 4, scale: 'mixolydian', prog: [0, 6, 3, 0], voicing: 'root', timbre: 'piano', tuning: 'g6E', song: 'rock', meter: '4/4',
    harmony: 'E Mixolydian: I – bVII – IV – I (E – D – A – E). The hook is a palm-muted 8th-note riff on the low E with a bVII–IV push into the chorus. Chorus moves to IV first for lift.',
    keys: 'Piano doubles the guitar rhythm with root-position triads in the right hand only (C4–C5). Left hand rests or plays roots from C3 when the bass is busy. Organ-style held chords in the chorus.',
    drums: '4/4 Rock Drive at 124 BPM: kick on 1 and 3-and, snare on 2 and 4, 8th-note closed hats in the verse, crash on Beat 1 and ride or open hats in the chorus. 1-bar fill starting on beat 3 into each chorus.',
    gtrbass: 'Guitar: power chords (root-fifth-octave) on the low strings, palm-muted verse, open in the chorus. Bass: 8th-note roots locked to the kick, following the guitar riff an octave lower.',
    vocals: 'Mid-range verse in conversational rhythm. Chorus jumps up a 4th or 5th, onto long open vowels (AH/OH) on the hook word. Gang backing vocals on the last line.' },
  pop: { name: 'Pop', bpm: 118, drum: 'pop', root: 0, scale: 'ionian', prog: [0, 4, 5, 3], voicing: 'inv1', timbre: 'piano', tuning: 'g6E', song: 'pop', meter: '4/4',
    harmony: 'C Major: I – V – vi – IV (C – G – Am – F). Hook within the first 30 seconds. Pre-chorus sits on IV–V to build expectancy, chorus resolves to I.',
    keys: 'Keys carry the song: 1st- and 2nd-inversion triads to keep the right hand moving smoothly. Pulsing 8th-note chords in the verse, wide spread voicing in the chorus. Pad underneath the final chorus.',
    drums: 'Four-on-the-floor kick, snare/clap on 2 and 4, open hats on the off-beats. Verse drops to kick + closed hat only. Pre-chorus uses a snare build or a 1-bar drop.',
    gtrbass: 'Guitar: clean muted 16th-note "chicken scratch" or arpeggiated chords high on the neck (above fret 5). Bass: roots with octave jumps on the off-beats, sidechain feel with the kick.',
    vocals: 'Short, rhythmic, repeated hook phrase. Same syllable count in each line. Verse low and intimate, chorus higher, with doubled lead vocals and harmonies a 3rd above.' },
  blues: { name: 'Blues', bpm: 76, drum: 'shuffle', root: 9, scale: 'blues', prog: [0, 0, 1, 0, 2, 1, 0, 2], voicing: 'shell', timbre: 'piano', tuning: 'g6E', song: 'blues', meter: '12/8',
    harmony: 'A Minor Blues: 12-bar form i7 – iv7 – i7 – V7 – iv7 – i7 (compressed into 8 chords here). Call-and-response between vocal and guitar. Use the b5 blue note as a passing tension.',
    keys: 'Shell voicings (1–3–7) in the left hand from C3 up. Right-hand triplet fills and blue-note grace notes (b3 → 3) between vocal lines. Never comp under a vocal phrase, only answer it.',
    drums: '12/8 Shuffle at 76 (dotted-quarter pulse): ride or hat on the triplet shuffle (1 . 3), kick on 1 and 3, snare backbeat on 2 and 4, ghosted triplet pickups.',
    gtrbass: 'Guitar: shuffle boogie pattern (root–5th, root–6th) on the low strings, licks from the minor pentatonic between vocal lines. Bass: walking quarter notes (root, 3rd, 5th, 6th) locked to the kick.',
    vocals: 'AAB lyric form: line 1, repeat line 1, answer line. Leave 2 bars after each line for the guitar response. Bend into notes and lean on the b3 against the major chord.' },
  metal: { name: 'Heavy Metal', bpm: 140, drum: 'half', root: 2, scale: 'phrygian', prog: [0, 5, 1, 0], voicing: 'spread', timbre: 'pad', tuning: 'g6D', song: 'metal', meter: '4/4',
    harmony: 'D Phrygian in Drop D: i – bVI – bII – i (Dm – Bb – Eb – Dm). Riff on the open low D with the b2 (Eb) as the menace note. Chorus lifts to bVI–bVII, breakdown in half-time.',
    keys: 'Warm pad or choir with spread voicings: octave root plus an open fifth and the 3rd up high. Keep the left hand ABOVE the down-tuned guitars and bass (from C3 up). The low end belongs to the riff.',
    drums: 'Verse: driving 8ths or double-kick 16ths. Breakdown: half-time snare on beat 3, crash/china on quarters. Tight kick-and-guitar unison accents. Fills land on Beat 1 with a crash.',
    gtrbass: 'Guitar: one-finger Drop D power chords and chugging palm mutes on the open D, tremolo-picked melodic lead an octave up. Bass: doubles the chug rhythm exactly (no extra notes), with a touch of overdrive.',
    vocals: 'Rhythmic, percussive verse phrasing that locks to the kick pattern. The chorus opens into long sustained melodic lines on AH/OH. Modify EE/OO on any high scream or belt.' },
  alt: { name: 'Alternative / Indie', bpm: 104, drum: 'funk', root: 7, scale: 'dorian', prog: [0, 3, 6, 3], voicing: 'arp', timbre: 'piano', tuning: 'g6Eb', song: 'alt', meter: '4/4',
    harmony: 'G Dorian: i – IV – bVII – IV (Gm – C – F – C). The natural 6 (E) in the IV chord gives the bittersweet indie colour. Quiet-loud dynamics carry the song more than chord changes.',
    keys: 'Electric piano arpeggios (1–5–8–3) moving in 8ths. Leave space. Add a single-note synth or Rhodes counter-melody in the second verse only.',
    drums: 'Syncopated groove with ghost notes and a light swing (18%). Verse uses rim/closed hats, chorus opens up with floor-tom-style kick patterns and crash accents. The bridge drops the drums out completely.',
    gtrbass: 'Guitar (half-step down): chime-y open-string voicings and a delay-driven octave lead. Bass: melodic, syncopated, often playing the 3rd or 5th instead of the root. Locks with the ghost-note pocket.',
    vocals: 'Conversational, off-beat phrasing. Leave rests. Uneven line lengths are allowed on purpose, but the chorus hook stays symmetrical. Falsetto or a quiet head voice for the bridge contrast.' }
};
const REC_FIELDS = [['harmony', '1 · Harmony & Riff / Hook'], ['keys', '2 · Piano / Keys Role & Voicings'], ['drums', '3 · Drum & Percussion Pocket'], ['gtrbass', '4 · Guitar & 4-String Bass Lock'], ['vocals', '5 · Vocal Phrasing & Delivery']];
function renderRecipe() {
  const tabs = $('recipeTabs'); tabs.innerHTML = '';
  for (const k in RECIPES) {
    const b = el('button', { role: 'tab', 'aria-selected': String(S.recipe === k) }, esc(RECIPES[k].name));
    b.addEventListener('click', () => { S.recipe = k; renderRecipe(); save(); }); tabs.appendChild(b);
  }
  const r = RECIPES[S.recipe] || RECIPES.rock, d = deckChords(r.root, r.scale);
  const progTxt = r.prog.map((i) => d[i].name).join(' – ');
  $('recipeBody').innerHTML = '<div class="row"><span class="chip gold">' + r.bpm + ' BPM · ' + r.meter + '</span><span class="chip teal">' + esc(DRUM_PRESETS[r.drum].name) + '</span><span class="chip lav">' + SPELL[r.root] + ' ' + esc(SCALES[r.scale].name) + '</span><span class="chip">' + esc(progTxt) + '</span><span class="chip">' + esc(allTunings()[r.tuning].name.split(' (')[0]) + '</span></div>' +
    '<dl>' + REC_FIELDS.map(([k, h]) => '<dt>' + h + '</dt><dd>' + esc(r[k]) + '</dd>').join('') + '</dl>';
}
function loadRecipe() {
  const r = RECIPES[S.recipe]; if (!r) return;
  stopSeq();
  loadDrumPreset(r.drum, true); setBpm(r.bpm);
  S.root = r.root; S.scale = r.scale; updateSpell();
  const d = deckChords(r.root, r.scale);
  S.progression = r.prog.map((i) => Object.assign({}, d[i], { tones: d[i].tones.slice() }));
  S.voicing = r.voicing; S.timbre = r.timbre; S.tuning = r.tuning; S.meter = r.meter; S.smPreset = r.song;
  if (EXT_TUNINGS[r.tuning]) S.extended = true;
  S.songMap = songFromPreset(r.song);
  const progStr = S.progression.map((c) => c.name).join(' – ') + '  (' + S.progression.map((c) => c.rn).join(' – ') + ')';
  S.songMap.forEach((s) => { if (/Verse|Chorus/.test(s.name)) s.prog = progStr; });
  S.chord4 = 'p:0'; S.chord5 = 'p:0';
  refreshAll();
  toast(r.name + ' recipe loaded: tempo, groove, scale, progression, voicing, tuning and song map are set.');
}
const PULSES = { '4/4': 4, '3/4': 3, '6/8': 2, '12/8': 4 };
const SEC_COL = { Intro: '#7fb8ff', Verse: '#b6a4e6', Pre: '#e9a0d0', Chorus: '#eab95c', Bridge: '#38d3ad', Solo: '#ff9a62', Final: '#ffd36e', Outro: '#7f8aa8' };
function secColor(name) { for (const k in SEC_COL) if (name.startsWith(k)) return SEC_COL[k]; return '#888'; }
// Short timeline labels so narrow sections stay readable: Verse 1 → V1, Pre-Chorus → Pre, Final Chorus → Fin.
function shortSection(n) {
  const m = n.match(/^(Intro|Verse|Pre-Chorus|Chorus|Bridge|Solo|Final|Outro)\D*(\d*)/);
  if (!m) return n.slice(0, 3);
  return ({ Intro: 'In', Verse: 'V', 'Pre-Chorus': 'Pre', Chorus: 'C', Bridge: 'Br', Solo: 'So', Final: 'Fin', Outro: 'Out' })[m[1]] + m[2];
}
function renderSongTotals() {
  if (!$('smTotalBars')) return;
  const ppb = PULSES[S.meter] || 4, secPerBar = ppb * 60 / S.bpm;
  const total = S.songMap.reduce((a, s) => a + s.bars, 0);
  $('smTotalBars').textContent = total;
  $('smRuntime').textContent = fmtTime(total * secPerBar);
  let acc = 0, chorusAt = -1; for (const s of S.songMap) { if (chorusAt < 0 && /Chorus/.test(s.name)) chorusAt = acc; acc += s.bars; }
  const pulseTxt = (S.meter === '6/8' || S.meter === '12/8') ? 'BPM counts dotted quarters (' + ppb + ' per bar)' : 'BPM counts quarter notes (' + ppb + ' per bar)';
  const chTxt = chorusAt < 0 ? ' · No chorus yet' : ' · First chorus at ' + fmtTime(chorusAt * secPerBar) + (chorusAt * secPerBar > 60 ? ' ⚠ later than 1:00' : ' ✓');
  $('smPulseInfo').textContent = pulseTxt + ' · ' + secPerBar.toFixed(2) + ' s per bar' + chTxt;
  const tl = $('smTimeline'); tl.innerHTML = '';
  const total2 = Math.max(1, total);
  S.songMap.forEach((s) => { const i = el('i', { title: s.name + ' · ' + s.bars + ' bars' }, esc(s.bars / total2 > 0.14 ? s.name : shortSection(s.name))); i.style.flex = String(s.bars); i.style.background = secColor(s.name); tl.appendChild(i); });
}
function renderSongMap() {
  const w = $('smList'); if (!w) return; w.innerHTML = '';
  if (!S.songMap.length) w.appendChild(el('p', { class: 'muted', text: 'No sections yet. Add one or load a structure preset.' }));
  const ppb = PULSES[S.meter] || 4, secPerBar = ppb * 60 / S.bpm; let acc = 0;
  S.songMap.forEach((s, i) => {
    const row = el('div', { class: 'smrow' }); row.style.borderLeft = '5px solid ' + secColor(s.name);
    row.appendChild(el('div', null, '<span class="nm">' + esc(s.name) + '</span> <small class="muted nowrap">@ ' + fmtTime(acc * secPerBar) + '</small>'));
    acc += s.bars;
    const inp = el('input', { type: 'number', min: '1', max: '64', value: String(s.bars), 'aria-label': s.name + ' bars' });
    inp.addEventListener('change', () => { s.bars = clamp(Math.round(+inp.value || 1), 1, 64); inp.value = s.bars; renderSongMap(); save(); });
    row.appendChild(inp);
    const ctl = el('div', { class: 'row tight' });
    const mv = (d) => { const j = i + d; if (j < 0 || j >= S.songMap.length) return; const t = S.songMap[i]; S.songMap[i] = S.songMap[j]; S.songMap[j] = t; renderSongMap(); renderProgTarget(); save(); };
    ctl.appendChild(el('button', { class: 'small', 'aria-label': 'Move up', onclick: () => mv(-1) }, '↑'));
    ctl.appendChild(el('button', { class: 'small', 'aria-label': 'Move down', onclick: () => mv(1) }, '↓'));
    ctl.appendChild(el('button', { class: 'small warn', 'aria-label': 'Delete section', onclick: () => { S.songMap.splice(i, 1); renderSongMap(); renderProgTarget(); save(); } }, '✕'));
    row.appendChild(ctl);
    row.appendChild(el('div', { class: 'ch' }, s.prog ? 'Chords: ' + esc(s.prog) : 'No chords yet: send a progression from Chapter 3.'));
    w.appendChild(row);
  });
  renderSongTotals();
}
function initCh7() {
  renderRecipe();
  $('loadRecipeBtn').addEventListener('click', loadRecipe);
  $('smBpm').value = S.bpm; $('smMeter').value = S.meter; $('smPresetSel').value = S.smPreset;
  $('smBpm').addEventListener('change', (e) => { setBpm(e.target.value, 'sm'); renderSongMap(); });
  $('smMeter').addEventListener('change', (e) => { S.meter = e.target.value; renderSongMap(); save(); });
  $('smPresetBtn').addEventListener('click', () => { S.smPreset = $('smPresetSel').value; S.songMap = songFromPreset(S.smPreset); renderSongMap(); renderProgTarget(); save(); toast('Structure loaded.'); });
  $('smAddBtn').addEventListener('click', () => {
    const name = $('smAddSel').value, def = /Chorus/.test(name) ? 8 : /Verse/.test(name) ? 8 : /Solo|Bridge/.test(name) ? 8 : 4;
    S.songMap.push({ name, bars: def, prog: '' }); renderSongMap(); renderProgTarget(); save();
  });
  $('smClear').addEventListener('click', () => { if (!S.songMap.length || confirm('Remove every section from the song map?')) { S.songMap = []; renderSongMap(); renderProgTarget(); save(); } });
  renderSongMap();
}
