// v6 browser test: overlays (blend/mask/chroma), freeze/reverse/extract audio/copy look, text templates,
// sound FX + ducking, viral moments, colour AI, framing comps, lyric tools, cover/WAV/MP4 export, prompt bar.
// Usage: node scripts/build-web.mjs && node test/v6ui.mjs [public-dir]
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
const tmp = await mkdtemp(path.join(os.tmpdir(), 'bd316-v6ui-'));
const ff = (...a) => { const r = spawnSync('ffmpeg', ['-v', 'error', '-y', ...a]); if (r.status) throw new Error(String(r.stderr)); };
const files = [];
for (let i = 0; i < 4; i++) { const f = path.join(tmp, `take_${i}.mp4`); ff('-f', 'lavfi', '-t', '5', '-i', ['testsrc2', 'smptebars', 'mandelbrot', 'testsrc'][i], '-f', 'lavfi', '-t', '5', '-i', `sine=f=${300 + i * 50}`, '-vf', 'scale=640:360,format=yuv420p,fps=30', '-c:v', 'libx264', '-preset', 'ultrafast', '-c:a', 'aac', '-shortest', f); files.push(f); }
const green = path.join(tmp, 'green.mp4'); ff('-f', 'lavfi', '-t', '4', '-i', 'color=c=0x00ff00:s=320x240:r=30', '-vf', 'drawbox=x=110:y=70:w=100:h=100:color=red:t=fill', '-pix_fmt', 'yuv420p', green);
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
const problems = []; const log = (...a) => console.log('  ·', ...a); const t0 = Date.now();
try {
  const pg = await browser.newPage({ viewport: { width: 360, height: 780 }, hasTouch: true, acceptDownloads: true });
  const errs = []; pg.on('pageerror', (e) => errs.push(e.message));
  await pg.goto(URL0); await pg.waitForSelector('#newProject');
  const chooser = pg.waitForEvent('filechooser'); await pg.click('[data-act=director]'); await (await chooser).setFiles(files);
  await pg.waitForSelector('text=Pick a song from the phone', { timeout: 240e3 });
  const sc = pg.waitForEvent('filechooser'); await pg.click('text=Pick a song from the phone'); await (await sc).setFiles(song); await pg.waitForSelector('#dirGo', { timeout: 600e3 }); await pg.click('#dirGo'); await pg.waitForSelector('#dirUse', { timeout: 900e3 }); await pg.click('#dirUse');
  await pg.waitForFunction(() => window.__bd316?.P?.video?.length > 0, null, { timeout: 240e3 }); await pg.waitForTimeout(1200);
  const E = (fn, arg) => pg.evaluate(fn, arg);
  let SID = null; const center = () => E((id) => { const B = window.__bd316; const c = B.player.out; const b = B.player.boxes[id]; if (!b) return [-1, -1, -1]; const x = c.getContext('2d').getImageData(Math.floor(b.x + b.w * 0.1), Math.floor(b.y + b.h * 0.15), 1, 1).data; return [...x].slice(0, 3); }, SID);

  // 1) overlay: green-screen video on top, chroma key, blend, mask
  const pick = pg.waitForEvent('filechooser'); const add = E(() => window.__bd316.addOverlay()); await (await pick).setFiles(green); await add;
  await pg.waitForFunction(() => window.__bd316.P.stickers.some((s) => s.kind === 'video'), null, { timeout: 60e3 });
  const sid = await E(() => { const B = window.__bd316, s = B.P.stickers.find((x) => x.kind === 'video'); B.select('sticker', s.id); B.player.seek(s.start + 0.5); return s.id; });
  SID = sid; await pg.waitForTimeout(1500); await E(() => window.__bd316.player.draw());
  const tools = await pg.$$eval('#toolbar .tool', (b) => b.map((x) => x.textContent.trim()));
  for (const n of ['Blend', 'Mask', 'Chroma key', 'Filters', 'Adjust', 'Volume', 'Speed', 'Flip', 'Hide']) if (!tools.some((t) => t.includes(n))) problems.push(`layer toolbar misses ${n}`);
  const before = await center(); log('overlay pixel before key', before);
  if (!(before[1] > 150 && before[0] < 120)) problems.push(`overlay not drawn where expected (pixel ${before})`);
  await E((id) => { const B = window.__bd316, s = B.P.stickers.find((x) => x.id === id); s.chroma = { on: true, color: [0, 1, 0], sim: 0.4, smooth: 0.1, spill: 0.5 }; B.player.draw(); }, sid);
  const keyed = await center(); log('after chroma key', keyed);
  if (keyed[1] > 200 && keyed[0] < 60) problems.push(`chroma key left the green (pixel ${keyed})`);
  for (const panel of ['blend', 'mask', 'chroma', 'layerspeed', 'filters', 'adjust', 'volume']) { await E((k) => window.__bd316.openPanel(k), panel); await pg.waitForTimeout(150); if (!(await pg.locator('#sheet:not([hidden])').count())) problems.push(`layer panel ${panel} did not open`); }
  await E((id) => { const B = window.__bd316, s = B.P.stickers.find((x) => x.id === id); s.mask = { shape: 'circle', size: 0.8, feather: 0.3 }; s.blend = 'screen'; s.border = { width: 0.3, color: '#ffd166' }; B.player.draw(); }, sid);
  const masked = await center(); log('masked + screen', masked);

  // 2) clip tools: freeze, reverse, extract audio, copy/paste look, auto-enhance, match colour, framing
  const r2 = await E(async () => {
    const B = window.__bd316, P = B.P; const out = {};
    const c0 = P.video[0]; B.select('clip', c0.id); const n0 = P.video.length;
    B.player.seek(0.6); document.querySelector('#toolbar') && [...document.querySelectorAll('#toolbar .tool')].find((b) => /Freeze/.test(b.textContent))?.click();
    out.freeze = P.video.length - n0; out.hasFreeze = P.video.some((c) => c.freeze);
    const c1 = P.video.find((c) => !c.freeze); B.select('clip', c1.id); [...document.querySelectorAll('#toolbar .tool')].find((b) => /Reverse/.test(b.textContent))?.click(); out.reverse = !!c1.reverse;
    c1.vol = 1; const a0 = P.audio.length; B.extractAudio(); out.extract = P.audio.length - a0; out.muted = c1.vol === 0;
    c1.filter = { id: 'cyber', amt: 0.8 }; c1.adj = { contrast: 0.3 }; B.copyLook(); B.select('clip', P.video.at(-1).id); B.pasteLook(); out.paste = P.video.at(-1).filter?.id === 'cyber';
    B.select('clip', P.video.at(-1).id); await B.autoEnhanceClip(); out.enh = Object.keys(P.video.at(-1).adj || {}).length;
    await B.matchAll(P.video[0]); out.matched = P.video.filter((c) => c.adj && Number.isFinite(c.adj.exposure)).length;
    B.select('clip', P.video[0].id); B.openPanel('framing'); out.framingPanel = !document.querySelector('#sheet').hidden;
    P.frameComp = 'closeup'; B.player.draw(); P.frameComp = 'thirds'; B.player.draw(); P.frameComp = 'keep';
    return out;
  });
  log('clip tools', JSON.stringify(r2));
  if (r2.freeze < 1 || !r2.hasFreeze) problems.push('freeze frame did not add a held clip');
  if (!r2.reverse) problems.push('reverse did not toggle'); if (r2.extract !== 1 || !r2.muted) problems.push('extract audio failed');
  if (!r2.paste) problems.push('paste look failed'); if (!r2.enh) problems.push('auto-enhance wrote nothing'); if (r2.matched < 2) problems.push('match colour wrote too few clips');
  if (!r2.framingPanel) problems.push('framing panel did not open');

  // 3) text templates + animation durations + guides + layer anims
  const r3 = await E(() => { const B = window.__bd316, P = B.P; const n = P.text.length; const tps = document.querySelector('#sheet'); void tps;
    B.select(null); B.openPanel('text'); const btns = [...document.querySelectorAll('#sheetBody .tstyle')].filter((b) => /Typewriter|Hook \(red box\)|Neon sign/.test(b.textContent)); btns.forEach((b) => b.click());
    const t = P.text.at(-1); B.select('text', t.id); B.openPanel('textanim'); const sl = [...document.querySelectorAll('#sheetBody .sl')].map((x) => x.textContent); B.cycleGuides(); B.player.draw(); const g = B.player.guides; B.cycleGuides(); B.cycleGuides(); B.cycleGuides();
    return { added: P.text.length - n, sliders: sl.filter((x) => /duration/.test(x)).length, guides: g, guidesOff: B.player.guides }; });
  log('text', JSON.stringify(r3));
  if (r3.added < 3) problems.push(`text templates added ${r3.added}`); if (r3.sliders < 2) problems.push('animation duration sliders missing'); if (r3.guides !== 'tiktok' || r3.guidesOff !== null) problems.push('guides cycle broken');

  // 4) sound: FX preset, ducking, split, viral moments panel
  const r4 = await E(() => { const B = window.__bd316, P = B.P; const m = P.audio.find((a) => a.kind === 'music'); B.select('audio', m.id); B.openPanel('viral'); const rows = document.querySelectorAll('#sheetBody .vm').length;
    const use = [...document.querySelectorAll('#sheetBody .vm button')].find((b) => /Use this part/.test(b.textContent)); use?.click(); const used = m.in > 0 || m.out < 30;
    B.select('audio', m.id); B.openPanel('afx'); [...document.querySelectorAll('#sheetBody .opt')].find((b) => /Cathedral/.test(b.textContent))?.click();
    P.duck = { on: true, level: 0.3 }; const v = P.audio.find((a) => a.kind === 'voice'); v.afx = { preset: 'voice', bass: 0, mid: 2, treble: 1 };
    return { rows, used, afx: m.afx?.preset }; });
  log('sound', JSON.stringify(r4));
  if (r4.rows < 1) problems.push('viral moments listed nothing'); if (r4.afx !== 'hall') problems.push('sound FX preset not set');
  await E(() => { const B = window.__bd316, m = B.P.audio.find((a) => a.kind === 'music'); m.in = 0; m.out = 30; m.start = 0; });
  await E(async () => { const B = window.__bd316; B.player.seek(1); await B.player.play(); await new Promise((r) => setTimeout(r, 1200)); B.player.pause(); });

  // 5) lyric tools on a few lines
  const r5 = await E(() => { const B = window.__bd316, P = B.P; P.text = P.text.filter((t) => !t.lyric); [['Fire in the city night tonight we burn it down', 2], ['Grace in the noise', 4.1]].forEach(([text, s], i) => P.text.push({ id: `L${i}`, text, style: 'lyric', lyric: true, start: s, end: s + 1.6, x: 0.5, y: 0.72, scale: 1, rot: 0, anim: { in: 'words' } }));
    B.openPanel('lyricedit'); const btn = (re) => [...document.querySelectorAll('#sheetBody button')].find((b) => re.test(b.textContent));
    btn(/Close small gaps/)?.click(); const gap = +(P.text.find((t) => t.id === 'L0').end).toFixed(2); btn(/Balance long lines/)?.click(); const bal = P.text.find((t) => t.id === 'L0').text.includes('\n');
    const has = { tap: !!btn(/Tap to sync/), snap: !!btn(/Snap to vocal/), offset: [...document.querySelectorAll('#sheetBody .sl')].some((x) => /Sync offset/.test(x.textContent)) };
    return { gap, bal, ...has }; });
  log('lyrics', JSON.stringify(r5));
  if (Math.abs(r5.gap - 4.06) > 0.01) problems.push(`close gaps: L0 ends at ${r5.gap}, want 4.06`); if (!r5.bal) problems.push('balance lines did not break the long line');
  if (!r5.tap || !r5.snap || !r5.offset) problems.push('lyric editor misses tap-sync / snap / offset');

  // 6) prompt bar understands the new features
  const r6 = await E(() => { const B = window.__bd316, P = B.P; B.select(null); B.aiCommand('remove the green screen, circle mask with soft edge, screen blend, enhance the voice, duck the music, close up on the singer'); const s = P.stickers.find((x) => x.kind === 'video'); return { chroma: s.chroma?.on, mask: s.mask?.shape, blend: s.blend, duck: P.duck?.on, comp: P.frameComp, voice: P.audio.find((a) => a.kind === 'voice')?.afx?.preset }; });
  log('prompt', JSON.stringify(r6));
  if (!r6.chroma || r6.mask !== 'circle' || r6.blend !== 'screen' || !r6.duck || r6.comp !== 'closeup' || r6.voice !== 'voice') problems.push(`prompt bar: ${JSON.stringify(r6)}`);
  await E(() => { window.__bd316.P.frameComp = 'keep'; });

  // 7) export: MP4 with the overlay + reversed + freeze clips, mastered WAV, full-res cover
  const r7 = await E(async () => {
    const B = window.__bd316, P = B.P; const L = B.layout(P);
    const res = await B.exportVideo(P, { res: 360, fps: 15, quality: 'medium' });
    const mix = await B.mixAudio(P, Math.min(8, L.duration));
    let peak = 0; for (const v of mix.getChannelData(0)) peak = Math.max(peak, Math.abs(v));
    return { size: res.blob.size, w: res.w, h: res.h, codec: res.codec, mixLen: mix.duration, peak };
  });
  log('export', JSON.stringify(r7));
  if (!(r7.size > 20e3)) problems.push(`export too small ${r7.size}`); if (!(r7.peak > 0.01)) problems.push('mix is silent');
  const dl = pg.waitForEvent('download', { timeout: 60e3 }); await E(() => window.__bd316.exportCover(720)); const d = await dl; if (!/cover\.jpg$/.test(d.suggestedFilename())) problems.push('cover not saved');
  const dl2 = pg.waitForEvent('download', { timeout: 120e3 }); await E(() => window.__bd316.exportWav()); const d2 = await dl2; if (!/mix\.wav$/.test(d2.suggestedFilename())) problems.push('wav not saved');
  const wavPath = await d2.path(); const wav = await readFile(wavPath); if (wav.toString('ascii', 0, 4) !== 'RIFF' || wav.length < 1e5) problems.push(`wav invalid (${wav.length} bytes)`);
  // layer to main track
  const r8 = await E(() => { const B = window.__bd316, P = B.P; const s = P.stickers.find((x) => x.kind === 'video'); B.select('sticker', s.id); const n = P.video.length; B.layerToMain(); return { more: P.video.length - n, gone: !P.stickers.includes(s) }; });
  if (r8.more !== 1 || !r8.gone) problems.push('to main track failed');
  if (errs.length) problems.push(...errs.map((e) => `page error: ${e}`));
  await pg.close();
} catch (e) { problems.push(`FATAL ${e.stack || e.message}`); }
finally { await browser.close(); app.close(); await rm(tmp, { recursive: true, force: true }); }
console.log(problems.length ? `V6 FAIL (${Math.round((Date.now() - t0) / 1000)} s)\n - ${problems.join('\n - ')}` : `V6 PASS (${Math.round((Date.now() - t0) / 1000)} s)`);
process.exit(problems.length ? 1 : 0);
