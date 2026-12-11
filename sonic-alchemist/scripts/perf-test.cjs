// Performance budget test: Pixel 7 emulation with the CPU slowed 6x (a budget Android phone).
// Measures cold start, first open of each tool, tuner jank, curriculum ticks and lyric typing,
// and fails when a budget from docs/plans/sonic-alchemist-v2.md is broken.
const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { chromium, devices } = require('playwright');

const WWW = path.resolve(__dirname, '../www');
const BUDGET = { readyMs: 800, bootLongTaskMs: 250, interactionMs: 100, tunerLongTasks: 0, toolOpenMs: 300 };
let failed = false;
const check = (name, value, max, unit) => { const pass = value <= max; if (!pass) failed = true; console.log((pass ? '  ok   ' : '  FAIL ') + name + ': ' + value + unit + ' (budget ' + max + unit + ')'); };

function serve() {
  return new Promise((res) => {
    const srv = http.createServer((req, rsp) => {
      const p = path.join(WWW, decodeURIComponent(req.url.split('?')[0]).replace(/^\/+/, '') || 'index.html');
      if (!p.startsWith(WWW) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { rsp.writeHead(404); rsp.end(); return; }
      rsp.writeHead(200); fs.createReadStream(p).pipe(rsp);
    });
    srv.listen(0, '127.0.0.1', () => res(srv));
  });
}
function toneWav(file) {
  const sr = 48000, n = sr * 4, buf = Buffer.alloc(44 + n * 2);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + n * 2, 4); buf.write('WAVEfmt ', 8); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(sr, 24); buf.writeUInt32LE(sr * 2, 28); buf.writeUInt16LE(2, 32); buf.writeUInt16LE(16, 34); buf.write('data', 36); buf.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) buf.writeInt16LE(Math.round(Math.sin(2 * Math.PI * 196 * i / sr) * 12000), 44 + i * 2);
  fs.writeFileSync(file, buf);
}

(async () => {
  const srv = await serve();
  const url = 'http://127.0.0.1:' + srv.address().port + '/index.html';
  const wav = path.join(os.tmpdir(), 'sonic-alchemist-g3.wav'); toneWav(wav);
  const b = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--use-file-for-fake-audio-capture=' + wav, '--autoplay-policy=no-user-gesture-required'] });
  const ctx = await b.newContext(devices['Pixel 7']);
  await ctx.grantPermissions(['microphone']);
  // returning user: skip onboarding so the cold start measures the app itself
  await ctx.addInitScript(() => {
    window.__lt = [];
    new PerformanceObserver((l) => l.getEntries().forEach((e) => window.__lt.push({ t: Math.round(e.startTime), d: Math.round(e.duration) }))).observe({ type: 'longtask', buffered: true });
    if (!localStorage.getItem('sonic_alchemist_master_v1')) localStorage.setItem('sonic_alchemist_master_v1', JSON.stringify({ v: 2, profile: { inst: ['voice', 'guitar'], level: 1, range: 'mid', goal: 'both', minutes: 20 }, screen: { name: 'today', arg: '' } }));
  });
  const p = await ctx.newPage();
  const cdp = await ctx.newCDPSession(p);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 6 });
  console.log('Pixel 7, CPU 6x slower');

  await p.goto(url);
  await p.waitForSelector('html.ready');
  const boot = await p.evaluate(() => ({ ready: Math.round(performance.now()), nodes: document.getElementsByTagName('*').length, lt: window.__lt.slice() }));
  check('cold start to interactive', boot.ready, BUDGET.readyMs, ' ms');
  check('longest task during start', Math.max(0, ...boot.lt.map((x) => x.d)), BUDGET.bootLongTaskMs, ' ms');
  console.log('       elements at start: ' + boot.nodes);

  // first open of each tool before the idle pre-build runs (worst case)
  const timeAction = async (fn) => p.evaluate(async (src) => { const t0 = performance.now(); (0, eval)(src); await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0))); return Math.round(performance.now() - t0); }, fn);
  let worst = 0, worstName = '';
  for (const tool of ['groove', 'keys', 'fretboard', 'harmony', 'songmap']) {
    const ms = await timeAction(`go('tool','${tool}')`);
    if (ms > worst) { worst = ms; worstName = tool; }
  }
  check('slowest first tool open (' + worstName + ')', worst, BUDGET.toolOpenMs, ' ms');
  check('switching tabs (already built)', await timeAction("go('learn')"), BUDGET.interactionMs, ' ms');

  // tuner: no long task while it runs
  await p.evaluate(() => go('tune'));
  await p.click('#tunerStart');
  await p.waitForTimeout(800);
  const mark = await p.evaluate(() => window.__lt.length);
  await p.waitForTimeout(3000);
  const tunerLT = await p.evaluate((m) => window.__lt.slice(m), mark);
  const note = await p.textContent('#tNote');
  await p.click('#tunerStart');
  check('long tasks while the tuner runs 3 s', tunerLT.length, BUDGET.tunerLongTasks, '');
  console.log('       tuner heard: ' + note.replace(/\s/g, ''));

  // curriculum tick and lyric typing
  await p.evaluate(() => go('progress'));
  check('ticking a curriculum box', await timeAction("document.querySelector('#stagesWrap input[type=checkbox]').click()"), BUDGET.interactionMs, ' ms');
  await p.evaluate(() => go('tool', 'lyrics'));
  check('lyric analysis after typing', await timeAction("S.lyrics += '\\nAnd the night will open wide'; analyzeLyrics()"), BUDGET.interactionMs, ' ms');
  const seqStart = await p.evaluate(() => window.__lt.length);
  await p.evaluate(() => startSeq()); await p.waitForTimeout(2000); await p.evaluate(() => stopSeq());
  const seqLT = await p.evaluate((m) => window.__lt.slice(m).map((x) => x.d), seqStart);
  check('longest task while the groove plays', Math.max(0, ...seqLT), 50, ' ms');

  await b.close(); srv.close();
  if (failed) { console.error('PERF BUDGET FAILED'); process.exit(1); }
  console.log('PERF BUDGET PASSED');
})().catch((e) => { console.error(e); process.exit(1); });
