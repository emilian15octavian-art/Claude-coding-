// v6 audit: drive every toolbar tool and panel on folded + PC, inventory controls, screenshot each.
// Usage: node scripts/build-web.mjs && node test/audit.mjs <outdir>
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
const tmp = await mkdtemp(path.join(os.tmpdir(), 'bd316-audit-'));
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


const OUT = path.resolve(process.argv.find((a, i) => i > 1 && a.startsWith('--out='))?.slice(6) || path.join(os.tmpdir(), 'bd316-audit'));
const { mkdir, writeFile } = await import('node:fs/promises'); await mkdir(path.join(OUT, 'shots'), { recursive: true });
const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const inv = {}; const errors = []; const t0 = Date.now();
try {
  for (const [vname, vp] of Object.entries({ folded: { width: 360, height: 780 }, pc: { width: 1440, height: 900 } })) {
    const pg = await browser.newPage({ viewport: vp, hasTouch: true, deviceScaleFactor: 1 });
    pg.on('pageerror', (e) => errors.push(`${vname} pageerror ${e.message}`));
    await pg.goto(URL0); await pg.waitForSelector('#newProject');
    await pg.screenshot({ path: path.join(OUT, 'shots', `${vname}-home.png`) });
    const chooser = pg.waitForEvent('filechooser'); await pg.click('[data-act=director]'); await (await chooser).setFiles(files);
    await pg.waitForSelector('text=Pick a song from the phone', { timeout: 240e3 });
    const sc = pg.waitForEvent('filechooser'); const ta = Date.now(); await pg.click('text=Pick a song from the phone'); await (await sc).setFiles(song); await pg.waitForSelector('#dirGo', { timeout: 600e3 }); await pg.click('#dirGo'); await pg.waitForSelector('#dirUse', { timeout: 900e3 }); await pg.click('#dirUse');
    await pg.waitForFunction(() => window.__bd316?.P?.video?.length > 0, null, { timeout: 240e3 }); await pg.waitForTimeout(1500);
    inv[`${vname}:directorSeconds`] = (Date.now() - ta) / 1000;
    await pg.screenshot({ path: path.join(OUT, 'shots', `${vname}-editor.png`) });
    const kinds = { root: null, clip: 'video', text: 'text', sticker: 'stickers', audio: 'audio', effect: 'effects' };
    for (const [type, coll] of Object.entries(kinds)) {
      const id = await pg.evaluate(([type, coll]) => { const B = window.__bd316; if (!coll) { B.select(null); return 'root'; } const it = B.P[coll][0]; if (!it) return null; B.select(type, it.id); return it.id; }, [type, coll]);
      if (!id) { inv[`${vname}:${type}`] = 'NO ITEM'; continue; }
      await pg.waitForTimeout(200);
      const tools = await pg.$$eval('#toolbar .tool', (b) => b.map((x) => x.textContent.trim()));
      inv[`${vname}:${type}:tools`] = tools;
      for (let i = 0; i < tools.length; i++) {
        await pg.evaluate(([type, coll, id]) => { const B = window.__bd316; document.querySelector('#sheet').hidden = true; if (coll) B.select(type, id); else B.select(null); }, [type, coll, id]); await pg.waitForTimeout(120);
        const tl = pg.locator('#toolbar .tool').nth(i); const name = tools[i];
        if (/Delete|Add media|Replace|Photoshop|Lip-sync|Sync to video|Split|Duplicate|Free footage/.test(name)) continue;
        await tl.click({ timeout: 3000 }).catch(() => {}); await pg.waitForTimeout(400);
        const open = await pg.locator('#sheet:not([hidden])').count();
        if (!open) { inv[`${vname}:${type}:${name}`] = 'no panel (direct action)'; await pg.evaluate(() => { const m = document.querySelector('#modal'); if (m) { m.hidden = true; } }); continue; }
        const d = await pg.evaluate(() => { const s = document.querySelector('#sheetBody'); const t = document.querySelector('#sheetTitle')?.textContent || '';
          return { title: t, buttons: s.querySelectorAll('button').length, ranges: [...s.querySelectorAll('input[type=range]')].map((r) => r.closest('label,div')?.textContent.trim().slice(0, 24) || r.id), chips: s.querySelectorAll('.chip').length, inputs: s.querySelectorAll('input:not([type=range]),textarea,select').length, headings: [...s.querySelectorAll('h4,h3,.lbl')].map((x) => x.textContent.trim().slice(0, 40)), sampleButtons: [...s.querySelectorAll('button')].slice(0, 40).map((b) => b.textContent.trim().slice(0, 22)) }; });
        inv[`${vname}:${type}:${name}`] = d;
        if (vname === 'folded') await pg.screenshot({ path: path.join(OUT, 'shots', `${vname}-${type}-${name.replace(/[^\w]+/g, '_')}.png`) });
      }
    }
    await pg.close();
  }
} catch (e) { errors.push(`FATAL ${e.message}`); }
finally { await browser.close(); app.close(); }
await writeFile(path.join(OUT, 'inventory.json'), JSON.stringify({ inv, errors, seconds: (Date.now() - t0) / 1000 }, null, 1));
console.log(`AUDIT done in ${Math.round((Date.now() - t0) / 1000)} s → ${OUT} (${errors.length} errors)`);
await rm(tmp, { recursive: true, force: true });
