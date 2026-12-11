// Screenshots of the admin editing studios (a control inside a ≥44 px label counts as big: the label is the target;
// inline text links are exempt as in WCAG 2.2 SC 2.5.8) at phone and desktop width, against the real worker on simulated storage
// (same harness as scripts/checks/admin.mjs). usage: node scripts/tools/admin-shots.mjs <outdir>
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { chromium } from 'playwright';
import pixelmatch from 'pixelmatch';
import { PNG } from 'pngjs';
import { root } from '../checks/lib.mjs';
import { makeEnv, ADMIN_KEY } from '../checks/mock-cf.mjs';

// usage: node scripts/tools/admin-shots.mjs [outdir] [--compare <baselineDir> | --update <baselineDir>]
const argv = process.argv.slice(2), flag = (f) => { const i = argv.indexOf(f); return i >= 0 ? argv[i + 1] : null; };
const compareDir = flag('--compare'), updateDir = flag('--update');
const out = argv[0] && !argv[0].startsWith('--') ? argv[0] : 'reports/admin-shots';
fs.mkdirSync(out, { recursive: true });
const realFetch = globalThis.fetch;
globalThis.fetch = async (u, o) => (/^https?:\/\/(127\.0\.0\.1|localhost)/.test(String(u)) ? realFetch(u, o) : Response.json({}));
const index = await import(path.join(root, 'worker/index.js'));
const env = makeEnv();
const server = http.createServer(async (q, res) => {
  try {
    const chunks = []; for await (const c of q) chunks.push(c);
    const headers = new Headers(); for (const [k, v] of Object.entries(q.headers)) if (typeof v === 'string') headers.set(k, v);
    const r = await index.default.fetch(new Request(`http://127.0.0.1:${server.address().port}${q.url}`, { method: q.method, headers, body: ['GET', 'HEAD'].includes(q.method) ? undefined : Buffer.concat(chunks) }), env, { waitUntil() {} });
    res.writeHead(r.status, Object.fromEntries(r.headers)); res.end(Buffer.from(await r.arrayBuffer()));
  } catch (e) { res.writeHead(500); res.end(String(e)); }
});
await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
const base = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch({ args: ['--no-sandbox'] });
const report = [];
const SMALL = (root) => [...root.querySelectorAll('button, input:not([type=hidden]), select, textarea, a, summary')].filter((e) => { const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); if (e.classList.contains('sr-file')) return false; if (!(r.width && r.height && cs.visibility !== 'hidden' && (r.height < 44 || (r.width < 44 && e.type !== 'range')))) return false; const lab = e.closest('label'); if (lab) { const lr = lab.getBoundingClientRect(); if (lr.height >= 44 && lr.width >= 44) return false; } return !(e.tagName === 'A' && e.closest('p, li') && getComputedStyle(e).display === 'inline'); }).length;
for (const [label, vp] of [['phone-375', { width: 375, height: 812 }], ['phone-390', { width: 390, height: 844 }], ['desktop', { width: 1440, height: 900 }]]) {
  const page = await browser.newPage({ viewport: vp });
  await page.goto(`${base}/admin/`);
  await page.fill('#key', ADMIN_KEY); await page.click('#enter');
  await page.waitForSelector('#panel:not([hidden])', { timeout: 15000 });
  const folded = await page.evaluate(() => document.documentElement.scrollHeight); // the decluttered page as DIP sees it first
  await page.evaluate(() => window.AdminMenu?.openAll()); // then every card open, so each editor can be measured
  await page.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {});
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  const small = await page.evaluate(`(${SMALL.toString()})(document.getElementById('panel'))`);
  const total = await page.evaluate(() => document.querySelectorAll('#panel button, #panel input:not([type=hidden]), #panel select, #panel textarea, #panel a, #panel summary').length);
  const height = await page.evaluate(() => document.documentElement.scrollHeight);
  const sections = {};
  for (const id of ['tp-box', 'rl-box', 'lab-box']) {
    const loc = page.locator(`#${id}`); if (!(await loc.count())) continue;
    sections[id] = await page.evaluate(`(${SMALL.toString()})(document.getElementById('${id}'))`);
    // isolate the editor: every other card (and the page header) is hidden while the shot is taken, so the box always sits
    // at the same spot and sections added elsewhere can never change its pixels (Chrome's text raster depends on position)
    await page.addStyleTag({ content: `.adm-card:not(:has(#${id})), .admin-bar, #alerts, main > h1, main > p.muted { display: none !important; }`, }).then((h) => h.evaluate((n) => { n.dataset.isolate = '1'; }));
    await loc.scrollIntoViewIfNeeded();
    // hide the sticky jump bar and phone dock so the reference shows only the editor, at any scroll position
    await loc.screenshot({ path: `${out}/${label}-${id}.png`, animations: 'disabled', caret: 'hide', style: '.jump, .dock { visibility: hidden !important; }' });
    await page.evaluate(() => document.querySelectorAll('style[data-isolate]').forEach((n) => n.remove()));
  }
  report.push({ label, foldedHeightPx: folded, overflow, smallTargets: small, totalTargets: total, pageHeightPx: height, smallInEditors: sections });
  await page.close();
}
// visual regression: each studio screenshot against the committed reference (same Chromium build, same fonts)
const visual = [];
if (compareDir || updateDir) {
  for (const f of fs.readdirSync(out).filter((n) => /^(phone-375|phone-390|desktop)-(tp|rl|lab)-box\.png$/.test(n))) {
    if (updateDir) { fs.mkdirSync(updateDir, { recursive: true }); fs.copyFileSync(path.join(out, f), path.join(updateDir, f)); visual.push({ f, updated: true }); continue; }
    const refPath = path.join(compareDir, f);
    if (!fs.existsSync(refPath)) { visual.push({ f, fail: 'no reference image (run with --update after checking the screenshot)' }); continue; }
    const a = PNG.sync.read(fs.readFileSync(path.join(out, f))), b = PNG.sync.read(fs.readFileSync(refPath));
    if (a.width !== b.width || a.height !== b.height) { visual.push({ f, fail: `size ${a.width}x${a.height} vs reference ${b.width}x${b.height}` }); continue; }
    const diff = new PNG({ width: a.width, height: a.height });
    const px = pixelmatch(a.data, b.data, diff.data, a.width, a.height, { threshold: 0.12 });
    const ratio = px / (a.width * a.height);
    if (ratio > 0.005) { fs.writeFileSync(path.join(out, f.replace('.png', '-diff.png')), PNG.sync.write(diff)); visual.push({ f, fail: `${(ratio * 100).toFixed(2)} % of pixels changed (diff image in ${out})` }); }
    else visual.push({ f, ok: `${(ratio * 100).toFixed(3)} % changed` });
  }
}
console.log(JSON.stringify({ report, visual }, null, 1));
if (visual.some((v) => v.fail)) process.exitCode = 1;
await browser.close(); server.close();
