// Musician's Kit end-to-end test (v2.1) on a Pixel 7: metronome meters/accents/speed trainer, ear trainer
// scoring, My Songs save/load/reorder, Stage mode, Practice Recorder with a fake microphone (record, count-in
// with groove, playback, delete, persistence across reload). Usage: node scripts/kit-test.cjs
const { chromium, devices } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const os = require('os');
const WWW = path.resolve(__dirname, '../www');
// 3 s 440 Hz WAV as the fake microphone (same as smoke-test.cjs).
const wav = path.join(os.tmpdir(), 'sonic-alchemist-a440.wav');
if (!fs.existsSync(wav)) { const sr = 48000, n = sr * 3, buf = Buffer.alloc(44 + n * 2); buf.write('RIFF', 0); buf.writeUInt32LE(36 + n * 2, 4); buf.write('WAVEfmt ', 8); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(1, 22); buf.writeUInt32LE(sr, 24); buf.writeUInt32LE(sr * 2, 28); buf.writeUInt16LE(2, 32); buf.writeUInt16LE(16, 34); buf.write('data', 36); buf.writeUInt32LE(n * 2, 40); for (let i = 0; i < n; i++) buf.writeInt16LE(Math.round(Math.sin(2 * Math.PI * 440 * i / sr) * 12000), 44 + i * 2); fs.writeFileSync(wav, buf); }
const srv = http.createServer((q, r) => { const p = path.join(WWW, q.url.split('?')[0].replace(/^\/+/, '') || 'index.html'); if (!fs.existsSync(p) || fs.statSync(p).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': p.endsWith('.html') ? 'text/html' : p.endsWith('.js') ? 'text/javascript' : 'application/octet-stream' }); fs.createReadStream(p).pipe(r); }).listen(0, async () => {
  const b = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--use-file-for-fake-audio-capture=' + wav, '--autoplay-policy=no-user-gesture-required'] });
  const c = await b.newContext({ ...devices['Pixel 7'] }); await c.grantPermissions(['microphone']);
  const p = await c.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
  p.on('dialog', (d) => d.accept());
  await p.goto('http://127.0.0.1:' + srv.address().port + '/index.html'); await p.waitForSelector('html.ready'); await p.click('#obSkip');
  const out = {};
  try {
  await p.evaluate(() => go('studio')); out.tools = await p.locator('#toolGrid .tool').count();
  await p.evaluate(() => go('tool', 'metro'));
  await p.click('#metroMeters button[data-b="7"]'); out.acc7 = await p.evaluate(() => S.metro.accents.join(''));
  await p.click('#metroBeats button[data-i="1"]'); out.cycle = await p.evaluate(() => S.metro.accents[1]);
  await p.check('#trOn'); await p.fill('#trFrom', '90'); await p.press('#trFrom', 'Tab'); await p.fill('#trTo', '96'); await p.press('#trTo', 'Tab'); await p.fill('#trEvery', '1'); await p.press('#trEvery', 'Tab'); await p.fill('#trStep', '3'); await p.press('#trStep', 'Tab');
  await p.click('#metroMeters button[data-b="4"][data-u="4"]');
  await p.click('#metroPlay'); await p.waitForTimeout(6200); out.trainerBpm = await p.evaluate(() => S.bpm); out.status = await p.textContent('#trStatus'); out.nowLit = await p.locator('#metroBeats button.now').count();
  await p.click('#metroPlay'); out.metroOff = await p.evaluate(() => !metro.on);
  // ear
  await p.evaluate(() => go('tool', 'ear')); await p.click('#earPlay'); const qid = await p.evaluate(() => ear.q.id);
  await p.click('#earAnswers button[data-id="' + qid + '"]'); out.earRight = await p.evaluate(() => [ear.right, ear.streak, S.ear.best]);
  await p.waitForTimeout(1300); const q2 = await p.evaluate(() => ear.q.id); const wrong = await p.evaluate((q) => EAR_SETS[S.ear.mode][S.ear.level].find((x) => x !== q), q2);
  await p.click('#earAnswers button[data-id="' + wrong + '"]'); out.earWrong = await p.evaluate(() => [ear.total, ear.streak, document.querySelectorAll('#earAnswers .right').length]);
  await p.click('#earMode button[data-v="chord"]'); await p.selectOption('#earLevel', '3'); out.chordBtns = await p.locator('#earAnswers button').count();
  // songs
  await p.evaluate(() => { go('tool', 'harmony'); setRootScale(2, 'dorian'); setBpm(133); });
  await p.evaluate(() => go('tool', 'songs')); await p.fill('#songName', 'Rise Above'); await p.click('#songSave');
  await p.evaluate(() => { setRootScale(4, 'phrygian'); setBpm(90); }); await p.fill('#songName', 'Night Fire'); await p.click('#songSave');
  await p.click('.song >> nth=0 >> button[data-act=load]'); out.loaded = await p.evaluate(() => [S.root, S.scale, S.bpm]);
  await p.click('.song >> nth=1 >> button[data-act=up]'); out.order = await p.evaluate(() => S.songs.map((s) => s.name).join(','));
  await p.click('#gigOpen'); out.stage = [await p.isVisible('#gig'), await p.textContent('#gigTitle'), await p.textContent('#gigKey'), await p.textContent('#gigPos')];
  await p.click('#gigPrev'); out.stage2 = [await p.textContent('#gigTitle'), await p.evaluate(() => S.bpm)];
  await p.click('#gigCount'); await p.waitForTimeout(3000); out.countStopped = await p.evaluate(() => !metro.on);
  await p.click('#gigClose'); out.stageClosed = await p.isHidden('#gig');
  // recorder
  await p.evaluate(() => go('tool', 'record')); await p.uncheck('#recCount');
  await p.click('#recBtn'); await p.waitForTimeout(2500); out.recLevel = await p.evaluate(() => document.getElementById('recLevel').style.width);
  await p.click('#recBtn'); await p.waitForTimeout(1500); out.takes = await p.evaluate(() => S.takes.map((t) => [t.name, t.dur, t.peaks.length, t.mime]));
  await p.click('.take [data-act=play]'); await p.waitForTimeout(800); out.playing = await p.evaluate(() => !!rec.playing && !rec.playing.audio.paused);
  await p.click('.take [data-act=play]');
  // count-in recording with groove
  await p.check('#recCount'); await p.check('#recGroove'); await p.click('#recBtn'); await p.waitForTimeout(600); out.countState = await p.evaluate(() => rec.state);
  await p.waitForTimeout(4500); out.recState2 = await p.evaluate(() => [rec.state, seq.playing, metro.on]); await p.click('#recBtn'); await p.waitForTimeout(3000); out.msg2 = await p.textContent('#recMsg');
  out.takes2 = await p.evaluate(() => S.takes.length);
  await p.click('.take >> nth=0 >> [data-act=del]'); out.afterDel = await p.evaluate(() => S.takes.length);
  // persistence
  await p.evaluate(() => saveNow()); await p.waitForTimeout(300); await p.reload(); await p.waitForSelector('html.ready');
  out.persist = await p.evaluate(() => [S.songs.length, S.takes.length, S.metro.trainer.to, S.ear.best]);
  await p.evaluate(() => go('tool', 'record')); await p.waitForTimeout(300); await p.click('.take [data-act=play]'); await p.waitForTimeout(600); out.playAfterReload = await p.evaluate(() => !!rec.playing);
  out.overflow = await p.evaluate(() => { const r = {}; for (const t of ['metro', 'record', 'ear', 'songs']) { go('tool', t); r[t] = document.documentElement.scrollWidth - innerWidth; } return r; });
  } catch (e) { out.CRASH = e.message.split('\n')[0]; }
  const want = { tools: 11, acc7: '3121211', trainerBpm: 96, metroOff: true, chordBtns: 7, order: 'Night Fire,Rise Above', countStopped: true, stageClosed: true, playing: true, takes2: 2, afterDel: 1, playAfterReload: true };
  const bad = Object.entries(want).filter(([k, v]) => JSON.stringify(out[k]) !== JSON.stringify(v)).map(([k, v]) => k + '=' + JSON.stringify(out[k]) + ' want ' + JSON.stringify(v));
  if (JSON.stringify(out.loaded) !== JSON.stringify([2, 'dorian', 133])) bad.push('loaded ' + JSON.stringify(out.loaded));
  if (JSON.stringify(out.stage) !== JSON.stringify([true, 'Rise Above', 'D Dorian', '2 / 2'])) bad.push('stage ' + JSON.stringify(out.stage));
  if (out.earRight[0] !== 1 || out.earWrong[1] !== 0 || out.earWrong[2] !== 1) bad.push('ear ' + JSON.stringify([out.earRight, out.earWrong]));
  if (Object.values(out.overflow || {}).some((v) => v > 1)) bad.push('sideways scroll ' + JSON.stringify(out.overflow));
  if (out.CRASH) bad.push('crash ' + out.CRASH);
  if (errs.length) bad.push('page errors ' + errs.join('; '));
  console.log(JSON.stringify(out));
  console.log(bad.length ? 'KIT TEST FAILED\n  ' + bad.join('\n  ') : 'KIT TEST PASSED (metronome, speed trainer, ear trainer, songs, stage mode, recorder)');
  await b.close(); srv.close(); process.exit(bad.length ? 1 : 0);
});
