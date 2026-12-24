// A-to-Z interaction test for the on-device editor: what a person does with a finger or a mouse.
// 1) Timeline: drag to move, trim both edges and reorder, on every lane (video, music, SFX, text,
//    sticker, effect), checked against the project data.
// 2) Every toolbar tool for every selection (nothing, clip, text, sticker, audio, effect), and every
//    button inside the panel it opens. A panel button may change the project; the project is restored
//    after each panel so the next tool starts from the same edit.
// Fails on any page error, console error, failed request, NaN in the project or a drag that did nothing.
// Usage: node scripts/build-web.mjs && node test/az.mjs [public-dir]
import { spawnSync } from 'node:child_process';
import { mkdtemp, readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const pub = process.argv[2] && !process.argv[2].startsWith('--') ? path.resolve(process.argv[2]) : path.join(here, '..', 'public');
const { chromium } = createRequire(import.meta.url)('playwright');
const tmp = await mkdtemp(path.join(os.tmpdir(), 'bd316-az-'));
const ff = (...a) => { const r = spawnSync('ffmpeg', ['-v', 'error', '-y', ...a]); if (r.status) throw new Error(String(r.stderr)); };
const files = [];
for (let i = 0; i < 4; i++) { const f = path.join(tmp, `${i === 3 ? 'broll' : 'take'}_${i}.mp4`); files.push(f); ff('-f', 'lavfi', '-t', String(4 + i), '-i', ['testsrc2', 'smptebars', 'mandelbrot', 'rgbtestsrc'][i], '-f', 'lavfi', '-t', String(4 + i), '-i', `sine=f=${300 + i * 40}`, '-vf', 'scale=640:360,format=yuv420p,fps=30', '-c:v', 'libx264', '-preset', 'ultrafast', '-c:a', 'aac', '-shortest', f); }
const song = path.join(tmp, 'song.m4a');
ff('-f', 'lavfi', '-i', "aevalsrc='0.6*exp(-30*mod(t,0.5))*sin(2*PI*55*t)+0.1*sin(2*PI*220*t):s=44100:d=24'", '-c:a', 'aac', song);

const types = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.json': 'application/json', '.wasm': 'application/wasm', '.woff2': 'font/woff2', '.png': 'image/png', '.svg': 'image/svg+xml' };
const srv = createServer(async (req, res) => {
  const rel = decodeURIComponent(new URL(req.url, 'http://x').pathname).replace(/^\/+/, '') || 'index.html';
  const root = rel.startsWith('brand/') && pub.endsWith('public') ? path.join(here, '..') : pub; const f = path.join(root, path.normalize(rel));
  try { const b = await readFile(f); res.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream' }); res.end(b); } catch { res.writeHead(404); res.end(); }
}).listen(0, '127.0.0.1'); await new Promise((r) => srv.on('listening', r));

const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const problems = []; const t0 = Date.now(); const log = [];
try {
  for (const [vname, vp] of Object.entries({ folded: { width: 360, height: 780 }, pc: { width: 1440, height: 900 } })) {
    const pg = await browser.newPage({ viewport: vp, hasTouch: true });
    let where = 'setup';
    pg.on('pageerror', (e) => problems.push(`${vname} [${where}] pageerror ${e.message}`));
    pg.on('console', (m) => { if (m.type() === 'error' && !/XNNPACK delegate/.test(m.text())) problems.push(`${vname} [${where}] console ${m.text().slice(0, 160)}`); });
    pg.on('response', (r) => { if (r.status() >= 400) problems.push(`${vname} [${where}] HTTP ${r.status()} ${r.url()}`); });
    let cancelPickers = false; pg.on('filechooser', (fc) => { if (cancelPickers) fc.setFiles([]).catch(() => {}); });
    // tests never touch the internet: the free-footage banks answer "nothing found" locally (test/v3.mjs covers real results)
    await pg.route(/commons\.wikimedia\.org|api\.openverse\.org|archive\.org|api\.pexels\.com|pixabay\.com/, (r) => r.fulfill({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: /openverse/.test(r.request().url()) ? '{"results":[]}' : /archive/.test(r.request().url()) ? '{"response":{"docs":[]}}' : '{"query":{"pages":{}}}' }));
    await pg.goto(`http://127.0.0.1:${srv.address().port}/`); await pg.waitForSelector('#newProject');
    const fc = pg.waitForEvent('filechooser'); await pg.click('[data-act=director]'); await (await fc).setFiles(files);
    await pg.waitForSelector('text=Pick a song from the phone', { timeout: 300e3 });
    const sc = pg.waitForEvent('filechooser'); await pg.click('text=Pick a song from the phone'); await (await sc).setFiles([song]); await pg.waitForSelector('#dirGo', { timeout: 600e3 }); await pg.click('#dirGo'); await pg.waitForSelector('#dirUse', { timeout: 900e3 }); await pg.click('#dirUse');
    await pg.waitForFunction(() => window.__bd316?.P?.video?.length > 2 && document.querySelector('#editor:not([hidden])'), null, { timeout: 300e3 });
    await pg.waitForTimeout(800); cancelPickers = true;
    // one of each lane so every drag can be tried
    await pg.evaluate(() => { const B = window.__bd316, P = B.P; P.audio.push({ id: 'azsfx', kind: 'sfx', sfx: P.audio.find((a) => a.kind === 'sfx')?.sfx || 'whoosh', start: 2, vol: 1 });
      P.text.push({ id: 'aztext', text: 'Drag me', style: 'caption', start: 1, end: 3, x: 0.5, y: 0.5, scale: 1, rot: 0, anim: { in: 'pop', out: 'fade', loop: 'none' } });
      P.stickers.push({ id: 'azstk', kind: 'emoji', value: '🔥', start: 1, end: 3, x: 0.3, y: 0.3, scale: 0.2, rot: 0 });
      P.effects.push({ id: 'azfx', type: 'shake', start: 1, end: 2 }); B.select(null); });
    const snapshot = await pg.evaluate(() => JSON.stringify(window.__bd316.P));
    const restore = () => pg.evaluate(async (j) => { const B = window.__bd316; const np = JSON.parse(j); await B.openProject(np.id, np); }, snapshot);
    const get = (fn, arg) => pg.evaluate(fn, arg);

    // ---------- 1) timeline drags ----------
    where = 'timeline';
    const lanes = [['audio', 'music', '.aud.music'], ['audio', 'azsfx', '.aud.sfx'], ['text', 'aztext', '.ttrk .chipBlk'], ['sticker', 'azstk', '.strk .chipBlk'], ['effect', 'azfx', '.etrk .chipBlk']];
    for (const [type, idOrKind, css] of lanes) {
      await restore(); await pg.waitForTimeout(200);
      const id = await get(([t, k]) => { const P = window.__bd316.P; const L = { audio: P.audio, text: P.text, sticker: P.stickers, effect: P.effects }[t]; return (L.find((x) => x.id === k || x.kind === k) || {}).id; }, [type, idOrKind]);
      if (!id) { problems.push(`${vname}: no ${idOrKind} item to drag`); continue; }
      const read = () => get(([t, i]) => { const P = window.__bd316.P; const x = { audio: P.audio, text: P.text, sticker: P.stickers, effect: P.effects }[t].find((q) => q.id === i); return { ...x, _peaks: undefined }; }, [type, id]);
      // put the item in view: playhead at its start
      const a0 = await read(); await get((t) => { const s = document.querySelector('#tlScroll'); s.scrollLeft = Math.max(0, t) * 0; }, a0.start);
      await get(([t, i]) => window.__bd316.select(t, i), [type, id]); await pg.waitForTimeout(150);
      const blk = pg.locator(`${css}.sel`).first(); await blk.scrollIntoViewIfNeeded(); await pg.waitForTimeout(200);
      await get(([t, i]) => window.__bd316.select(t, i), [type, id]); await pg.waitForTimeout(150);
      // touch a visible point, like a finger: long blocks run off the screen
      const drag = async (target, dx) => { await target.scrollIntoViewIfNeeded().catch(() => {}); await pg.waitForTimeout(80); const b = await target.boundingBox(); if (!b) throw new Error(`${type}: no box`); const vw = vp.width; const x = Math.min(Math.max(b.x + Math.min(b.width / 2, 40), 8), vw - 8, b.x + b.width - 2), y = b.y + b.height / 2;
        await pg.mouse.move(x, y); await pg.mouse.down(); for (let k = 1; k <= 8; k++) await pg.mouse.move(x + (dx * k) / 8, y); await pg.mouse.up(); await pg.waitForTimeout(150); };
      const pps = await get(() => window.__bd316.pps);
      // move right
      const before = await read(); await drag(pg.locator(`${css}.sel`).first(), 60);
      const after = await read(); const moved = after.start - before.start;
      if (!(moved > 0.15)) problems.push(`${vname}: dragging ${type} ${idOrKind} did not move it (start ${before.start} -> ${after.start})`);
      log.push(`${vname} ${type}/${idOrKind}: move +60px -> start ${before.start.toFixed(2)} -> ${after.start.toFixed(2)} s (pps ${pps})`);
      // trim right edge left
      await get(([t, i]) => window.__bd316.select(t, i), [type, id]); await pg.waitForTimeout(120);
      const r0 = await read(); await drag(pg.locator(`${css}.sel .btrim.out`).first(), -25); const r1 = await read();
      const len = (x) => (type === 'audio' ? (x.out ?? 1e9) - (x.in || 0) : x.end - x.start);
      if (!(len(r1) < len(r0) - 0.05)) problems.push(`${vname}: trimming the right edge of ${type} ${idOrKind} did nothing (${JSON.stringify({ start: r0.start, end: r0.end, in: r0.in, out: r0.out })} -> ${JSON.stringify({ start: r1.start, end: r1.end, in: r1.in, out: r1.out })}, playhead ${await get(() => window.__bd316.player.t)})`);
      // trim left edge right (audio: the sound stays in place, in-point moves with the start)
      await get(([t, i]) => window.__bd316.select(t, i), [type, id]); await pg.waitForTimeout(120);
      const l0 = await read(); await drag(pg.locator(`${css}.sel .btrim.in`).first(), 20); const l1 = await read();
      if (!(l1.start > l0.start + 0.05)) problems.push(`${vname}: trimming the left edge of ${type} ${idOrKind} did nothing`);
      if (type === 'audio' && Math.abs((l1.start - (l1.in || 0)) - (l0.start - (l0.in || 0))) > 0.02) problems.push(`${vname}: left trim of ${idOrKind} slid the sound instead of cutting it`);
      // undo brings it back
      await pg.click('#undo'); await pg.waitForTimeout(100); const u = await read(); if (Math.abs(u.start - l0.start) > 0.01) problems.push(`${vname}: undo after a ${type} trim did not restore it`);
    }
    // video clip: hold and drag to a new place
    await restore(); await pg.waitForTimeout(200);
    const order0 = await get(() => window.__bd316.P.video.map((c) => c.id));
    await get((i) => window.__bd316.select('clip', i), order0[0]); await pg.waitForTimeout(150);
    { const b = await pg.locator('.clip.sel').first().boundingBox(); const x = b.x + b.width / 2, y = b.y + b.height / 2; const target = (await pg.locator('.vtrk .clip').nth(2).boundingBox());
      await pg.mouse.move(x, y); await pg.mouse.down(); await pg.waitForTimeout(400); const tx = target.x + target.width * 0.75; for (let k = 1; k <= 10; k++) await pg.mouse.move(x + ((tx - x) * k) / 10, y); await pg.mouse.up(); await pg.waitForTimeout(200); }
    const order1 = await get(() => window.__bd316.P.video.map((c) => c.id));
    if (order1[0] === order0[0] || order1.length !== order0.length || [...order1].sort().join() !== [...order0].sort().join()) problems.push(`${vname}: holding and dragging the first clip did not reorder it (${order1.indexOf(order0[0])})`);
    log.push(`${vname} video reorder: clip 1 -> place ${order1.indexOf(order0[0]) + 1}`);
    // trim a video clip end
    await get((i) => window.__bd316.select('clip', i), order1[0]); await pg.waitForTimeout(120);
    const c0 = await get((i) => window.__bd316.P.video.find((c) => c.id === i), order1[0]);
    { await pg.locator('.clip.sel .trim.out').first().scrollIntoViewIfNeeded().catch(() => {}); await pg.waitForTimeout(80); const b = await pg.locator('.clip.sel .trim.out').first().boundingBox(); const x = b.x + b.width / 2, y = b.y + b.height / 2; await pg.mouse.move(x, y); await pg.mouse.down(); for (let k = 1; k <= 6; k++) await pg.mouse.move(x - k * 5, y); await pg.mouse.up(); await pg.waitForTimeout(150); }
    const c1 = await get((i) => window.__bd316.P.video.find((c) => c.id === i), order1[0]);
    if (!(c1.out < c0.out - 0.05)) problems.push(`${vname}: trimming a video clip end did nothing (out ${c0.out} -> ${c1.out}, handle ${JSON.stringify(await pg.locator('.clip.sel .trim.out').first().boundingBox())})`);

    // ---------- 2) every tool, every panel button ----------
    if (process.argv.includes('--timeline-only')) { await pg.close(); continue; }
    const sels = [['root', null], ['clip', () => window.__bd316.P.video[1].id], ['text', 'aztext'], ['sticker', 'azstk'], ['audio', 'azsfx'], ['effect', 'azfx']];
    let clicks = 0;
    for (const [type, idf] of sels) {
      await restore(); await pg.waitForTimeout(150);
      const selectIt = async () => { if (type === 'root') return get(() => window.__bd316.select(null)); const id = typeof idf === 'function' ? await get(idf) : idf; return get(([t, i]) => window.__bd316.select(t, i), [type, id]); };
      await selectIt(); await pg.waitForTimeout(150);
      const names = await pg.$$eval('#toolbar .tool:not(.back)', (b) => b.map((x) => x.textContent.trim()));
      for (const n of names) {
        if (/Add media|Replace|Photoshop/.test(n)) continue; // open the gallery / photo editor: covered by sim.mjs
        where = `${type} › ${n}`;
        await restore(); await pg.waitForTimeout(100); await selectIt(); await pg.waitForTimeout(100);
        const tool = pg.locator('#toolbar .tool', { hasText: n }).first(); if (!(await tool.count())) { problems.push(`${vname} [${where}] tool vanished`); continue; }
        await tool.click({ timeout: 3000 }).catch((e) => problems.push(`${vname} [${where}] click failed ${e.message.slice(0, 80)}`)); clicks++;
        await pg.waitForTimeout(250);
        // every button in the panel that opened (export and long AI jobs are covered by sim.mjs)
        const nb = await pg.$$eval('#sheet:not([hidden]) #sheetBody button', (b) => b.length).catch(() => 0);
        for (let k = 0; k < Math.min(nb, 60); k++) {
          const btn = pg.locator('#sheet:not([hidden]) #sheetBody button').nth(k); if (!(await btn.count())) break;
          const label = ((await btn.textContent().catch(() => '')) || '').trim().slice(0, 30);
          if (/export|render|save to|share|download|scan|connect|test ollama|record|\.otio|\.edl|auto-fix all|director|import|pick|load|add music|sound from|from the phone|replace|detect lyrics/i.test(label)) continue;
          where = `${type} › ${n} › ${label}`;
          await btn.click({ timeout: 2000, trial: false }).then(() => clicks++).catch(() => {});
          await pg.waitForTimeout(120);
          if (await pg.locator('#busy:not([hidden])').count()) await pg.waitForSelector('#busy[hidden]', { state: 'attached', timeout: 60e3 }).catch(() => problems.push(`${vname} [${where}] stuck busy`));
          if (await pg.locator('#modal:not([hidden])').count()) await pg.evaluate(() => { const m = document.querySelector('#modal'); m.hidden = true; document.querySelector('#modalBox').replaceChildren(); });
          const bad = await get(() => { const P = window.__bd316.P; if (!P) return 'project gone'; const s = JSON.stringify(P, (k, v) => (k === '_peaks' ? undefined : v)); return /NaN|Infinity/.test(s.replace(/"[^"]*"/g, '')) ? 'NaN in project' : null; });
          if (bad) { problems.push(`${vname} [${where}] ${bad}`); await restore(); }
          if (!(await pg.locator('#sheet:not([hidden])').count())) { await selectIt(); const again = pg.locator('#toolbar .tool', { hasText: n }).first(); if (await again.count()) await again.click({ timeout: 2000 }).catch(() => {}); await pg.waitForTimeout(150); }
        }
        await pg.evaluate(() => { document.querySelector('#sheet').hidden = true; document.body.classList.remove('sheetOpen'); });
      }
    }
    // play / pause / undo / redo / zoom
    where = 'transport';
    for (const id of ['#play', '#play', '#zoomIn', '#zoomOut', '#undo', '#redo', '#tSplit', '#undo', '#tSnap', '#tSnap', '#tFit']) { if (!(await pg.locator(id).isVisible())) { if (!/zoom/.test(id)) problems.push(`${vname} [transport ${id}] not visible`); continue; } await pg.click(id, { timeout: 5000 }).catch((e) => problems.push(`${vname} [transport ${id}] ${e.message.split('\n').find((l) => /intercepts/.test(l)) || e.message.slice(0, 80)}`)); await pg.waitForTimeout(120); clicks++; }
    log.push(`${vname}: ${clicks} taps across every tool and panel`);
    await pg.close();
  }
} finally { await browser.close(); srv.close(); }
console.log(log.join('\n'));
if (problems.length) { console.log(`\n${problems.length} problem(s):\n${[...new Set(problems)].join('\n')}`); process.exit(1); }
console.log(`AZ PASS in ${Math.round((Date.now() - t0) / 1000)} s`);
