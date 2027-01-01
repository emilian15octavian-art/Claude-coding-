/* Velvet & Strings Studio — catalog insights (no DOM). "Read the catalog instead of grading it": find what repeats
   across many songs (keys, tempos, grooves, progressions, words, rhyme sounds, second-verse habits), and pick an older
   near-miss worth taking back. Inspired by Andrea Stolpe's free article "The Catalog You Build While Nobody's Watching". */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./theory.js'));
  else root.VI = factory(root.VT);
})(typeof self !== 'undefined' ? self : this, function (VT) {
  'use strict';
  const STOP = new Set(('a an the and or but if so of to in on at by for with from into onto up down out over under than then ' +
    'i me my mine you your yours we us our he him his she her they them their it its this that these those is am are was were be been ' +
    'being do does did have has had will would can could should shall may might must not no yes oh ooh yeah la na hey just ' +
    'all any some what when where who why how there here as like get got go going gonna wanna let lets im youre its dont cant wont ' +
    'aint ill id ive youve youll theyre theres thats whats one two more most much many very too also back again still ever never now').split(/\s+/));
  const count = arr => { const m = new Map(); arr.forEach(x => m.set(x, (m.get(x) || 0) + 1)); return [...m.entries()].sort((a, b) => b[1] - a[1]); };
  const pct = (n, d) => d ? Math.round(100 * n / d) : 0;
  const bars = s => s.sections.reduce((a, x) => a + (x.loops || 1) * (x.prog || []).reduce((b, c) => b + (c.d || 1), 0), 0);
  const progKey = prog => (prog || []).slice(0, 4).map(c => VT.roman(c)).join('–');

  function analyze(songs) {
    const list = (songs || []).filter(s => s && s.status !== 'practice' && Array.isArray(s.sections));
    const n = list.length;
    const out = { count: n, facts: [], keys: [], tempos: null, grooves: [], progressions: [], words: [], rhymes: [], firstChord: [], bars: 0, secondVerse: null, gold: 0 };
    if (!n) return out;
    out.keys = count(list.map(s => VT.keyName(s.key))).slice(0, 5);
    const tempos = list.map(s => s.tempo).filter(Number.isFinite);
    const avg = tempos.reduce((a, b) => a + b, 0) / tempos.length;
    out.tempos = { avg: Math.round(avg), min: Math.min(...tempos), max: Math.max(...tempos), slow: tempos.filter(t => t < 75).length, mid: tempos.filter(t => t >= 75 && t <= 100).length, up: tempos.filter(t => t > 100).length };
    out.grooves = count(list.map(s => s.groove)).slice(0, 4);
    const progs = [];
    list.forEach(s => { const seen = new Set(); s.sections.forEach(x => { const k = progKey(x.prog); if (k && !seen.has(k)) { seen.add(k); progs.push(k); } }); });
    out.progressions = count(progs).filter(([, c]) => c > 1).slice(0, 5);
    out.firstChord = count(list.map(s => { const x = s.sections.find(y => (y.prog || []).length); return x ? VT.roman(x.prog[0]) : ''; }).filter(Boolean)).slice(0, 3);
    out.bars = Math.round(list.reduce((a, s) => a + bars(s), 0) / n);
    // words and rhyme sounds across every lyric
    const words = [], rhymes = [];
    list.forEach(s => s.sections.forEach(x => {
      const lines = String(x.lyrics || '').split('\n').filter(l => l.trim());
      lines.forEach(l => { const k = VT.rhymeKey(l); if (k) rhymes.push(k); });
      String(x.lyrics || '').toLowerCase().replace(/[^a-z\s']/g, ' ').replace(/'/g, '').split(/\s+/).forEach(w => { if (w.length > 2 && !STOP.has(w)) words.push(w); });
    }));
    out.words = count(words).filter(([, c]) => c > 1).slice(0, 12);
    out.rhymes = count(rhymes).filter(([, c]) => c > 2).slice(0, 6);
    // second-verse habit: same chords as verse 1? fewer lyric lines?
    let pairs = 0, sameChords = 0, thinner = 0;
    list.forEach(s => {
      const v = s.sections.filter(x => x.type === 'Verse'); if (v.length < 2) return;
      pairs++;
      if (progKey(v[0].prog) === progKey(v[1].prog)) sameChords++;
      const l1 = String(v[0].lyrics || '').split('\n').filter(l => l.trim()).length, l2 = String(v[1].lyrics || '').split('\n').filter(l => l.trim()).length;
      if (l1 > 0 && l2 < l1) thinner++;
    });
    out.secondVerse = { songs: pairs, sameChords, thinner };
    out.gold = list.reduce((a, s) => a + s.sections.filter(x => x.gold).length, 0);
    // plain-language observations
    const F = out.facts;
    if (out.keys[0] && n >= 3) F.push(pct(out.keys[0][1], n) + '% of your songs are in ' + out.keys[0][0] + '.');
    F.push('Average tempo ' + out.tempos.avg + ' BPM (range ' + out.tempos.min + '–' + out.tempos.max + '); ' + pct(out.tempos.slow, n) + '% slow, ' + pct(out.tempos.up, n) + '% upbeat.');
    if (out.progressions[0]) F.push('Your most repeated progression is ' + out.progressions[0][0] + ' (in ' + out.progressions[0][1] + ' songs).');
    if (out.firstChord[0] && n >= 3) F.push(pct(out.firstChord[0][1], n) + '% of songs open on ' + out.firstChord[0][0] + '.');
    if (out.words[0]) F.push('Words you reach for most: ' + out.words.slice(0, 5).map(w => '“' + w[0] + '” ×' + w[1]).join(', ') + '.');
    if (out.rhymes[0]) F.push('Rhyme sound you lean on: “-' + out.rhymes[0][0] + '” (' + out.rhymes[0][1] + ' line endings).');
    if (pairs >= 2) F.push('In ' + pct(sameChords, pairs) + '% of songs verse 2 reuses verse 1\u2019s chords' + (thinner ? '; in ' + thinner + ' the second verse has fewer lines than the first' : '') + '.');
    F.push('Average length ' + out.bars + ' bars across ' + n + ' song' + (n === 1 ? '' : 's') + '.');
    return out;
  }

  /* an older song that was always close: a sketch or demo with real material, the one untouched longest */
  function takeOneBack(songs, now) {
    now = now || Date.now();
    const cands = (songs || []).filter(s => (s.status === 'sketch' || s.status === 'demo') && s.sections && s.sections.some(x => String(x.lyrics || '').trim() || x.gold));
    if (!cands.length) return null;
    cands.sort((a, b) => (a.updated || 0) - (b.updated || 0));
    const s = cands[0];
    return { song: s, days: Math.max(0, Math.round((now - (s.updated || now)) / 86400000)) };
  }

  /* the finishing picture for one song: gold vs unfinished sections */
  function finishing(song) {
    const secs = song.sections || [];
    const gold = secs.filter(x => x.gold), vocal = secs.filter(x => !['Intro', 'Outro', 'Solo'].includes(x.type));
    const empty = vocal.filter(x => !String(x.lyrics || '').trim());
    return { gold: gold.length, empty: empty.length, vocal: vocal.length, emptyTypes: [...new Set(empty.map(x => x.type))] };
  }

  return { analyze, takeOneBack, finishing, STOP };
});
