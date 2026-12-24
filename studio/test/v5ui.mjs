// v5 browser test: Google Drive import (shared folder link, mocked Drive API), lyric detection with a
// stand-in Whisper (word times) aligned to a pasted lyric sheet, the lyric editor (edit, split, merge,
// nudge), the real model loader failing politely offline, Director styles + retention shorts, Settings.
// Folded Fold 4 and a PC window. Usage: node scripts/build-web.mjs && node test/v5ui.mjs [www dir]
import { spawnSync } from 'node:child_process';
import { mkdtemp, rm, readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const pub = process.argv[2] && !process.argv[2].startsWith('--') ? path.resolve(process.argv[2]) : path.join(here, '..', 'public');
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const tmp = await mkdtemp(path.join(os.tmpdir(), 'bd316-v5ui-'));
const ff = (...a) => { const r = spawnSync('ffmpeg', ['-v', 'error', '-y', ...a]); if (r.status) throw new Error(String(r.stderr)); };
const files = [];
for (let i = 0; i < 4; i++) { const f = path.join(tmp, `take_${i}.mp4`); ff('-f', 'lavfi', '-t', '5', '-i', ['testsrc2', 'smptebars', 'mandelbrot', 'testsrc'][i], '-f', 'lavfi', '-t', '5', '-i', `sine=f=${300 + i * 50}`, '-vf', 'scale=640:360,format=yuv420p,fps=30', '-c:v', 'libx264', '-preset', 'ultrafast', '-c:a', 'aac', '-shortest', f); files.push(f); }
const song = path.join(tmp, 'song.m4a');
ff('-f', 'lavfi', '-i', "aevalsrc='0.6*exp(-30*mod(t,0.5))*sin(2*PI*55*t)*(1+0.6*between(t,10,20))+0.08*sin(2*PI*220*t):s=44100:d=30'", '-c:a', 'aac', song);

const types = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.json': 'application/json', '.wasm': 'application/wasm', '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml' };
const app = createServer(async (req, res) => {
  const rel = decodeURIComponent(new URL(req.url, 'http://x').pathname).replace(/^\/+/, '') || 'index.html';
  const root = rel.startsWith('brand/') && pub.endsWith('public') ? path.join(here, '..') : pub;
  const f = path.join(root, path.normalize(rel)); if (!f.startsWith(root)) { res.writeHead(403); return res.end(); }
  try { const b = await readFile(f); res.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream' }); res.end(b); } catch { res.writeHead(404); res.end(); }
}).listen(0, '127.0.0.1');
await new Promise((r) => app.on('listening', r));
const URL0 = `http://127.0.0.1:${app.address().port}/`;

const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const problems = [], report = []; let ok = false; const t0 = Date.now();
const takeBytes = await readFile(files[0]);
const SHEET = 'Fire in the city night\nWe never needed a label\nGrace in the noise\nLoud and free forever';
try {
  for (const [vname, vp] of Object.entries({ folded: { width: 360, height: 780 }, pc: { width: 1440, height: 900 } })) {
    const pg = await browser.newPage({ viewport: vp, hasTouch: true });
    pg.on("pageerror", (e) => problems.push(`${vname} pageerror ${e.message} ${(e.stack || "").split("\n").slice(1, 4).join(" | ")} after: ${report.at(-1)}`));
    pg.on('console', (m) => { if ((m.type() === 'error' && !/XNNPACK delegate|Failed to load resource|onnx|huggingface|Lyric/i.test(m.text())) || /GL_INVALID/.test(m.text())) problems.push(`${vname} console ${m.text().slice(0, 200)}`); });
    pg.on('response', (r) => { if (r.status() >= 400 && !/huggingface|hf\.co/.test(r.url())) problems.push(`${vname} HTTP ${r.status()} ${r.url()}`); });
    // mocked Google Drive API: one shared folder with a clip, a lyric sheet and a Google Doc (skipped)
    let driveCalls = 0;
    await pg.route('https://www.googleapis.com/drive/v3/**', async (route) => {
      driveCalls++; const u = new URL(route.request().url());
      if (u.searchParams.get('key') !== 'TESTKEY') return route.fulfill({ status: 403, body: '{}' });
      if (u.pathname.endsWith('/files') && u.searchParams.get('q')?.includes("'FOLDER123456789'")) return route.fulfill({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ files: [{ id: 'VID1abcdefghij', name: 'stage take.mp4', mimeType: 'video/mp4', size: String(takeBytes.length) }, { id: 'TXT1abcdefghij', name: 'lyrics.txt', mimeType: 'text/plain', size: '90' }, { id: 'DOC1abcdefghij', name: 'notes', mimeType: 'application/vnd.google-apps.document' }] }) });
      if (u.pathname.endsWith('/VID1abcdefghij') && u.searchParams.get('alt') === 'media') return route.fulfill({ contentType: 'video/mp4', headers: { 'access-control-allow-origin': '*' }, body: takeBytes });
      if (u.pathname.endsWith('/TXT1abcdefghij') && u.searchParams.get('alt') === 'media') return route.fulfill({ contentType: 'text/plain', headers: { 'access-control-allow-origin': '*' }, body: SHEET });
      return route.fulfill({ status: 404, body: '{}', headers: { 'access-control-allow-origin': '*' } });
    });
    await pg.goto(URL0); await pg.waitForSelector('#newProject');
    const overflow = () => pg.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);

    // --- Settings: Drive key + retention toggle ---
    await pg.click('#hSettings'); await pg.waitForSelector('text=Google Drive');
    await pg.fill('#sDrive', 'TESTKEY'); await pg.click('button:has-text("Save Drive key")');
    assert.equal(await pg.evaluate(() => localStorage.getItem('driveKey')), 'TESTKEY');
    assert.ok(await pg.locator('text=Retention engine on shorts').count(), 'retention toggle');
    assert.equal(await overflow(), false, `${vname}: settings overflows`);
    await pg.evaluate(() => document.querySelector('#settings [data-back]')?.click()); await pg.waitForSelector('#home:not([hidden])');

    // --- Drive: paste a shared folder link -> list -> download -> routed ---
    const lib0 = await pg.evaluate(async () => (await window.__bd316.store.listMedia()).length);
    await pg.click('[data-act=drive]'); await pg.waitForSelector('#drvLinks');
    assert.equal(await overflow(), false, `${vname}: drive sheet overflows`);
    await pg.fill('#drvLinks', 'here it is: https://drive.google.com/drive/folders/FOLDER123456789?usp=sharing');
    await pg.click('button:has-text("Import from links")');
    await pg.waitForSelector('.drvRow'); const rows = await pg.locator('.drvRow').count(); assert.equal(rows, 2, 'Google Doc skipped, clip + lyrics listed');
    await pg.click('button:has-text("⇩ Download")');
    await pg.waitForFunction((n) => window.__bd316 && localStorage.getItem('lyricSheet') && window.__bd316.store.listMedia().then((l) => l.length > n), lib0, { timeout: 120e3 }).catch(() => null);
    const lib1 = await pg.evaluate(async () => (await window.__bd316.store.listMedia()).map((m) => m.name));
    assert.ok(lib1.includes('stage take.mp4'), `Drive clip imported (${lib1})`);
    assert.equal(await pg.evaluate(() => localStorage.getItem('lyricSheet')), SHEET, 'lyric sheet saved from Drive');
    report.push(`${vname}: Drive folder link → ${rows} files listed (Google Doc skipped) → clip imported, lyric sheet saved (${driveCalls} Drive API calls)`);

    // --- edit with the Director pickers, then Lyric Studio with a stand-in Whisper ---
    const chooser = pg.waitForEvent('filechooser'); await pg.click('[data-act=director]'); await (await chooser).setFiles(files);
    await pg.waitForSelector('text=Pick a song from the phone', { timeout: 240e3 });
    const sc = pg.waitForEvent('filechooser'); await pg.click('text=Pick a song from the phone'); await (await sc).setFiles(song); await pg.waitForSelector('#dirGo', { timeout: 600e3 }); await pg.click('#dirGo'); await pg.waitForSelector('#dirUse', { timeout: 900e3 }); await pg.click('#dirUse');
    await pg.waitForFunction(() => window.__bd316?.P?.video?.length > 0, null, { timeout: 240e3 });
    await pg.evaluate(() => {
      // what Whisper hears: misspelt, one extra word, word-level times (song seconds, first 30 s window)
      const H = [['fire', 1.5], ['in', 1.8], ['the', 1.95], ['sitty', 2.1], ['night', 2.5], ['we', 3.6], ['neva', 3.8], ['needed', 4.1], ['a', 4.5], ['labell', 4.6], ['oh', 5.4], ['grace', 6.0], ['in', 6.4], ['noise', 6.7], ['loud', 8.0], ['and', 8.3], ['free', 8.5], ['forever', 8.9]];
      window.__asrCalls = 0;
      window.__bd316asr = async (pcm) => { window.__asrCalls++; if (!(pcm instanceof Float32Array) || pcm.length < 8000) throw new Error('bad pcm'); return window.__asrCalls > 1 ? { chunks: [] } : { chunks: H.map(([w, s]) => ({ text: ` ${w}`, timestamp: [s, s + 0.25] })) }; };
    });
    await pg.evaluate(() => window.__bd316.openPanel('lyrics')); await pg.waitForSelector('button:has-text("Detect lyrics")');
    assert.equal(await pg.locator('.sheet textarea').inputValue(), SHEET, 'Lyric Studio pre-filled with the Drive sheet');
    await pg.click('button:has-text("Detect lyrics")');
    await pg.waitForFunction(() => window.__bd316.P.text.filter((t) => t.lyric).length >= 4, null, { timeout: 60e3 });
    const ly = await pg.evaluate(() => { const P = window.__bd316.P; const L = P.text.filter((t) => t.lyric).sort((a, b) => a.start - b.start); const m = P.audio.find((a) => a.kind === 'music'); return { off: (m.in || 0) - (m.start || 0), lines: L.map((t) => ({ text: t.text, start: t.start, end: t.end, wt: t.wt, review: t.review })), calls: window.__asrCalls }; });
    assert.deepEqual(ly.lines.map((l) => l.text), SHEET.split('\n'), 'sheet words kept');
    assert.ok(ly.lines.every((l, i) => l.wt?.length === SHEET.split('\n')[i].split(' ').length), 'word times for karaoke');
    assert.ok(Math.abs(ly.lines[0].start - (1.5 - ly.off)) < 0.05 || ly.off > 1.5, `line 1 at ${ly.lines[0].start} (offset ${ly.off})`);
    report.push(`${vname}: lyric detection (stand-in Whisper, ${ly.calls} window) → ${ly.lines.length} lines in your words, word times on every line`);

    // --- lyric editor: edit, split, merge, nudge, play ---
    await pg.evaluate(() => window.__bd316.openPanel('lyricedit')); await pg.waitForSelector('.lyrRow');
    assert.equal(await pg.locator('.lyrRow').count(), 4);
    const inp = pg.locator('.lyrRow input').first(); await inp.fill('Fire in the city tonight'); await inp.dispatchEvent('change');
    assert.equal(await pg.evaluate(() => window.__bd316.P.text.filter((t) => t.lyric).sort((a, b) => a.start - b.start)[0].text), 'Fire in the city tonight');
    await pg.locator('.lyrRow').nth(1).locator('button:has-text("Split")').click(); await pg.waitForFunction(() => document.querySelectorAll('.lyrRow').length === 5);
    await pg.locator('.lyrRow').nth(1).locator('button:has-text("Merge")').click(); await pg.waitForFunction(() => document.querySelectorAll('.lyrRow').length === 4);
    assert.equal(await pg.evaluate(() => window.__bd316.P.text.filter((t) => t.lyric).sort((a, b) => a.start - b.start)[1].text), 'We never needed a label', 'split + merge round trip');
    const s0 = await pg.evaluate(() => window.__bd316.P.text.filter((t) => t.lyric).sort((a, b) => a.start - b.start)[2].start);
    await pg.locator('.lyrRow').nth(2).locator('button:has-text("⇤ +0.1")').click();
    const s1 = await pg.evaluate(() => window.__bd316.P.text.filter((t) => t.lyric).sort((a, b) => a.start - b.start)[2].start);
    assert.ok(Math.abs(s1 - s0 - 0.1) < 0.011, `nudge ${s0} -> ${s1}`);
    await pg.locator('.lyrRow').first().locator('button.icon').click(); await pg.waitForTimeout(500);
    assert.equal(await overflow(), false, `${vname}: lyric editor overflows`);
    await pg.locator('#view').screenshot({ path: path.join(tmp, `lyric-${vname}.jpg`), type: 'jpeg' });
    report.push(`${vname}: lyric editor: word fixed, line split + merged back, start nudged +0.1 s, line played`);

    // --- a stalled model download never traps the app: Cancel works ---
    await pg.evaluate(() => { window.__bd316asr = () => new Promise(() => {}); window.__bd316.openPanel('lyrics'); });
    await pg.click('button:has-text("Detect lyrics")'); await pg.waitForSelector('#busyCancel:not([hidden])', { timeout: 20e3 });
    await pg.click('#busyCancel'); await pg.waitForSelector('#busy[hidden]', { state: 'attached', timeout: 5e3 });
    assert.match(await pg.locator('.toast').textContent(), /cancelled/i);
    report.push(`${vname}: lyric detection can be cancelled while it waits (busy screen closes)`);
    // --- the real model loader offline: friendly message, no crash ---
    const real = await pg.evaluate(async () => { window.__bd316asr = undefined; const r = await window.__bd316.detectLyricsFlow({ model: 'tiny', reuse: false }); return { r, toast: document.querySelector('.toast')?.textContent || '' }; });
    assert.equal(real.r, null); assert.match(real.toast, /internet|Lyric detection/);
    const asrMod = await pg.evaluate(async () => { const m = await import(new URL('build/asr.js', document.baseURI).href); return typeof m.pipeline; });
    assert.equal(asrMod, 'function', 'transformers.js bundle loads');
    report.push(`${vname}: real Whisper loader: bundle loads; model download blocked here → "${real.toast.slice(0, 60)}…"`);

    // --- Director styles + retention shorts on this media ---
    const ds = await pg.evaluate(async () => {
      const B = window.__bd316; const tpls = B.templates(); const media = Object.values(B.P.media);
      const out = { styles: tpls.filter((t) => t.cat.includes('director')).length };
      await B.useTemplate(tpls.find((t) => t.id === 'ds-performance'), { aspect: '16:9' }, media); out.perf = { clips: B.P.video.length, grammar: B.P.template };
      await B.useTemplate(tpls.find((t) => t.id === 'rt-curiosity'), { aspect: '9:16' }, media); out.rt = { clips: B.P.video.length, retention: B.P.retention, hook0: B.P.text.some((t) => t.start <= 1 && !t.lyric) };
      return out;
    });
    assert.equal(ds.styles, 10); assert.ok(ds.perf.clips >= 4); assert.ok(ds.rt.retention?.length && ds.rt.hook0, JSON.stringify(ds.rt));
    await pg.evaluate(() => { document.querySelector('#eClose')?.click(); }); await pg.waitForSelector('#home:not([hidden])');
    await pg.click('[data-nav=templates]'); await pg.click('#tplCats .chip:has-text("Director styles")'); await pg.waitForSelector('.tplGrid .tpl');
    assert.equal(await pg.locator('#tplGrid .tpl').count(), 10); assert.equal(await overflow(), false, `${vname}: templates overflow`);
    report.push(`${vname}: ${ds.styles} Director styles listed; Performance Classic ${ds.perf.clips} cuts; Curiosity Gap retention: ${ds.rt.retention.join(', ')}`);
    await pg.close();
  }
  assert.deepEqual(problems, [], 'no page errors');
  ok = true; console.log(`V5UI PASS in ${Math.round((Date.now() - t0) / 1000)} s\n  ${report.join('\n  ')}`);
} finally {
  await browser.close(); app.close();
  if (ok) await rm(tmp, { recursive: true, force: true }); else { console.log('V5UI FAIL, files in', tmp, '\nreport', report, '\nproblems', problems.slice(0, 15)); process.exitCode = 1; }
}
