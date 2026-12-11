/* =====================================================================
   CHAPTER 1 — Ear, Body & Brain
   ===================================================================== */
const TENSION_DEMOS = {
  v7: { a: [43, 59, 62, 65, 67], b: [36, 60, 64, 67, 72], info: 'G7 contains the tritone B–F. It "wants" to collapse inward to C–E. That pull is dominant tension.' },
  sus: { a: [36, 60, 65, 67, 72], b: [36, 60, 64, 67, 72], info: 'The 4th (F) leans on the 3rd (E). Holding the sus longer makes the arrival sweeter.' },
  clash: { a: [36, 60, 61, 66, 67], b: [36, 60, 64, 67, 72], info: 'Semitone clashes (C–C#, F#–G) create raw tension. Use them for one beat, not one verse.' },
  deny: { a: [43, 59, 62, 65, 67], b: [45, 60, 64, 69, 72], info: 'Deceptive cadence: the ear expects C but gets Am. The surprise keeps the song going and delays the release.' }
};
function ch1Tension(key) {
  if (!audio()) return; const d = TENSION_DEMOS[key], t = ctx.currentTime + 0.05;
  playNotes(d.a, t, 1.4, 0.45, 'piano'); playNotes(d.b, t + 1.6, 2.0, 0.45, 'piano');
  $('tensionInfo').textContent = d.info;
}
function ch1Melody(which) {
  if (!audio()) return;
  const beat = 60 / 96; let t = ctx.currentTime + 0.08;
  const verse = { mel: [[64, 1], [65, 1], [67, 1], [65, 1], [64, 1], [62, 1], [64, 2]], chords: [[45, 57, 60, 64], [41, 57, 60, 65]], hat: 'closed' };
  const chorus = { mel: [[64, 1], [72, 2], [71, 1], [72, 1], [74, 1], [76, 2]], chords: [[41, 60, 65, 69], [43, 62, 67, 71]], hat: 'open' };
  const playPart = (p, t0) => {
    let tt = t0; p.mel.forEach(([m, b]) => { playNote(m, tt, b * beat * 0.95, 0.55, 'piano'); tt += b * beat; });
    p.chords.forEach((c, i) => playNotes(c, t0 + i * 4 * beat, 4 * beat * 0.95, 0.25, 'pad'));
    for (let i = 0; i < 16; i++) {
      const tb = t0 + i * beat / 2;
      if (i % 4 === 0) Drums.kick(tb, 0.8);
      if (i % 4 === 2) Drums.snare(tb, p.hat === 'open' ? 0.8 : 0.5);
      if (p.hat === 'open') { if (i % 2 === 1) Drums.hatO(tb, 0.6); else Drums.hatC(tb, 0.5); if (i === 0) Drums.cym(tb, 0.8); }
      else Drums.hatC(tb, 0.35);
    }
    return t0 + 8 * beat;
  };
  if (which === 'verse') playPart(verse, t);
  else if (which === 'chorus') playPart(chorus, t);
  else { t = playPart(verse, t); playPart(chorus, t); }
}
const BANDS = [
  { id: 'kick', name: 'Sub / Kick', lo: 40, hi: 100, col: '#e04f5f', row: 0, tip: 'Kick drum fundamental and sub weight. Feel more than hear. Keep everything else out of 40–60 Hz except the bass guitar\'s lowest notes.' },
  { id: 'bass', name: '4-String Bass', lo: 60, hi: 250, col: '#eab95c', row: 1, tip: 'The bass owns the harmonic floor. Lock its notes to the kick. If the kick and bass fight, let the bass sit slightly above the kick (around 80–120 Hz) and the kick below.' },
  { id: 'mids', name: 'Piano LH / Rhythm Gtr low-mids', lo: 180, hi: 400, col: '#b6a4e6', row: 2, tip: 'This is the mud zone. Piano left hand and rhythm guitar both live here. Thin it out: smaller voicings, a higher left hand, and no stacked 3rds below C3.' },
  { id: 'voc', name: 'Vocal & Lead Presence', lo: 1000, hi: 3500, col: '#38d3ad', row: 3, tip: 'Lyric intelligibility and lead clarity. When the singer sings, guitars and keys play fewer notes in this range, or move to a register above or below it.' },
  { id: 'air', name: 'Cymbal / Vocal Air', lo: 5000, hi: 12000, col: '#7fb8ff', row: 4, tip: 'Sparkle, breath and cymbals. Too much is harsh; too little sounds dull. Closed hats in the verse, open cymbals in the chorus add lift here.' }
];
const fx = (f) => (Math.log10(f) - Math.log10(20)) / (Math.log10(20000) - Math.log10(20)) * 100;
let bandNoise = null;
function renderBandMap() {
  const m = $('bandMap'); m.innerHTML = '';
  const mz = el('div', { class: 'mudzone' + (document.body.dataset.mud === '1' ? ' show' : ''), id: 'mudZone' });
  mz.style.left = fx(200) + '%'; mz.style.width = (fx(400) - fx(200)) + '%'; m.appendChild(mz);
  BANDS.forEach((b) => {
    const d = el('div', { class: 'band', tabindex: '0', role: 'button', 'aria-label': b.name + ' ' + b.lo + ' to ' + b.hi + ' Hz' }, esc(b.name) + ' · ' + fmtHz(b.lo) + '–' + fmtHz(b.hi));
    d.style.left = fx(b.lo) + '%'; d.style.width = Math.max(fx(b.hi) - fx(b.lo), 8) + '%'; d.style.top = (8 + b.row * 44) + 'px'; d.style.background = b.col;
    const act = () => playBand(b, d);
    d.addEventListener('click', act); d.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); act(); } });
    m.appendChild(d);
  });
  const ax = el('div', { class: 'freqaxis' });
  [20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000].forEach((f) => { const s = el('span', null, fmtHz(f)); s.style.left = clamp(fx(f), 2, 97) + '%'; ax.appendChild(s); });
  m.appendChild(ax);
}
function fmtHz(f) { return f >= 1000 ? (f / 1000) + ' kHz' : f + ' Hz'; }
function stopBand() { if (bandNoise) { const { src, g } = bandNoise; try { g.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.05); src.stop(ctx.currentTime + 0.3); } catch (e) { ignoreErr(e); } bandNoise = null; } }
function playBand(b, node) {
  document.querySelectorAll('.band').forEach((x) => x.classList.remove('sel')); node.classList.add('sel');
  $('bandInfo').innerHTML = '<b style="color:' + b.col + '">' + esc(b.name) + ' (' + fmtHz(b.lo) + '–' + fmtHz(b.hi) + ')</b><br>' + esc(b.tip);
  if (!audio()) return; stopBand();
  const t = ctx.currentTime + 0.02, src = noiseSrc(t);
  const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = b.lo; hp.Q.value = 0.7;
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = b.hi; lp.Q.value = 0.7;
  const hp2 = ctx.createBiquadFilter(); hp2.type = 'highpass'; hp2.frequency.value = b.lo;
  const lp2 = ctx.createBiquadFilter(); lp2.type = 'lowpass'; lp2.frequency.value = b.hi;
  const g = ctx.createGain(); const lvl = b.hi < 300 ? 0.9 : b.hi < 4000 ? 0.35 : 0.22;
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(lvl, t + 0.08); g.gain.setValueAtTime(lvl, t + 2.2); g.gain.exponentialRampToValueAtTime(0.0001, t + 2.6);
  src.connect(hp); hp.connect(hp2); hp2.connect(lp); lp.connect(lp2); lp2.connect(g); g.connect(master); src.start(t); src.stop(t + 2.7);
  bandNoise = { src, g };
  src.onended = () => { if (bandNoise && bandNoise.src === src) bandNoise = null; };
}
const AUTH_PROMPTS = [
  'Write the chorus first, using only words you would say to a friend out loud.',
  'Put one real place name or object from your own life in verse 1.',
  'Let one line run 2 syllables longer than its partner, on purpose, for emphasis.',
  'Remove the instrument you rely on most for the whole first verse.',
  'Start the song on the chord you would normally end on.',
  'Sing the melody into your phone before you choose any chords.',
  'Make the bridge the quietest moment in the song, not the loudest.',
  'Change one rhythm in the final chorus so it is not a copy-paste.',
  'Write a line that admits something uncomfortable or unfinished.',
  'Use a single held note for an entire bar in the chorus.',
  'Leave a full beat of silence right before the first chorus.',
  'Record a take at 4 BPM slower and keep it if it feels heavier or more honest.',
  'Swap one predictable rhyme for a near-rhyme or a surprising image.',
  'Let the drummer play the verse with brushes, rods or only the kick and hat.',
  'Write the second verse from a different point in time than the first.',
  'Pick one "mistake" from a jam recording and build a section around it.'
];
const AUTH_CHECKS = [
  'Dynamics change at least twice (something gets quieter, then bigger).',
  'At least one lyric detail could only come from me.',
  'Not every section repeats bar-for-bar: something varies the second time.',
  'There is space: at least one moment where an instrument drops out.',
  'Tempo and feel were chosen by what felt right, not a template default.',
  'A first-time listener could hum the hook after one listen.'
];
function renderAuthChecks() {
  const w = $('authChecks'); w.innerHTML = '';
  AUTH_CHECKS.forEach((txt, i) => {
    const lab = el('label'); const cb = el('input', { type: 'checkbox' }); cb.checked = !!S.authChecks[i];
    cb.addEventListener('change', () => { S.authChecks[i] = cb.checked; save(); });
    lab.appendChild(cb); lab.appendChild(el('span', { text: txt })); w.appendChild(lab);
  });
}
function initCh1() {
  document.querySelectorAll('[data-tension]').forEach((b) => b.addEventListener('click', () => ch1Tension(b.dataset.tension)));
  $('btnVerseMel').addEventListener('click', () => ch1Melody('verse'));
  $('btnChorusMel').addEventListener('click', () => ch1Melody('chorus'));
  $('btnBothMel').addEventListener('click', () => ch1Melody('both'));
  $('mudToggle').addEventListener('click', () => {
    const on = document.body.dataset.mud !== '1'; document.body.dataset.mud = on ? '1' : '0';
    $('mudZone').classList.toggle('show', on); $('mudToggle').setAttribute('aria-pressed', String(on)); $('mudToggle').classList.toggle('on', on);
  });
  $('bandStop').addEventListener('click', stopBand);
  $('authDraw').addEventListener('click', () => { $('authPrompt').textContent = AUTH_PROMPTS[Math.floor(Math.random() * AUTH_PROMPTS.length)]; });
  renderBandMap(); renderAuthChecks();
  $('authPrompt').textContent = AUTH_PROMPTS[0];
}

