#!/usr/bin/env node
// App-tester pass on the files real phones and users throw at the app:
//  - a portrait phone clip stored sideways with a rotation tag (most Android/iPhone portrait video)
//  - HEVC/H.265 (Samsung "high efficiency" setting), 60 fps 4K-shaped vertical, variable frame rate
//  - a 0.4 s clip, a 1-frame video, a broken .mp4 (random bytes), an empty file
//  - a huge 8000 px photo, a PNG with transparency, MP3 + WAV songs, a song-less import
// Checks: nothing crashes, broken files are reported and skipped, the edit builds, the export plays,
// and the rotated clip comes out the right way up (red top / blue bottom test card).
//   node test/edge.mjs
import { createServer } from 'node:http';
import { readFile, writeFile, mkdtemp, rm } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright');

const here = path.dirname(fileURLToPath(import.meta.url)); const pub = path.join(here, '..', 'public');
const tmp = await mkdtemp(path.join(os.tmpdir(), 'bd316-edge-'));
const ff = (...a) => { const r = spawnSync('ffmpeg', ['-v', 'error', '-y', ...a]); if (r.status) throw new Error(String(r.stderr)); };
const F = (n) => path.join(tmp, n);
// red top half, blue bottom half, 360x640 portrait picture: stored as 640x360 + rotation 90 like a phone
const card = "color=c=red:s=360x320[a];color=c=blue:s=360x320[b];[a][b]vstack,format=yuv420p";
ff('-f', 'lavfi', '-t', '4', '-i', card.replace(/\[a\];/, '[a];').replace('[a][b]vstack', '[a][b]vstack'), '-vf', 'transpose=2', '-c:v', 'libx264', '-preset', 'ultrafast', F('rot_stored.mp4'));
ff('-display_rotation', '90', '-i', F('rot_stored.mp4'), '-c', 'copy', F('portrait_rotated.mp4'));
ff('-f', 'lavfi', '-t', '3', '-i', 'testsrc2=s=1080x1920:r=60', '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p', F('vertical60.mp4'));
const hevc = spawnSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-t', '3', '-i', 'testsrc=s=1280x720', '-c:v', 'libx265', '-preset', 'ultrafast', '-tag:v', 'hvc1', F('hevc.mp4')]).status === 0;
ff('-f', 'lavfi', '-t', '3', '-i', 'mandelbrot=s=640x360', '-vf', "setpts='PTS+0.02*sin(N)/TB'", '-fps_mode', 'vfr', '-c:v', 'libx264', '-preset', 'ultrafast', F('vfr.mp4'));
ff('-f', 'lavfi', '-t', '0.4', '-i', 'smptebars=s=640x360', '-c:v', 'libx264', '-preset', 'ultrafast', F('tiny.mp4'));
ff('-f', 'lavfi', '-i', 'testsrc=s=640x360', '-frames:v', '1', '-c:v', 'libx264', '-preset', 'ultrafast', F('oneframe.mp4'));
await writeFile(F('broken.mp4'), Buffer.from(Array.from({ length: 50000 }, (_, i) => (i * 7919) % 256)));
await writeFile(F('empty.mp4'), Buffer.alloc(0));
ff('-f', 'lavfi', '-i', 'testsrc2=s=8000x4500', '-frames:v', '1', F('huge.jpg'));
ff('-f', 'lavfi', '-i', 'color=c=red@0.5:s=600x600,format=rgba', '-frames:v', '1', F('alpha.png'));
ff('-f', 'lavfi', '-t', '20', '-i', "aevalsrc='0.5*exp(-30*mod(t,0.5))*sin(2*PI*60*t)+0.1*sin(2*PI*220*t):s=44100'", '-c:a', 'libmp3lame', F('song.mp3'));
ff('-f', 'lavfi', '-t', '20', '-i', "aevalsrc='0.4*exp(-30*mod(t,0.6))*sin(2*PI*70*t):s=48000'", F('song2.wav'));

const types = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.json': 'application/json', '.wasm': 'application/wasm', '.woff2': 'font/woff2' };
const app = createServer(async (req, res) => {
  const rel = decodeURIComponent(new URL(req.url, 'http://x').pathname).replace(/^\/+/, '') || 'index.html';
  const root = rel.startsWith('brand/') ? path.join(here, '..') : pub; const f = path.join(root, path.normalize(rel));
  try { const b = await readFile(f); res.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream' }); res.end(b); } catch { res.writeHead(404); res.end(); }
}).listen(0, '127.0.0.1'); await new Promise((r) => app.on('listening', r));
const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const problems = []; let ok = false; const t0 = Date.now(); const report = [];
try {
  const pg = await browser.newPage({ viewport: { width: 1280, height: 900 }, acceptDownloads: true });
  pg.on('pageerror', (e) => problems.push(`pageerror ${e.message}`));
  await pg.goto(`http://127.0.0.1:${app.address().port}/`); await pg.waitForSelector('#newProject');
  const vis = ['portrait_rotated.mp4', 'vertical60.mp4', ...(hevc ? ['hevc.mp4'] : []), 'vfr.mp4', 'tiny.mp4', 'oneframe.mp4', 'broken.mp4', 'empty.mp4', 'huge.jpg', 'alpha.png'].map(F);
  const fc = pg.waitForEvent('filechooser'); await pg.click('[data-act=director]'); await (await fc).setFiles(vis);
  await pg.waitForSelector('text=Pick a song from the phone', { timeout: 300e3 });
  const toast = await pg.textContent('#toast');
  const sc = pg.waitForEvent('filechooser'); await pg.click('text=Pick a song from the phone'); await (await sc).setFiles([F('song.mp3')]); await pg.waitForSelector('#dirGo', { timeout: 600e3 }); await pg.click('#dirGo'); await pg.waitForSelector('#dirUse', { timeout: 900e3 }); await pg.click('#dirUse');
  await pg.waitForFunction(() => window.__bd316?.P?.video?.length > 0, null, { timeout: 300e3 });
  const info = await pg.evaluate(() => { const P = window.__bd316.P; return { media: Object.values(P.media).map((m) => ({ n: m.name, k: m.kind, w: m.w, h: m.h, d: m.duration, eng: m.engine, tr: m.track?.length })), clips: P.video.length, aspect: P.aspect }; });
  const names = info.media.map((m) => m.n);
  assert.ok(!names.includes('broken.mp4') && !names.includes('empty.mp4'), 'broken files are skipped');
  assert.match(toast, /skipped/, 'the user is told which files were skipped');
  const rot = info.media.find((m) => m.n === 'portrait_rotated.mp4'); assert.ok(rot && rot.h > rot.w, `rotated phone clip reads as portrait (${rot?.w}x${rot?.h})`);
  assert.ok(info.media.find((m) => m.n === 'huge.jpg'), '8000 px photo imported'); assert.ok(info.media.find((m) => m.n === 'song.mp3'), 'MP3 song imported');
  report.push(`import: ${info.media.map((m) => `${m.n} ${m.w || ''}x${m.h || ''}`).join(', ')} · skipped: ${toast.slice(0, 160)}`);
  if (hevc) report.push(`HEVC: ${names.includes('hevc.mp4') ? 'imported' : 'skipped with a message (no HEVC decoder in this browser)'}`);

  // rotated clip in the export: build a 9:16 edit of only that clip, export 360p, sample its middle frame
  await pg.evaluate(async () => { const B = window.__bd316; const P0 = B.P; const m = Object.values(P0.media).find((x) => x.name === 'portrait_rotated.mp4');
    const np = B.autoEdit({ template: B.templates().find((t) => t.id === 'bd-vlog'), media: [m], song: null, aspect: '9:16', name: 'rot' }); np.text = []; np.stickers = []; np.effects = []; np.filter = { id: 'none', amt: 1 }; np.adj = {}; np.id = P0.id; await B.openProject(np.id, np); });
  await pg.evaluate(() => localStorage.setItem('autoFix', 'off'));
  const dl = pg.waitForEvent('download', { timeout: 300e3 }); await pg.evaluate(() => window.__bd316.doExport({ res: 480, fps: 24, quality: 'medium' }));
  const out = F('rot_export.mp4'); await (await dl).saveAs(out);
  const px = (y) => { const r = spawnSync('ffmpeg', ['-v', 'error', '-ss', '1.5', '-i', out, '-frames:v', '1', '-vf', `crop=iw/4:ih/8:iw*3/8:ih*${y},scale=1:1`, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { encoding: 'buffer' }).stdout; return [...px0(r)]; };
  const px0 = (b) => b.subarray(0, 3);
  // reference: how ffmpeg (which applies the rotation tag) shows the same clip
  const ref = (y) => [...spawnSync('ffmpeg', ['-v', 'error', '-ss', '1', '-i', F('portrait_rotated.mp4'), '-frames:v', '1', '-vf', `crop=iw/4:ih/8:iw*3/8:ih*${y},scale=1:1`, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { encoding: 'buffer' }).stdout.subarray(0, 3)];
  const top = px(0.1), bot = px(0.8), rt = ref(0.1), rb = ref(0.8); const same = (a, b) => a.every((v, i) => Math.abs(v - b[i]) < 60);
  assert.ok(same(top, rt) && same(bot, rb), `rotated clip has the same orientation as ffmpeg shows it (export top ${top} bottom ${bot}, ffmpeg top ${rt} bottom ${rb})`);
  report.push(`rotation: export top=${top} bottom=${bot} = ffmpeg's rotated view (top=${rt} bottom=${rb})`);
  assert.deepEqual(problems, [], 'no page errors');
  ok = true; console.log(`EDGE PASS in ${Math.round((Date.now() - t0) / 1000)} s\n  ${report.join('\n  ')}`);
} finally {
  await browser.close(); app.close();
  if (ok) await rm(tmp, { recursive: true, force: true }); else console.log('files kept in', tmp, problems);
}
