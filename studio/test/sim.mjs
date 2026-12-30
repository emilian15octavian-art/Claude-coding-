// Simulated user session for the on-device editor (the app Dip installs):
// 12 videos (performance + B-roll, landscape + vertical) and 1 song dropped into the AI Director,
// on the folded Fold 4, the unfolded Fold 4 and a PC window; play, every AI-team bot, a text edit,
// then a real MP4 export checked with ffprobe and an EBU R128 loudness read.
// Usage: node scripts/build-web.mjs && node test/sim.mjs [--no-export]
import { spawn, spawnSync } from 'node:child_process';
import { mkdtemp, rm, readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const pub = process.argv[2] && !process.argv[2].startsWith('--') ? path.resolve(process.argv[2]) : path.join(here, '..', 'public'); // node test/sim.mjs android-app/www -> the APK's files
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const tmp = await mkdtemp(path.join(os.tmpdir(), 'bd316-sim-'));
const ff = (...a) => { const r = spawnSync('ffmpeg', ['-v', 'error', '-y', ...a]); if (r.status) throw new Error(String(r.stderr)); };

// ---- media: 8 performance clips, 4 B-roll, 1 song with a clear beat and a louder chorus ----
const files = [];
const srcs = ['testsrc2', 'smptebars', 'rgbtestsrc', 'mandelbrot', 'life=mold=10:ratio=0.1', 'cellauto', 'testsrc', 'yuvtestsrc'];
for (let i = 0; i < 12; i++) {
  const broll = i >= 8, vertical = i % 5 === 0, d = 3 + (i % 5) * 2;
  const name = path.join(tmp, broll ? `broll_${i}.mp4` : `take_${i}.mp4`); files.push(name);
  const [w, h] = vertical ? [360, 640] : [640, 360];
  ff('-f', 'lavfi', '-t', String(d), '-i', srcs[i % srcs.length], '-f', 'lavfi', '-t', String(d), '-i', `sine=f=${200 + i * 30}`, '-vf', `scale=${w}:${h},format=yuv420p,fps=30`, '-c:v', 'libx264', '-preset', 'ultrafast', '-c:a', 'aac', '-shortest', name);
}
const song = path.join(tmp, 'song.m4a'); files.push(song);
// 120 BPM: kick every beat, snare on 2 and 4, pad; chorus (16-32 s) louder with hats
ff('-f', 'lavfi', '-i', "aevalsrc='0.6*exp(-30*mod(t,0.5))*sin(2*PI*55*t)*(1+0.6*between(t,16,32))+0.25*exp(-25*mod(t+0.5,1))*(random(0)-0.5)*(1+between(t,16,32))+0.08*sin(2*PI*220*t)+0.08*sin(2*PI*277*t)+0.05*between(t,16,32)*exp(-60*mod(t,0.25))*(random(1)-0.5):s=44100:d=40'", '-c:a', 'aac', '-b:a', '128k', song);

// ---- serve public/ like the APK does (static, no PC worker) ----
const types = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.json': 'application/json', '.wasm': 'application/wasm', '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml' };
const app = createServer(async (req, res) => {
  const rel = decodeURIComponent(new URL(req.url, 'http://x').pathname).replace(/^\/+/, '') || 'index.html';
  // test media, served like the Gallery's content:// files are served to the app's web view
  if (rel.startsWith('_gallery/')) { try { const b = await readFile(path.join(tmp, path.basename(rel))); res.writeHead(200, { 'content-type': rel.endsWith('.mp4') ? 'video/mp4' : 'audio/mp4' }); return res.end(b); } catch { res.writeHead(404); return res.end(); } }
  // the APK bundles brand/ next to public/ (scripts/release.mjs); serve it the same way
  const root = rel.startsWith('brand/') && pub.endsWith('public') ? path.join(here, '..') : pub;
  const f = path.join(root, path.normalize(rel)); if (!f.startsWith(root)) { res.writeHead(403); return res.end(); }
  try { const b = await readFile(f); res.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream' }); res.end(b); } catch { res.writeHead(404); res.end(); }
}).listen(0, '127.0.0.1');
await new Promise((r) => app.on('listening', r));
const URL0 = `http://127.0.0.1:${app.address().port}/`;

const VIEWS = { folded: { width: 360, height: 780 }, unfolded: { width: 884, height: 1104 }, pc: { width: 1440, height: 900 } };
const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const problems = []; const t0 = Date.now(); let ok = false; const report = [];
try {
  for (const [vname, vp] of Object.entries(VIEWS)) {
    const pg = await browser.newPage({ viewport: vp, hasTouch: true, acceptDownloads: true });
    pg.on('pageerror', (e) => problems.push(`${vname} pageerror ${e.message}`));
    pg.on('console', (m) => { if ((m.type() === 'error' && !/XNNPACK delegate/.test(m.text())) || /GL_INVALID|Uniform size/.test(m.text())) problems.push(`${vname} console ${m.text().slice(0, 200)}`); });
    pg.on('response', (r) => { if (r.status() >= 400) problems.push(`${vname} HTTP ${r.status()} ${r.url()}`); });
    await pg.goto(URL0); await pg.waitForSelector('#newProject');
    assert.equal(await pg.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1), false, `${vname}: home overflows`);
    assert.ok(await pg.locator('#homeTpls .tpl').count() >= 4, 'templates on home');

    // AI Director: 12 videos + 1 song
    // gallery first (videos/photos only), then the song in its own step
    const chooser = pg.waitForEvent('filechooser'); await pg.click('[data-act=director]'); const fc = await chooser;
    assert.equal(await fc.element().getAttribute('accept'), 'video/*,image/*', 'clip picker = gallery only');
    await fc.setFiles(files.filter((f) => f.endsWith('.mp4')));
    await pg.waitForSelector('text=Pick a song from the phone', { timeout: 240e3 });
    const sc = pg.waitForEvent('filechooser'); await pg.click('text=Pick a song from the phone'); const fc2 = await sc;
    assert.equal(await fc2.element().getAttribute('accept'), 'audio/*', 'song picker = audio only');
    await fc2.setFiles(files.filter((f) => !f.endsWith('.mp4')));
    // v7: the Director asks short or long, then makes 4 versions to choose from
    await pg.waitForSelector('#dirGo', { timeout: 240e3 }); assert.equal(await pg.locator('.fmtCard').count(), 2, 'short + long choice');
    await pg.click('#dirGo'); await pg.waitForSelector('#dirUse', { timeout: 300e3 });
    const nv = await pg.locator('.verCard').count(); assert.ok(nv >= 3, `the Director offers several versions (${nv})`);
    await pg.locator('.verCard').nth(1).click(); await pg.waitForTimeout(600); await pg.click('#dirPlay'); await pg.waitForTimeout(1200); await pg.click('#dirPlay');
    assert.ok(!(await pg.textContent('#dirTime')).startsWith('00:00.0'), 'a version plays in the picker');
    await pg.locator('.verCard').nth(0).click(); await pg.waitForTimeout(300); await pg.click('#dirUse');
    await pg.waitForFunction(() => window.__bd316?.P?.video?.length > 0, null, { timeout: 240e3 });
    const info = await pg.evaluate(() => { const P = window.__bd316.P; return { tpl: P.template, clips: P.video.length, media: Object.keys(P.media).length, used: new Set(P.video.map((c) => c.media)).size, fx: P.effects.length, bpm: P.beats?.bpm, music: P.audio.some((a) => a.kind === 'music') }; });
    assert.equal(info.media, 13, 'all 13 files imported'); assert.ok(info.music, 'song on the timeline'); assert.equal(info.used, 12, `all 12 clips used (${info.used})`);
    assert.ok(Math.abs(info.bpm - 120) < 3, `tempo ${info.bpm}`); assert.ok(info.clips >= 10);

    // playback advances
    await pg.click('#play'); await pg.waitForTimeout(1500); await pg.click('#play');
    const tc = await pg.textContent('#tc'); assert.ok(!tc.startsWith('00:00:00'), `playback moved (${tc})`);

    // every AI-team bot answers
    for (let i = 0; i < 10; i++) {
      await pg.evaluate(() => window.__bd316.openPanel('ai')); await pg.locator('.bot').nth(i).click();
      await pg.waitForSelector('.botsay', { timeout: 20e3 });
    }
    // QA army: auto-fix everything it can, then nothing fixable is left
    await pg.evaluate(() => window.__bd316.openPanel('ai')); await pg.locator('.bot', { hasText: 'QA army' }).click(); await pg.waitForSelector('.botsay', { timeout: 30e3 });
    const fixBtn = pg.locator('.opt', { hasText: 'Auto-fix all' }); if (await fixBtn.count()) { await fixBtn.click(); await pg.waitForSelector('.botsay', { timeout: 30e3 }); }
    const qaLine = await pg.locator('.botsay').first().textContent(); const score = +(qaLine.match(/Score (\d+)/) || [])[1];
    assert.ok(score >= 80, `QA score after auto-fix: ${qaLine}`); assert.ok(!(await pg.locator('.opt', { hasText: 'Auto-fix all' }).count()), 'nothing fixable left');
    report.push(`${vname}: QA army ${qaLine.slice(0, 80)}`);
    // add a caption via the Caption bot, a text layer via the AI command, move it
    await pg.evaluate(() => window.__bd316.aiCommand('add text "TEST HOOK" '));
    const moved = await pg.evaluate(() => { const P = window.__bd316.P; const t = P.text.find((x) => x.text === 'TEST HOOK'); t.x = 0.3; t.y = 0.2; return !!t; });
    assert.ok(moved, 'text added from the prompt bar');
    assert.equal(await pg.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1), false, `${vname}: editor overflows`);
    await pg.screenshot({ path: path.join(tmp, `editor-${vname}.png`) });
    report.push(`${vname}: ${info.tpl}, ${info.clips} cuts from ${info.used} clips, ${info.fx} effects`);

    if (vname === 'pc') {
      // every template x every format renders frames (no GL errors, not black)
      const combos = await pg.evaluate(() => window.__bd316.templates().map((t) => t.id));
      let drawn = 0; const dark = [];
      for (const id of combos) for (const aspect of ['9:16', '16:9', '1:1', '4:5']) {
        await pg.evaluate(async ({ id, aspect }) => { const B = window.__bd316; const P0 = B.P; const t = B.templates().find((x) => x.id === id); const media = Object.values(P0.media);
          const np = B.autoEdit({ template: t, media, song: media.find((m) => m.kind === 'audio'), aspect, name: `${id} ${aspect}` }); np.id = P0.id; await B.openProject(np.id, np);
          const pl = B.player; await pl.prepare(); pl.seek(pl.duration * 0.45); await new Promise((r) => setTimeout(r, 350)); pl.draw(); }, { id, aspect });
        const shot = path.join(tmp, `tpl-${id}-${aspect.replace(':', 'x')}.jpg`); await pg.locator('#view').screenshot({ path: shot, type: 'jpeg', quality: 70 });
        const st = spawnSync('ffmpeg', ['-v', 'error', '-i', shot, '-vf', 'signalstats,metadata=print:key=lavfi.signalstats.YAVG:file=-', '-f', 'null', '-'], { encoding: 'utf8' });
        const y = +((st.stdout + st.stderr).match(/YAVG=([\d.]+)/) || [])[1]; if (!(y > 6)) dark.push(`${id} ${aspect} Y=${y}`); drawn++;
      }
      assert.deepEqual(dark, [], 'black preview frames'); report.push(`render matrix: ${combos.length} templates x 4 formats = ${drawn} previews drawn, none black`);
    }
    if (vname === 'pc' && !process.argv.includes('--no-export')) {
      const dl = pg.waitForEvent('download', { timeout: 600e3 });
      await pg.evaluate(() => window.__bd316.doExport({ res: 720, fps: 30, quality: 'medium' }));
      const out = path.join(tmp, 'export.mp4'); await (await dl).saveAs(out);
      const pr = JSON.parse(spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_type,width,height:format=duration', '-of', 'json', out]).stdout);
      const v = pr.streams.find((s) => s.codec_type === 'video'); assert.ok(v && v.width >= 720, 'video stream');
      assert.ok(pr.streams.some((s) => s.codec_type === 'audio'), 'audio stream');
      const dur = +pr.format.duration;
      const lo = spawnSync('ffmpeg', ['-hide_banner', '-i', out, '-af', 'ebur128', '-f', 'null', '-'], { encoding: 'utf8' }).stderr.match(/I:\s+(-?[\d.]+) LUFS\s*\n\s*Threshold/);
      const L = lo ? +lo[1] : NaN; assert.ok(L <= -13 && L >= -20, `export loudness ${L} LUFS`);
      report.push(`export: ${v.width}x${v.height}, ${dur.toFixed(1)} s, ${L} LUFS`);
    }
    await pg.close();
  }
  // native app path: a mocked Capacitor FilePicker (Android Photo Picker) returns gallery files by
  // webPath, the app streams them into storage and imports them
  {
    const pg = await browser.newPage({ viewport: VIEWS.folded, hasTouch: true });
    pg.on('pageerror', (e) => problems.push(`native pageerror ${e.message}`));
    const vids = files.filter((f) => f.endsWith('.mp4')).slice(0, 4).map((f) => path.basename(f)), songName = path.basename(files.find((f) => !f.endsWith('.mp4')));
    await pg.addInitScript(({ vids, songName }) => { window.__picks = []; window.Capacitor = { isNativePlatform: () => true, convertFileSrc: (x) => x, Plugins: { FilePicker: {
      pickMedia: async (o) => { window.__picks.push(['media', o.limit]); return { files: vids.map((n) => ({ webPath: `/_gallery/${n}`, name: n, mimeType: 'video/mp4' })) }; },
      pickImages: async () => ({ files: [] }), pickFiles: async (o) => { window.__picks.push(['files', (o.types || []).join()]); return { files: [{ webPath: `/_gallery/${songName}`, name: songName, mimeType: 'audio/mp4' }] }; } } } }; }, { vids, songName });
    await pg.goto(URL0); await pg.waitForSelector('#newProject');
    await pg.click('[data-act=director]'); await pg.waitForSelector('text=Pick a song from the phone', { timeout: 120e3 }); await pg.click('text=Pick a song from the phone');
    await pg.waitForSelector('#dirGo', { timeout: 120e3 }); await pg.click('#dirGo'); await pg.waitForSelector('#dirUse', { timeout: 300e3 }); await pg.click('#dirUse');
    await pg.waitForFunction(() => window.__bd316?.P?.video?.length > 0, null, { timeout: 120e3 });
    const got = await pg.evaluate(async () => ({ picks: window.__picks, media: Object.values(window.__bd316.P.media).map((m) => m.kind), inbox: await (async () => { try { const d = await (await navigator.storage.getDirectory()).getDirectoryHandle('incoming'); let n = 0; for await (const k of d.keys()) n++; return n; } catch { return -1; } })() }));
    assert.deepEqual(got.picks, [['media', 0], ['files', 'audio/*']], 'gallery (unlimited) first, then the audio picker');
    assert.equal(got.media.filter((k) => k === 'video').length, 4); assert.ok(got.media.includes('audio'));
    assert.ok(got.inbox <= 0, 'gallery copies cleaned up after import');
    report.push(`native: Photo Picker mock → ${got.media.length} files streamed + imported, temp copies cleaned`);
    await pg.close();
  }
  assert.deepEqual(problems, [], 'no page errors, GL errors or failed requests');
  ok = true;
  console.log(`SIM PASS in ${Math.round((Date.now() - t0) / 1000)} s\n  ${report.join('\n  ')}`);
} finally {
  await browser.close(); app.close();
  if (ok) await rm(tmp, { recursive: true, force: true }); else { console.log('files kept in', tmp, '\nproblems:', problems.slice(0, 20)); await writeFile(path.join(tmp, 'problems.txt'), problems.join('\n')); process.exitCode = 1; }
}
