/* Bleeding Debts 316 · 8-bit sound for /play/: a tiny WebAudio chiptune player (square lead, triangle bass,
   noise drums) and sound effects. Every theme is an original 8-bit tune written for these games, one per band song
   title; nothing is sampled. Sound starts only after the player presses Play, and the 🔊 button mutes it (remembered). */
window.Chip = (() => {
  const AC = window.AudioContext || window.webkitAudioContext;
  let ctx = null, master = null, timer = 0, theme = null, step = 0, nextAt = 0;
  let muted = false; try { muted = localStorage.getItem('bd316play:muted') === '1'; } catch { /* */ }
  // note names -> frequency; '.' = rest, '-' = hold
  const F = (n) => { if (!n || n === '.' || n === '-') return 0; const m = /^([A-G])(#?)(\d)$/.exec(n); if (!m) return 0; const i = { C: -9, D: -7, E: -5, F: -4, G: -2, A: 0, B: 2 }[m[1]] + (m[2] ? 1 : 0) + (Number(m[3]) - 4) * 12; return 440 * 2 ** (i / 12); };
  const seq = (s) => s.trim().split(/\s+/);
  // 16th-note grids. Lead / bass / drums (k = kick, s = snare, h = hat)
  const THEMES = {
    // D.O.M.'s Climb level 1
    'Killer Maze': { bpm: 150, lead: seq('E5 . G5 . A5 . G5 E5 . D5 E5 . G5 . B4 . E5 . G5 . A5 . B5 A5 G5 . E5 . D5 . E5 -'), bass: seq('E2 . E3 . E2 . E3 . C2 . C3 . D2 . D3 . E2 . E3 . E2 . E3 . C2 . C3 . D2 . B2 .'), drums: seq('k . h . s . h . k k h . s . h h k . h . s . h . k k h . s . s s') },
    // level 2
    cornucopium: { bpm: 138, lead: seq('A4 C5 E5 . D5 C5 A4 . G4 A4 C5 . B4 . G4 . A4 C5 E5 . G5 E5 D5 . C5 D5 E5 . A4 - - .'), bass: seq('A2 . . A2 . . A3 . F2 . . F2 . . F3 . G2 . . G2 . . G3 . E2 . . E2 . E3 . .'), drums: seq('k . h h s . h . k . h h s . h h k . h h s . h . k k h . s h s h') },
    // level 3
    'Gray Gatz Be': { bpm: 160, lead: seq('D5 . F5 D5 G5 . F5 . D5 . C5 . A4 . C5 . D5 . F5 D5 A5 . G5 F5 G5 . F5 . D5 - - .'), bass: seq('D2 D3 D2 D3 D2 D3 D2 D3 A#1 A#2 A#1 A#2 C2 C3 C2 C3 D2 D3 D2 D3 D2 D3 D2 D3 A#1 A#2 C2 C3 D2 . D2 .'), drums: seq('k h s h k h s h k h s h k k s h k h s h k h s h k h s h k s s s') },
    // Riff Runner and Debt Blocks
    'InsurREXion (MANIA)': { bpm: 168, lead: seq('B4 . B4 D5 . B4 E5 . D5 . B4 . A4 . B4 . B4 . B4 D5 . B4 F#5 . E5 D5 B4 . A4 . B4 -'), bass: seq('B1 B2 B1 B2 B1 B2 B1 B2 G1 G2 G1 G2 A1 A2 A1 A2 B1 B2 B1 B2 B1 B2 B1 B2 G1 G2 G1 G2 F#1 F#2 F#1 F#2'), drums: seq('k . h . s . h k k . h . s . h . k . h . s . h k k . h . s s s s') },
  };
  const init = () => {
    if (ctx || !AC) return !!ctx;
    ctx = new AC(); master = ctx.createGain(); master.gain.value = muted ? 0 : 0.18; master.connect(ctx.destination);
    return true;
  };
  const tone = (type, freq, at, dur, vol = 0.5, slide = 0) => {
    const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.setValueAtTime(freq, at);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq * slide), at + dur);
    g.gain.setValueAtTime(vol, at); g.gain.exponentialRampToValueAtTime(0.001, at + dur);
    o.connect(g); g.connect(master); o.start(at); o.stop(at + dur + 0.02);
  };
  let noiseBuf = null;
  const noise = (at, dur, vol, hp = 1000) => {
    if (!noiseBuf) { noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 0.3, ctx.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = noiseBuf; f.type = 'highpass'; f.frequency.value = hp;
    g.gain.setValueAtTime(vol, at); g.gain.exponentialRampToValueAtTime(0.001, at + dur); s.connect(f); f.connect(g); g.connect(master); s.start(at); s.stop(at + dur + 0.02);
  };
  const schedule = () => {
    if (!theme) return;
    const t = THEMES[theme], sp = 60 / t.bpm / 4;
    while (nextAt < ctx.currentTime + 0.12) {
      const i = step % t.lead.length, len = (arr) => { let n = 1; while (arr[(i + n) % arr.length] === '-' && n < 8) n++; return n; };
      const l = F(t.lead[i]); if (l) tone('square', l, nextAt, sp * len(t.lead) * 0.95, 0.22);
      const b = F(t.bass[i % t.bass.length]); if (b) tone('triangle', b, nextAt, sp * 0.9, 0.55);
      const d = t.drums[i % t.drums.length];
      if (d === 'k') tone('sine', 150, nextAt, 0.12, 0.8, 0.3); else if (d === 's') noise(nextAt, 0.1, 0.35, 1500); else if (d === 'h') noise(nextAt, 0.03, 0.12, 6000);
      step++; nextAt += sp;
    }
  };
  const play = (name) => {
    if (!init()) return; if (ctx.state === 'suspended') ctx.resume();
    if (theme === name && timer) return;
    stop(); theme = THEMES[name] ? name : 'Killer Maze'; step = 0; nextAt = ctx.currentTime + 0.05; startAt = nextAt; timer = setInterval(schedule, 25); schedule();
  };
  let startAt = 0;
  // for the rhythm game: the song's notes and the audio clock they are played on
  const chart = (name) => { const t = THEMES[name]; return t ? { bpm: t.bpm, lead: t.lead.slice(), sp: 60 / t.bpm / 4 } : null; };
  const clock = () => (ctx && theme ? { now: ctx.currentTime, start: startAt, sp: 60 / THEMES[theme].bpm / 4 } : null);
  const stop = () => { clearInterval(timer); timer = 0; theme = null; };
  const SFX = {
    jump: (a) => tone('square', 330, a, 0.14, 0.25, 2.2),
    coin: (a) => { tone('square', 988, a, 0.06, 0.2); tone('square', 1319, a + 0.06, 0.12, 0.2); },
    stomp: (a) => { tone('square', 220, a, 0.1, 0.3, 0.4); noise(a, 0.06, 0.2, 800); },
    hit: (a) => { tone('sawtooth', 300, a, 0.35, 0.3, 0.2); noise(a, 0.2, 0.25, 300); },
    piece: (a) => [523, 659, 784, 1047].forEach((f, i) => tone('square', f, a + i * 0.08, 0.14, 0.22)),
    line: (a) => [392, 523, 659].forEach((f, i) => tone('square', f, a + i * 0.05, 0.1, 0.2)),
    secret: (a) => [784, 740, 622, 440, 415, 659, 831, 1047].forEach((f, i) => tone('square', f, a + i * 0.07, 0.1, 0.2)), // a little "found it!" jingle
    over: (a) => [392, 370, 349, 330].forEach((f, i) => tone('triangle', f, a + i * 0.18, 0.25, 0.5)),
  };
  const sfx = (name) => { if (!ctx || muted || !SFX[name]) return; SFX[name](ctx.currentTime + 0.01); };
  const setMuted = (m) => { muted = m; try { localStorage.setItem('bd316play:muted', m ? '1' : '0'); } catch { /* */ } if (master) master.gain.value = m ? 0 : 0.18; };
  return { play, stop, sfx, setMuted, chart, clock, get muted() { return muted; }, get playing() { return theme; }, THEMES: Object.keys(THEMES) };
})();
