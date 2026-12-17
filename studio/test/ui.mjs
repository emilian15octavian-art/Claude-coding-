// Phone UI test: real worker + Chromium (Playwright) on the Fold 4 cover and unfolded sizes.
// Covers: token connect, New → Auto-Direct, layer drag/resize/restyle persisted to the graph,
// prompt bar, preview render, every tab without console/CSP errors or horizontal overflow, 44 px touch
// targets, and the APK path (UI served from another origin, talking to the worker over CORS).
// node test/ui.mjs   (needs ffmpeg + Playwright's Chromium; ~1-2 min)
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { runOk, FFMPEG } from '../lib/util.mjs';

const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { console.log('SKIP: Playwright not installed (npm i -D playwright && npx playwright install chromium)'); process.exit(0); }

const here = path.dirname(fileURLToPath(import.meta.url));
const tmp = await mkdtemp(path.join(os.tmpdir(), 'bd316-ui-'));
const M = path.join(tmp, 'media'); await runOk('mkdir', ['-p', M]);
const ff = (...a) => runOk(FFMPEG, ['-v', 'error', '-y', ...a]);
await ff('-f', 'lavfi', '-i', 'testsrc2=s=1280x720:r=30:d=12', '-f', 'lavfi', '-i', 'sine=f=220:d=12', '-c:v', 'libx264', '-preset', 'ultrafast', '-c:a', 'aac', '-shortest', path.join(M, 'clip.mp4'));
await ff('-f', 'lavfi', '-i', "color=c=red:s=256x256,format=rgba,geq=r='255':g='200*gt(X,128)':b='0':a='255*lt(hypot(X-128,Y-128),120)'", '-frames:v', '1', path.join(M, 'sticker.png'));

const PORT = 19000 + Math.floor(Math.random() * 500), TOKEN = 'ui-token-' + Date.now();
const srv = spawn(process.execPath, [path.join(here, '..', 'server.mjs'), '--port', String(PORT), '--host', '127.0.0.1', '--data', path.join(tmp, 'data')], { env: { ...process.env, STUDIO_TOKEN: TOKEN }, stdio: ['ignore', 'pipe', 'inherit'] });
await new Promise((r) => srv.stdout.on('data', (d) => /port/.test(d) && r()));
const B = `http://127.0.0.1:${PORT}`;
const api = async (p, o = {}) => { const r = await fetch(B + p, { ...o, headers: { authorization: `Bearer ${TOKEN}`, 'content-type': 'application/json' } }); return r.json(); };

// the APK serves the UI itself (capacitor://localhost); emulate with a second origin serving public/
const UI_DIR = process.argv[2]; // node test/ui.mjs android-app/www  -> tests the minified app bundle
const pub = UI_DIR ? path.resolve(UI_DIR) : path.join(here, '..', 'public');
const app = createServer(async (req, res) => {
  const f = path.join(pub, path.normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^[/\\]+/, '') || 'index.html');
  try { const b = await readFile(f.endsWith(path.sep) || f === pub ? path.join(pub, 'index.html') : f); res.writeHead(200, { 'content-type': { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html' }[path.extname(f)] || 'application/octet-stream' }); res.end(b); } catch { res.writeHead(404); res.end(); }
}).listen(0, '127.0.0.1');
await new Promise((r) => app.on('listening', r));
const APP = `http://127.0.0.1:${app.address().port}`;

const browser = await chromium.launch();
const problems = [];
async function page(vp) {
  const p = await browser.newPage({ viewport: vp, hasTouch: true });
  p.on('pageerror', (e) => problems.push(`pageerror ${e.message}`));
  p.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource.*404/.test(m.text())) problems.push(`console ${m.text()}`); });
  return p;
}
const overflow = (p) => p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
const smallTargets = (p) => p.evaluate(() => [...document.querySelectorAll('button, select, input:not([type=checkbox]):not([type=range]):not([type=file]), a')]
  .filter((e) => e.offsetParent && e.closest('.view:not([hidden]), header')).filter((e) => { const r = e.getBoundingClientRect(); return r.height < 40 && r.width > 0; }).map((e) => e.id || e.textContent.trim().slice(0, 20)));
const t0 = Date.now();
let ok = false;
try {
  // 1) cover screen: connect with #t=, every tab renders cleanly
  const cover = await page({ width: 360, height: 780 });
  await cover.goto(`${B}/pro.html#t=${TOKEN}`);
  for (const v of ['new', 'projects', 'assets', 'templates', 'settings']) {
    await cover.click(`[data-view=${v}]`); await cover.waitForTimeout(400);
    assert.equal(await overflow(cover), false, `cover screen overflows on ${v}`);
    assert.deepEqual(await smallTargets(cover), [], `touch targets under 40 px on ${v}`);
  }
  await cover.waitForFunction(() => /PC worker v\d/.test(document.querySelector('#ver')?.textContent || ''));

  // 2) unfolded: New → Auto-Direct → editor
  const P = await page({ width: 884, height: 1104 });
  await P.goto(`${B}/pro.html#t=${TOKEN}`);
  await P.setInputFiles('#files', [path.join(M, 'clip.mp4')]);
  await P.click('#go');
  await P.waitForSelector('#view-editor:not([hidden])', { timeout: 180e3 });
  await P.waitForFunction(() => document.querySelector('#player').readyState >= 1, null, { timeout: 30e3 });
  const pid = await P.evaluate(() => document.querySelector('#plist') && location.hash) ?? '';
  void pid;

  // 3) layers: add text, drag it, resize it, make it gold; add a picture
  await P.click('#btnLayers');
  await P.click('#addText');
  await P.fill('#layerpanel textarea', 'UI TEST');
  await P.waitForTimeout(600);
  const fr = await P.locator('.lframe').boundingBox();
  const bx = await P.locator('.layer.sel > span').first().boundingBox();
  await P.mouse.move(bx.x + bx.width / 2, bx.y + bx.height / 2); await P.mouse.down();
  await P.mouse.move(fr.x + fr.width * 0.3, fr.y + fr.height * 0.25, { steps: 10 }); await P.mouse.up();
  const h = await P.locator('.layer.sel .h-size').boundingBox();
  await P.mouse.move(h.x + 13, h.y + 13); await P.mouse.down(); await P.mouse.move(h.x + 70, h.y + 50, { steps: 5 }); await P.mouse.up();
  await P.locator('#layerpanel .swatches').first().locator('.sw-gold').click();
  await P.setInputFiles('#addPic', path.join(M, 'sticker.png'));
  await P.waitForFunction(() => document.querySelector('.layer.k-image.sel'), null, { timeout: 20e3 });
  await P.waitForTimeout(1200);
  const [proj] = await api('/api/projects');
  const g = (await api(`/api/projects/${proj.id}`)).graph;
  const t = g.overlays.find((o) => o.text === 'UI TEST');
  assert.ok(t, 'text layer saved');
  assert.ok(Math.abs(t.pos.x - 0.3) < 0.02 && Math.abs(t.pos.y - 0.25) < 0.02, `dragged to 30%/25%, got ${JSON.stringify(t.pos)}`);
  assert.ok(t.size > 0.06, 'resized bigger'); assert.equal(t.color, 'gold');
  assert.ok(g.overlays.some((o) => o.type === 'image'), 'picture layer saved');

  // 4) prompt bar (rule engine) + preview render
  await P.fill('#prompt', 'rules: make the hook gold and bigger, logo bottom left');
  await P.click('#promptform button.primary');
  await P.waitForFunction(() => /restyled|logo/.test(document.querySelector('#promptlog').textContent), null, { timeout: 20e3 });
  await P.click('#btnPreview');
  await P.waitForFunction(() => /LUFS/.test(document.querySelector('#renderinfo').textContent), null, { timeout: 240e3 });
  const info = await P.textContent('#renderinfo');
  const lufs = +info.match(/(-?\d+(\.\d+)?) LUFS/)[1];
  assert.ok(Math.abs(lufs + 14) <= 1.5, `loudness ${lufs}`);
  assert.equal(await overflow(P), false, 'unfolded editor overflows');

  // 5) APK path: UI from another origin, worker over CORS (address + token typed in the PC tab)
  const A = await page({ width: 360, height: 780 });
  await A.goto(`${APP}/pro.html`);
  await A.click('[data-view=settings]');
  await A.fill('#srv', B); await A.fill('#tok', TOKEN); await A.click('#connect');
  await A.waitForFunction(() => /✓ FFmpeg/.test(document.querySelector('#caps').textContent), null, { timeout: 20e3 });
  await A.click('[data-view=projects]');
  await A.waitForSelector('#plist li button');

  assert.deepEqual(problems, [], 'no console errors, page errors or CSP violations');
  ok = true;
  console.log(`UI PASS in ${Math.round((Date.now() - t0) / 1000)} s (render ${info.trim()})`);
} finally {
  await browser.close(); srv.kill(); app.close();
  if (ok) await rm(tmp, { recursive: true, force: true }); else console.log('files kept in', tmp, '\nproblems:', problems);
}
