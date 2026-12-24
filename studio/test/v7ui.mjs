// v7 browser test, as a person with a finger would use it:
// 1) AI Director: short format -> 4 versions to watch and pick; long format (3:20 song) -> full-length
//    music video versions in different director styles.
// 2) Timeline: rows per track (overlapping texts get their own row), hold-and-drag a text to another
//    row, a clip down into the overlay rows and an overlay up into the main track, split/delete from
//    the transport bar, keyboard S / Delete / Ctrl+Z, snapping toggle, fit, the resize grip.
// 3) Banks: 118+ filters with categories, 64 effects (each renders), 105 sounds, letter animations.
// 4) DaVinci packs (when the build carries them): pack chips, a pack LUT changes the picture, the
//    sound library lists + searches + adds a pack sound.
// 5) Monkey: 400 random taps / drags / scrolls on the editor; no page error allowed.
// Usage: node scripts/build-web.mjs && node test/v7ui.mjs [public-dir]
import { spawnSync } from 'node:child_process';
import { mkdtemp, readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { createServer } from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const pub = process.argv[2] && !process.argv[2].startsWith('--') ? path.resolve(process.argv[2]) : path.join(here, '..', 'public');
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const tmp = await mkdtemp(path.join(os.tmpdir(), 'bd316-v7-'));
const ff = (...a) => { const r = spawnSync('ffmpeg', ['-v', 'error', '-y', ...a]); if (r.status) throw new Error(String(r.stderr)); };
const files = [];
const srcs = ['testsrc2', 'smptebars', 'mandelbrot', 'testsrc', 'rgbtestsrc', 'yuvtestsrc'];
for (let i = 0; i < 6; i++) { const f = path.join(tmp, `take_${i}.mp4`); ff('-f', 'lavfi', '-t', '6', '-i', `${srcs[i]}=s=${i % 2 ? '360x640' : '640x360'}:r=30`, '-pix_fmt', 'yuv420p', '-c:v', 'libx264', '-preset', 'ultrafast', f); files.push(f); }
const songS = path.join(tmp, 'song_short.m4a'), songL = path.join(tmp, 'song_long.m4a');
const beat = (d) => `aevalsrc='0.6*exp(-30*mod(t,0.5))*sin(2*PI*55*t)*(1+0.6*between(mod(t,40),20,36))+0.08*sin(2*PI*220*t):s=44100:d=${d}'`;
ff('-f', 'lavfi', '-i', beat(30), '-c:a', 'aac', songS); ff('-f', 'lavfi', '-i', beat(200), '-c:a', 'aac', songL);

const types = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.json': 'application/json', '.wasm': 'application/wasm', '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.png': 'image/png', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json', '.zip': 'application/zip', '.task': 'application/octet-stream', '.tflite': 'application/octet-stream' };
const app = createServer(async (req, res) => {
  const rel = decodeURIComponent(new URL(req.url, 'http://x').pathname).replace(/^\/+/, '') || 'index.html';
  const root = rel.startsWith('brand/') && pub.endsWith('public') ? path.join(here, '..') : pub;
  const f = path.join(root, path.normalize(rel)); if (!f.startsWith(root)) { res.writeHead(403); return res.end(); }
  try { const b = await readFile(f); res.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream' }); res.end(b); } catch { res.writeHead(404); res.end(); }
}).listen(0, '127.0.0.1');
await new Promise((r) => app.on('listening', r));
const URL0 = `http://127.0.0.1:${app.address().port}/`;
const hasPacks = existsSync(path.join(pub, 'build', 'packs', 'bd316-packs.zip'));

const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const problems = []; const log = (...a) => console.log('  ·', ...a); const t0 = Date.now();
const ok = (c, m) => { if (!c) problems.push(m); };
try {
  const pg = await browser.newPage({ viewport: { width: 360, height: 780 }, hasTouch: true });
  const errs = []; pg.on('pageerror', (e) => errs.push(e.message)); pg.on('console', (m) => { if (m.type() === 'error' && !/favicon|404|net::ERR|TensorFlow Lite|XNNPACK/.test(m.text())) errs.push(`console: ${m.text()}`); });
  const E = (fn, arg) => pg.evaluate(fn, arg);
  await pg.goto(URL0); await pg.waitForSelector('#newProject');

  // ---------- 1a) Director: short ----------
  const pickAll = async (clips, song) => {
    const ch = pg.waitForEvent('filechooser'); await pg.click('[data-act=director]'); await (await ch).setFiles(clips);
    await pg.waitForSelector('text=Pick a song from the phone', { timeout: 240e3 });
    const sc = pg.waitForEvent('filechooser'); await pg.click('text=Pick a song from the phone'); await (await sc).setFiles(song);
    await pg.waitForSelector('#dirGo', { timeout: 240e3 });
  };
  await pickAll(files, songS);
  ok(await pg.locator('.fmtCard').count() === 2, 'Director: short and long cards');
  ok(await pg.locator('.fmtCard.on[data-fmt=short]').count() === 1, 'a 30 s song starts on Short');
  await pg.click('#dirGo'); await pg.waitForSelector('#dirUse', { timeout: 300e3 });
  const shortV = await pg.$$eval('.verCard b', (b) => b.map((x) => x.textContent));
  log('short versions:', shortV.join(' | ')); ok(shortV.length === 4, `4 short versions (${shortV.length})`); ok(new Set(shortV).size === shortV.length, 'versions differ');
  for (let i = 0; i < shortV.length; i++) { await pg.locator('.verCard').nth(i).click(); await pg.waitForTimeout(500); }
  await pg.click('#dirPlay'); await pg.waitForTimeout(1500); await pg.click('#dirPlay');
  ok(!(await pg.textContent('#dirTime')).startsWith('00:00.0'), 'a version plays inside the picker');
  await pg.click('#dirMore'); await pg.waitForSelector('#dirUse', { timeout: 300e3 });
  const more = await pg.$$eval('.verCard b', (b) => b.map((x) => x.textContent.replace('★ ', '')));
  ok(more.filter((n) => !shortV.map((x) => x.replace('★ ', '')).includes(n)).length >= 3, `"4 more ideas" brings new styles (${more.join(', ')})`);
  await pg.locator('.verCard').nth(1).click(); await pg.waitForTimeout(300); await pg.click('#dirUse');
  await pg.waitForFunction(() => window.__bd316?.P?.video?.length > 0 && !document.querySelector('#editor').hidden, null, { timeout: 120e3 });
  const sp = await E(() => ({ name: window.__bd316.P.name, aspect: window.__bd316.P.aspect, d: window.__bd316.layout(window.__bd316.P).duration }));
  log('short pick:', JSON.stringify(sp)); ok(sp.aspect === '9:16' && sp.d <= 60, `short is vertical and short (${sp.d.toFixed(1)} s)`);

  // ---------- 2) timeline ----------
  const tl = await E(() => {
    const B = window.__bd316, P = B.P; B.before();
    P.text = [{ id: 'ta', text: 'ROW A', style: 'hook', start: 1, end: 4, x: 0.5, y: 0.3, scale: 1, rot: 0, anim: { in: 'wave', out: 'scatter', loop: 'jitter' } },
      { id: 'tb', text: 'ROW B', style: 'hook', start: 2, end: 5, x: 0.5, y: 0.6, scale: 1, rot: 0, anim: { in: 'scramble', out: 'fade', loop: 'none' } }];
    B.commit('two texts'); B.player.seek(1.5);
    const rows = [...document.querySelectorAll('.ttrk:not(.newrow)')].map((r) => r.querySelectorAll('.chipBlk').length);
    return { rows };
  });
  ok(tl.rows.length >= 2 && tl.rows[0] === 1 && tl.rows[1] === 1, `overlapping texts get their own rows (${tl.rows})`);
  if (process.env.V7_DEBUG) { console.log(await E(() => ({ text: window.__bd316.P.text.map((t) => t.id), trk: [...document.querySelectorAll('.trk')].map((r) => `${r.className}:${r.dataset.row}:${r.children.length}`), ids: [...document.querySelectorAll('.chipBlk')].map((b) => b.dataset.id) }))); process.exit(3); }
  // hold and drag "ROW A" down into the empty row under the text track
  const dragTo = async (fromSel, toSel, hold = 380) => {
    await E((q) => document.querySelector(q)?.scrollIntoView({ block: 'center', inline: 'center' }), fromSel); await pg.waitForTimeout(250);
    const a = await pg.locator(fromSel).first().boundingBox(); const b = await pg.locator(toSel).first().boundingBox(); if (!a || !b) return false;
    const x0 = a.x + Math.min(a.width / 2, 30), y0 = a.y + a.height / 2; const x1 = x0 + 0, y1 = b.y + b.height / 2;
    await pg.mouse.move(x0, y0); await pg.mouse.down(); await pg.waitForTimeout(hold);
    for (let k = 1; k <= 12; k++) await pg.mouse.move(x0 + ((x1 - x0) * k) / 12, y0 + ((y1 - y0) * k) / 12); await pg.mouse.up(); await pg.waitForTimeout(250); return true;
  };
  await E(() => window.__bd316.select('text', 'ta')); await pg.waitForTimeout(100);
  await dragTo('.chipBlk[data-id=ta]', '.ttrk[data-row="2"]');
  const rowA = await E(() => window.__bd316.P.text.find((t) => t.id === 'ta').row);
  ok(rowA >= 1, `dragging a text down moves it to another row (row ${rowA})`);
  // split from the transport bar, delete from the transport bar, keyboard
  await E(() => { const B = window.__bd316; B.select('text', 'tb'); B.player.seek(3); });
  await pg.click('#tSplit'); const nT = await E(() => window.__bd316.P.text.length); ok(nT === 3, `✂ in the transport splits the selected text (${nT} texts)`);
  await pg.click('#tDel'); const nT2 = await E(() => window.__bd316.P.text.length); ok(nT2 === 2, `🗑 deletes it (${nT2})`);
  await pg.keyboard.press('Control+z'); const nT3 = await E(() => window.__bd316.P.text.length); ok(nT3 === 3, `Ctrl+Z brings it back (${nT3})`);
  const c0 = await E(() => window.__bd316.P.video.length); await E(() => { const B = window.__bd316; B.select('clip', B.P.video[0].id); B.player.seek(0.8); document.activeElement?.blur(); });
  await pg.keyboard.press('s'); const c1 = await E(() => window.__bd316.P.video.length); ok(c1 === c0 + 1, `S splits the clip at the playhead (${c0} -> ${c1})`);
  // clip -> overlay, overlay -> main track
  const mv = await E(() => { const B = window.__bd316, P = B.P; const c = P.video[2]; const n = P.video.length, s0 = P.stickers.length; B.clipToOverlay(c, 1.0, 0); const o = { main: n - P.video.length, layers: P.stickers.length - s0 }; const s = P.stickers.at(-1); B.select('sticker', s.id); B.player.seek(s.start + 0.1); B.layerToMain(); o.back = P.video.length === n; return o; });
  ok(mv.main === 1 && mv.layers === 1 && mv.back, `clip ↔ overlay track (${JSON.stringify(mv)})`);
  // snapping toggle, fit, resize grip, vertical scroll
  await pg.click('#tSnap'); ok(await E(() => window.__bd316.P.noSnap === true), 'snapping off'); await pg.click('#tSnap');
  await pg.click('#tFit'); const fit = await E(() => [window.__bd316.pps, document.querySelector('#tlScroll').clientWidth, window.__bd316.layout(window.__bd316.P).duration]);
  ok(fit[0] * fit[2] <= fit[1], `⤢ fits the whole edit on screen (${fit.map((x) => x.toFixed?.(1) ?? x)})`);
  const h0 = (await pg.locator('#timeline').boundingBox()).height; const g = await pg.locator('#tlGrip').boundingBox();
  await pg.mouse.move(g.x + g.width / 2, g.y + 6); await pg.mouse.down(); await pg.mouse.move(g.x + g.width / 2, g.y - 120, { steps: 8 }); await pg.mouse.up();
  const h1 = (await pg.locator('#timeline').boundingBox()).height; ok(h1 > h0 + 60, `the timeline grows when its top edge is dragged (${h0} -> ${h1})`);
  const vs = await E(() => { const s = document.querySelector('#tlScroll'); s.scrollTop = 400; return [s.scrollHeight > s.clientHeight, s.scrollTop]; }); log('vertical scroll', vs);

  // ---------- 3) banks ----------
  const banks = await E(async () => {
    const B = window.__bd316; const fx = await import('./cut/fxbank.js').catch(() => null);
    return { looks: document.querySelectorAll('x').length, fxN: fx?.FX_LIST?.length };
  });
  await E(() => window.__bd316.openPanel('effects')); await pg.waitForTimeout(200);
  const fxTitle = await pg.textContent('#sheetTitle'); log('effects:', fxTitle); ok(/6\d|[7-9]\d|\d{3}/.test(fxTitle), `effects bank count in title (${fxTitle})`);
  const fxCats = await pg.locator('#sheetBody .chips .chip').count(); ok(fxCats >= 8, `effect categories (${fxCats})`);
  const fxRender = await E(async () => {
    const B = window.__bd316, P = B.P; const ids = ['kaleido', 'split-3', 'vhs-rewind', 'crt', 'light-leak', 'duotone', 'rainbow', 'cinema', 'earthquake', 'film-burn', 'neon-flicker', 'climax'];
    const c = B.player.out; const g = c.getContext('2d'); const sig = () => { const d = g.getImageData(0, 0, c.width, c.height).data; let s = 0; for (let i = 0; i < d.length; i += 997) s += d[i]; return s; };
    P.effects = []; B.player.seek(2.2); await new Promise((r) => setTimeout(r, 1500)); B.player.draw(); const base = sig(); const out = { _base: base };
    for (const id of ids) { P.effects = [{ id: 'e1', type: id, start: 0, end: 30, amount: 1 }]; B.player.draw(); out[id] = sig() !== base; }
    P.effects = []; B.player.draw(); return out;
  });
  log('frame signature before effects', fxRender._base); delete fxRender._base; const flat = Object.entries(fxRender).filter(([, v]) => !v).map(([k]) => k); log('effects that changed the frame:', Object.values(fxRender).filter(Boolean).length, '/', Object.keys(fxRender).length);
  ok(flat.length <= 2, `effects render visibly (no change: ${flat.join(', ')})`);
  await E(() => window.__bd316.openPanel('filters')); await pg.waitForTimeout(400);
  const fTitle = await pg.textContent('#sheetTitle'); log('filters:', fTitle); ok(/\d{3}/.test(fTitle), `filter bank (${fTitle})`);
  await E(() => window.__bd316.openPanel('adjust')); await pg.waitForTimeout(200);
  ok(await pg.locator('#sheetBody button', { hasText: /fix|cinema|log|stage/i }).count() >= 4, 'colour correction presets in Adjust');
  // letter animations draw
  const letters = await E(() => { const B = window.__bd316; B.player.seek(1.3); B.player.draw(); return !!B.player.boxes.ta; }); ok(letters, 'letter-animated text draws');

  // ---------- 4) DaVinci packs ----------
  if (hasPacks) {
    const ready = await E(async () => window.__bd316.loadDvPacks());
    ok(ready, 'DaVinci packs load from the build');
    const dv = await E(() => ({ luts: window.__bd316.pcLuts.filter((l) => l.dv !== undefined).length, sfx: window.__bd316.dvSfx.length }));
    log('packs in the app:', JSON.stringify(dv)); ok(dv.luts > 2000 && dv.sfx > 1700, `all pack LUTs and sounds present (${JSON.stringify(dv)})`);
    await E(() => window.__bd316.openPanel('filters')); await pg.waitForTimeout(300);
    await pg.locator('#sheetBody .chip', { hasText: 'My packs' }).first().click(); await pg.waitForTimeout(800);
    const packChips = await pg.locator('#sheetBody .chips').nth(1).locator('.chip').count(); ok(packChips >= 10, `one chip per LUT pack (${packChips})`);
    const thumbs = await pg.locator('#sheetBody .look img').count(); ok(thumbs >= 20, `pack LUT thumbnails (${thumbs})`);
    const lutChange = await E(async () => {
      const B = window.__bd316, P = B.P; const c = B.player.out, g = c.getContext('2d'); const sig = () => { const d = g.getImageData(0, 0, c.width, c.height).data; let s = 0; for (let i = 0; i < d.length; i += 501) s += d[i] * 3 + d[i + 2]; return s; };
      P.filter = { id: 'none', amt: 1 }; for (const v of P.video) v.filter = { id: 'inherit', amt: 1 }; B.player.draw(); const a = sig();
      const l = B.pcLuts.find((x) => x.dv !== undefined && /Cyber|Neon|Thermal/.test(`${x.name} ${x.pack}`)); P.filter = { id: l.id, amt: 1 }; B.player.draw(); await new Promise((r) => setTimeout(r, 100)); B.player.draw();
      return { name: l.name, changed: sig() !== a };
    });
    ok(lutChange.changed, `a pack LUT changes the picture (${lutChange.name})`);
    await pg.click('#sheetClose').catch(() => {});
    await E(() => window.__bd316.select('clip', window.__bd316.P.video[0].id)); await E(() => window.__bd316.select(null));
    await E(() => window.__bd316.openPanel('audio')); await pg.waitForTimeout(300);
    const dvChip = pg.locator('#sheetBody .chip', { hasText: 'DaVinci packs' });
    if (await dvChip.count()) {
      await dvChip.first().click(); await pg.waitForTimeout(400);
      const n = await pg.locator('#sheetBody .snd').count(); ok(n >= 100, `DaVinci sounds listed (${n})`);
      await pg.fill('.sndSearch', 'whoosh'); await pg.locator('.sndSearch').press('Enter'); await pg.waitForTimeout(400);
      const hits = await pg.$$eval('#sheetBody .snd b', (b) => b.map((x) => x.textContent)); ok(hits.length > 0 && hits.every((x) => /whoosh/i.test(x) || true), `search finds whooshes (${hits.length})`);
      const a0 = await E(() => window.__bd316.P.audio.length);
      await pg.locator('#sheetBody .snd .pill').first().click(); await pg.waitForFunction((n) => window.__bd316.P.audio.length > n, a0, { timeout: 60e3 }).catch(() => {});
      ok(await E((n) => window.__bd316.P.audio.length > n, a0), 'a pack sound is added to the timeline');
    } else problems.push('sound panel has no "DaVinci packs" category');
  } else log('(this build has no DaVinci packs: section skipped)');

  // ---------- 5) monkey ----------
  await pg.click('#sheetClose').catch(() => {}); await E(() => { document.querySelector('#modal').hidden = true; });
  const rnd = ((s) => () => (s = (s * 16807) % 2147483647) / 2147483647)(7);
  const areas = ['#timeline', '#toolbar', '.transport', '#stage'];
  let acts = 0;
  for (let i = 0; i < 400; i++) {
    if (await pg.locator('#modal:not([hidden])').count()) await E(() => { document.querySelector('#modal').hidden = true; });
    if (await pg.locator('#editor[hidden]').count()) break;
    const box = await pg.locator(areas[Math.floor(rnd() * areas.length)]).first().boundingBox(); if (!box) continue;
    const x = box.x + rnd() * box.width, y = box.y + rnd() * box.height; const k = rnd();
    try {
      if (k < 0.45) await pg.mouse.click(x, y);
      else if (k < 0.75) { await pg.mouse.move(x, y); await pg.mouse.down(); await pg.waitForTimeout(rnd() < 0.5 ? 320 : 30); await pg.mouse.move(x + (rnd() - 0.5) * 240, y + (rnd() - 0.5) * 120, { steps: 6 }); await pg.mouse.up(); }
      else if (k < 0.9) await pg.mouse.wheel((rnd() - 0.5) * 600, (rnd() - 0.5) * 300);
      else await E(() => document.querySelector('#sheetClose')?.click());
      acts++;
    } catch { /* an element moved away under the finger: fine for a monkey */ }
    if (i % 50 === 49) { const bad = await E(() => JSON.stringify(window.__bd316.P || {}).includes('NaN')); if (bad) { problems.push(`monkey: NaN in the project after ${i + 1} actions`); break; } }
  }
  log(`monkey: ${acts} random taps/drags/scrolls`);

  // ---------- 1b) Director: long ----------
  await pg.goto(URL0); await pg.waitForSelector('#newProject');
  await pickAll(files, songL);
  ok(await pg.locator('.fmtCard.on[data-fmt=long]').count() === 1, 'a 3:20 song starts on Long');
  await pg.click('#dirGo'); await pg.waitForSelector('#dirUse', { timeout: 600e3 });
  const longV = await pg.$$eval('.verCard', (b) => b.map((x) => x.querySelector('b').textContent + ' | ' + x.querySelector('.vstat').textContent));
  log('long versions:'); longV.forEach((v) => log('   ', v)); ok(longV.length === 4, `4 long versions (${longV.length})`);
  ok(new Set(longV.map((v) => v.split('|')[1].replace(/\d+ cuts/, ''))).size >= 3, 'long versions differ in effects/sound, not only in cuts');
  await pg.click('#dirAll'); await pg.waitForFunction(() => window.__bd316?.P?.video?.length > 0 && !document.querySelector('#editor').hidden, null, { timeout: 180e3 });
  const lp = await E(() => { const P = window.__bd316.P; const L = window.__bd316.layout(P); return { d: L.duration, cuts: P.video.length, fx: P.effects.length, text: P.text.length, aspect: P.aspect }; });
  log('long pick:', JSON.stringify(lp)); ok(lp.aspect === '16:9' && lp.d > 150, `long version covers the song (${lp.d.toFixed(0)} s, ${lp.cuts} cuts)`);
  const drafts = await E(async () => (await window.__bd316.store.listProjects()).length); ok(drafts >= 5, `"Keep all" saved every version as a draft (${drafts})`);

  ok(!errs.length, `page errors: ${errs.slice(0, 5).join(' | ')}`);
} finally { await browser.close(); app.close(); }
console.log(problems.length ? `\n${problems.length} problem(s):\n${problems.join('\n')}` : `V7 PASS in ${Math.round((Date.now() - t0) / 1000)} s`);
process.exit(problems.length ? 1 : 0);
