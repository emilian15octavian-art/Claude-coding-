// v9 features, used the way a person uses them (taps, typing, gallery picks), on a Fold 4 cover-screen size:
// AI Director keeps talking clips under a song, camera-move bank, cut out any object (photo + video frame),
// template finder (search, match my song, like a video), prompt bar camera moves.
// Usage: node scripts/build-web.mjs && node test/v9ui.mjs [public-dir]
import { spawnSync } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const pub = process.argv[2] && !process.argv[2].startsWith('--') ? path.resolve(process.argv[2]) : path.join(here, '..', 'public');
const { chromium } = createRequire(import.meta.url)('playwright');
const tmp = await mkdtemp(path.join(os.tmpdir(), 'bd316-v9-'));
const run = (cmd, a) => { const r = spawnSync(cmd, a, { encoding: 'utf8' }); if (r.status) throw new Error(`${cmd}: ${r.stderr}`); return r; };
const ff = (...a) => run('ffmpeg', ['-v', 'error', '-y', ...a]);
// a talking clip and a band clip with music, a song, a red object photo, a reference video with a cut every 1.5 s
const wav = path.join(tmp, 'say.wav'); run('espeak-ng', ['-s', '150', '-w', wav, 'Hey everyone, welcome backstage. Tonight we play the new song for the first time, thank you for coming.']);
const talk = path.join(tmp, 'talk.mp4'); ff('-f', 'lavfi', '-i', 'testsrc2=s=720x1280:r=30', '-i', wav, '-af', 'apad', '-t', '8', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-shortest', talk);
const band = path.join(tmp, 'band.mp4'); ff('-f', 'lavfi', '-i', 'smptebars=s=720x1280:r=30', '-f', 'lavfi', '-i', "aevalsrc='0.4*tanh(6*(sin(2*PI*82*t)+sin(2*PI*123*t)))*0.6+0.7*exp(-25*mod(t,0.375))*sin(2*PI*50*t):s=44100'", '-t', '8', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-shortest', band);
const noisy = path.join(tmp, 'noisy-talk.mp4'); ff('-f', 'lavfi', '-i', 'testsrc2=s=720x1280:r=30', '-i', wav, '-f', 'lavfi', '-i', 'anoisesrc=color=pink:amplitude=0.06:sample_rate=44100', '-filter_complex', '[1:a]apad[v];[v][2:a]amix=inputs=2:duration=first:normalize=0[a]', '-map', '0:v', '-map', '[a]', '-t', '8', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '160k', noisy);
const song = path.join(tmp, 'song.m4a'); ff('-f', 'lavfi', '-i', "aevalsrc='0.5*exp(-30*mod(t,0.5))*sin(2*PI*55*t)+0.1*sin(2*PI*220*t):s=44100:d=20'", '-c:a', 'aac', song);
const photo = path.join(tmp, 'guitar.png'); ff('-f', 'lavfi', '-i', "color=c=0xf0eee8:s=600x800,format=rgb24,geq=r='if(lt(hypot(X-300,Y-480),170)+lt(abs(X-300),18)*lt(Y,480),200,240)':g='if(lt(hypot(X-300,Y-480),170)+lt(abs(X-300),18)*lt(Y,480),30,238)':b='if(lt(hypot(X-300,Y-480),170)+lt(abs(X-300),18)*lt(Y,480),30,232)'", '-frames:v', '1', photo);
const segs = ['black', 'white', '0x3355aa', 'yellow', '0x222222', 'white', '0x883311', 'gray'].map((c, i) => { const f = path.join(tmp, `s${i}.mp4`); ff('-f', 'lavfi', '-i', `color=c=${c}:s=360x640:r=30:d=1.5`, '-c:v', 'libx264', '-pix_fmt', 'yuv420p', f); return `file '${f}'`; });
const list = path.join(tmp, 'list.txt'); await import('node:fs/promises').then((fs) => fs.writeFile(list, segs.join('\n')));
const ref = path.join(tmp, 'reference.mp4'); ff('-f', 'concat', '-safe', '0', '-i', list, '-c', 'copy', ref);

const types = { '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.json': 'application/json', '.wasm': 'application/wasm', '.woff2': 'font/woff2', '.png': 'image/png', '.svg': 'image/svg+xml', '.onnx': 'application/octet-stream' };
const app = createServer(async (req, res) => {
  const rel = decodeURIComponent(new URL(req.url, 'http://x').pathname).replace(/^\/+/, '') || 'index.html';
  const root = rel.startsWith('brand/') && pub.endsWith('public') ? path.join(here, '..') : pub;
  const f = path.join(root, path.normalize(rel)); if (!f.startsWith(root)) { res.writeHead(403); return res.end(); }
  try { const b = await readFile(f); res.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream' }); res.end(b); } catch { res.writeHead(404); res.end(); }
}).listen(0, '127.0.0.1');
await new Promise((r) => app.on('listening', r));

const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const pg = await browser.newPage({ viewport: { width: 360, height: 780 }, hasTouch: true });
const errs = []; pg.on('pageerror', (e) => errs.push(e.message));
const E = (fn, arg) => pg.evaluate(fn, arg);
const results = []; let n = 0;
async function check(name, fn) {
  n++; let ok = false, detail = '';
  try { const r = await fn(); if (Array.isArray(r)) [ok, detail] = r; else ok = !!r; } catch (e) { detail = e.message.split('\n')[0].slice(0, 180); }
  results.push({ name, ok }); console.log(`${ok ? 'PASS' : 'FAIL'} V${String(n).padStart(2, '0')} ${name}${detail ? ` (${detail})` : ''}`);
}
const closeSheet = async () => { if (await pg.locator('#sheet:not([hidden])').count()) await pg.click('#sheetClose'); await pg.waitForTimeout(150); };
const tool = async (label) => { const b = pg.locator('#toolbar .tool', { hasText: new RegExp(`^\\S{0,3}\\s*${label}$`, 'u') }).first(); await b.scrollIntoViewIfNeeded(); await b.click(); await pg.waitForTimeout(250); };
const pick = async (click, files) => { const ch = pg.waitForEvent('filechooser', { timeout: 15e3 }); await click(); await (await ch).setFiles(files); };
const byName = (re) => `window.__bd316.P.video.find((c) => ${re}.test(window.__bd316.P.media[c.media]?.name || '') || ${re}.test(window.__bd316.P.media[window.__bd316.P.video.find((x) => x === c)?.photo3d?.from]?.name || ''))`;
const home = async () => { await closeSheet(); if (!(await pg.locator('#editor').isHidden())) { await pg.click('#eClose'); } await pg.waitForSelector('#home:not([hidden])'); };

try {
  await pg.goto(`http://127.0.0.1:${app.address().port}/`); await pg.waitForSelector('#newProject');
  // ---------- talking clips + a song through the AI Director ----------
  await check('Import tags the talking clip as speech and the band clip as music', async () => {
    await pick(() => pg.click('#newProject'), [talk, band]);
    await pg.waitForFunction(() => window.__bd316?.P?.video?.length >= 2 && !document.querySelector('#editor').hidden, null, { timeout: 120e3 });
    const r = await E(() => Object.values(window.__bd316.P.media).filter((m) => m.kind === 'video').map((m) => [m.name, m.speech]));
    return [r.find(([nm]) => /talk/.test(nm))?.[1] === true && r.find(([nm]) => /band/.test(nm))?.[1] === false, JSON.stringify(r)];
  });
  await check('AI Director with a song keeps the talking clip audible and ducks the song under it', async () => {
    const res = await E(async () => {
      const B = window.__bd316, media = Object.values(B.P.media);
      const song = media.find((m) => m.kind === 'audio');
      return { hasSong: !!song };
    });
    if (!res.hasSong) { await tool('Audio'); await pick(() => pg.locator('#sheetBody button', { hasText: 'Add music' }).first().click(), [song]); await pg.waitForFunction(() => window.__bd316.P.audio.some((a) => a.kind === 'music'), null, { timeout: 60e3 }); await closeSheet(); }
    const out = await E(async () => { const B = window.__bd316; const p = await B.directorRun({ template: 'bd-signature' }); return p ? { vols: p.video.map((c) => [B.P.media[c.media]?.name, c.vol, c.speed]), duck: p.duck } : null; });
    const talkVols = out?.vols.filter(([nm]) => /talk/.test(nm)) || [], bandVols = out?.vols.filter(([nm]) => /band/.test(nm)) || [];
    return [talkVols.length > 0 && talkVols.every(([, v, sp]) => v >= 0.99 && sp === 1) && bandVols.every(([, v]) => v <= 0.2) && out.duck?.on === true, JSON.stringify(out)?.slice(0, 220)];
  });
  await check('QA army at export never lowers the talking clip', async () => {
    const r = await E(async () => { const B = window.__bd316, q = await B.qaMod(); q.autoFix(B.P, {}); return B.P.video.filter((c) => B.P.media[c.media]?.speech).map((c) => c.vol); });
    return [r.length > 0 && r.every((v) => v >= 0.99), JSON.stringify(r)];
  });
  await check('Volume set by hand survives the QA army', async () => {
    await E(() => { const B = window.__bd316, c = B.P.video.find((x) => !B.P.media[x.media]?.speech && B.P.media[x.media]?.kind === 'video'); B.select('clip', c.id); });
    await pg.waitForTimeout(200); await tool('Volume'); await pg.locator('#sheetBody input[type=range]').first().evaluate((el) => { el.value = 80; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); }); await closeSheet();
    const r = await E(async () => { const B = window.__bd316, q = await B.qaMod(); const c = B.P.video.find((x) => x.userVol); q.autoFix(B.P, {}); return c?.vol; });
    return [Math.abs(r - 0.8) < 0.01, `vol ${r}`];
  });
  // ---------- camera moves ----------
  await check('Camera move sheet offers 25 moves; tapping Crash zoom applies it', async () => {
    await E(() => window.__bd316.select('clip', window.__bd316.P.video[0].id)); await pg.waitForTimeout(200); await tool('Motion');
    const count = await pg.locator('#sheetBody .grid button, #sheetBody .opt').count();
    await pg.locator('#sheetBody button', { hasText: /^Crash zoom$/ }).first().click(); await pg.waitForTimeout(200);
    const z = await E(() => window.__bd316.P.video[0].zoom); return [count >= 25 && z === 'crash-zoom', `${count} moves · ${z}`];
  });
  await check('"Apply to all clips" puts the move on every clip', async () => {
    await pg.locator('#sheetBody button', { hasText: 'Apply to all clips' }).click(); await pg.waitForTimeout(200); await closeSheet();
    const z = await E(() => [...new Set(window.__bd316.P.video.map((c) => c.zoom))]); return [z.length === 1 && z[0] === 'crash-zoom', JSON.stringify(z)];
  });
  await check('Every camera move draws a picture (no black frame) on the real compositor', async () => {
    const r = await E(async () => { const B = window.__bd316, moves = ['dolly-zoom', 'orbit-left', 'whip-right', 'handheld', 'dutch', 'fpv', 'crane-up', 'drift']; const bad = [];
      const lum = () => { const c = B.player.out; const d = c.getContext('2d').getImageData(c.width / 2 - 20, c.height / 2 - 20, 40, 40).data; let s = 0; for (let i = 0; i < d.length; i += 4) s += d[i] + d[i + 1] + d[i + 2]; return s / (d.length / 4); };
      // wait for the decoded frame like a viewer would (up to 2 s: background face scanning can slow the first seek)
      for (const z of moves) { B.P.video[0].zoom = z; B.player.seek(0.4); let L = 0; for (let t = 0; t < 20 && (L = lum()) < 30; t++) await new Promise((r) => setTimeout(r, 100)); if (L < 30) bad.push(z); }
      return bad; });
    return [r.length === 0, `black: ${r.join(',')}`];
  });
  await check('Prompt bar: "orbit left on all clips" sets the camera move', async () => {
    await closeSheet(); await E(() => window.__bd316.select(null)); await E(() => window.__bd316.openPanel('ai')); await pg.waitForTimeout(250);
    const box = pg.locator('#aiCmd'); await box.click(); await pg.keyboard.type('orbit left on all clips'); await pg.keyboard.press('Enter'); await pg.waitForTimeout(400);
    const z = await E(() => [...new Set(window.__bd316.P.video.map((c) => c.zoom))]); return [z.length === 1 && z[0] === 'orbit-left', JSON.stringify(z)];
  });
  // ---------- cut out any object ----------
  await check('Stickers → "Cut out any object" turns a photo into a transparent cut-out sticker', async () => {
    await closeSheet(); await E(() => window.__bd316.select(null)); await tool('Stickers');
    const n0 = await E(() => window.__bd316.P.stickers.length);
    await pick(() => pg.locator('#sheetBody button', { hasText: 'Cut out any object' }).click(), [photo]);
    await pg.waitForFunction((k) => window.__bd316.P.stickers.length > k, n0, { timeout: 90e3 });
    const a = await E(async () => { const B = window.__bd316, s = B.P.stickers.at(-1), img = B.player.images.get(s.media); if (!img) return null; const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const x = c.getContext('2d'); x.drawImage(img, 0, 0); const at = (px, py) => x.getImageData(Math.round(px * img.width), Math.round(py * img.height), 1, 1).data[3]; return { corner: at(0.03, 0.03), body: at(0.5, 0.6) }; });
    return [a && a.corner < 40 && a.body > 200, JSON.stringify(a)];
  });
  await check('"Cut out this video frame" adds the frame\'s main object as a movable sticker', async () => {
    const n0 = await E(() => window.__bd316.P.stickers.length);
    await closeSheet(); await E(() => window.__bd316.select(null)); await pg.waitForTimeout(200);
    await tool('Stickers'); await pg.locator('#sheetBody button', { hasText: 'Cut out this video frame' }).click();
    await pg.waitForFunction((k) => window.__bd316.P.stickers.length > k, n0, { timeout: 90e3 });
    const s = await E(() => { const x = window.__bd316.P.stickers.at(-1); return { cutout: x.cutout, kind: x.kind }; }); return [s.cutout === true && s.kind === 'image', JSON.stringify(s)];
  });
  // ---------- 3D photo ----------
  await check('Tap ＋ on the timeline and pick a photo from the gallery: it lands as a clip', async () => {
    await closeSheet(); await E(() => window.__bd316.select(null)); const n0 = await E(() => window.__bd316.P.video.length);
    await pick(() => pg.locator('.addEnd').first().click(), [photo]); await pg.waitForFunction((k) => window.__bd316.P.video.length > k, n0, { timeout: 60e3 });
    return E(`(() => { const B = window.__bd316, c = ${byName('/guitar/')}; return [!!c && B.P.media[c.media].kind === 'image', c ? B.P.media[c.media].kind : 'missing']; })()`);
  });
  await check('Motion → "3D dolly in" turns the photo into a moving 3D clip (depth model on the phone)', async () => {
    await E(`window.__bd316.select('clip', ${byName('/guitar/')}.id)`); await pg.waitForTimeout(200); await tool('Motion');
    await pg.locator('#sheetBody button', { hasText: '3D dolly in' }).click();
    await pg.waitForFunction(`!!${byName('/guitar/')}?.photo3d`, null, { timeout: 180e3 });
    const r = await E(`(() => { const B = window.__bd316, c = ${byName('/guitar/')}; return { kind: B.P.media[c.media].kind, move: c.photo3d.move, dur: +(c.out - c.in).toFixed(2), mediaDur: B.P.media[c.media].duration }; })()`);
    return [r.kind === 'video' && r.move === 'dolly-in' && r.mediaDur > 1, JSON.stringify(r)];
  });
  await check('The 3D clip really moves: first and last frames differ, and the edges are never empty', async () => {
    const r = await E(async () => {
      const B = window.__bd316, c = B.P.video.find((x) => x.photo3d), i = B.P.video.indexOf(c), start = B.P.video.slice(0, i).reduce((t, x) => t + (x.out - x.in) / (x.speed || 1), 0);
      const grab = async (t) => { B.player.seek(t); await new Promise((res) => setTimeout(res, 400)); B.player.draw(t); const g = B.player.glc, cv = document.createElement('canvas'); cv.width = 64; cv.height = 64; const x = cv.getContext('2d'); x.drawImage(g, 0, 0, 64, 64); return x.getImageData(0, 0, 64, 64).data; };
      const a = await grab(start + 0.15), b = await grab(start + (c.out - c.in) - 0.15); let diff = 0, edgeDark = 0;
      for (let i = 0; i < a.length; i += 4) diff += Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]);
      for (const k of [0, 63, 64 * 63, 64 * 64 - 1]) if (b[k * 4] + b[k * 4 + 1] + b[k * 4 + 2] < 30) edgeDark++;
      return { diff: diff / (a.length / 4), edgeDark };
    });
    return [r.diff > 3 && r.edgeDark === 0, JSON.stringify(r)];
  });
  await check('"Back to the flat photo" undoes the 3D move', async () => {
    await closeSheet(); await E(`window.__bd316.select('clip', ${byName('/guitar/')}.id)`); await pg.waitForTimeout(250);
    await tool('Motion'); await pg.locator('#sheetBody button', { hasText: 'Back to the flat photo' }).click(); await pg.waitForTimeout(300); await closeSheet();
    return E(`(() => { const B = window.__bd316, c = ${byName('/guitar/')}; return [!c.photo3d && B.P.media[c.media].kind === 'image', B.P.media[c.media].kind]; })()`);
  });
  // ---------- AI noise removal ----------
  await check('Volume → "AI noise removal" on a noisy talking clip: noise drops, the voice stays', async () => {
    await closeSheet(); await E(() => window.__bd316.select(null)); const n0 = await E(() => window.__bd316.P.video.length);
    await pick(() => pg.locator('.addEnd').first().click(), [noisy]); await pg.waitForFunction((k) => window.__bd316.P.video.length > k, n0, { timeout: 60e3 });
    await E(() => window.__bd316.select('clip', window.__bd316.P.video.find((c) => /noisy/.test(window.__bd316.P.media[c.media]?.name || '')).id)); await pg.waitForTimeout(200); await tool('Volume');
    await pg.locator('#sheetBody button', { hasText: 'AI noise removal' }).click();
    await pg.waitForFunction(() => !!window.__bd316.P.video.find((c) => /noisy/.test(window.__bd316.P.media[c.media]?.name || '')).cleanVoice, null, { timeout: 180e3 });
    const r = await E(async () => {
      const B = window.__bd316, c = B.P.video.find((x) => /noisy/.test(B.P.media[x.media]?.name || '')), a = B.P.audio.find((x) => x.id === c.cleanVoice), nr = await B.nrMod();
      const before = await B.audioBuffer(c.media), after = await B.audioBuffer(a.media);
      const rms = (b) => { const d = b.getChannelData(0); let s = 0; for (let i = 0; i < d.length; i++) s += d[i] * d[i]; return 20 * Math.log10(Math.sqrt(s / d.length) + 1e-9); };
      // speech level: loudest 30% of 50 ms windows
      const loud = (b) => { const d = b.getChannelData(0), n = Math.floor(b.sampleRate * 0.05), r = []; for (let i = 0; i + n <= d.length; i += n) { let s = 0; for (let j = 0; j < n; j++) s += d[i + j] ** 2; r.push(Math.sqrt(s / n)); } r.sort((x, y) => y - x); const q = r.slice(0, Math.floor(r.length * 0.3)); return 20 * Math.log10(q.reduce((x, y) => x + y, 0) / q.length + 1e-9); };
      return { clipVol: c.vol, voiceTrack: a.kind, floorBefore: +nr.noiseFloor(before.getChannelData(0), before.sampleRate).toFixed(1), floorAfter: +nr.noiseFloor(after.getChannelData(0), after.sampleRate).toFixed(1), speechBefore: +loud(before).toFixed(1), speechAfter: +loud(after).toFixed(1), rmsAfter: +rms(after).toFixed(1), dur: +after.duration.toFixed(2) };
    });
    return [r.clipVol === 0 && r.voiceTrack === 'voice' && r.floorAfter < r.floorBefore - 10 && r.speechAfter > r.speechBefore - 8 && r.dur > 7, JSON.stringify(r)];
  });
  await check('Undo brings the original clip sound back', async () => {
    await closeSheet(); await pg.click('#undo'); await pg.waitForTimeout(300);
    return E(() => { const c = window.__bd316.P.video.find((c) => /noisy/.test(window.__bd316.P.media[c.media]?.name || '')); return [!c.cleanVoice && c.vol > 0, JSON.stringify({ vol: c.vol, clean: c.cleanVoice })]; });
  });
  await check('Prompt bar: "remove background noise" cleans the clip under the playhead', async () => {
    await E(() => { const B = window.__bd316; B.select('clip', B.P.video.find((x) => /noisy/.test(B.P.media[x.media]?.name || '')).id); }); await E(() => window.__bd316.openPanel('ai')); await pg.waitForTimeout(250);
    await pg.locator('#aiCmd').click(); await pg.keyboard.type('remove background noise'); await pg.keyboard.press('Enter');
    await pg.waitForFunction(() => !!window.__bd316.P.video.find((c) => /noisy/.test(window.__bd316.P.media[c.media]?.name || '')).cleanVoice, null, { timeout: 180e3 }); return true;
  });
  // ---------- template finder ----------
  await check('Templates: typing "talking" finds the talk template', async () => {
    await home(); await pg.click('#bottomNav >> text=Templates'); await pg.locator('#tplSearch').click(); await pg.keyboard.type('talking'); await pg.waitForTimeout(300);
    const names = await pg.locator('#tplGrid .tplCard, #tplGrid > *').allTextContents(); return [names.length > 0 && names.some((t) => /talk|podcast/i.test(t)), `${names.length} results`];
  });
  await check('Templates: a nonsense search says what to try instead of an empty screen', async () => {
    await pg.locator('#tplSearch').fill(''); await pg.locator('#tplSearch').click(); await pg.keyboard.type('zzqx'); await pg.waitForTimeout(250);
    const t = await pg.textContent('#tplCats'); await pg.locator('#tplSearch').fill(''); await pg.locator('#tplSearch').dispatchEvent('input'); return [/try fast/.test(t), t.slice(0, 80)];
  });
  await check('Templates: "Match my song" ranks templates for the song', async () => {
    await pick(() => pg.click('#tplSong'), [song]); await pg.waitForFunction(() => !!window.__bd316.tplRanked, null, { timeout: 60e3 });
    const r = await E(() => ({ title: window.__bd316.tplRanked.title, n: window.__bd316.tplRanked.list.length })); const cards = await pg.locator('#tplGrid > *').count();
    return [r.n >= 10 && cards >= 10 && /BPM/.test(r.title), `${r.title} · ${cards} cards`];
  });
  await check('Rust: the song was analysed by the Rust WebAssembly module (not the JavaScript fallback)', async () => {
    const r = await E(async () => { const m = (await window.__bd316.store.listMedia()).filter((x) => x.analysis?.bpm); return m.map((x) => ({ e: x.analysis.dspEngine, bpm: x.analysis.bpm })); });
    return [r.length > 0 && r.every((x) => x.e === 'rust'), JSON.stringify(r)];
  });
  await check('Templates: "Like a video" reads the reference cuts and saves a matching template', async () => {
    await pg.locator('#tplCats .chip.on').click(); await pg.waitForTimeout(150);
    await pick(() => pg.click('#tplRef'), [ref]); await pg.waitForFunction(() => /cuts\/min/.test(window.__bd316.tplRanked?.title || ''), null, { timeout: 120e3 });
    const r = await E(() => { const t = window.__bd316.tplRanked.list[0]; return { name: t.name, beats: t.beats, from: t.fromReference, saved: JSON.parse(localStorage.getItem('myTemplates') || '[]').some((x) => x.id === t.id) }; });
    return [r.saved && r.from && Math.abs(r.from.avgShot - 1.5) < 0.3, JSON.stringify(r)];
  });
  await check('The template made from the reference opens and builds an edit', async () => {
    await pg.locator('#tplGrid > *').first().click(); await pg.waitForTimeout(400);
    const visible = await pg.locator('#modal:not([hidden]), #sheet:not([hidden]), #editor:not([hidden])').count(); return [visible > 0, `${visible} panel(s) opened`];
  });
  await check('No page errors', async () => [errs.length === 0, errs.slice(0, 3).join(' | ')]);
} finally {
  await browser.close(); app.close();
  const bad = results.filter((r) => !r.ok).length;
  console.log(`${results.length} v9 checks · ${results.length - bad} passed · ${bad} failed`);
  if (!bad) await rm(tmp, { recursive: true, force: true }); else { console.log('files in', tmp); process.exitCode = 1; }
}
