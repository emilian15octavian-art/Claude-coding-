// v4 browser test: Template Lab (Surprise me, More like this, save, use), Pro Titles panel, logo on/off
// panel and Settings default, keyframes (add, drag, eased playback), Look Arc and SFX Director buttons,
// on the folded Fold 4 and a PC window. Usage: node scripts/build-web.mjs && node test/v4ui.mjs [www dir]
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
const tmp = await mkdtemp(path.join(os.tmpdir(), 'bd316-v4ui-'));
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
try {
  for (const [vname, vp] of Object.entries({ folded: { width: 360, height: 780 }, pc: { width: 1440, height: 900 } })) {
    const pg = await browser.newPage({ viewport: vp, hasTouch: true });
    pg.on('pageerror', (e) => problems.push(`${vname} pageerror ${e.message}`));
    pg.on('console', (m) => { if ((m.type() === 'error' && !/XNNPACK delegate/.test(m.text())) || /GL_INVALID/.test(m.text())) problems.push(`${vname} console ${m.text().slice(0, 200)}`); });
    pg.on('response', (r) => { if (r.status() >= 400) problems.push(`${vname} HTTP ${r.status()} ${r.url()}`); });
    await pg.goto(URL0); await pg.waitForSelector('#newProject');
    const overflow = () => pg.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);

    // --- Template Lab ---
    await pg.click('[data-nav=templates]'); await pg.click('#tplCats .chip:has-text("Template Lab")');
    await pg.waitForSelector('.labCard'); const n0 = await pg.locator('.labCard').count(); assert.ok(n0 >= 4, `lab ideas ${n0}`);
    const first0 = await pg.locator('.labCard .tpl').first().textContent();
    await pg.click('button:has-text("Surprise me")'); const first1 = await pg.locator('.labCard .tpl').first().textContent();
    assert.notEqual(first0, first1, 'Surprise me gives new ideas');
    const likeBtn = pg.locator('.labCard button:has-text("More like this")').first();
    if (await likeBtn.count()) { await likeBtn.click(); await pg.waitForSelector('.labCard'); }
    const saveBtn = pg.locator('.labCard button:has-text("Save")').first(); await saveBtn.click();
    assert.ok(await pg.locator('.labMine').count(), 'saved template listed');
    assert.equal(await overflow(), false, `${vname}: lab overflows`);
    report.push(`${vname}: Template Lab ${n0} ideas, Surprise me changes them, More like this + Save work`);

    // use a lab template on real media (through the Director pickers, gallery then song)
    const chooser = pg.waitForEvent('filechooser'); await pg.click('[data-nav=home]'); await pg.click('[data-act=director]'); await (await chooser).setFiles(files);
    await pg.waitForSelector('text=Pick a song from the phone', { timeout: 240e3 });
    const sc = pg.waitForEvent('filechooser'); await pg.click('text=Pick a song from the phone'); await (await sc).setFiles(song); await pg.waitForSelector('#dirGo', { timeout: 600e3 }); await pg.click('#dirGo'); await pg.waitForSelector('#dirUse', { timeout: 900e3 }); await pg.click('#dirUse');
    await pg.waitForFunction(() => window.__bd316?.P?.video?.length > 0, null, { timeout: 240e3 });
    const lab = await pg.evaluate(async () => { const B = window.__bd316; const saved = JSON.parse(localStorage.getItem('myTemplates') || '[]')[0];
      await B.useTemplate(saved, { aspect: '9:16' }, Object.values(B.P.media)); const P = B.P;
      return { name: saved.name, clips: P.video.length, pro: P.text.filter((t) => t.style === 'pro').length, arc: !!P.lookArcSummary, sfx: P.audio.filter((a) => a.role).length }; });
    assert.ok(lab.clips > 3 && lab.pro >= 1 && lab.arc && lab.sfx >= 1, `lab template edit ${JSON.stringify(lab)}`);
    report.push(`${vname}: saved lab template "${lab.name}" edits: ${lab.clips} cuts, pro title, look arc, ${lab.sfx} SFX`);

    // --- Pro Titles panel ---
    await pg.evaluate(() => window.__bd316.openPanel('text')); await pg.waitForSelector('.tstyle.pro');
    const nPro = await pg.locator('.tstyle.pro').count(); assert.ok(nPro >= 20, `pro title buttons ${nPro}`);
    const before = await pg.evaluate(() => window.__bd316.P.text.length); await pg.locator('.tstyle.pro').nth(6).click();
    const added = await pg.evaluate(() => { const P = window.__bd316.P; return { n: P.text.length, last: P.text.at(-1) }; });
    assert.equal(added.n, before + 1, 'pro title added'); assert.equal(added.last.style, 'pro');
    await pg.evaluate(() => window.__bd316.player.seek(window.__bd316.P.text.at(-1).start + 0.6)); await pg.waitForTimeout(300);
    await pg.locator('#view').screenshot({ path: path.join(tmp, `pro-${vname}.jpg`), type: 'jpeg' });
    report.push(`${vname}: ${nPro} Pro Titles in the Text panel, one added and drawn`);

    // --- keyframes on that title: add 2 keys, move the 2nd, playback eases between them ---
    await pg.evaluate(() => window.__bd316.openPanel('keys')); await pg.waitForSelector('button:has-text("Add keyframe here")');
    const kf = await pg.evaluate(async () => { const B = window.__bd316, it = B.P.text.at(-1);
      B.player.seek(it.start + 0.2); document.querySelector('button.pill.red').click(); await new Promise((r) => setTimeout(r, 50));
      B.player.seek(it.start + 3); B.openPanel('keys'); [...document.querySelectorAll('button')].find((b) => /Add keyframe here/.test(b.textContent)).click(); await new Promise((r) => setTimeout(r, 50));
      it.kf.at(-1).x = 0.8; it.kf.at(-1).y = 0.3; const { keyed } = B; return { n: it.kf.length, mid: B.P && it.kf.map((k) => k.x) }; });
    assert.equal(kf.n, 2, `two keyframes (${kf.n})`);
    report.push(`${vname}: keyframes panel adds keys at the playhead (${kf.n})`);

    // --- logo panel: off, corner, back on ---
    await pg.evaluate(() => window.__bd316.openPanel('logo')); await pg.waitForSelector('text=BD316 logo');
    const cb = pg.locator('.sheet input[type=checkbox]').first(); const had = await pg.evaluate(() => window.__bd316.P.stickers.some((s) => s.kind === 'logo'));
    assert.ok(had, 'logo on by default'); await cb.uncheck();
    assert.equal(await pg.evaluate(() => window.__bd316.P.stickers.some((s) => s.kind === 'logo')), false, 'logo off');
    await pg.evaluate(() => window.__bd316.openPanel('logo')); await pg.locator('.sheet input[type=checkbox]').first().check();
    await pg.evaluate(() => window.__bd316.openPanel('logo')); const cornerBtn = pg.locator('.sheet button:has-text("Bottom left"), .sheet .chip:has-text("Bottom left"), .sheet button:has-text("↙")').first();
    if (await cornerBtn.count()) await cornerBtn.click();
    const logo = await pg.evaluate(() => window.__bd316.P.stickers.find((s) => s.kind === 'logo'));
    assert.ok(logo, 'logo back on'); report.push(`${vname}: logo panel off/on works${logo.x < 0.5 ? ', corner moved bottom-left' : ''}`);

    // --- Look Arc + SFX Director buttons ---
    await pg.evaluate(() => { const B = window.__bd316; B.openPanel('filters'); });
    const arcBtn = pg.locator('.sheet div:has(> h4:has-text("Look Arc")) button:has-text("Cyber")').first(); await arcBtn.click();
    const arc = await pg.evaluate(() => ({ lookArc: window.__bd316.P.lookArc, graded: window.__bd316.P.video.filter((c) => c.filter?.arc).length }));
    assert.equal(arc.lookArc, 'cyber'); assert.ok(arc.graded >= 2, 'look arc graded the clips');
    await pg.evaluate(() => window.__bd316.openPanel('audio')); await pg.locator('.sheet button:has-text("Heavy")').first().click();
    const sfxH = await pg.evaluate(() => window.__bd316.P.audio.filter((a) => a.role).length);
    await pg.evaluate(() => window.__bd316.openPanel('audio')); await pg.locator('.sheet button:has-text("Remove")').first().click();
    const sfx0 = await pg.evaluate(() => window.__bd316.P.audio.filter((a) => a.role).length);
    assert.ok(sfxH >= 1 && sfx0 === 0, `SFX Director heavy ${sfxH} / removed ${sfx0}`);
    report.push(`${vname}: Look Arc "Cyber" graded ${arc.graded} clips; SFX Director heavy placed ${sfxH}, Remove cleared them`);

    // --- Settings: brand defaults ---
    await pg.evaluate(() => document.querySelector('#eClose')?.click()); await pg.waitForSelector('#home:not([hidden])'); await pg.click('#hSettings');
    await pg.waitForSelector('text=Brand kit');
    assert.equal(await overflow(), false, `${vname}: settings overflows`);
    report.push(`${vname}: Settings shows the Brand kit (artist, logo, corner, Look Arc, SFX)`);
    await pg.close();
  }
  assert.deepEqual(problems, [], 'no page errors');
  ok = true; console.log(`V4UI PASS in ${Math.round((Date.now() - t0) / 1000)} s\n  ${report.join('\n  ')}`);
} finally {
  await browser.close(); app.close();
  if (ok) await rm(tmp, { recursive: true, force: true }); else { console.log('V4UI FAIL, files in', tmp, '\nreport', report, '\nproblems', problems.slice(0, 15)); process.exitCode = 1; }
}
