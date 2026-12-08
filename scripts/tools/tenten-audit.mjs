// 🔟 10/10 audit: a real browser (the preinstalled Playwright Chromium) opens the key public pages and /admin/ from the
// built site (dist/, served by scripts/checks/serve.mjs) at 1440×900 and 390×844 and measures, per page view:
//   overflow (content wider than the screen), overlapping tap targets, tap targets under 44 px (inline text links exempt),
//   layout shift (CLS), broken images, script errors, and for pages that call /api: a loading state while the API is
//   slow, an error state when it fails and a calm empty state when it answers with no data.
// Scores come from worker/tenten.js (scoreAudit), the same function the worker uses, so the report and the admin agree.
// Writes reports/tenten.md (for people) and reports/tenten.json (POST it as { audit } to /api/fans/admin/tenten).
// Usage: npm run build && node scripts/tools/tenten-audit.mjs [--port 4460]
// Exit 0 = the audit ran (low scores are findings, not crashes); 1 = no built site or the browser failed.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { dist, fileFor, reportDir, root } from '../checks/lib.mjs';
import { startServer } from '../checks/serve.mjs';
import { scoreAudit, AREAS, SIDES, TARGET } from '../../worker/tenten.js';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const arg = (n, d) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : d; };
const port = Number(arg('--port', 4460));
if (!fs.existsSync(path.join(dist, 'index.html'))) { console.error(`No built site in ${dist}: run npm run build first.`); process.exit(1); }

export const VIEWPORTS = [{ name: 'desktop', width: 1440, height: 900 }, { name: 'phone', width: 390, height: 844 }];
// The critical journeys' entry pages (CLAUDE.md) + the admin login screen (the admin itself needs the key).
const PAGES = [
  ['site', '/'], ['site', '/en/'], ['site', '/en/music/'], ['site', '/en/news/'], ['site', '/en/contact/'],
  ['site', '/play/'], ['site', '/fan/'], ['site', '/today/'], ['admin', '/admin/'],
].filter(([, p]) => fileFor(p));

const LOADING_RE = /\b(loading|se încarcă|chargement|caricamento|cargando|wird geladen)\b|…$|\.\.\.$/i;
const FAIL_RE = /\b(error|try again|retry|could not|couldn't|cannot|can't load|unavailable|offline|not available|failed|no connection|eroare|indisponibil)\b/i;

// Runs inside the page: geometry of every visible tap target, overflow offenders, overlaps.
const measure = () => {
  const vw = document.documentElement.clientWidth;
  const sel = (el) => `${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ''}${typeof el.className === 'string' && el.className.trim() ? `.${el.className.trim().split(/\s+/).slice(0, 2).join('.')}` : ''}`;
  const name = (el) => { const n = (el.getAttribute('aria-label') || el.getAttribute('href') || el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 30); return n ? `${sel(el)} "${n}"` : sel(el); };
  const clipped = (el) => { for (let a = el.parentElement; a && a !== document.body; a = a.parentElement) { const o = getComputedStyle(a).overflowX; if (o !== 'visible') return true; } return false; };
  const visible = (el) => { const r = el.getBoundingClientRect(); if (r.width < 2 || r.height < 2) return false; if (el.checkVisibility && !el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) return false; if (getComputedStyle(el).pointerEvents === 'none') return false; return r.right > 0 && r.left < vw; };
  const px = Math.max(0, document.documentElement.scrollWidth - vw);
  const offenders = [];
  if (px > 1) for (const el of document.body.querySelectorAll('*')) { const r = el.getBoundingClientRect(); if (r.width > 0 && r.right > vw + 1 && !clipped(el) && el.checkVisibility?.()) { offenders.push(sel(el)); if (offenders.length >= 5) break; } }
  const all = [...document.querySelectorAll('a[href], button, input:not([type=hidden]), select, textarea, summary, [role=button], [role=link], [role=tab], [tabindex]:not([tabindex="-1"])')].filter(visible);
  const inlineText = (el) => el.tagName === 'A' && getComputedStyle(el).display === 'inline' && !!el.closest('p, li, td, dd, blockquote, figcaption, small');
  const bigLabel = (el) => { const l = el.closest('label'); if (!l) return false; const r = l.getBoundingClientRect(); return r.width >= 44 && r.height >= 44; };
  const smallTargets = [];
  for (const el of all) { const r = el.getBoundingClientRect(); if ((r.width < 44 || r.height < 44) && !inlineText(el) && !bigLabel(el)) smallTargets.push({ sel: name(el), w: Math.round(r.width), h: Math.round(r.height) }); }
  const rects = all.map((el) => { const r = el.getBoundingClientRect(); return { el, x: r.left + scrollX, y: r.top + scrollY, w: r.width, h: r.height, fixed: getComputedStyle(el).position === 'fixed' }; });
  const overlaps = [];
  for (let i = 0; i < rects.length && overlaps.length < 10; i++) for (let j = i + 1; j < rects.length; j++) {
    const a = rects[i], b = rects[j];
    if (a.fixed !== b.fixed || a.el.contains(b.el) || b.el.contains(a.el)) continue;
    const ix = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x), iy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
    if (ix > 0 && iy > 0 && ix * iy > 0.25 * Math.min(a.w * a.h, b.w * b.h)) { overlaps.push({ a: name(a.el), b: name(b.el) }); if (overlaps.length >= 10) break; }
  }
  return { overflow: { px, offenders }, targets: all.length, smallTargets: smallTargets.slice(0, 30), smallCount: smallTargets.length, overlaps };
};
const snapshot = ([loadRe]) => {
  const re = new RegExp(loadRe, 'i');
  const lines = new Set(document.body.innerText.split('\n').map((s) => s.trim()).filter(Boolean));
  const busy = [...document.querySelectorAll('[aria-busy=true], [role=progressbar], .skeleton, .spinner, .loading')].some((e) => e.checkVisibility?.());
  const alert = [...document.querySelectorAll('[role=alert], [aria-live=assertive]')].some((e) => e.checkVisibility?.() && e.textContent.trim());
  return { lines: [...lines], busy: busy || [...lines].some((l) => l.length < 60 && re.test(l)), alert };
};

const clsInit = () => {
  window.__cls = 0;
  try { new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__cls += e.value; }).observe({ type: 'layout-shift', buffered: true }); } catch { window.__cls = -1; }
};

const open = async (browser, vp, url, api) => {
  const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1, isMobile: vp.name === 'phone', hasTouch: vp.name === 'phone', serviceWorkers: 'block' });
  const page = await ctx.newPage();
  const errors = [], apiCalls = new Set();
  page.on('pageerror', (e) => errors.push(String(e.message || e).slice(0, 160)));
  page.on('request', (r) => { const u = new URL(r.url()); if (u.pathname.startsWith('/api/')) apiCalls.add(u.pathname); });
  await page.addInitScript(clsInit);
  if (api === 'slow') await page.route('**/api/**', async (r) => { await new Promise((ok) => setTimeout(ok, 6000)); await r.fulfill({ status: 503, body: '{}', contentType: 'application/json' }); });
  if (api === 'error') await page.route('**/api/**', (r) => r.fulfill({ status: 503, body: JSON.stringify({ error: 'unavailable' }), contentType: 'application/json' }));
  if (api === 'empty') await page.route('**/api/**', (r) => r.fulfill({ status: 200, body: '{}', contentType: 'application/json' }));
  await page.goto(url, { waitUntil: api === 'slow' ? 'domcontentloaded' : 'load', timeout: 30000 });
  return { ctx, page, errors, apiCalls };
};

const auditView = async (browser, side, p, vp) => {
  const url = `http://localhost:${port}${p}`;
  const base = await open(browser, vp, url, 'error'); // the static server has no worker: /api answers 503 here, like an outage
  await base.page.waitForTimeout(1500);
  const cls = Math.round((await base.page.evaluate(() => window.__cls)) * 1000) / 1000;
  const geo = await base.page.evaluate(measure);
  const errSnap = await base.page.evaluate(snapshot, [LOADING_RE.source]);
  // scroll through the page so lazy images load, then look for broken ones
  await base.page.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += innerHeight * 0.8) { scrollTo(0, y); await new Promise((r) => setTimeout(r, 120)); } scrollTo(0, 0); });
  await base.page.waitForTimeout(800);
  const broken = await base.page.evaluate(() => [...document.images].filter((i) => i.currentSrc && i.complete && i.naturalWidth === 0 && i.checkVisibility?.() && i.getBoundingClientRect().width > 0).map((i) => new URL(i.currentSrc).pathname).slice(0, 10));
  const totalImages = await base.page.evaluate(() => document.images.length);
  const view = { side, path: p, viewport: vp.name, width: vp.width, height: vp.height, cls: Math.max(0, cls), overflow: geo.overflow, targets: geo.targets, smallTargets: geo.smallTargets, smallCount: geo.smallCount, overlaps: geo.overlaps, images: { total: totalImages, broken }, pageErrors: [...new Set(base.errors)], states: { api: base.apiCalls.size > 0, calls: [...base.apiCalls].slice(0, 6) } };
  await base.ctx.close();
  if (view.states.api) {
    const slow = await open(browser, vp, url, 'slow');
    await slow.page.waitForTimeout(900);
    const s = await slow.page.evaluate(snapshot, [LOADING_RE.source]);
    await slow.page.unrouteAll({ behavior: 'ignoreErrors' }); // the held /api answers are dropped with the page
    await slow.ctx.close();
    const fresh = new Set(s.lines);
    const added = errSnap.lines.filter((l) => !fresh.has(l));
    view.states.loading = s.busy;
    // error state = a visible message, or at least a calm page: no spinner or "Loading…" left once /api failed (script errors count under stability)
    view.states.error = errSnap.alert || added.some((l) => FAIL_RE.test(l)) || !errSnap.busy;
    const empty = await open(browser, vp, url, 'empty');
    await empty.page.waitForTimeout(1500);
    const m = await empty.page.evaluate(snapshot, [LOADING_RE.source]);
    const newErrors = empty.errors.filter((e) => !view.pageErrors.includes(e));
    await empty.ctx.close();
    view.states.empty = newErrors.length === 0 && !m.busy;
    if (newErrors.length) view.states.emptyErrors = newErrors.slice(0, 3);
  }
  return view;
};

const server = await startServer(port);
let browser;
try {
  browser = await chromium.launch({ args: ['--no-sandbox'] });
  const pages = [];
  for (const [side, p] of PAGES) for (const vp of VIEWPORTS) {
    try { pages.push(await auditView(browser, side, p, vp)); } catch (e) { pages.push({ side, path: p, viewport: vp.name, width: vp.width, height: vp.height, failed: String(e?.message || e).slice(0, 160), pageErrors: [`audit could not open the page: ${String(e?.message || e).slice(0, 100)}`] }); }
  }
  let commit = null;
  try { commit = JSON.parse(fs.readFileSync(path.join(dist, 'version.json'), 'utf8')).commit ?? null; } catch { commit = null; }
  const audit = { version: 1, at: new Date().toISOString(), commit, tool: 'scripts/tools/tenten-audit.mjs', viewports: VIEWPORTS, pages };
  const { scores, findings } = scoreAudit(audit);
  fs.mkdirSync(reportDir, { recursive: true });
  fs.writeFileSync(path.join(reportDir, 'tenten.json'), JSON.stringify(audit, null, 1));
  const cell = (v) => (v?.score == null ? 'no data' : `${v.score} (${v.ten}/10)`);
  const md = [
    `# 10/10 audit (${audit.at.slice(0, 16).replace('T', ' ')} UTC, build ${commit ?? 'unknown'})`, '',
    `Real Chromium at ${VIEWPORTS.map((v) => `${v.width}×${v.height}`).join(' and ')} on the built site (dist/). Target: every area ≥ ${TARGET}. The admin is measured at its key-login screen (the rest needs the admin key).`, '',
    `| Side | ${AREAS.join(' | ')} | overall |`, `|---|${AREAS.map(() => '---').join('|')}|---|`,
    ...SIDES.map((s) => `| ${s} | ${AREAS.map((a) => cell(scores[s][a])).join(' | ')} | ${cell(scores[s].overall)} |`), '',
    '## Findings (areas under target)', '',
    ...(findings.length ? findings.flatMap((f) => [`- **${f.side} ${f.area}: ${f.score}/100**: ${f.problem}. Fix: ${f.fix}`, ...f.examples.map((x) => `  - ${x}`)]) : ['- none: every measured area is at or above target']), '',
    '## Page views', '',
    '| Page | Viewport | overflow px | overlaps | small / targets | CLS | broken img | script errors | loading / error / empty |', '|---|---|---|---|---|---|---|---|---|',
    ...pages.map((p) => p.failed ? `| ${p.path} | ${p.viewport} | failed: ${p.failed} |||||||` : `| ${p.path} | ${p.viewport} | ${p.overflow.px} | ${p.overlaps.length} | ${p.smallCount} / ${p.targets} | ${p.cls} | ${p.images.broken.length} | ${p.pageErrors.length} | ${p.states.api ? ['loading', 'error', 'empty'].map((k) => (p.states[k] ? 'yes' : 'NO')).join(' / ') : 'no API calls'} |`), '',
    'Method notes: overflow = scrollWidth beyond the viewport; overlap = two visible tap targets sharing over 25% of the smaller one; small = under 44 px on either side (inline links inside text and controls inside a 44 px label exempt); states are tested by making /api slow (loading: a visible busy indicator or "Loading…"), fail with 503 (error: a visible message, or no spinner/"Loading…" left behind) and answer {} (empty: no new script errors and no spinner left).', '',
  ].join('\n');
  fs.writeFileSync(path.join(reportDir, 'tenten.md'), md);
  console.log(`tenten-audit: ${pages.length} page views; site ${cell(scores.site.overall)}, admin ${cell(scores.admin.overall)}; ${findings.length} finding(s). Report: ${path.relative(root, path.join(reportDir, 'tenten.md'))}`);
} catch (e) {
  console.error(`tenten-audit failed: ${String(e?.message || e)}`);
  process.exitCode = 1;
} finally {
  await browser?.close();
  server.close();
}
