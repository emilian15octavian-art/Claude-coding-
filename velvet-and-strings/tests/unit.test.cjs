// Unit tests for theory, composer, exporters and content data. Run: node tests/unit.test.cjs
const assert = require('assert');
const VT = require('../www/js/theory.js');
const VD = require('../www/js/data.js');
const VC = require('../www/js/composer.js');
const VX = require('../www/js/export.js');
let n = 0; const ok = (name, fn) => { fn(); n++; };
const C = { tonic: 0, minor: false }, Am = { tonic: 9, minor: true };

ok('roman parse/spell', () => {
  const s = r => VT.symOf(VT.parseRoman(r), C);
  assert.deepStrictEqual(['I','V/3','bVII','iiø7','vii°','iv6','I/5','V7','IVmaj7'].map(s), ['C','G/B','Bb','Dm7b5','Bdim','Fm6','C/G','G7','Fmaj7']);
  assert.strictEqual(VT.symOf(VT.parseRoman('bVI'), Am), 'F');
  assert.strictEqual(VT.roman(VT.itemFromSym('A/C#', 2)), 'V/3');
});
ok('shapes match chord tones', () => {
  const open = [40,45,50,55,59,64];
  for (const [sym, frets] of Object.entries(VD.SHAPES)) {
    const p = VT.parseSym(sym); assert(p, 'parse ' + sym);
    const pcs = VT.chordPcs({ r: 0, q: p.q, b: null }, p.pc);
    const notes = frets.map((f, i) => f < 0 ? null : (open[i] + f) % 12).filter(x => x !== null);
    notes.forEach(x => assert(pcs.includes(x) || (p.bass !== null && x === p.bass), sym + ' has wrong note'));
    const bassNote = frets.map((f, i) => f < 0 ? null : open[i] + f).filter(x => x !== null)[0] % 12;
    if (p.bass !== null) assert.strictEqual(bassNote, p.bass, sym + ' bass');
  }
});
ok('voicing generator covers every quality in 12 keys', () => {
  for (const q of VT.QUAL_ORDER) for (let pc = 0; pc < 12; pc++) {
    const v = VT.voicings({ r: pc, q, b: null }, 0, 'guitar', 4);
    assert(v.length >= 1, 'no voicing for ' + VT.noteName(pc) + q);
    const pcs = VT.chordPcs({ r: pc, q, b: null }, 0);
    v[0].forEach((f, i) => { if (f >= 0) assert(pcs.includes(([40,45,50,55,59,64][i] + f) % 12)); });
  }
  assert(VT.voicings(VT.itemFromSym('C', 0), 0, 'ukulele', 3).length > 0);
});
ok('all styles, library, levels parse', () => {
  assert.strictEqual(VD.STYLES.length, 26);
  VD.STYLES.forEach(s => s.chords.forEach(([sym, rn]) => {
    const it = VT.itemFromSym(sym, VT.PC[s.key]); assert(it, s.id + ' ' + sym);
    assert.strictEqual(VT.roman(it), rn, s.id + ' roman ' + sym + ' -> ' + VT.roman(it));
  }));
  VD.LIB.forEach(l => l.roman.forEach(r => assert(VT.parseRoman(r) || r === 'i(maj7)', l.id + ' ' + r)));
  VD.LEVELS.forEach(l => { l.chords.forEach(c => assert(VT.parseSym(c), 'level chord ' + c)); l.songs.forEach(s => assert(s.lib ? VD.LIB.find(x => x.id === s.lib) : s.roman, 'level song ' + s.name)); });
  VD.TRIVIA.forEach(t => assert(t.t !== 'text' || (t.w && t.w.length === 3 && !t.w.includes(t.a)), t.q));
});
ok('melody stays in range and on chord tones at bar starts', () => {
  const prog = ['I','V','vi','IV'].map(VT.parseRoman);
  for (let seed = 1; seed < 40; seed++) {
    const mel = VT.melody(prog, C, seed, 4);
    assert(mel.length >= 6);
    mel.forEach(n2 => { assert(n2.m >= 62 && n2.m <= 76); assert(n2.t >= 0 && n2.t < 16); });
    mel.filter(n2 => n2.t % 4 === 0).forEach(n2 => { const c = prog[Math.floor(n2.t / 4)]; assert(VT.chordPcs(c, 0).includes(n2.m % 12), 'seed ' + seed); });
  }
});
ok('lyrics helpers', () => {
  assert.strictEqual(VT.lineSyllables('Under the jukebox light tonight'), 9);
  assert.strictEqual(VT.rhymeScheme(['I saw your face tonight', 'under the neon light', 'you said goodbye', 'and I start to cry']).join(''), 'AABB');
});
function song(groove, extra) {
  const base = ['I','V','vi','IV'].map(VT.parseRoman);
  const sections = Object.values(VD.FORMS.pop.secs).map(([type, gen, loops]) => { const g = VC.generate(gen, base, C); return { type, prog: g.prog, shift: g.shift, loops, intensity: VD.SEC_DEF[type][0], mel: type !== 'Intro' && type !== 'Outro', melSeed: 5 }; });
  return Object.assign({ key: C, sections, groove, swing: false, drumStyle: 'ballad', drums: true, voice: 'choir', metro: true, tempo: 90 }, extra || {});
}
ok('composer renders every groove', () => {
  for (const g of ['arp','strum','pad','68','boom','shuffle']) {
    const r = VC.render(song(g), { offset: 0, countIn: true });
    assert(r.total > 100, g);
    const kinds = new Set(r.events.map(e => e.k));
    ['seg','bass','kick','voice','click'].forEach(k => assert(kinds.has(k), g + ' missing ' + k));
    r.events.forEach(e => { assert(Number.isFinite(e.t) && e.t >= 0 && e.t <= r.total + 1, g + ' time'); if (e.m !== undefined) assert(e.m > 20 && e.m < 110, g + ' pitch ' + e.m); });
  }
  const loop = VC.render(song('arp'), { section: 1 });
  assert.strictEqual(loop.total, 16);
  const sw = VC.render(song('arp', { swing: true }), { section: 1 });
  assert(sw.events.some(e => Math.abs((e.t % 1) - 2 / 3) < 1e-6), 'swing offbeats');
});
ok('section generators and twists', () => {
  const base = ['I','V','vi','IV'].map(VT.parseRoman);
  assert.strictEqual(VC.generate('climax', base, C).shift, 1);
  assert.strictEqual(VC.generate('blues', base, C).prog.length, 12);
  assert.strictEqual(VT.symOf(VC.twist(base, C, 'heart')[3], C), 'Fm');
  assert(VC.twist(base, C, 'secondary').length > 4);
});
ok('MIDI file is well-formed', () => {
  const r = VC.render(song('strum'), {});
  const bytes = VX.midi(r.events, { tempo: 96, title: 'Test', bpb: r.bpb });
  assert.strictEqual(String.fromCharCode(...bytes.slice(0, 4)), 'MThd');
  const ntrk = (bytes[10] << 8) | bytes[11];
  let p = 14, found = 0;
  while (p < bytes.length) { assert.strictEqual(String.fromCharCode(...bytes.slice(p, p + 4)), 'MTrk'); const len = (bytes[p+4] << 24) | (bytes[p+5] << 16) | (bytes[p+6] << 8) | bytes[p+7]; p += 8 + len; found++; }
  assert.strictEqual(p, bytes.length); assert.strictEqual(found, ntrk); assert(ntrk >= 5);
});
ok('ChordPro export', () => {
  const t = VX.chordpro({ title: 'X', key: 'C', tempo: 90, capo: 2, sections: [{ type: 'Chorus', chords: ['C','G'], loops: 2, lyrics: 'la la', notes: 'big' }] });
  assert(t.includes('{start_of_chorus: label="Chorus"}') && t.includes('[C] [G]') && t.includes('{capo: 2}'));
});
ok('v4 readiness data matches spec exactly', () => {
  assert.deepStrictEqual(VD.READINESS.map(c => c.cat), ['Songwriting & Arrangement', 'Vocals & Instrument Coordination', 'Live & Studio Check']);
  const items = VD.READINESS.flatMap(c => c.items);
  assert.deepStrictEqual(items.map(i => i.id), [1, 2, 3, 4, 5, 6]);
  assert.strictEqual(items[0].text, 'Hook lands early and chorus lifts clearly above the verse');
  assert.strictEqual(items[4].text, 'Can sing verse and chorus while playing core groove without losing beat 1');
  assert.strictEqual(items[5].sub, 'Verify exact tuning, monitor balance, and vocal clarity in mix or room');
});
ok('v4 sections, meters, presets, modes, plucker, warm-up', () => {
  assert.deepStrictEqual(VD.SECTION_TYPES, ['Intro','Verse','Pre-Chorus','Chorus','Bridge / Breakdown','Solo','Final Chorus','Outro']);
  assert.deepStrictEqual(VD.METERS.map(m => m.id), ['4/4','3/4','5/4','6/8','7/8']);
  VD.GENRE_PRESETS.forEach(p => { assert(VD.METERS.find(m => m.id === p.meter)); p.secs.forEach(([t, b]) => { assert(VD.SECTION_TYPES.includes(t), p.id + ' ' + t); assert(b > 0); }); });
  Object.values(VD.FORMS).forEach(f => f.secs.forEach(([t]) => assert(VD.SECTION_TYPES.includes(t), t)));
  assert.deepStrictEqual(VD.MODES.map(m => m.name), ['Natural Minor / Aeolian','Phrygian','Phrygian Dominant','Dorian','Harmonic Minor','Major / Ionian']);
  VD.MODES.forEach(m => assert(VT.SCALES[m.scale] && VT.SCALES[m.scale].iv.length === 7, m.id));
  assert.deepStrictEqual(VD.PLUCK_PRESETS.map(p => p.name.split(' (')[0]), ['Drop C1','Standard D','Standard B','Drop D','Standard E']);
  assert.strictEqual(VD.PLUCK_PRESETS[0].notes[0], 24);   // C1
  assert.strictEqual(VD.WARMUP.length, 4); assert.strictEqual(VD.WARMUP.reduce((a, p) => a + p.secs, 0), 720);
  assert.deepStrictEqual(VT.SCALES.phrygDom.iv, [0,1,4,5,7,8,10]);
});
ok('peak vowel analyzer', () => {
  const v = l => VT.peakVowel(l);
  assert.strictEqual(v('you set me free').vowel, 'EE'); assert.strictEqual(v('you set me free').open, false);
  assert.strictEqual(v('I am losing you').vowel, 'OO');
  assert.strictEqual(v('under the neon light').open, true);
  assert.strictEqual(v('come back home').vowel, 'OH');
  assert.strictEqual(v('singing in the rain').vowel, 'EH');
  assert.strictEqual(v('into the dark').vowel, 'AH');
  assert.strictEqual(v('my baby').vowel, 'EE'); assert.strictEqual(v('hear me cry').open, true);
  assert.strictEqual(v('').open, null);
});
ok('v5 sound bank, tracks and packs are consistent', () => {
  const fs = require('fs'), path = require('path');
  const man = JSON.parse(fs.readFileSync(path.join(__dirname, '../www/sounds/manifest.json'), 'utf8'));
  assert.strictEqual(man.license, 'CC BY 3.0');
  Object.entries(man.instruments).forEach(([id, info]) => {
    assert(VD.SAMPLES[id], 'label for ' + id);
    info.notes.forEach((m, i) => { assert(fs.existsSync(path.join(__dirname, '../www/sounds', id, m + '.mp3')), id + ' ' + m); if (i) assert(m - info.notes[i - 1] <= 3, 'gap ' + id); });
  });
  Object.keys(VD.SAMPLES).forEach(id => assert(man.instruments[id], 'sample in manifest ' + id));
  assert.deepStrictEqual(VD.TRACK_DEFS.map(t => t.id), ['chords', 'pad', 'bass', 'drums', 'lead', 'harmony']);
  VD.TRACK_DEFS.forEach(t => t.options.forEach(o => assert(VD.SYNTHS[o] || VD.SAMPLES[o], t.id + ' ' + o)));
  VD.SOUND_PACKS.forEach(p => VD.TRACK_DEFS.forEach(t => assert(t.options.includes(p.mix[t.id]), p.id + ' ' + t.id)));
  Object.values(VD.STYLE_PACK).concat(Object.values(VD.CAT_PACK)).forEach(id => assert(VD.SOUND_PACKS.find(p => p.id === id), 'pack ' + id));
  Object.keys(VD.SAMPLES).concat(['ks', 'fmkeys', 'synthpad', 'supersaw', 'synthbass', 'analog', 'voice']).forEach(id => assert(Number.isInteger(VD.GM_PROGRAM[id]), 'GM ' + id));
});
ok('v5.1 catalog insights, take-one-back, finishing', () => {
  const VI = require('../www/js/insights.js');
  const P = r => VT.parseRoman(r);
  const mk = (id, tonic, tempo, status, v1, v2, lyr, upd, gold) => ({ id, status, key: { tonic, minor: false }, tempo, groove: 'strum', updated: upd,
    sections: [{ type: 'Verse', prog: v1.map(P), loops: 1, lyrics: lyr, gold: !!gold }, { type: 'Verse', prog: v2.map(P), loops: 1, lyrics: '' }, { type: 'Chorus', prog: ['IV','I','V','vi'].map(P), loops: 2, lyrics: '' }] });
  const songs = [
    mk('a', 7, 76, 'sketch', ['I','V','vi','IV'], ['I','V','vi','IV'], 'midnight highway light\nmidnight in your eyes tonight', 1000, true),
    mk('b', 7, 80, 'demo', ['I','V','vi','IV'], ['I','V','vi','IV'], 'highway of the heart\nwe fall apart', 5000),
    mk('c', 0, 120, 'done', ['vi','IV','I','V'], ['I','V','vi','IV'], 'midnight again', 9000),
    mk('d', 2, 60, 'practice', ['I'], ['I'], '', 100)
  ];
  const r = VI.analyze(songs);
  assert.strictEqual(r.count, 3);                         // practice songs are not part of the catalog read
  assert.strictEqual(r.keys[0][0], 'G major'); assert.strictEqual(r.keys[0][1], 2);
  assert.strictEqual(r.progressions[0][0], 'I–V–vi–IV');
  assert.strictEqual(r.words[0][0], 'midnight');
  assert.strictEqual(r.secondVerse.songs, 3); assert.strictEqual(r.secondVerse.sameChords, 2); assert.strictEqual(r.secondVerse.thinner, 3);
  assert(r.facts.length >= 5 && r.facts.every(f => typeof f === 'string' && f.length > 10));
  assert.strictEqual(r.tempos.avg, 92);
  const back = VI.takeOneBack(songs, 1000 + 86400000 * 3);
  assert.strictEqual(back.song.id, 'a'); assert.strictEqual(back.days, 3);
  const f = VI.finishing(songs[0]);
  assert.deepStrictEqual([f.gold, f.empty, f.vocal], [1, 2, 3]);
  assert.strictEqual(VI.analyze([]).count, 0);
});
ok('v5.1 Stolpe resources are links with attribution, tools data complete', () => {
  assert.strictEqual(VD.STOLPE.resources.length, 5);
  VD.STOLPE.resources.concat(Object.values(VD.STOLPE.articles)).forEach(r => assert(/^https:\/\/(www|write)\.andreastolpe\.com\//.test(r.url), r.url));
  assert.deepStrictEqual(VD.ELEMENTS.map(e => e.id), ['words', 'melody', 'chords', 'groove']);
  VD.ELEMENTS.forEach(e => assert(e.steps.length >= 3 && e.action));
  assert.strictEqual(VD.DONE_GOALS[0][0], ''); assert.strictEqual(VD.START_POINTS.length, 4);
});
console.log('UNIT TESTS PASSED: ' + n);
