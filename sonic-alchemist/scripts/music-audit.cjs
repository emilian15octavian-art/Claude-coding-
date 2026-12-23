// Music-correctness audit: known-answer checks a music teacher would make, run inside the real app.
// Theory (scales, chords, numerals, spelling), voicings, tunings, song-map maths, syllable counts,
// metronome timing under a slow CPU, output levels of every instrument, and tuner accuracy from
// bass B0 up to soprano C6 using fake microphones.
// Usage: node scripts/music-audit.cjs [--quick]   (exit 1 when a hard check fails)
const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { chromium } = require('playwright');

const WWW = path.resolve(__dirname, '../www');
const QUICK = process.argv.includes('--quick');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.mp3': 'audio/mpeg' };
let hard = 0;
const res = [];
const check = (okay, label, detail, soft) => { res.push({ ok: !!okay, label, detail: detail || '', soft: !!soft }); if (!okay && !soft) hard++; console.log((okay ? '  ok  ' : soft ? '  warn' : '  FAIL') + ' ' + label + (detail ? ' — ' + detail : '')); };

function serve() {
  return new Promise((r) => {
    const srv = http.createServer((req, rsp) => {
      const p = path.join(WWW, decodeURIComponent(req.url.split('?')[0]).replace(/^\/+/, '') || 'index.html');
      if (!p.startsWith(WWW) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { rsp.writeHead(404); rsp.end(); return; }
      rsp.writeHead(200, { 'Content-Type': TYPES[path.extname(p)] || 'application/octet-stream' });
      fs.createReadStream(p).pipe(rsp);
    });
    srv.listen(0, '127.0.0.1', () => r(srv));
  });
}
function toneWav(file, hz, harmonics) {
  const sr = 48000, n = sr * 3, buf = Buffer.alloc(44 + n * 2);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + n * 2, 4); buf.write('WAVEfmt ', 8); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(sr, 24); buf.writeUInt32LE(sr * 2, 28); buf.writeUInt16LE(2, 32); buf.writeUInt16LE(16, 34); buf.write('data', 36); buf.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) {
    let v = 0; const ph = 2 * Math.PI * hz * i / sr;
    // String-like: strong 2nd/3rd harmonics, which is what trips up octave detection on real instruments.
    if (harmonics) v = 0.5 * Math.sin(ph) + 0.35 * Math.sin(2 * ph) + 0.2 * Math.sin(3 * ph) + 0.1 * Math.sin(4 * ph); else v = Math.sin(ph);
    buf.writeInt16LE(Math.round(v * 11000), 44 + i * 2);
  }
  fs.writeFileSync(file, buf);
}

(async () => {
  const srv = await serve();
  const base = 'http://127.0.0.1:' + srv.address().port + '/index.html';
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const ctx = await b.newContext({ viewport: { width: 1200, height: 900 } });
  const p = await ctx.newPage();
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(base); await p.waitForSelector('html.ready');
  await p.evaluate(() => { if (document.getElementById('obSkip')) document.getElementById('obSkip').click(); });

  console.log('Theory');
  const th = await p.evaluate(() => {
    const out = { qual: [], numerals: [], spelling: [], inScale: [], counts: [] };
    const EXPECT = { ionian: 'maj min min maj maj min dim', aeolian: 'min dim maj min min maj maj', dorian: 'min min maj maj min dim maj', mixolydian: 'maj min dim maj min min maj', phrygian: 'min maj maj min dim maj min', harmonic: 'min dim aug min maj maj dim', phrygdom: 'maj maj dim min dim aug min' };
    const NUM = { ionian: 'I ii iii IV V vi vii°', aeolian: 'i ii° bIII iv v bVI bVII', harmonic: 'i ii° bIII+ iv V bVI vii°' };
    for (const scale of Object.keys(SCALES)) for (let root = 0; root < 12; root++) {
      const iv = SCALES[scale].iv; out.counts.push(iv.length);
      const deck = deckChords(root, scale);
      if (EXPECT[scale]) { const q = deck.map((c) => c.q).join(' '); if (q !== EXPECT[scale]) out.qual.push(scale + '@' + root + ': ' + q); }
      if (NUM[scale] && root === 0) { const n = deck.map((c) => c.rn).join(' '); if (n !== NUM[scale]) out.numerals.push(scale + ': ' + n + ' (want ' + NUM[scale] + ')'); }
      if (iv.length === 7) {
        const nm = spellFor(root, scale), letters = iv.map((d) => nm[pc(root + d)][0]);
        if (new Set(letters).size !== 7) out.spelling.push(nm[root] + ' ' + scale + ': ' + iv.map((d) => nm[pc(root + d)]).join(' '));
        for (const c of deck) for (const t of c.tones.slice(0, 3)) if (!iv.includes(pc(c.root + t - root))) out.inScale.push(scale + '@' + root + ' ' + c.name);
      }
    }
    return out;
  });
  check(!th.qual.length, 'Diatonic chord qualities for 7 modes × 12 keys', th.qual.slice(0, 3).join('; '));
  check(!th.numerals.length, 'Roman numerals (major, minor, harmonic minor)', th.numerals.join('; '));
  check(!th.inScale.length, 'Every deck triad uses only scale notes', th.inScale.slice(0, 3).join('; '));
  check(!th.spelling.length, 'Each 7-note scale spells every letter once', th.spelling.length + ' of 84 keys mis-spelled, e.g. ' + th.spelling.slice(0, 4).join(' | '), true);

  console.log('Voicings');
  const vo = await p.evaluate(() => {
    const out = { order: [], range: [], inv: [], shell: [], mudDefault: [] };
    for (const scale of Object.keys(SCALES)) for (let root = 0; root < 12; root++) for (const ch of deckChords(root, scale)) for (const type of ['root', 'inv1', 'inv2', 'shell', 'spread', 'arp']) for (const bass of [true, false]) {
      const v = voicing(ch, type, bass), all = v.lh.concat(v.rh);
      if (Math.max(...v.lh) >= Math.min(...v.rh)) out.order.push(type + ' ' + ch.name);
      if (Math.min(...all) < 36 || Math.max(...all) > 84) out.range.push(type + ' ' + ch.name + ' ' + all.map(noteName).join(','));
      const rhLow = pc(Math.min(...v.rh) - ch.root);
      if (type === 'inv1' && rhLow !== ch.tones[1]) out.inv.push('inv1 ' + ch.name);
      if (type === 'inv2' && rhLow !== ch.tones[2]) out.inv.push('inv2 ' + ch.name);
      if (type === 'shell') { const pcs = v.lh.map((m) => pc(m - ch.root)); if (!pcs.includes(0) || !pcs.includes(ch.tones[1])) out.shell.push(ch.name); }
      if (type === 'root' && bass && mudCheck(v, true).length) out.mudDefault.push(ch.name + ': ' + mudCheck(v, true)[0]);
    }
    return out;
  });
  check(!vo.order.length, 'Left hand always below right hand (all chords × 6 voicings)', vo.order.slice(0, 3).join('; '));
  check(!vo.range.length, 'All voicings stay inside C2–C6', vo.range.slice(0, 2).join('; '));
  check(!vo.inv.length, '1st/2nd inversions put the 3rd/5th on the bottom of the right hand', vo.inv.slice(0, 3).join('; '));
  check(!vo.shell.length, 'Shell voicings contain root and 3rd', vo.shell.slice(0, 3).join('; '));
  check(!vo.mudDefault.length, 'Default voicing with bass on passes the app\'s own mud check', [...new Set(vo.mudDefault)].slice(0, 3).join('; '));

  console.log('Tunings, song map, maths');
  const tu = await p.evaluate(() => {
    const bad = [], N = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
    const toMidi = (s) => { const m = s.match(/^([A-G])(b|#)?(-?\d)$/); return (+m[3] + 1) * 12 + N[m[1]] + (m[2] === 'b' ? -1 : m[2] === '#' ? 1 : 0); };
    for (const [k, t] of Object.entries(allTunings())) { const names = stringNames(t).map(toMidi); if (names.join() !== t.notes.join()) bad.push(k + ': label ' + names + ' vs notes ' + t.notes); }
    const rt = [];
    const save0 = JSON.stringify({ bpm: S.bpm, meter: S.meter, songMap: S.songMap });
    go('tool', 'songmap');
    for (const [bpm, meter, bars, want] of [[120, '4/4', 8, '0:16'], [60, '6/8', 10, '0:20'], [90, '3/4', 30, '1:00'], [100, '12/8', 25, '1:00'], [40, '4/4', 64, '6:24']]) {
      S.bpm = bpm; S.meter = meter; S.songMap = [{ name: 'Verse 1', bars, prog: '' }]; renderSongTotals();
      const got = document.getElementById('smRuntime').textContent; if (got !== want) rt.push(bpm + ' ' + meter + ' ' + bars + ' bars: ' + got + ' want ' + want);
    }
    Object.assign(S, JSON.parse(save0)); renderSongMap();
    const mt = [[69, 440], [57, 220], [60, 261.63], [40, 82.41], [28, 41.2]].filter(([m, f]) => Math.abs(mtof(m) - f) > 0.02).map(String);
    return { bad, rt, mt };
  });
  check(!tu.bad.length, 'Every tuning label matches the notes it plays (10 tunings)', tu.bad.join('; '));
  check(!tu.rt.length, 'Song map runtime maths (4/4, 3/4, 6/8, 12/8)', tu.rt.join('; '));
  check(!tu.mt.length, 'Note frequencies at A4 = 440', tu.mt.join('; '));

  console.log('Lyrics');
  const ly = await p.evaluate(async () => {
    const W = { the: 1, fire: [1, 2], every: [2, 3], beautiful: 3, chorus: 2, heaven: 2, believe: 2, tonight: 2, reason: 2, light: 1, city: 2, wandering: 3, echoes: 2, alone: 2, rise: 1, above: 2, people: 2, little: 2, table: 2, poem: 2, idea: 3, area: 3, video: 3, create: 2, being: 2, quiet: 2, science: 2, society: 4, family: [2, 3], different: [2, 3], evening: [2, 3], business: 2, chocolate: [2, 3], camera: [2, 3], interesting: [3, 4], temperature: [3, 4], comfortable: [3, 4], hallelujah: 4, glory: 2, savior: 2, forever: 3, power: [1, 2], hour: [1, 2], flower: [1, 2], broken: 2, tired: [1, 2], lived: 1, loved: 1, wanted: 2, smile: 1, makes: 1, cries: 1, eyes: 1, praying: 2, crying: 2, highest: 2, orange: 2, love: 1, prove: 1, done: 1 };
    await lookupWords(Object.keys(W).concat(['me', 'free', 'you', 'through', 'fight', 'high', 'night', 'sky', 'love', 'hold', 'saw', 'day', 'home', 'stay', 'see', 'lift', 'shine', 'soul', 'blue', 'sing']));
    const wrong = []; let okc = 0;
    const hit = (g, n) => (Array.isArray(n) ? n.includes(g) : g === n);
    for (const [w, n] of Object.entries(W)) { const g = syllables(w); if (hit(g, n)) okc++; else wrong.push(w + '=' + g + '(' + n + ')'); }
    const V = { me: 'closed', free: 'closed', you: 'closed', through: 'closed', fight: 'open', high: 'open', night: 'open', sky: 'open', love: 'open', hold: 'open', saw: 'open', day: 'open', home: 'open', stay: 'open', see: 'closed', lift: 'closed', shine: 'open', soul: 'open', blue: 'closed', sing: 'closed' };
    const vw = []; for (const [w, c] of Object.entries(V)) { const g = vowelOf(w); if (!g || g.cls !== c) vw.push(w + '→' + (g ? g.cls + ' ' + g.v : 'null')); }
    let ok2 = 0; for (const [w, n] of Object.entries(W)) if (hit(syllablesRule(w), n)) ok2++;
    return { acc: Math.round(100 * okc / Object.keys(W).length), wrong, vw, rule: Math.round(100 * ok2 / Object.keys(W).length), dictWords: dict.cache.size };
  });
  check(ly.acc >= 95, 'Syllable counter accuracy on 60 tricky song words: ' + ly.acc + '%', ly.wrong.join(' '), ly.acc >= 85);
  check(!ly.vw.length, 'Open/closed vowel classification on 20 song words', ly.vw.join(' '), true);
  check(ly.rule >= 75, 'Fallback spelling rules on the same tricky words (used only for words missing from the dictionary): ' + ly.rule + '%', '', true);
  check(ly.dictWords > 60, 'Pronouncing dictionary loaded through the worker', ly.dictWords + ' words cached');

  console.log('Metronome timing (Pixel-class CPU, 6× slowdown)');
  const cdp = await ctx.newCDPSession(p);
  const timing = async (bpm, sd, throttle, busyMs) => {
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: throttle });
    const r = await p.evaluate(async ({ bpm, sd, busyMs }) => {
      stopSeq(); go('tool', 'groove'); setBpm(bpm); S.subdiv = sd; S.swing = 0; S.muteMode = 'off';
      const late = [], times = [];
      const orig = Drums.hatC, origK = Drums.kick;
      const wrap = (f) => (t, v) => { const lead = t - ctx.currentTime; late.push(lead); times.push(t); return f(t, v); };
      Drums.hatC = wrap(orig); Drums.kick = wrap(origK);
      startSeq();
      const end = performance.now() + 6000;
      // Simulate a busy UI thread (renders, garbage collection) with blocking chunks.
      while (performance.now() < end) { const s = performance.now(); while (performance.now() - s < busyMs) {} await new Promise((r) => setTimeout(r, 40)); }
      stopSeq(); Drums.hatC = orig; Drums.kick = origK;
      return { n: late.length, minLead: Math.min(...late), lateCount: late.filter((x) => x < 0).length };
    }, { bpm, sd, busyMs });
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    return r;
  };
  const t1 = await timing(180, '16', 6, 0);
  check(t1.lateCount === 0, '180 BPM 16ths: every hit scheduled ahead of time (' + t1.n + ' hits)', 'earliest lead ' + (t1.minLead * 1000).toFixed(0) + ' ms, late ' + t1.lateCount);
  const t2 = await timing(140, '16', 6, 90);
  check(t2.lateCount === 0, '140 BPM with a busy screen (90 ms freezes): no late hits', 'earliest lead ' + (t2.minLead * 1000).toFixed(0) + ' ms, late ' + t2.lateCount + '/' + t2.n);
  const bg = await p.evaluate(async () => {
    // Background tab: timers stall ~1 s, then resume. The scheduler must not fire a burst of catch-up hits.
    stopSeq(); setBpm(120); S.subdiv = '16'; const times = []; const orig = Drums.hatC; Drums.hatC = (t, v) => { times.push([t, ctx.currentTime]); return orig(t, v); };
    startSeq(); await new Promise((r) => setTimeout(r, 600));
    clearInterval(seq.timer); await new Promise((r) => setTimeout(r, 1200)); const resumeAt = ctx.currentTime; seq.timer = setInterval(scheduler, 25);
    await new Promise((r) => setTimeout(r, 600)); stopSeq(); Drums.hatC = orig;
    const burst = times.filter(([t, now]) => now >= resumeAt && t < now).length;
    return { burst };
  });
  check(bg.burst === 0, 'After a 1.2 s timer stall (phone screen busy / app switch) no burst of stale hits', bg.burst + ' hits played in the past');

  console.log('Output levels');
  const lv = await p.evaluate(async () => {
    audio(); await ctx.resume();
    const an = ctx.createAnalyser(); an.fftSize = 2048; comp.connect(an);
    const buf = new Float32Array(an.fftSize);
    const measure = async (fn, ms) => { let peak = 0, sum = 0, n = 0; fn(); const end = performance.now() + ms; while (performance.now() < end) { an.getFloatTimeDomainData(buf); for (const x of buf) { peak = Math.max(peak, Math.abs(x)); sum += x * x; n++; } await new Promise((r) => setTimeout(r, 20)); } return { peak: +peak.toFixed(3), rmsDb: +(10 * Math.log10(sum / n + 1e-12)).toFixed(1) }; };
    await Promise.all(['piano', 'epiano', 'pad', 'steel', 'clean', 'bass'].map((k) => loadInstrument(k).catch(() => {})));
    const out = {};
    for (const tb of ['piano', 'epiano', 'pad', 'clav']) out['chord ' + tb] = await measure(() => playNotes([48, 55, 60, 64, 67], ctx.currentTime + 0.02, 1, 0.9, tb), 900);
    out['pluck guitar'] = await measure(() => pluck(52, ctx.currentTime + 0.02, 'guitar', 1, 1), 700);
    out['pluck bass'] = await measure(() => pluck(28, ctx.currentTime + 0.02, 'bass', 1, 1), 700);
    out['kick'] = await measure(() => hitDrum('kick'), 400);
    out['snare'] = await measure(() => hitDrum('snare'), 400);
    out['crash'] = await measure(() => hitDrum('cym'), 600);
    out['full groove'] = await measure(() => { setBpm(120); loadDrumPreset('rock', true); startSeq(); }, 2500); stopSeq();
    out['groove + chord stack'] = await measure(() => { startSeq(); for (let i = 0; i < 4; i++) playNotes([36, 43, 48, 55, 60, 64, 67, 72], ctx.currentTime + 0.05 + i * 0.5, 0.5, 1, 'piano'); }, 2200); stopSeq();
    return out;
  });
  const lvTxt = Object.entries(lv).map(([k, v]) => k + ' ' + v.peak + '/' + v.rmsDb + 'dB');
  const silent = Object.entries(lv).filter(([, v]) => v.peak < 0.02).map(([k]) => k);
  const clip = Object.entries(lv).filter(([, v]) => v.peak >= 0.99).map(([k]) => k);
  check(!silent.length, 'Every instrument makes sound', silent.join(', '));
  check(!clip.length, 'Nothing clips, even groove + 8-note chords', clip.join(', '));
  const rms = Object.entries(lv).filter(([k]) => /^(chord|pluck)/.test(k)).map(([, v]) => v.rmsDb);
  check(Math.max(...rms) - Math.min(...rms) <= 12, 'Instrument loudness within 12 dB of each other', lvTxt.join(' · '), true);
  check(!errs.length, 'No page errors during audit', errs.slice(0, 3).join('; '));
  await b.close();

  console.log('Tuner accuracy (fake microphones)');
  const cases = QUICK ? [[82.41, 'E2', 0], [440, 'A4', 0]] : [[30.87, 'B0', 0, true], [41.2, 'E1', 0, true], [55, 'A1', 0, true], [82.41, 'E2', 0, true], [110, 'A2', 0, true], [196, 'G3', 0], [329.63, 'E4', 0, true], [440, 'A4', 0], [446, 'A4', 23], [437, 'A4', -12], [880, 'A5', 0], [1046.5, 'C6', 0]];
  for (const [hz, want, cents, harm] of cases) {
    const wav = path.join(os.tmpdir(), 'sa-tone-' + hz + '.wav'); toneWav(wav, hz, harm);
    const bb = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--use-file-for-fake-audio-capture=' + wav, '--autoplay-policy=no-user-gesture-required'] });
    const c2 = await bb.newContext(); await c2.grantPermissions(['microphone']);
    const pp = await c2.newPage(); await pp.goto(base); await pp.waitForSelector('html.ready');
    const got = await pp.evaluate(async () => {
      if (document.getElementById('obSkip')) document.getElementById('obSkip').click();
      go('tune'); document.getElementById('tunerStart').click();
      const seen = []; const end = performance.now() + 3500;
      while (performance.now() < end) { await new Promise((r) => setTimeout(r, 150)); const n = document.getElementById('tNote').textContent, c = document.getElementById('tCents').textContent; if (n !== '–') seen.push(n + ' ' + c); }
      return seen.slice(-6);
    });
    const last = got[got.length - 1] || 'nothing';
    const m = last.match(/^(\S+)\s+([+-]?\d+)/);
    const centsGot = m ? +m[2] : NaN;
    const stable = got.length >= 3 && got.slice(-3).every((g) => g.split(' ')[0] === (m && m[1]));
    check(m && m[1] === want && Math.abs(centsGot - cents) <= 3 && stable, 'Tuner reads ' + hz + ' Hz' + (harm ? ' (string-like tone)' : '') + ' as ' + want + (cents ? ' ' + (cents > 0 ? '+' : '') + cents + '¢' : ''), 'got ' + got.slice(-3).join(' | '));
    await bb.close();
  }
  srv.close();
  fs.writeFileSync(path.join(os.tmpdir(), 'sonic-alchemist-music-audit.json'), JSON.stringify(res, null, 1));
  console.log(hard ? '\n' + hard + ' hard failures' : '\nmusic audit passed', '(' + res.filter((r) => !r.ok && r.soft).length + ' warnings)');
  process.exit(hard ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
