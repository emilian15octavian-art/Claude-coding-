// Smoke test for v2: serves www/ on localhost and drives Chromium twice (desktop browser, then a Pixel 7
// with a fake Capacitor bridge). Fails on console errors, missing element ids, outside network requests,
// sideways scrolling on the phone, or any broken flow (onboarding, tabs, tools, chapters, play bar,
// quiz, tuner worker with a fake 440 Hz microphone, sampled sounds, v1 data migration, native hooks).
const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { chromium, devices } = require('playwright');

const WWW = path.resolve(__dirname, '../www');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.mp3': 'audio/mpeg', '.png': 'image/png' };
let failed = false;
const fail = (m) => { failed = true; console.error('FAIL:', m); };
const ok = (m) => console.log('  ok', m);

function serve() {
  return new Promise((res) => {
    const srv = http.createServer((req, rsp) => {
      const p = path.join(WWW, decodeURIComponent(req.url.split('?')[0]).replace(/^\/+/, '') || 'index.html');
      if (!p.startsWith(WWW) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { rsp.writeHead(404); rsp.end(); return; }
      rsp.writeHead(200, { 'Content-Type': TYPES[path.extname(p)] || 'application/octet-stream' });
      fs.createReadStream(p).pipe(rsp);
    });
    srv.listen(0, '127.0.0.1', () => res(srv));
  });
}
// 3 s mono 16-bit WAV of a 440 Hz sine, used as the fake microphone.
function toneWav(file, hz) {
  const sr = 48000, n = sr * 3, buf = Buffer.alloc(44 + n * 2);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + n * 2, 4); buf.write('WAVEfmt ', 8); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(sr, 24); buf.writeUInt32LE(sr * 2, 28); buf.writeUInt16LE(2, 32); buf.writeUInt16LE(16, 34); buf.write('data', 36); buf.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) buf.writeInt16LE(Math.round(Math.sin(2 * Math.PI * hz * i / sr) * 12000), 44 + i * 2);
  fs.writeFileSync(file, buf);
}

(async () => {
  const srv = await serve();
  const base = 'http://127.0.0.1:' + srv.address().port + '/index.html';
  const wav = path.join(os.tmpdir(), 'sonic-alchemist-a440.wav'); toneWav(wav, 440);
  const b = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--use-file-for-fake-audio-capture=' + wav, '--autoplay-policy=no-user-gesture-required'] });

  for (const mode of ['browser', 'native']) {
    console.log(mode);
    const ctx = await b.newContext(mode === 'native' ? devices['Pixel 7'] : { viewport: { width: 1200, height: 900 } });
    await ctx.grantPermissions(['microphone']);
    const p = await ctx.newPage();
    const errs = [];
    p.on('pageerror', (e) => errs.push(e.message));
    p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
    p.on('request', (r) => { if (!/^(http:\/\/127\.0\.0\.1|blob:|data:)/.test(r.url())) fail(mode + ' outside network request ' + r.url()); });
    if (mode === 'native') {
      await p.addInitScript(() => {
        const calls = (window.__calls = []), listeners = {};
        const rec = (n) => new Proxy({}, { get: (_, k) => (k === 'addListener' ? (ev, fn) => { listeners[n + ':' + ev] = fn; return Promise.resolve({ remove() {} }); } : (...a) => { calls.push(n + '.' + String(k)); return Promise.resolve(k === 'writeFile' ? { uri: 'file:///cache/x.json' } : {}); }) });
        window.__fire = (key) => listeners[key] && listeners[key]({});
        window.Capacitor = { isNativePlatform: () => true, Plugins: { KeepAwake: rec('KeepAwake'), App: rec('App'), Filesystem: rec('Filesystem'), Share: rec('Share'), Haptics: rec('Haptics') } };
      });
    }
    await p.goto(base);
    await p.waitForSelector('html.ready');
    const missing = await p.evaluate(() => { const src = [...document.scripts].map((s) => s.textContent).join('\n'); return [...new Set([...src.matchAll(/\$\('([A-Za-z0-9_]+)'\)/g)].map((m) => m[1]))].filter((id) => !document.getElementById(id)); });
    if (missing.length) fail(mode + ' missing ids ' + missing); else ok('every $() id exists');

    // onboarding
    if (!(await p.isVisible('#onboard'))) fail('onboarding not shown on first run');
    await p.click('.obopt >> nth=0'); await p.click('.obopt >> nth=1'); await p.click('#obNext');
    await p.click('.obopt >> nth=0'); await p.click('#obNext');
    await p.click('.obopt >> nth=1'); await p.click('#obNext');
    await p.click('.obopt >> nth=2'); await p.click('#obNext');
    if (await p.isVisible('#onboard')) fail('onboarding did not close');
    const prof = await p.evaluate(() => S.profile);
    if (!prof || !prof.inst.includes('voice') || !prof.inst.includes('guitar')) fail('profile not saved: ' + JSON.stringify(prof)); else ok('onboarding saved profile');
    if ((await p.locator('#planList li').count()) < 4) fail('Today plan has fewer than 4 steps'); else ok('Today plan built');

    const noSideways = async (where) => {
      if (mode !== 'native') return;
      const w = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      if (w > 1) fail('phone scrolls sideways by ' + w + 'px on ' + where);
    };
    for (const tab of ['today', 'learn', 'studio', 'tune', 'progress']) {
      await p.click(`#tabbar button[data-tab="${tab}"]`);
      if ((await p.getAttribute(`#tabbar button[data-tab="${tab}"]`, 'aria-current')) !== 'page') fail('tab ' + tab + ' not active');
      await noSideways('tab ' + tab);
    }
    ok('5 tabs');
    const tools = ['groove', 'metro', 'harmony', 'keys', 'fretboard', 'ear', 'lyrics', 'songmap', 'recipes', 'songs', 'record'];
    for (let i = 0; i < tools.length; i++) {
      await p.click('#tabbar button[data-tab="studio"]'); await p.click(`.tool[data-id="${tools[i]}"]`);
      const vis = await p.evaluate(() => [...document.querySelectorAll('section.chapter.active > .grid > *')].filter((c) => !c.hidden).map((c) => c.dataset.tool));
      if (!vis.length || vis.some((x) => x !== tools[i])) fail('tool ' + tools[i] + ' shows ' + vis);
      await noSideways('tool ' + tools[i]);
    }
    ok(tools.length + ' tools');
    for (let c = 1; c <= 8; c++) {
      await p.click('#tabbar button[data-tab="learn"]'); await p.click(`.pitem >> nth=${c - 1}`);
      if (!(await p.isVisible('#ch' + c))) fail('chapter ' + c + ' not visible');
      await noSideways('chapter ' + c);
    }
    ok('8 chapters');

    // quiz + mark chapter
    await p.click('#tabbar button[data-tab="learn"]'); await p.click('.pitem >> nth=1');
    await p.click('#ch2 .trap .f >> nth=0');
    if ((await p.evaluate(() => (S.quiz.ch2 || []).length)) !== 1) fail('quiz reveal not recorded');
    await p.click('#lessonFoot button >> nth=0');
    if (!(await p.evaluate(() => S.learnDone[1]))) fail('mark chapter did not save'); else ok('quiz + chapter finished');

    // play bar + mute bars
    await p.evaluate(() => { S.muteMode = '3-1'; setBpm(240); });
    await p.click('#tpPlay'); await p.waitForTimeout(4300);
    const bar = await p.textContent('#tpBar');
    if (!/\d/.test(bar)) fail('play bar shows no bar number: ' + bar);
    const mb = await p.evaluate(() => S.practice.muteBars);
    if (mb < 1) fail('silent bars not counted'); else ok('play bar running, ' + mb + ' silent bar(s) counted');
    await p.click('#tpPlay');
    if (await p.evaluate(() => seq.playing)) fail('play bar did not stop');

    // harmony flow
    await p.click('#tabbar button[data-tab="studio"]'); await p.click('.tool[data-id="harmony"]');
    await p.click('#progQuick'); await p.click('#progSend');
    if ((await p.evaluate(() => S.progression.length)) < 4) fail('quick progression not built');

    // tuner worker with the fake 440 Hz microphone
    await p.click('#tabbar button[data-tab="tune"]'); await p.click('#tunerStart');
    await p.waitForTimeout(2000);
    const note = await p.textContent('#tNote'), hz = await p.textContent('#tHz');
    if (!/^A/.test(note) || Math.abs(parseFloat(hz) - 440) > 3) fail('tuner heard ' + note + ' ' + hz + ' (expected A4 440)'); else ok('worker tuner: ' + note.replace(/\s/g, '') + ' ' + hz);
    if (await p.evaluate(() => !pitchWorker)) fail('tuner fell back to the main thread');
    await p.click('#tunerStart');

    // sampled sounds
    await p.waitForFunction(() => sampleReady('piano') && sampleReady('bass'), null, { timeout: 15000 }).catch(() => fail('piano/bass samples did not load'));
    ok('samples: ' + (await p.evaluate(() => Object.keys(Sampler.banks).filter(sampleReady).join(', '))));

    // settings: theme + language
    await p.click('#tabbar button[data-tab="progress"]');
    await p.click('#themeSeg button[data-theme="day"]');
    if ((await p.getAttribute('html', 'data-theme')) !== 'day') fail('theme did not switch');
    await p.click('#langSeg button[data-lang="ro"]');
    if ((await p.textContent('#tabbar button[data-tab="today"] span')) !== 'Azi') fail('Romanian not applied');
    await p.click('#langSeg button[data-lang="en"]'); await p.click('#themeSeg button[data-theme="studio"]');
    ok('theme + language');

    if (mode === 'native') {
      await p.click('#wakeBtn'); await p.waitForTimeout(100);
      if ((await p.textContent('#wakeBadge')) !== 'Awake: ON') fail('native keep-awake did not turn on');
      await p.click('#exportBtn'); await p.waitForTimeout(150);
      await p.click('#tabbar button[data-tab="studio"]'); await p.click('.tool[data-id="groove"]');
      await p.evaluate(() => window.__fire('App:backButton'));
      if ((await p.evaluate(() => S.screen.name)) !== 'studio') fail('back button did not go tool -> studio');
      const calls = await p.evaluate(() => window.__calls);
      for (const c of ['KeepAwake.keepAwake', 'Filesystem.writeFile', 'Share.share', 'Haptics.impact']) if (!calls.includes(c)) fail('native call missing: ' + c);
      ok('native hooks: ' + [...new Set(calls)].join(', '));
      await p.screenshot({ path: path.resolve(__dirname, '../screenshots/phone-today.png') }).catch(() => {});
    }
    // state survives a reload (IndexedDB)
    await p.waitForTimeout(500);
    await p.reload(); await p.waitForSelector('html.ready');
    if (!(await p.evaluate(() => S.profile && S.learnDone[1]))) fail('state lost after reload'); else ok('state persisted in IndexedDB');
    if (errs.length) fail(mode + ' console errors: ' + errs.join(' | '));
    await ctx.close();
  }

  // v1 -> v2 migration
  {
    const ctx = await b.newContext({ viewport: { width: 400, height: 800 } });
    const p = await ctx.newPage();
    await p.addInitScript(() => { if (!sessionStorage.getItem('seeded')) { sessionStorage.setItem('seeded', '1'); localStorage.setItem('sonic_alchemist_master_v1', JSON.stringify({ v: 1, chapter: 3, bpm: 133, root: 2, scale: 'dorian', lyrics: 'kept from v1', checks: { s0: [true, true, false, false] } })); } });
    await p.goto(base); await p.waitForSelector('html.ready');
    const st = await p.evaluate(() => ({ bpm: S.bpm, root: S.root, scale: S.scale, lyrics: S.lyrics, s0: S.checks.s0, v: S.v }));
    if (st.bpm !== 133 || st.root !== 2 || st.scale !== 'dorian' || st.lyrics !== 'kept from v1' || !st.s0 || !st.s0[0] || st.v !== 2) fail('v1 migration lost data: ' + JSON.stringify(st)); else ok('v1 save migrated to v2');
    await ctx.close();
  }
  await b.close(); srv.close();
  if (failed) { console.error('SMOKE TEST FAILED'); process.exit(1); }
  console.log('SMOKE TEST PASSED');
})().catch((e) => { console.error(e); process.exit(1); });
