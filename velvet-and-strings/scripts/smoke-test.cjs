// End-to-end smoke test for Velvet & Strings 3.0 (Playwright + Chromium with a fake microphone).
// Serves www/ over HTTP, drives every tab and the main features, checks for errors and writes screenshots/.
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const WWW = path.resolve(__dirname, '../www'), SHOTS = path.resolve(__dirname, '../screenshots');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png' };

const server = http.createServer((req, res) => {
  const p = path.join(WWW, decodeURIComponent(req.url.split('?')[0]).replace(/\/$/, '/index.html'));
  if (!p.startsWith(WWW) || !fs.existsSync(p)) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream' }); fs.createReadStream(p).pipe(res);
});

(async () => {
  await new Promise(r => server.listen(0, r));
  const url = 'http://localhost:' + server.address().port + '/';
  fs.mkdirSync(SHOTS, { recursive: true });
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] });
  const errors = [];
  const ctx = await browser.newContext({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, hasTouch: true, permissions: ['microphone'], acceptDownloads: true });
  const page = await ctx.newPage();
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  const downloads = []; page.on('download', d => downloads.push(d));
  await page.goto(url);
  await page.waitForFunction(() => window.App && document.querySelector('.view.on'));

  const r = await page.evaluate(async () => {
    const App = window.App, out = { issues: [] }, $ = id => document.getElementById(id);
    const wait = ms => new Promise(res => setTimeout(res, ms));
    const click = (sel, txt) => { const els = [...document.querySelectorAll(sel)]; const e = txt ? els.find(x => x.textContent.trim().startsWith(txt)) : els[0]; if (!e) throw new Error('missing ' + sel + ' ' + (txt || '')); e.click(); return e; };
    const tab = v => click('#tabs [data-v="' + v + '"]');
    const check = (cond, msg) => { if (!cond) out.issues.push(msg); };
    const song = () => App.S.song;

    // ---- Styles ----
    tab('styles');
    out.styles = document.querySelectorAll('.sty').length;
    click('.sty', 'Roy Orbison'); await wait(50);
    check(document.getElementById('sheet').classList.contains('on'), 'style sheet');
    click('#sheetBody .btn', 'New song in this style'); await wait(50);
    out.afterNew = { view: document.querySelector('.view.on').id, style: song().styleId, sections: song().sections.length };

    // ---- Studio: chord editing ----
    const s0 = song().sections[1];
    out.verse = s0.prog.map(c => App.T.symOf(c, song().key)).join(' ');
    click('#secChips .chip', '2 '); await wait(20);
    const chord = document.querySelectorAll('#strip .ch:not(.add)')[1];
    chord.click(); chord.click(); await wait(30);
    check(document.querySelector('#sheetBody h3'), 'chord editor opened');
    click('#sheetBody .pal button', 'Bb'); await wait(20);
    click('#sheetBody .chip', 'maj7'); await wait(20);
    click('#sheetBody .btn', 'Save'); await wait(30);
    out.edited = App.T.symOf(song().sections[1].prog[1], song().key);
    click('#undoBtn'); await wait(20);
    out.undone = App.T.symOf(song().sections[1].prog[1], song().key);
    // add chord
    click('#strip .ch.add'); await wait(20); click('#sheetBody .pal button', 'Em'); click('#sheetBody .btn', 'Add chord'); await wait(20);
    out.lenAfterAdd = song().sections[1].prog.length;
    // instruments
    for (const t of ['Chord', 'Tab', 'Piano', 'Voices', 'Tuner']) { click('#instSeg button', t); await wait(20); check($('instPanel').children.length > 0, 'inst ' + t); }
    click('#instSeg button', 'Chord'); click('#instPanel .btn', '›'); await wait(20);
    out.voicingLabel = document.querySelector('#instPanel .vnav span').textContent;
    // library + twist + key
    click('#studioActions .btn', '▤ Library'); await wait(30);
    out.libItems = document.querySelectorAll('#sheetBody .libitem').length;
    [...document.querySelectorAll('#sheetBody .libitem')].find(x => x.textContent.includes('Andalusian')).querySelector('.btn.gold').click(); await wait(30);
    out.andalusian = song().sections[1].prog.map(c => App.T.roman(c)).join(' ');
    click('#studioActions .btn', '↯ Twist'); click('#sheetBody .libitem', 'Secondary'); await wait(20);
    out.secondaryLen = song().sections[1].prog.length;
    const k0 = $('keyPill').textContent; click('#studioActions .btn', 'Key +'); out.keyChange = k0 + ' -> ' + $('keyPill').textContent; click('#studioActions .btn', 'Key −');
    // grooves & playback
    for (const g of ['Arpeggio', 'Strummed', 'Lush', '6/8', 'Boom', 'Blues']) { click('#grooveChips .chip', g); App.playLoop(); for (let k = 0; k < 60 && !App.A.playing; k++) await wait(100); await wait(150); check(App.A.playing, 'playing ' + g); App.stopAll(); }
    click('#grooveChips .chip', 'Strummed');
    for (const d of ['Ballad', 'Four', 'Half', 'Shuffle', 'Train']) click('#drumChips .chip', d);
    for (const v of ['Off', 'Lead', 'Harmony', 'Choir']) click('#voiceSeg button', v);
    click('#countTog'); click('#metroTog'); App.playLoop(); for (let k = 0; k < 60 && !App.A.playing; k++) await wait(100); await wait(300); App.stopAll(); click('#countTog'); click('#metroTog');
    click('#instrSeg button', 'Ukulele'); await wait(20); out.uke = document.querySelector('#instPanel svg') !== null; click('#instrSeg button', 'Guitar');
    click('#capoUp'); out.capoKey = $('keyPill').textContent; click('#capoDn');
    // tuner with fake mic
    click('#instSeg button', 'Tuner'); click('#instPanel .btn', '🎤'); await wait(1500);
    out.tuner = $('tNote') ? $('tNote').textContent : 'none';
    click('#instPanel .btn', 'Stop'); click('#instSeg button', 'Chord');

    // ---- Write ----
    tab('write');
    $('songTitle').value = 'Midnight Rose'; $('songTitle').dispatchEvent(new Event('input'));
    click('#sections .sec .nm', 'Verse'); await wait(20);
    const ta = document.querySelector('.sec.open .lyrwrap textarea');
    ta.dispatchEvent(new Event('focus')); ta.value = 'I saw your face tonight\nunder the neon light'; ta.dispatchEvent(new Event('input')); await wait(20);
    out.gutter = document.querySelector('.sec.open .gutter').textContent.replace(/\s+/g, ' ').trim();
    click('#rhymeWords button'); await wait(20);
    out.lyric = song().sections.find(x => x.lyrics).lyrics.split('\n').pop();
    click('#addBtn'); out.secCount = song().sections.length;
    click('#formBtn'); click('#sheetBody .libitem', '12-bar'); await wait(30);
    out.blues = song().sections.map(x => x.type).join(',') + ' | ' + song().sections[1].prog.length + ' bars';
    out.lyricKept = song().sections.some(x => x.lyrics.includes('neon'));
    App.playSong(); for (let k = 0; k < 60 && !App.A.playing; k++) await wait(100); await wait(300); out.songPlay = App.A.playing && App.S.mode === 'song'; App.stopAll();
    click('#perfBtn'); out.stage = $('perf').classList.contains('on') && $('perfBody').textContent.includes('neon'); App.handleBack();

    // ---- Learn ----
    tab('learn');
    for (const t of ['Path', 'Fretboard', 'Trainer', 'Ear', 'Quiz', 'Guide']) { click('#learnTabs .chip', t); await wait(30); check($('learnBody').children.length > 0, 'learn ' + t); }
    click('#learnTabs .chip', 'Path'); click('.lvl .hd'); await wait(20);
    out.levels = document.querySelectorAll('.lvl').length;
    click('.lvl.open .task .btn', 'Load'); await wait(100);
    out.practice = song().status + ' ' + (song().tags || []).join(',') + ' playing=' + App.A.playing; App.stopAll();
    tab('learn'); click('#learnTabs .chip', 'Fretboard'); click('#learnBody .seg button', 'Scale'); await wait(20);
    out.scaleDots = document.querySelectorAll('#learnBody .neck circle[r="11"]').length;
    click('#learnBody .seg button', 'Note quiz'); await wait(20); click('.notes12 .btn'); await wait(50);
    out.fretQuiz = document.querySelector('#learnBody .score').textContent;
    click('#learnTabs .chip', 'Trainer'); await wait(20);
    click('#learnBody .big'); await wait(30); click('#learnBody .big'); click('#learnBody .big'); click('#learnBody .big');
    out.drill = document.querySelector('#learnBody .big').firstChild.textContent;
    click('#learnBody .btn', 'Stop');
    click('#learnTabs .chip', 'Ear'); click('#learnBody .big'); await wait(50); click('#learnBody .answers .btn'); await wait(20);
    out.ear = document.querySelector('#learnBody .score').textContent;
    click('#learnTabs .chip', 'Quiz'); click('#learnBody .answers .btn'); await wait(20);
    out.quiz = document.querySelector('#learnBody .score').textContent + ' | ' + document.querySelector('.qcard').textContent.slice(0, 60);
    click('#learnTabs .chip', 'Guide'); out.guide = document.querySelectorAll('.guide details').length;

    // ---- Library ----
    tab('library');
    out.goal = document.querySelector('#goalCard b').textContent;
    click('#quickBtn'); await wait(30); out.quick = song().title + ' / ' + song().sections.length + ' sections';
    tab('library'); click('#challengeBtn'); await wait(20); click('#sheetBody .btn', 'Accept'); await wait(30);
    out.challenge = (song().challenge || '').slice(0, 80);
    tab('library');
    out.songs = App.songs.length;
    // voice memo with fake mic
    click('#recBtn'); await wait(1300); click('#recBtn'); await wait(600);
    tab('library'); await wait(300);
    out.memos = document.querySelectorAll('#memoList .memo').length;
    // ---- Live (v4) ----
    tab('live'); const L = App.live, chip = t => click('#liveTabs .chip', t);
    chip('Readiness'); await wait(20);
    out.ready0 = document.querySelector('.readyscore').textContent;
    click('#liveBody .pane-a .rmain'); await wait(20);
    out.ready1 = document.querySelector('.readyscore').textContent + ' ' + localStorage.getItem('velvet_readiness_v4');
    out.tapTarget = Math.round(document.querySelector('#liveBody .rmain').getBoundingClientRect().height);
    click('#liveBody .tog', 'Hide'); await wait(20); out.hidden = document.querySelectorAll('#liveBody .pane-a .rcard').length;
    click('#liveBody .tog', 'Hiding'); click('#liveBody .btn', 'Reset All'); await wait(20); click('#sheetBody .btn.rose'); await wait(20);
    out.readyReset = document.querySelector('.readyscore').textContent;
    chip('Tuner'); click('#liveBody .seg button', '432'); out.a4 = App.A.a4;
    click('#liveBody .chip', 'Drop C1'); out.dropC1 = document.querySelector('#liveBody .tuner button b').textContent;
    click('#liveBody .tuner button'); click('#liveBody .btn', '🎤'); await wait(1600);
    out.liveTuner = document.getElementById('lvNote').textContent; click('#liveBody .btn', '■'); click('#liveBody .seg button', '440');
    chip('Warm-up'); click('#liveBody .btn', '▶ Start'); await wait(300); out.warmRunning = L.LV.warm.running;
    click('#liveBody .btn', 'Skip'); click('#liveBody .btn', 'Skip'); await wait(50); out.warmPhase = L.LV.warm.phase;
    click('#liveBody .btn', 'Skip'); await wait(30); click('#liveBody .btn', 'Skip'); await wait(50); out.warmDone = !!L.R.checked[4] && !L.LV.warm.running;
    click('#liveBody .btn', 'Reset');
    chip('Groove'); for (const m of ['3/4', '5/4', '6/8', '7/8']) { click('#liveBody .seg button', m); await wait(10); check(document.querySelectorAll('#leds i').length === +m[0], 'leds ' + m); }
    click('#liveBody .seg button', '4/4');
    for (const k of ['Half', 'Precision', 'Heavy']) click('#liveBody .chip', k);
    click('#liveBody .seg button', '3 Play'); out.mute = [0, 1, 2, 3, 4, 7].map(b => L.muted(b) ? 'M' : 'P').join('');
    L.LV.g.bpm = 240; click('#liveBody .gbig'); await wait(700);
    out.grooveOn = L.LV.g.on + ' leds=' + document.querySelectorAll('#leds i.on').length + ' ' + document.getElementById('gBar').textContent;
    chip('Harmony'); const ms = document.querySelector('#liveBody select.grow'); ms.value = 'phrygDom'; ms.dispatchEvent(new Event('change')); await wait(20);
    out.harm = [...document.querySelectorAll('#liveBody .mini b')].map(b => b.textContent).join(' ') + ' | ' + [...document.querySelectorAll('#liveBody .degrees i')].map(i => i.textContent).join(' ');
    click('#liveBody .btn', 'Loop →'); out.harmLoop = App.S.song.sections[App.S.sec].prog.map(c => App.T.roman(c)).join(' ');
    chip('Song map'); click('#liveBody .chip', 'Metal'); await wait(20); click('#sheetBody .btn', 'Apply preset'); await wait(30); chip('Song map'); await wait(20);
    out.map = App.S.song.sections.map(x => x.type + ':' + L.secBars(x)).join(',') + ' | ' + document.getElementById('mapDur').textContent;
    click('#liveBody .maprow.edit .step button:last-child'); out.barsPlus = L.secBars(App.S.song.sections[0]);
    const lb = document.querySelector('#liveBody textarea.lyrbox'); lb.value = 'you set me free\nunder the neon light\nI am losing you'; lb.dispatchEvent(new Event('input')); await wait(20);
    out.vowels = [...document.querySelectorAll('#liveBody .vbadge')].map(b => b.textContent + (b.classList.contains('closed') ? '!' : '')).join(' ');
    chip('Spectrum'); click('#liveBody .btn', '🎤'); await wait(900);
    out.spec = [0, 1, 2].map(i => document.getElementById('band' + i).textContent).join(' / ') + ' | ' + document.getElementById('specHint').textContent;
    click('#liveBody .btn', '■');
    click('#awakeBtn'); out.awake = document.getElementById('awakeBtn').textContent + ' ' + localStorage.getItem('vs3_awake'); click('#awakeBtn');
    chip('Groove');
    // ---- v5.1: finishing tools, four elements, catalog, resources ----
    tab('write'); await wait(20);
    out.finishCard = !!document.querySelector('#sections .finish');
    const dg = document.querySelector('#sections .finish select'); dg.value = 'live'; dg.dispatchEvent(new Event('change')); await wait(20);
    out.doneGoal = App.S.song.doneGoal;
    document.querySelector('#sections .sec .goldstar').click(); await wait(20);
    out.gold = App.S.song.sections.filter(x => x.gold).length + ' ' + (document.querySelector('#sections .finish p.small') || {}).textContent;
    click('#sections .finish .btn', '🧭'); await wait(30);
    out.elements = document.querySelectorAll('#sheetBody details.elem').length;
    const chordsEl = [...document.querySelectorAll('#sheetBody details.elem')].find(d => d.textContent.includes('Chords'));
    chordsEl.open = true; chordsEl.querySelector('.btn').click();
    for (let k = 0; k < 60 && !App.A.playing; k++) await wait(100);
    out.slowLoop = App.A.playing + ' view=' + App.S.view + ' tempo=' + App.A.tempo + '/' + App.S.song.tempo; App.stopAll();
    tab('write'); click('#sections .finish .btn', '✓ Call it done'); out.calledDone = App.S.song.status;
    tab('library'); await wait(50);
    out.catalogCard = !!document.getElementById('catalogCard');
    click('#catalogCard .btn', 'Read'); await wait(50);
    out.catalogFacts = [...document.querySelectorAll('#sheetBody ul.facts li')].map(l => l.textContent).slice(0, 4).join(' | ');
    App.closeSheet();
    tab('learn'); click('#learnTabs .chip', 'Guide'); await wait(30);
    out.resources = [...document.querySelectorAll('#learnBody .resitem b')].map(b => b.textContent).join(' / ');
    const opened = []; const ow = window.open; window.open = (u) => { opened.push(u); return null; };
    document.querySelector('#learnBody .resitem').click(); window.open = ow;
    out.opened = opened.join(',');
    out.startPoints = document.querySelectorAll('#learnBody .startpt').length;
    // ---- v5 mixer & sound banks ----
    tab('studio');
    const bank = await App.A.loadBank('strings');
    out.bank = bank.notes.length + ' notes, durations ' + [...bank.buf.values()].slice(0, 3).map(b => b.duration.toFixed(2)).join('/') + 's';
    out.strips = document.querySelectorAll('#mixerCard .strip-ch').length;
    click('#mixerCard .chip', 'Orchestral'); await wait(20);
    out.pack = App.S.song.mix.pack + ':' + ['chords', 'pad', 'bass', 'drums', 'lead', 'harmony'].map(t => App.S.song.mix[t].inst).join(',');
    App.playLoop(); await wait(2500); out.sampledPlay = App.A.playing + ' piano=' + !!(App.A.banks.piano && App.A.banks.piano.ready) + ' strings=' + !!(App.A.banks.strings && App.A.banks.strings.ready);
    App.stopAll();
    const firstSel = document.querySelector('#mixerCard .strip-ch select'); firstSel.value = 'fmkeys'; firstSel.dispatchEvent(new Event('change')); await wait(50);
    out.instChange = App.S.song.mix.chords.inst + ' pack=' + JSON.stringify(App.S.song.mix.pack);
    document.querySelectorAll('#mixerCard .strip-ch')[1].querySelector('.ms.solo').click(); out.solo = ['chords','pad'].filter(t => App.S.song.mix[t].solo).join(','); document.querySelectorAll('#mixerCard .strip-ch')[1].querySelector('.ms.solo').click();
    click('#mixerCard .seg button', 'Cathedral'); out.space = App.A.spaceName;
    for (const pk of ['Synthwave', 'Gospel', 'Blues', 'Nylon']) { click('#mixerCard .chip', pk); App.playLoop(); for (let k = 0; k < 60 && !App.A.playing; k++) await wait(100); await wait(400); check(App.A.playing, 'pack play ' + pk); App.stopAll(); }
    click('#mixerCard .chip', 'Orchestral'); await wait(20);
    await App.bounceWav('section'); await wait(300);
    out.bounce = App.lastBounce ? App.lastBounce.name + ' ' + App.lastBounce.size : 'none';
    out.sheet = App.songSheet().split('\n').slice(0, 30).join('\n');
    out.chordpro = App.chordPro().split('\n').slice(0, 12).join('\n');
    return out;
  });

  // MIDI export through the real button path (browser falls back to a download)
  const dl = page.waitForEvent('download', { timeout: 5000 }).catch(() => null);
  await page.evaluate(() => window.App.exportMidi(window.App.S.song));
  const d = await dl; let midiBytes = 0;
  if (d) { const p = await d.path(); midiBytes = fs.statSync(p).size; r.midiHeader = fs.readFileSync(p).slice(0, 4).toString(); }
  r.midiBytes = midiBytes;
  if (d) { const mb = fs.readFileSync(await d.path()); r.midiPiano = mb.includes(Buffer.from([0x00, 0xc0, 0x00])); }   // chords channel carries GM program 0 (Grand Piano) from the Orchestral pack
  // inspect the bounced WAV: RIFF header and real (non-silent) audio
  const wavDl = downloads.find(x => /\.wav$/.test(x.suggestedFilename()));
  if (wavDl) {
    const wb = fs.readFileSync(await wavDl.path());
    let peak = 0; for (let i = 44; i < wb.length - 1; i += 2) peak = Math.max(peak, Math.abs(wb.readInt16LE(i)));
    r.wav = { header: wb.slice(0, 4).toString() + '/' + wb.slice(8, 12).toString(), channels: wb.readUInt16LE(22), rate: wb.readUInt32LE(24), seconds: +((wb.length - 44) / (wb.readUInt32LE(28))).toFixed(1), peak: +(peak / 32768).toFixed(3) };
  }
  console.log('wav:', JSON.stringify(r.wav), 'midi programs follow mixer:', r.midiPiano);

  const { sheet, chordpro, ...summary } = r;
  console.log(JSON.stringify(summary, null, 1));
  console.log('--- song sheet ---\n' + sheet + '\n--- chordpro ---\n' + chordpro);

  // foldable: widen to an unfolded width while the groove keeps playing; layout must split into two columns without stopping audio
  await page.screenshot({ path: path.join(SHOTS, 'live-groove.png') });
  await page.setViewportSize({ width: 900, height: 760 }); await page.waitForTimeout(400);
  r.fold = await page.evaluate(() => ({ cols: (() => { const a = document.querySelector('#liveBody .pane-a').getBoundingClientRect(), b = document.querySelector('#liveBody .pane-b').getBoundingClientRect(); return b.left >= a.right - 1 && Math.abs(a.top - b.top) < 5 ? 2 : 1; })(), companion: getComputedStyle(document.querySelector('#liveBody .companion')).display, grooveStillOn: window.App.live.LV.g.on }));
  await page.screenshot({ path: path.join(SHOTS, 'fold-live.png') });
  await page.evaluate(() => document.querySelector('#tabs [data-v="studio"]').click()); await page.waitForTimeout(250);
  await page.screenshot({ path: path.join(SHOTS, 'fold-studio.png') });
  await page.evaluate(() => window.App.live.gStop());
  await page.setViewportSize({ width: 393, height: 852 }); await page.waitForTimeout(200);
  for (const sub of ['Readiness', 'Song map', 'Spectrum', 'Warm-up']) {
    await page.evaluate(sub => { window.App.closeSheet(); document.querySelector('#tabs [data-v="live"]').click(); [...document.querySelectorAll('#liveTabs .chip')].find(c => c.textContent === sub).click(); window.scrollTo(0, 0); }, sub);
    await page.waitForTimeout(250); await page.screenshot({ path: path.join(SHOTS, 'live-' + sub.toLowerCase().replace(/[^a-z]+/g, '-') + '.png') });
  }

  // screenshots
  for (const v of ['styles', 'studio', 'write', 'learn', 'library']) {
    await page.evaluate(v => { window.App.closeSheet(); document.querySelector('#tabs [data-v="' + v + '"]').click(); window.scrollTo(0, 0); }, v);
    if (v === 'learn') await page.evaluate(() => { [...document.querySelectorAll('#learnTabs .chip')].find(c => c.textContent === 'Path').click(); });
    if (v === 'write') await page.evaluate(() => { const n = document.querySelectorAll('#sections .sec .nm')[1]; if (n) n.click(); });
    await page.waitForTimeout(250);
    await page.screenshot({ path: path.join(SHOTS, v + '.png') });
  }
  await page.evaluate(() => { window.App.closeSheet(); document.querySelector('#tabs [data-v="learn"]').click(); [...document.querySelectorAll('#learnTabs .chip')].find(c => c.textContent === 'Guide').click(); window.scrollTo(0, 0); });
  await page.waitForTimeout(250); await page.screenshot({ path: path.join(SHOTS, 'resources.png') });
  await page.evaluate(() => { document.querySelector('#tabs [data-v="write"]').click(); window.scrollTo(0, 0); });
  await page.waitForTimeout(250); await page.screenshot({ path: path.join(SHOTS, 'finish.png') });
  await page.evaluate(() => window.App.elementSheet()); await page.waitForTimeout(300); await page.screenshot({ path: path.join(SHOTS, 'elements.png') });
  await page.evaluate(() => { window.App.closeSheet(); window.App.catalogSheet(); }); await page.waitForTimeout(300); await page.screenshot({ path: path.join(SHOTS, 'catalog.png') });
  await page.evaluate(() => { window.App.closeSheet(); document.querySelector('#tabs [data-v="studio"]').click(); });
  await page.waitForTimeout(200);
  await page.evaluate(() => { const m = document.getElementById('mixerCard'); window.scrollTo(0, m.getBoundingClientRect().top + window.scrollY - 70); });
  await page.waitForTimeout(250); await page.screenshot({ path: path.join(SHOTS, 'mixer.png') });
  await page.evaluate(() => { window.scrollTo(0, 0); const c = document.querySelector('#strip .ch:not(.add)'); c.click(); c.click(); });
  await page.waitForTimeout(250); await page.screenshot({ path: path.join(SHOTS, 'chord-editor.png') });
  await page.evaluate(() => { window.App.closeSheet(); document.querySelector('#tabs [data-v="learn"]').click(); [...document.querySelectorAll('#learnTabs .chip')].find(c => c.textContent === 'Fretboard').click(); });
  await page.waitForTimeout(250); await page.screenshot({ path: path.join(SHOTS, 'fretboard.png') });

  // migration from 2.x storage in a fresh context
  const ctx2 = await browser.newContext();
  const p2 = await ctx2.newPage(); p2.on('pageerror', e => errors.push('migrate: ' + e.message));
  await p2.addInitScript(() => { if (!localStorage.getItem('seeded')) { localStorage.clear(); localStorage.setItem('seeded', '1'); localStorage.setItem('vs2_songs', JSON.stringify([{ id: 'old1', title: 'Old Flame', styleId: 'orbison', tuning: 'std', capo: 0, twist: 'orig', groove: 'pad', voice: 'lead', tempo: 78, updated: 1, sections: [{ type: 'Verse', loops: 2, intensity: 50, notes: 'soft', lyrics: 'old words' }, { type: 'Bridge (Twist)', loops: 1, intensity: 60, notes: '', lyrics: '' }] }])); } });
  await p2.goto(url); await p2.waitForFunction(() => window.App);
  r.migrated = await p2.evaluate(() => { const s = window.App.S.song; return s.title + ' | ' + s.styleId + ' | ' + s.sections.map(x => x.type + ':' + x.prog.map(c => window.App.T.symOf(c, s.key)).join(' ')).join(' / ') + ' | ' + s.sections[0].lyrics; });
  console.log('migrated:', r.migrated);
  const ctx3 = await browser.newContext(); const p3 = await ctx3.newPage(); p3.on('pageerror', e => errors.push('v3 migrate: ' + e.message));
  await p3.addInitScript(() => { if (!localStorage.getItem('seeded')) { localStorage.clear(); localStorage.setItem('seeded', '1');
    localStorage.setItem('vs3_songs', JSON.stringify([{ id: 's3', title: 'V3 Song', styleId: 'elvis', key: { tonic: 0, minor: false }, sections: [{ type: 'Bridge (Twist)', prog: [{ r: 5, q: 'm', b: null, d: 1 }], loops: 1, intensity: 60, notes: '', lyrics: 'bridge words' }, { type: 'Climactic Chorus', prog: [{ r: 0, q: '', b: null, d: 2 }], loops: 2, intensity: 100, notes: '', lyrics: '' }] }]));
    localStorage.setItem('velvet_readiness_v4', '{"v":3,"checked":[1,2]}'); localStorage.setItem('velvet_readiness', 'garbage{'); } });
  await p3.goto(url); await p3.waitForFunction(() => window.App && window.App.live);
  r.v3 = await p3.evaluate(() => { document.querySelector('#tabs [data-v="live"]').click(); return window.App.S.song.sections.map(x => x.type).join(',') + ' | ' + document.querySelector('.readyscore').textContent + ' | mix=' + window.App.S.song.mix.pack; });
  console.log('v3 data:', r.v3, '| fold:', JSON.stringify(r.fold));

  await browser.close(); server.close();
  const fail = errors.length || r.issues.length || r.styles !== 26 || !r.songPlay || !r.stage || r.memos < 1 || r.midiHeader !== 'MThd' || !/Old Flame \| orbison/.test(r.migrated) || r.undone === r.edited
    || r.ready1.indexOf('1 / 6 Ready') !== 0 || r.readyReset !== '0 / 6 Ready' || r.tapTarget < 48 || !r.warmDone || r.fold.cols !== 2 || !r.fold.grooveStillOn
    || r.v3 !== 'Bridge / Breakdown,Final Chorus | 0 / 6 Ready | mix=classic' || !r.wav || r.wav.header !== 'RIFF/WAVE' || r.wav.peak < 0.02 || !r.midiPiano || r.strips !== 7 || r.solo !== 'pad' || r.elements !== 4 || r.doneGoal !== 'live' || r.calledDone !== 'done' || !/andreastolpe\.com\/assessment|write\.andreastolpe\.com\/assessment/.test(r.opened) || !r.catalogFacts || !/true view=studio/.test(r.slowLoop) || !/Hz/.test(r.liveTuner) || !/dB/.test(r.spec) || !/^Awake: ON true/.test(r.awake);
  if (fail) { console.error('FAIL', errors, r.issues); process.exit(1); }
  console.log('SMOKE TEST PASSED');
})().catch(e => { console.error(e); server.close(); process.exit(1); });
