// Clipper Studio, end to end in a real browser: makes a 60-second test video with two loud parts, drops it into
// the Clipper, finds the moments, renders clips in two styles, then measures the files (length, frame rate, size),
// schedules them (against a stub) and downloads the zip. Takes 2-3 minutes, so it is not part of `npm run check`:
//   npm run test:clipper
//   CLIPPER_URL=https://claude-coding.bleedingdebts316.workers.dev npm run test:clipper   (the live site)
// Needs ffmpeg and ffprobe on this machine. The speech model is not reachable from test machines, so captions are
// fed test words (window.__clipTestWords); real speech recognition is only proven on the live site.
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { chromium } from 'playwright';
import { root } from '../checks/lib.mjs';

const fail = []; const bad = (m) => { fail.push(m); console.log('❌', m); };
const sh = (cmd, args) => spawnSync(cmd, args, { encoding: 'utf8' });
if (sh('ffmpeg', ['-version']).status !== 0) { console.log('ffmpeg is not installed here: skipped.'); process.exit(0); }
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'clipper-e2e-'));
const src = path.join(tmp, 'src.mp4');
sh('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc2=s=1280x720:r=30:d=60', '-f', 'lavfi', '-i', 'sine=f=220:d=60', '-af', "volume='if(between(t,20,32),1.0,if(between(t,45,52),0.6,0.04))':eval=frame", '-c:v', 'libx264', '-preset', 'ultrafast', '-crf', '30', '-c:a', 'aac', '-shortest', src]);

const pub = path.join(root, 'public');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.gz': 'application/gzip', '.svg': 'image/svg+xml', '.wasm': 'application/wasm' };
const server = http.createServer((q, res) => {
  const p = decodeURIComponent(new URL(q.url, 'http://x').pathname); const f = path.join(pub, p.endsWith('/') ? `${p}index.html` : p);
  if (!f.startsWith(pub) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] ?? 'application/octet-stream' }); fs.createReadStream(f).pipe(res);
});
await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
// CLIPPER_URL=https://… tests a deployed site instead of the local files (uploads and scheduling stay stubbed).
const base = (process.env.CLIPPER_URL || `http://127.0.0.1:${server.address().port}`).replace(/\/$/, '');
const b64 = `async (b) => { const u = new Uint8Array(await b.arrayBuffer()); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode.apply(null, u.subarray(i, i + 32768)); return btoa(s); }`;

const browser = await chromium.launch({ args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
try {
  const page = await browser.newPage({ viewport: { width: 420, height: 900 } });
  const added = [];
  page.on('pageerror', (e) => bad(`script error: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) bad(`console error: ${m.text().slice(0, 160)}`); });
  await page.route('**/api/fans/admin/**', (r) => {
    const u = r.request().url();
    if (u.endsWith('studio-media')) return r.fulfill({ json: { ok: true, url: 'https://x.test/api/studio-media/abc123', type: 'video' } });
    if (u.endsWith('/studio')) { added.push(JSON.parse(r.request().postData())); return r.fulfill({ json: { ok: true } }); }
    if (u.endsWith('clip-copy')) return r.fulfill({ json: { text: 'AI HOOK LINE\n\nbody\n\n#tags', ai: true } });
    r.fulfill({ status: 404, json: {} });
  });
  await page.goto(`${base}/tools/clipper/`);
  await page.evaluate(() => {
    localStorage.setItem('bd316-admin', 'k');
    window.__clipTestWords = [['We', 0.2, 0.6], ['wrote', 0.6, 1.1], ['this', 1.1, 1.5], ['after', 1.5, 2.0], ['work.', 2.0, 2.6], ['Listen', 3.2, 3.9], ['to', 3.9, 4.1], ['the', 4.1, 4.3], ['drop', 4.3, 5.2]].map(([text, start, end]) => ({ text, start, end }));
  });
  await page.setInputFiles('#file', src);
  await page.waitForSelector('#opts:not([hidden])');
  await page.fill('#max', '3'); await page.selectOption('#len', '10');
  await page.click('#analyze'); await page.waitForSelector('#pick:not([hidden])', { timeout: 60000 });
  const starts = await page.locator('.moment .t').allTextContents();
  console.log('moments:', starts.join(' | '));
  if (!starts[0]?.startsWith('0:19') && !starts[0]?.startsWith('0:20')) bad(`the best moment should start on the loud part at 0:20, got ${starts[0]}`);
  if (!starts.some((s) => /^0:4[45]/.test(s))) bad('the second loud part at 0:45 was not found');

  for (const [i, run] of [{ cap: 'karaoke', fit: 'center' }, { cap: 'box', fit: 'blur' }].entries()) {
    await page.selectOption('#capstyle', run.cap); await page.selectOption('#fit', run.fit); await page.selectOption('#quality', '720'); await page.fill('#hook', 'Wait for the drop.');
    if (i === 1) { const cbs = page.locator('.moment input[type=checkbox]'); await cbs.nth(1).uncheck(); await cbs.nth(2).uncheck(); }
    await page.evaluate(() => { document.getElementById('phase').textContent = ''; });
    const t0 = Date.now(); await page.click('#go');
    await page.waitForFunction(() => /^(Done|Stopped|Something)/.test(document.getElementById('phase').textContent), null, { timeout: 600000 });
    const phase = await page.textContent('#phase');
    console.log(`${run.cap}/${run.fit}: ${phase} in ${Math.round((Date.now() - t0) / 1000)}s`);
    console.log('  engine per clip:', (await page.locator('.clip .score').allTextContents()).map((x) => (x.includes('⚡') ? 'fast' : 'compat')).join(','));
    if (!phase.startsWith('Done')) { bad(`${run.cap}: ${phase} ${await page.textContent('#plog')}`); continue; }
    const out = path.join(tmp, `out_${run.cap}.mp4`);
    fs.writeFileSync(out, Buffer.from(await page.evaluate(`(${b64})(window.__clipper.clips()[0].blob)`), 'base64'));
    const probe = sh('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'format=duration,size:stream=width,height,r_frame_rate', '-of', 'json', out]);
    const j = JSON.parse(probe.stdout || '{}'); const st = j.streams?.[0] ?? {}; const durS = +j.format?.duration, mb = +j.format?.size / 1048576;
    console.log(`  ${st.width}x${st.height} ${st.r_frame_rate} ${durS.toFixed(2)}s ${mb.toFixed(1)} MB`);
    if (Math.abs(durS - 10) > 0.15) bad(`${run.cap}: the clip is ${durS}s long, not 10s`);
    if (st.r_frame_rate !== '30/1') bad(`${run.cap}: frame rate is ${st.r_frame_rate}, not 30`);
    if (st.width !== 720 || st.height !== 1280) bad(`${run.cap}: size is ${st.width}x${st.height}, not 720x1280`);
    if (mb > 24) bad(`${run.cap}: the clip is ${mb.toFixed(1)} MB, over the 24 MB upload limit`);
  }
  await page.waitForTimeout(500);
  if (!(await page.inputValue('.clip textarea')).startsWith('AI HOOK LINE')) bad('the AI post text did not replace the local text');
  await page.click('#schedall');
  await page.waitForFunction(() => /queue/.test(document.getElementById('schedlog').textContent), null, { timeout: 20000 }).catch(() => bad('scheduling did not finish'));
  if (added[0]?.add?.media?.type !== 'video' || !added[0]?.add?.platforms?.length || !Date.parse(added[0]?.add?.when)) bad('the scheduled post is missing its video, platforms or time');
  const zip = path.join(tmp, 'all.zip');
  fs.writeFileSync(zip, Buffer.from(await page.evaluate(`window.__clipper.zipAll().then(${b64})`), 'base64'));
  const z = fs.readFileSync(zip);
  if (z.readUInt32LE(0) !== 0x04034b50 || z.readUInt32LE(z.length - 22) !== 0x06054b50) bad('the zip file is not a valid zip');
} finally { await browser.close(); server.close(); }
console.log(fail.length ? `\n❌ Clipper end-to-end: ${fail.length} problem(s). Files kept in ${tmp}` : '\n✅ Clipper end-to-end: moments, two render styles, file measurements, post text, scheduling and zip all correct.');
if (!fail.length && !process.env.KEEP) fs.rmSync(tmp, { recursive: true, force: true });
else if (!fail.length) console.log(`Files kept in ${tmp}`);
process.exit(fail.length ? 1 : 0);
