/* =====================================================================
   CHAPTER 8 — 0-to-Hero Curriculum & Readiness Gate
   ===================================================================== */
const STAGES = [
  { id: 's0', title: 'Stage 0 · Zero — Tuning, Posture & First Sound', ch: 6,
    crit: ['Guitar and 4-string bass tuned within ±5 cents on every string (Ch.6 tuner).', 'Piano/keys sound set and drum tempo chosen for the song (Ch.2 / Ch.4).', 'Microphone and audio verified: the tuner reads my voice and the app plays sound.', 'Completed the warm-up pain-free, with relaxed posture (shoulders down, jaw loose).'],
    fail: 'Strings drift out of tune within minutes, the mic won\'t register, or the throat tickles/hurts during the warm-up.',
    fix: 'Stretch new strings and retune 3 times; tune UP to the note, never down. Check browser mic permissions. If the throat hurts, stop, hydrate, and repeat Phase 1 (lip trills) only.' },
  { id: 's1', title: 'Stage 1 · Internal Pulse & Basic Control', ch: 2,
    crit: ['I can play or clap a steady 4/4 kick-snare-hat groove for 2 minutes at 80 BPM.', 'Passed the 1-bar Mute-Metronome test (3 Play + 1 Mute) 8 times in a row without rushing.', 'Passed 2 Play + 2 Mute at 90 BPM.', 'I can count "1-e-&-a" and place a hit on any 16th-note step on purpose.'],
    fail: 'You land early after the silent bar (rushing), the groove speeds up over 2 minutes, or fills push the tempo.',
    fix: 'Drop to 70 BPM. Count out loud through the silent bar. Tap your foot on quarter notes only. Record yourself against the sequencer and listen back for drift.' },
  { id: 's2', title: 'Stage 2 · Fretboard & Two-Hand Keys Navigation', ch: 5,
    crit: ['I can find every root of the song\'s key on the fretboard (frets 0–12) within 5 seconds.', 'I can play the scale\'s 1-3-5 tones on guitar or bass without looking up the labels.', 'I can play root, 1st and 2nd inversions of every chord in my progression on keys.', 'My left hand stays above C2/G2 with no muddy collisions when the bass plays (Ch.4 mud check is clear).'],
    fail: 'You count frets from the nut every time, the chords jump around in root position, or the Ch.4 mud check shows red.',
    fix: 'Switch fret labels to scale degrees and drill "find all the 1s" daily. On keys, keep common tones and move other notes by a step. Turn on "bass is playing".' },
  { id: 's3', title: 'Stage 3 · Hook, Progression & Chorus Lift', ch: 3,
    crit: ['Built a 4–8 bar progression and sent it to the Song Map.', 'Chose a piano voicing that supports the vocal range (not under the melody).', 'The chorus drum pattern clearly lifts above the verse (open hat/ride, busier kick, crash on Beat 1).', 'A listener can tell where the chorus starts without being told.'],
    fail: 'Verse and chorus feel the same height, or the hook only appears after 1:00.',
    fix: 'Start the chorus on a different chord, raise the melody a 4th, and switch closed hats to open hats or ride. Check the first-chorus time in the Ch.7 Song Map.' },
  { id: 's4', title: 'Stage 4 · Vocal Phrasing & Sing-and-Play Lock', ch: 6,
    crit: ['Paired lyric lines are within ±2 syllables (Ch.6 analyzer shows no uneven pairs).', 'Closed high vowels on held or high notes are modified (EE→ih/eh, OO→oh/uh).', 'I can sing a full verse while playing the root-fifth anchor without stopping.', 'Sing + play holds Beat 1 through 4 Mute-Bar cycles (3+1).'],
    fail: 'Words rush or get swallowed, high notes squeeze, or the hands stop when the voice starts.',
    fix: 'Go back to Coach step 2 (roots only). Speak the lyrics in rhythm first. Modify the vowel on the highest note and record yourself.' },
  { id: 's5', title: 'Stage 5 · Hero — Full-Band Balance & Stage/Studio Delivery', ch: 1, gate: true,
    crit: ['Low-end and midrange clarity verified across all 5 instruments (kick, bass, keys/guitar, vocal, cymbals each own a zone).',
      'GATE 1 · Hook lands early and the chorus lifts clearly above the verse.',
      'GATE 2 · A complete song map exists from start to finish.',
      'GATE 3 · Lyrics match natural syllable stress and open the high vowels.',
      'GATE 4 · Completed a 10–15 minute warm-up with zero throat pain.',
      'GATE 5 · Can sing verse and chorus while playing the core groove without losing Beat 1.',
      'GATE 6 · Instruments tuned and low-end / midrange space checked.'],
    fail: 'The mix is muddy in the room, the singer cannot hear themselves, or the song map has gaps ("we\'ll figure out the ending live").',
    fix: 'Return to the Ch.1 band map: give the bass the low end, lift the keys\' left hand, thin out the guitar voicings. Finish the song map. Re-run the warm-up and tuning right before the session.' }
];
function stageEvidence(stage, idx) {
  if (stage.id === 's0' && idx === 3) return S.warmup.done ? ['ok', 'Warm-up timer completed' + (S.warmup.doneAt ? ' on ' + S.warmup.doneAt : '')] : ['miss', 'Warm-up timer not completed yet'];
  if (stage.id === 's3' && idx === 0) { const sent = S.songMap.some((s) => s.prog); return S.progression.length >= 4 && sent ? ['ok', 'Progression of ' + S.progression.length + ' bars sent to the map'] : ['miss', 'No 4+ bar progression sent yet']; }
  if (stage.id === 's4' && idx === 0) { const st = S.lyricStats; return st && st.lines ? (st.offPairs === 0 ? ['ok', 'Analyzer: 0 uneven pairs'] : ['miss', 'Analyzer: ' + st.offPairs + ' uneven pairs']) : ['miss', 'No lyrics yet']; }
  if (stage.id === 's5') {
    if (idx === 2) { const n = S.songMap.length, hasC = S.songMap.some((s) => /Chorus/.test(s.name)), hasEnd = S.songMap.some((s) => /Outro|Final/.test(s.name)); return n >= 5 && hasC && hasEnd ? ['ok', n + ' sections with chorus and ending'] : ['miss', 'Song map needs 5+ sections incl. a chorus and an ending']; }
    if (idx === 3) { const st = S.lyricStats; return st && st.lines ? (st.closedEnds === 0 && st.offPairs === 0 ? ['ok', 'Analyzer: open endings, even pairs'] : ['miss', 'Analyzer: ' + st.closedEnds + ' closed endings, ' + st.offPairs + ' uneven pairs']) : ['miss', 'No lyrics yet']; }
    if (idx === 4) return S.warmup.done ? ['ok', 'Warm-up timer completed'] : ['miss', 'Warm-up timer not completed'];
    if (idx === 1) { let acc = 0, at = -1; for (const s of S.songMap) { if (at < 0 && /Chorus/.test(s.name)) at = acc; acc += s.bars; } const sec = at * (PULSES[S.meter] || 4) * 60 / S.bpm; return at >= 0 && sec <= 60 ? ['ok', 'First chorus at ' + fmtTime(sec)] : ['miss', at < 0 ? 'No chorus in the map' : 'First chorus at ' + fmtTime(sec) + ' (later than 1:00)']; }
  }
  return null;
}
function stageStatus(st) {
  const c = S.checks[st.id] || [], n = c.filter(Boolean).length;
  if (n === st.crit.length) return 'PASS';
  if (S.fails[st.id]) return 'FAIL';
  return n > 0 ? 'PROG' : 'NONE';
}
const STATUS_TXT = { PASS: 'PASS', FAIL: 'FAIL', PROG: 'IN PROGRESS', NONE: 'NOT STARTED' };
// Ticking a box re-renders only that stage and the summary (v1 rebuilt all six stages: 175 ms on a slow phone).
function renderStage(st) {
  if (!Array.isArray(S.checks[st.id])) S.checks[st.id] = new Array(st.crit.length).fill(false);
  const status = stageStatus(st);
  const box = el('div', { class: 'stage' + (st.gate ? ' span2' : '') + (status === 'PASS' ? ' pass' : status === 'FAIL' ? ' fail' : ''), 'data-stage': st.id });
  const hd = el('header'); hd.appendChild(el('h3', { text: st.title })); hd.appendChild(el('span', { class: 'status ' + status, text: STATUS_TXT[status] })); box.appendChild(hd);
  if (st.gate) box.appendChild(el('p', { class: 'muted' }, '<b style="color:var(--gold)">6-Point Pre-Rehearsal, Studio &amp; Live Readiness Gate</b>: all six gates plus the balance check must pass before you book the room.'));
  st.crit.forEach((txt, i) => {
    const lab = el('label', { class: 'crit' }); const cb = el('input', { type: 'checkbox' }); cb.checked = !!S.checks[st.id][i];
    cb.addEventListener('change', () => {
      const before = stageStatus(st);
      S.checks[st.id][i] = cb.checked;
      if (stageStatus(st) === 'PASS' && before !== 'PASS') { S.fails[st.id] = false; toast(st.title.split(' · ')[0] + ' PASSED.'); buzz('success'); }
      updateStage(st); save();
    });
    const span = el('span', null, esc(txt));
    const ev = stageEvidence(st, i);
    if (ev) span.appendChild(el('span', { class: 'chip ' + (ev[0] === 'ok' ? 'teal' : 'red'), style: 'margin-left:6px;font-size:.72rem' }, 'App evidence: ' + esc(ev[1])));
    lab.appendChild(cb); lab.appendChild(span); box.appendChild(lab);
  });
  const r = el('div', { class: 'row', style: 'margin-top:8px' });
  const fb = el('button', { class: 'small ' + (S.fails[st.id] ? 'warn' : '') }, S.fails[st.id] ? 'FAIL flagged · Clear it' : 'I hit a FAIL sign');
  fb.addEventListener('click', () => { S.fails[st.id] = !S.fails[st.id]; updateStage(st); save(); });
  const go = el('button', { class: 'small' }, 'Open Chapter ' + st.ch); go.addEventListener('click', () => showChapter(st.ch));
  r.appendChild(fb); r.appendChild(go); box.appendChild(r);
  box.appendChild(el('div', { class: 'failbox' + (S.fails[st.id] ? ' show' : '') }, '<b style="color:#ff9aa5">FAIL signs:</b> ' + esc(st.fail) + '<br><b style="color:var(--teal)">Bottleneck fix:</b> ' + esc(st.fix)));
  return box;
}
function updateStage(st) {
  const old = document.querySelector('#stagesWrap [data-stage="' + st.id + '"]');
  if (old) old.replaceWith(renderStage(st)); else renderCurriculum();
  renderCurriculumSummary();
}
function curriculumPct() {
  let total = 0, done = 0;
  STAGES.forEach((st) => st.crit.forEach((_, i) => { total++; if (S.checks[st.id] && S.checks[st.id][i]) done++; }));
  return total ? Math.round(done / total * 100) : 0;
}
function currentStage() { for (let i = 0; i < STAGES.length; i++) if (stageStatus(STAGES[i]) !== 'PASS') return i; return STAGES.length - 1; }
function renderCurriculumSummary() {
  const pct = curriculumPct();
  $('overallPct').textContent = pct + '%'; $('overallBar').style.width = pct + '%';
  const sb = $('stageBadges'); sb.innerHTML = '';
  STAGES.forEach((st) => { const s = stageStatus(st); sb.appendChild(el('span', { class: 'status ' + s }, 'S' + st.id.slice(1) + ' ' + STATUS_TXT[s])); });
}
function renderCurriculum() {
  const wrap = $('stagesWrap'), frag = document.createDocumentFragment();
  STAGES.forEach((st) => frag.appendChild(renderStage(st)));
  wrap.innerHTML = ''; wrap.appendChild(frag);
  renderCurriculumSummary();
}
const BOTTLENECKS = [
  ['Chorus lands early after a fill', 'Rushing: the fill starts on beat 1 and runs out of space', 'Start fills on beat 3. Mute-Bar Trainer (Ch.2)'],
  ['Band sounds loud but unclear', '200–400 Hz build-up from keys, guitar and bass', 'Band map + anti-mud left hand (Ch.1, Ch.4)'],
  ['Chorus doesn\'t feel bigger', 'Same register, same drums, same first chord', 'Melodic leap, open hats, new first chord (Ch.1–3)'],
  ['Voice cracks or squeezes up high', 'Closed EE/OO vowels and pushed chest voice', 'Vowel modification + bridge glide (Ch.6)'],
  ['Hands stop when singing starts', 'Riff too busy for divided attention', 'Root–fifth anchor coach (Ch.5)'],
  ['Song drags, people lose interest', 'Hook too late, sections too long', 'Song Map first-chorus time ≤ 1:00 (Ch.7)'],
  ['Out of tune with the keys', 'Different reference pitch or drifting strings', 'Same A4 setting for everyone, retune (Ch.6)']
];
function initCh8() {
  const tb = $('bottleneckBody'); tb.innerHTML = '';
  BOTTLENECKS.forEach((r) => tb.appendChild(el('tr', { style: 'border-top:1px solid #2c2437' }, r.map((c, i) => '<td style="padding:8px;' + (i === 0 ? 'color:#ff9aa5' : i === 2 ? 'color:var(--teal)' : '') + '">' + esc(c) + '</td>').join(''))));
  $('resetProgress').addEventListener('click', () => {
    if (!confirm('Reset ALL progress? This clears every Pass/Fail check, FAIL flag, warm-up completion and authenticity check. Your songs, progressions, grooves and lyrics are kept.')) return;
    S.checks = {}; S.fails = {}; S.warmup = { elapsed: 0, done: false, doneAt: '' }; S.authChecks = [false, false, false, false, false, false];
    S.learnDone = defaultState().learnDone; S.quiz = {}; S.plan = { date: '', done: {} }; refreshShell();
    wu.running = false; clearInterval(wu.timer); wu.base = 0;
    renderCurriculum(); renderAuthChecks(); renderWarmup(); $('wuStart').textContent = '▶ Start'; save(); toast('All progress reset.');
  });
  $('factoryReset').addEventListener('click', () => {
    if (!confirm('Factory reset: erase EVERYTHING (progress, songs, grooves, lyrics, settings) on this device? Export your session first if you want a backup.')) return;
    stopSeq(); clearTimeout(saveTimer); S = defaultState();
    try { localStorage.removeItem(STORE_KEY); } catch (e) { ignoreErr(e); }
    idbSet('state', JSON.stringify(S)).catch(() => {});
    refreshAll(); toast('Factory reset complete.');
  });
  renderCurriculum();
}
