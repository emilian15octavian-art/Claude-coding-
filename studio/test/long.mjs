// Long-format test (v4): a 5-7 minute music video edited on the phone engine with Dip's real
// DaVinci packs (LUTs, Fusion titles, SFX) imported through the app's own pack button.
// Checks: pack import, look arc uses the imported LUTs, SFX Director uses the imported sounds,
// Pro titles + chapters, logo on/off, playback across the whole video, and a full export
// (duration + loudness). Needs real material, so it is not part of `npm test`:
//   BD316_LONG=<dir with footage.mp4 + song.m4a> BD316_PACK=<drive dir> node test/long.mjs [www dir] [--no-export]
import { spawnSync } from 'node:child_process';
import { mkdtemp, rm, readFile, readdir } from 'node:fs/promises';
import { createServer } from 'node:http';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const pub = process.argv[2] && !process.argv[2].startsWith('--') ? path.resolve(process.argv[2]) : path.join(here, '..', 'public');
const SRC = process.env.BD316_LONG, PACK = process.env.BD316_PACK;
if (!SRC || !PACK) { console.log('long.mjs: set BD316_LONG (footage.mp4 + song.m4a) and BD316_PACK (Drive pack folder)'); process.exit(0); }
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const tmp = await mkdtemp(path.join(os.tmpdir(), 'bd316-long-'));
const ff = (...a) => { const r = spawnSync('ffmpeg', ['-v', 'error', '-y', ...a]); if (r.status) throw new Error(String(r.stderr)); };
const probe = (f) => +spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f], { encoding: 'utf8' }).stdout;

// ---- material: the song (5-7 min) and 16 shots cut from the real footage ----
const song = path.join(tmp, 'song.m4a'); ff('-i', path.join(SRC, 'song.m4a'), '-c', 'copy', song);
const songLen = probe(song); assert.ok(songLen >= 300 && songLen <= 420, `song is ${songLen}s, need 5-7 min`);
const foot = path.join(SRC, 'footage.mp4'), footLen = probe(foot); const clips = [];
for (let i = 0; i < 16; i++) {
  const f = path.join(tmp, `${i < 11 ? 'take' : 'broll'}_${i}.mp4`); const st = ((footLen - 14) * i) / 16 + 1;
  ff('-ss', st.toFixed(2), '-t', '12', '-i', foot, '-vf', 'scale=640:-2,fps=30,format=yuv420p', '-c:v', 'libx264', '-preset', 'ultrafast', '-crf', '28', '-c:a', 'aac', '-b:a', '96k', f); clips.push(f);
}
// the pack: one zip of the Drive folder as Dip downloads it (LUT folders, Plugin Titles.zip inside, SFX)
const packZip = path.join(tmp, 'davinci-plugins.zip');
const z = spawnSync('zip', ['-qr', packZip, '.'], { cwd: PACK }); if (z.status) throw new Error(String(z.stderr));
const want = { luts: 0, sounds: 0 };
const walk = async (d) => { for (const e of await readdir(d, { withFileTypes: true })) { const f = path.join(d, e.name); if (e.isDirectory()) await walk(f); else if (/\.cube$/i.test(e.name)) want.luts++; else if (/\.(wav|mp3)$/i.test(e.name)) want.sounds++; } };
await walk(PACK);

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
const problems = []; const report = []; const t0 = Date.now(); let ok = false;
const yavg = (shot) => { const st = spawnSync('ffmpeg', ['-v', 'error', '-i', shot, '-vf', 'signalstats,metadata=print:key=lavfi.signalstats.YAVG:file=-', '-f', 'null', '-'], { encoding: 'utf8' }); return +((st.stdout + st.stderr).match(/YAVG=([\d.]+)/) || [])[1]; };
try {
  const pg = await browser.newPage({ viewport: { width: 1440, height: 900 }, hasTouch: true, acceptDownloads: true });
  pg.on('pageerror', (e) => problems.push(`pageerror ${e.message}`));
  pg.on('console', (m) => { if ((m.type() === 'error' && !/XNNPACK delegate/.test(m.text())) || /GL_INVALID|Uniform size/.test(m.text())) problems.push(`console ${m.text().slice(0, 200)}`); });
  pg.on('response', (r) => { if (r.status() >= 400) problems.push(`HTTP ${r.status()} ${r.url()}`); });
  await pg.goto(URL0); await pg.waitForSelector('#newProject');

  // 1. the DaVinci pack, through the app's own import button flow
  const pc = pg.waitForEvent('filechooser'); const packP = pg.evaluate(() => window.__bd316.importPackFlow()); await (await pc).setFiles(packZip);
  const pr = await packP; assert.ok(pr, 'pack import returned a result');
  assert.equal(pr.luts, want.luts, `LUTs imported ${pr.luts}/${want.luts}`); assert.equal(pr.sounds, want.sounds, `sounds imported ${pr.sounds}/${want.sounds}`);
  assert.ok(pr.titles >= 40, `DaVinci titles imported: ${pr.titles}`);
  const titleKinds = await pg.evaluate(() => new Set(window.__bd316.packTitles.map((t) => { const r = window.__bd316.recipeToTitle(t); return `${r.anim.in}/${r.pro.bar}/${r.anim.loop}`; })).size);
  assert.ok(titleKinds >= 12, `distinct motions in the title pack: ${titleKinds}`);
  report.push(`pack: ${pr.luts} LUTs, ${pr.titles} DaVinci titles (${titleKinds} distinct motions), ${pr.sounds} sounds`);

  // 2. footage + song through the Director pickers
  const chooser = pg.waitForEvent('filechooser'); await pg.click('[data-act=director]'); await (await chooser).setFiles(clips);
  await pg.waitForSelector('text=Pick a song from the phone', { timeout: 600e3 });
  const sc = pg.waitForEvent('filechooser'); await pg.click('text=Pick a song from the phone'); await (await sc).setFiles(song); await pg.waitForSelector('#dirGo', { timeout: 600e3 }); await pg.click('#dirGo'); await pg.waitForSelector('#dirUse', { timeout: 900e3 }); await pg.click('#dirUse');
  await pg.waitForFunction(() => window.__bd316?.P?.video?.length > 0, null, { timeout: 600e3 });
  report.push(`import + first Director edit: ${Math.round((Date.now() - t0) / 1000)} s`);

  // 3. every long-form template on the full song, with the packs
  for (const id of ['lf-music-video', 'lf-live-set', 'lf-lyric-video', 'lf-documentary', 'ds-performance', 'ds-energy', 'ds-epic']) {
    const t1 = Date.now();
    const r = await pg.evaluate(async (id) => {
      const B = window.__bd316; const media = Object.values(B.P.media).filter((m) => !m.isSfx); const t = B.templates().find((x) => x.id === id);
      await B.useTemplate(t, { aspect: '16:9', len: 9999 }, media);
      const P = B.P; const L = B.layout(P); const packIds = new Set(B.pcLuts.filter((l) => l.text).map((l) => l.id));
      const sfxMedia = new Set(Object.values(P.media).filter((m) => m.isSfx).map((m) => m.id));
      const clipLuts = P.video.map((c) => c.filter?.id).filter(Boolean);
      const roles = {}; for (const a of P.audio.filter((x) => x.role)) roles[a.role] = (roles[a.role] || 0) + 1;
      return { dur: L.duration, cuts: P.video.length, used: new Set(P.video.map((c) => c.media)).size, sections: P.lookArcSummary?.sections?.length || 0,
        packLuts: new Set(clipLuts.filter((x) => packIds.has(x))).size, anyLuts: new Set(clipLuts).size,
        sfx: P.audio.filter((a) => a.role).length, packSfx: P.audio.filter((a) => a.role && sfxMedia.has(a.media)).length, roles,
        pro: P.text.filter((x) => x.style === 'pro').length, chapters: (P.chapters || []).length, chapterCards: P.text.filter((x) => x.chapter).length,
        logo: P.stickers.some((s) => s.kind === 'logo'), lyr: P.text.filter((x) => x.lyric || x.isLyric).length };
    }, id);
    const secs = Math.round((Date.now() - t1) / 1000);
    assert.ok(Math.abs(r.dur - songLen) < 3, `${id}: edit ${r.dur}s vs song ${songLen}s`);
    assert.equal(r.used, 16, `${id}: all 16 shots used (${r.used})`);
    assert.ok(r.sections >= 3, `${id}: look arc sections ${r.sections}`);
    assert.ok(r.packLuts >= 2, `${id}: imported Drive LUTs used ${r.packLuts}`);
    assert.ok(r.packSfx >= 3, `${id}: imported Drive sounds placed ${r.packSfx}/${r.sfx}`);
    assert.ok(r.sfx <= (songLen / 60) * 8 + 4, `${id}: SFX density ${r.sfx} for ${songLen}s`);
    assert.ok(r.pro >= 1, `${id}: pro title`);
    assert.ok(r.logo, `${id}: logo on by default`);
    if (id === 'lf-live-set' || id === 'lf-documentary') assert.ok(r.chapters >= 5 && r.chapterCards >= 4, `${id}: chapters ${r.chapters}, cards ${r.chapterCards}`);
    report.push(`${id}: ${r.dur.toFixed(0)}s, ${r.cuts} cuts from ${r.used} shots, ${r.sections} look sections (${r.packLuts} Drive LUTs of ${r.anyLuts}), ${r.sfx} SFX (${r.packSfx} from Drive: ${JSON.stringify(r.roles)}), ${r.pro} pro titles, ${r.chapters} chapters, edit ${secs}s`);
  }

  // 4. a DaVinci title from the imported pack on the timeline, then playback across the whole video
  await pg.evaluate(async () => { const B = window.__bd316; await B.useTemplate(B.templates().find((x) => x.id === 'lf-music-video'), { aspect: '16:9', len: 9999 }, Object.values(B.P.media).filter((m) => !m.isSfx));
    const r = B.recipeToTitle(B.packTitles[5]); B.player.seek(30); B.addPro({ ...r, text: 'CORNUCOPIUM', sub: 'BLEEDING DEBTS 316' }); });
  const dark = [], darkOk = []; let drawMs = 0;
  for (let i = 0; i < 12; i++) {
    const at = await pg.evaluate(async (k) => { const pl = window.__bd316.player; const t = (pl.duration * (k + 0.5)) / 12; pl.seek(t); await new Promise((r) => setTimeout(r, 400)); const a = performance.now(); pl.draw(); return { t, ms: performance.now() - a }; }, i);
    drawMs = Math.max(drawMs, at.ms);
    const shot = path.join(tmp, `long-${i}.jpg`); await pg.locator('#view').screenshot({ path: shot, type: 'jpeg', quality: 70 }); const y = yavg(shot);
    if (!(y > 6)) {
      // dark stage footage is fine; a black frame from the engine or a grade that crushes the shot is not
      await pg.evaluate(async () => { const B = window.__bd316; B.__f = B.P.video.map((c) => c.filter); B.P.video.forEach((c) => { c.filter = { id: 'none', amt: 1 }; }); const f0 = B.P.filter; B.__pf = f0; B.P.filter = { id: 'none', amt: 1 }; B.player.draw(); await new Promise((r) => setTimeout(r, 150)); });
      const raw = path.join(tmp, `long-${i}-raw.jpg`); await pg.locator('#view').screenshot({ path: raw, type: 'jpeg', quality: 70 }); const y0 = yavg(raw);
      await pg.evaluate(() => { const B = window.__bd316; B.P.video.forEach((c, k) => { c.filter = B.__f[k]; }); B.P.filter = B.__pf; B.player.draw(); });
      if (y0 < 2 || y < y0 * 0.6) dark.push(`${at.t.toFixed(0)}s Y=${y} (ungraded ${y0})`); else darkOk.push(`${at.t.toFixed(0)}s ${y.toFixed(1)}/${y0.toFixed(1)}`);
    }
  }
  assert.deepEqual(dark, [], 'black frames in the long edit');
  await pg.evaluate(() => window.__bd316.player.seek(31)); await pg.waitForTimeout(500); await pg.locator('#view').screenshot({ path: path.join(tmp, 'pack-title.jpg'), type: 'jpeg', quality: 80 });
  await pg.click('#play'); await pg.waitForTimeout(2500); await pg.click('#play');
  const tc = await pg.textContent('#tc'); assert.ok(!/^00:31\.0/.test(tc), `playback moved (${tc})`);
  const mem = await pg.evaluate(() => performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1e6) : -1);
  report.push(`playback: 12 points across the video drawn, none black (dark stage shots kept their light: ${darkOk.join(', ') || 'none'}), slowest frame ${drawMs.toFixed(0)} ms, JS heap ${mem} MB`);

  // 5. logo off by choice (Settings default) and back on
  const noLogo = await pg.evaluate(async () => { localStorage.setItem('logoDefault', 'off'); const B = window.__bd316; await B.useTemplate(B.templates().find((x) => x.id === 'lf-live-set'), { aspect: '9:16', len: 9999 }, Object.values(B.P.media).filter((m) => !m.isSfx));
    const off = !B.P.stickers.some((s) => s.kind === 'logo') && B.P.noLogo === true; localStorage.removeItem('logoDefault'); return off; });
  assert.ok(noLogo, 'logo off by choice'); report.push('logo: off by Settings choice works, back on by default');

  // 6. full export of the long music video (480p to keep the software GPU run short)
  if (!process.argv.includes('--no-export')) {
    await pg.evaluate(async () => { const B = window.__bd316; await B.useTemplate(B.templates().find((x) => x.id === 'lf-music-video'), { aspect: '16:9', len: 9999 }, Object.values(B.P.media).filter((m) => !m.isSfx)); });
    const t2 = Date.now(); const dl = pg.waitForEvent('download', { timeout: 3600e3 });
    await pg.evaluate(() => window.__bd316.doExport({ res: 480, fps: 24, quality: 'medium' }));
    const out = path.join(tmp, 'long-export.mp4'); await (await dl).saveAs(out);
    const p2 = JSON.parse(spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_type,codec_name,width,height:format=duration', '-of', 'json', out]).stdout);
    const v = p2.streams.find((s) => s.codec_type === 'video'), a = p2.streams.find((s) => s.codec_type === 'audio'); const dur = +p2.format.duration;
    assert.ok(v && a, 'video + audio streams'); assert.ok(Math.abs(dur - songLen) < 3, `export ${dur}s vs ${songLen}s`);
    const lo = spawnSync('ffmpeg', ['-hide_banner', '-i', out, '-af', 'ebur128=peak=true', '-f', 'null', '-'], { encoding: 'utf8' }).stderr;
    const L = +(lo.match(/I:\s+(-?[\d.]+) LUFS\s*\n\s*Threshold/) || [])[1]; const tp = +(lo.match(/Peak:\s+(-?[\d.]+) dBFS/) || [])[1];
    assert.ok(L <= -13 && L >= -15, `export loudness ${L} LUFS`);
    ff('-i', out, '-vf', 'fps=1/30,scale=320:-2,tile=4x3', '-frames:v', '1', path.join(tmp, 'long-sheet.jpg'));
    report.push(`export: ${v.width}x${v.height} ${v.codec_name}/${a.codec_name}, ${dur.toFixed(1)} s, ${L} LUFS, true peak ${tp} dBFS, rendered in ${Math.round((Date.now() - t2) / 1000)} s`);
  }
  assert.deepEqual(problems, [], 'no page errors, GL errors or failed requests');
  ok = true;
  console.log(`LONG PASS in ${Math.round((Date.now() - t0) / 1000)} s (song ${songLen.toFixed(0)} s)\n  ${report.join('\n  ')}\n  shots in ${tmp}`);
} finally {
  await browser.close(); app.close();
  if (!ok) { console.log('LONG FAIL, files kept in', tmp, '\nreport:', report, '\nproblems:', problems.slice(0, 20)); process.exitCode = 1; }
  else if (!process.argv.includes('--keep')) await rm(tmp, { recursive: true, force: true });
}
