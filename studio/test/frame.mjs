#!/usr/bin/env node
// Keep-in-frame check on real footage. Imports clips in the app (Chromium, CPU MediaPipe): faces and
// people are tracked at import. Then every template in every format is built from them and EVERY frame
// (30 fps) is checked in Node: the tracked subject (or at least its face) must be inside the frame.
// Writes contact sheets (frames with the detected box) for a human look.
//   node test/frame.mjs <folder with take_*.mp4 / *.jpg and one song.*> [--sheets]
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { readFile, readdir, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright');
import { autoEdit } from '../public/cut/autoedit.js';
import { TEMPLATES } from '../public/cut/templates.js';
import { layout, frameAt } from '../public/cut/timeline.js';
import { subjectAt, inFrame, project, targetOf } from '../public/cut/framing.js';
import { autoFix } from '../public/cut/qa.js';

const here = path.dirname(fileURLToPath(import.meta.url)); const pub = path.join(here, '..', 'public');
const dir = path.resolve(process.argv[2] || '.'); const files = (await readdir(dir)).filter((f) => /\.(mp4|mov|jpe?g|png|m4a|mp3|wav)$/i.test(f) && !/^sheet/i.test(f)).map((f) => path.join(dir, f));
const types = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.json': 'application/json', '.wasm': 'application/wasm', '.woff2': 'font/woff2', '.tflite': 'application/octet-stream' };
const app = createServer(async (req, res) => {
  const rel = decodeURIComponent(new URL(req.url, 'http://x').pathname).replace(/^\/+/, '') || 'index.html';
  const root = rel.startsWith('brand/') ? path.join(here, '..') : pub; const f = path.join(root, path.normalize(rel));
  try { const b = await readFile(f); res.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream' }); res.end(b); } catch { res.writeHead(404); res.end(); }
}).listen(0, '127.0.0.1'); await new Promise((r) => app.on('listening', r));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const t0 = Date.now();
try {
  const pg = await browser.newPage({ viewport: { width: 1280, height: 900 } }); const errs = [];
  pg.on('pageerror', (e) => errs.push(e.message));
  await pg.goto(`http://127.0.0.1:${app.address().port}/`); await pg.waitForSelector('#newProject');
  const fc = pg.waitForEvent('filechooser'); await pg.click('[data-act=director]'); await (await fc).setFiles(files.filter((f) => !/\.(m4a|mp3|wav)$/i.test(f)));
  await pg.waitForSelector('text=Pick a song from the phone', { timeout: 600e3 });
  const songs = files.filter((f) => /\.(m4a|mp3|wav)$/i.test(f));
  if (songs.length) { const sc = pg.waitForEvent('filechooser'); await pg.click('text=Pick a song from the phone'); await (await sc).setFiles(songs); } else await pg.click('text=No song'); await pg.waitForSelector('#dirGo', { timeout: 600e3 }); await pg.click('#dirGo'); await pg.waitForSelector('#dirUse', { timeout: 900e3 }); await pg.click('#dirUse');
  await pg.waitForFunction(() => window.__bd316?.P?.video?.length > 0, null, { timeout: 600e3 });
  const P0 = await pg.evaluate(() => JSON.parse(JSON.stringify(window.__bd316.P)));
  const media = Object.values(P0.media); await (await import('node:fs/promises')).writeFile(path.join(dir, 'media.json'), JSON.stringify(media)); const vis = media.filter((m) => m.kind !== 'audio');
  const tracked = vis.filter((m) => m.track?.length);
  console.log(`import: ${vis.length} clips, ${tracked.length} with a subject track (${vis.map((m) => `${m.name}: ${m.track?.length || 0} pts${m.track?.some((e) => e.face) ? ' +face' : ''}${m.trackError ? ` ERR ${m.trackError}` : ''}`).join(', ')}) in ${Math.round((Date.now() - t0) / 1000)} s`);
  assert.ok(tracked.length >= Math.ceil(vis.length * 0.75), 'subjects found in most real clips');
  assert.deepEqual(errs, [], 'no page errors');

  // every template x format x frame: subject in frame
  const song = media.find((m) => m.kind === 'audio') || null; let frames = 0, checked = 0, edge = 0; const bad = [];
  for (const t of TEMPLATES) for (const aspect of ['9:16', '16:9', '1:1', '4:5']) {
    const P = autoEdit({ template: t, media, song, aspect, targetLen: 20 }); const L = layout(P); const [aw, ah] = aspect.split(':').map(Number);
    for (let f = 0; f < L.duration * 30; f++) {
      const T = f / 30; const fr = frameAt(P, T, L); frames++;
      for (const ly of fr.layers) {
        const m = P.media[ly.media]; const box = subjectAt(m.track, m.kind === 'image' ? 0 : ly.srcT); if (!box) continue; checked++;
        const st = inFrame(ly.params, box, m.w / m.h, aw / ah); if (st === 'edge') edge++; else if (st === 'out') bad.push(`${t.id} ${aspect} t=${T.toFixed(2)} ${m.name} box ${JSON.stringify(project(box, ly.params, m.w / m.h, aw / ah)).slice(0, 90)}`);
      }
    }
  }
  console.log(`frames: ${frames} rendered frames, ${checked} subject checks (2 per frame during a transition), ${bad.length} out of frame, ${edge} at the source edge (subject cut by the camera itself)`);
  if (bad.length) console.log(bad.slice(0, 15).join('\n'));
  assert.equal(bad.length, 0, 'subject left the frame');

  if (process.argv.includes('--sheets')) {
    const out = path.join(dir, 'sheets'); await mkdir(out, { recursive: true });
    for (const aspect of ['9:16', '1:1']) {
      const P = autoEdit({ template: TEMPLATES.find((x) => x.id === 'bd-signature-short'), media, song, aspect, targetLen: 14 }); const qa = autoFix(P); console.log(`sheet ${aspect}: QA ${qa.score}/100, fixed: ${qa.fixed.map((x) => x.msg).join(' | ') || 'nothing'}`);
      await pg.evaluate(async (np) => { const B = window.__bd316; np.id = B.P.id; await B.openProject(np.id, np); await B.player.prepare(); }, P);
      for (const T of [0.5, 2.5, 4.5, 6.5, 8.5, 10.5]) {
        await pg.evaluate(async (T) => { const pl = window.__bd316.player; pl.seek(T); await new Promise((r) => setTimeout(r, 400)); pl.draw(); }, T);
        // draw the subject box the engine used, on top of the preview
        const fr = frameAt(P, T); const ly = fr.layers.at(-1); const m = P.media[ly.media]; const b = subjectAt(m.track, ly.srcT); const [aw, ah] = aspect.split(':').map(Number);
        const pb = b ? project(targetOf(ly.params, b, m.w / m.h, aw / ah), ly.params, m.w / m.h, aw / ah) : null;
        await pg.evaluate((pb) => { document.querySelector('#dbgBox')?.remove(); if (!pb) return; const v = document.querySelector('#view').getBoundingClientRect(); const d = document.createElement('div'); d.id = 'dbgBox'; Object.assign(d.style, { position: 'fixed', zIndex: 99, border: '2px solid lime', left: `${v.left + (pb.x - pb.w / 2) * v.width}px`, top: `${v.top + (pb.y - pb.h / 2) * v.height}px`, width: `${pb.w * v.width}px`, height: `${pb.h * v.height}px`, pointerEvents: 'none' }); document.body.append(d); }, pb);
        await pg.locator('#view').screenshot({ path: path.join(out, `${aspect.replace(':', 'x')}-${T}.png`) });
      }
    }
    console.log('contact frames in', out);
  }
  console.log(`FRAME PASS in ${Math.round((Date.now() - t0) / 1000)} s`);
} finally { await browser.close(); app.close(); }
