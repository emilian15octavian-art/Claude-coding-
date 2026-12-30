// Check: every button and link can really be pressed (DIP, 23 Dec: "some are but not all").
// 1. Reach: on phone and computer, the middle of every visible control belongs to that control (nothing lies on top).
// 2. Press: every distinct button is pressed; something must happen (page change, sound, panel, scroll, request, download).
// 3. Pictures that look like buttons are buttons: film scenes play, covers, portraits and comic panels lead somewhere.
// 4. Old browsers without the Popover API: menu, Explore and chat still open and close.
import { createRequire } from 'node:module';
import { result, requireDist } from './lib.mjs';
import { startServer } from './serve.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');
const r = result('buttons', 'Buttons: every one can be pressed and does something');
requireDist(r);
const port = 4431, base = `http://localhost:${port}`;
const server = await startServer(port), browser = await chromium.launch();
const REACH = ['/en/', '/ar/', '/en/about/', '/en/music/', '/en/music/killer-maze/', '/en/videos/', '/en/gallery/', '/en/shop/', '/en/shows/', '/en/news/', '/en/press/', '/en/links/', '/en/contact/', '/en/collaborate/', '/en/newsletter/', '/en/faq/', '/fan/', '/today/', '/play/', '/palace/', '/comic/', '/comic/ep-9/'];
const PRESS = new Set(['/en/', '/en/music/', '/en/music/killer-maze/', '/en/videos/', '/en/gallery/', '/en/press/', '/en/shop/', '/fan/', '/today/', '/comic/']);
const PRESSABLE = 'button, [role=button], summary, a[href^="#"]';
const name = (e) => `${e.tagName.toLowerCase()} "${(e.getAttribute('aria-label') || e.innerText || e.id || e.className || '').toString().trim().replace(/\s+/g, ' ').slice(0, 50)}"`;
let controls = 0, pressed = 0;
// Ten pages at once can starve the machine: a press that ran out of time is repeated alone at the end, and must work there (30 Dec).
const again = new Map();

async function visit(url, width, alone = false) {
  const phone = width < 500;
  const ctx = await browser.newContext({ viewport: { width, height: phone ? 780 : 850 }, hasTouch: phone, isMobile: phone, serviceWorkers: 'block' });
  const page = await ctx.newPage(), where = `${url} (${phone ? 'phone' : 'computer'})`;
  await page.route('**/*', (q) => (q.request().url().startsWith(base) ? q.continue() : q.abort()));
  try {
    await page.goto(base + url, { waitUntil: 'load' }); await page.waitForTimeout(500);
    const reach = await page.evaluate(async (fn) => {
      const name = new Function(`return ${fn}`)(), bad = []; let n = 0;
      for (const e of document.querySelectorAll('button, a[href], [role=button], summary, input:not([type=hidden]), select, textarea')) {
        if (!e.checkVisibility({ visibilityProperty: true }) || e.closest('[inert], [aria-hidden=true], [popover]:not(:popover-open), .dpad') || e.matches('.skip-link, .visually-hidden')) continue;
        const b = e.getBoundingClientRect(); if (b.width < 2 || b.height < 2) continue;
        n++; let why = '';
        for (let k = 0; k < 6; k++) { // the page may still grow while pictures load: look again before calling it blocked
          e.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' }); await new Promise((f) => setTimeout(f, k ? 120 : 12));
          const q = [...e.getClientRects()].find((x) => x.width > 1); if (!q) { why = ''; break; }
          const x = q.x + q.width / 2, y = q.y + q.height / 2, t = document.elementFromPoint(x, y);
          why = !t ? 'is off the screen' : t === e || e.contains(t) || [...(e.labels ?? [])].some((l) => l.contains(t)) ? '' : `is covered by ${name(t)}`;
          if (!why) break;
        }
        if (why) bad.push(`${name(e)} ${why}`);
      }
      return { n, bad };
    }, name.toString()).catch((e) => ({ n: 0, bad: [`test error ${e}`] }));
    controls += reach.n;
    reach.bad.forEach((b) => r.error(`${where}: ${b}`, 'Move the element on top, or give the control its own space (z-index, padding).'));
    if (!PRESS.has(url)) return;
    const mark = () => page.evaluate((s) => {
      scrollTo({ top: 0, behavior: 'instant' }); document.querySelectorAll(s).forEach((e, i) => { e.dataset.pressTest = i; });
      if (!window.seen) {
        window.seen = { n: 0 }; const up = () => { window.seen.n++; };
        new MutationObserver(up).observe(document, { subtree: true, childList: true, attributes: true, characterData: true });
        ['play', 'pause', 'toggle', 'scroll', 'change', 'input', 'fullscreenchange', 'focusin'].forEach((t) => document.addEventListener(t, up, true));
        HTMLMediaElement.prototype.play = new Proxy(HTMLMediaElement.prototype.play, { apply(f, me, a) { up(); return Reflect.apply(f, me, a); } });
        navigator.share = async () => up(); window.print = up;
      }
      return document.querySelectorAll(s).length;
    }, PRESSABLE);
    const total = await mark();
    let happened = 0; const up = () => { happened++; };
    page.on('request', up); page.on('download', up); page.on('popup', (p) => { up(); p.close().catch(() => {}); }); page.on('dialog', (d) => { up(); d.dismiss().catch(() => {}); });
    for (let i = 0; i < Math.min(total, 80); i++) {
      // a press that reloads the page also wipes the numbers: number again, or every later button is silently skipped
      if (await page.evaluate(() => !window.seen).catch(() => true)) { await page.waitForLoadState('load').catch(() => {}); await mark(); }
      const h = page.locator(`[data-press-test="${i}"]`).first();
      const skip = await h.evaluate((e) => e.disabled || !e.checkVisibility({ visibilityProperty: true }) || e.matches('.skip-link, [popovertargetaction=hide]') || !!e.closest('[inert], [aria-hidden=true], [popover]:not(:popover-open), .dpad'), null, { timeout: 2000 }).catch(() => true); // gone for good, like a play button that became the player
      if (skip) continue;
      const label = await h.evaluate(name).catch(() => '?'); happened = 0;
      try {
        await h.scrollIntoViewIfNeeded({ timeout: 4000 }); await page.waitForTimeout(40);
        await page.evaluate(() => { window.seen.n = 0; });
        await (phone ? h.tap({ timeout: 5000 }) : h.click({ timeout: 5000 })); pressed++;
        let n = 0; for (let k = 0; k < 8 && !n; k++) { await page.waitForTimeout(60); n = happened + (await page.evaluate(() => window.seen?.n ?? 1).catch(() => 1)); }
        // a "previous" arrow at the start of a row has nothing to do; a chosen filter stays chosen
        // asked only when nothing happened: a video button is gone after its press, and waiting for it cost 30 s each time
        const idle = !n && await h.evaluate((e) => e.matches('[data-prev], [aria-pressed=true], [aria-current]'), null, { timeout: 2000 }).catch(() => false);
        if (!n && !idle) r.error(`${where}: pressing ${label} does nothing`, 'Give it an action, or make it look like text.');
      } catch (e) {
        if (!alone && e.name === 'TimeoutError') again.set(`${url} ${width}`, [url, width, label]);
        else r.error(`${where}: ${label} cannot be pressed (${String(e).split('\n')[0].slice(0, 90)})`, 'Something blocks the finger, or it moves all the time.');
      }
      if (!page.url().startsWith(base + url)) { await page.goto(base + url, { waitUntil: 'load' }); await page.waitForTimeout(250); await mark(); }
      else await page.evaluate(() => { document.querySelectorAll('dialog[open]').forEach((d) => d.close()); document.querySelectorAll(':popover-open').forEach((d) => d.hidePopover()); }).catch(() => {});
    }
  } catch (e) { r.error(`${where}: the check could not finish: ${String(e).split('\n')[0]}`, 'Open the page and look.'); } finally { await ctx.close(); }
}

async function pictures() {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 780 }, hasTouch: true, isMobile: true }), page = await ctx.newPage();
  await page.goto(`${base}/en/`); await page.waitForTimeout(600);
  const scene = page.locator('[data-tap]').first();
  const on = () => scene.evaluate((e) => e.closest('[data-rep]').classList.contains('playing'));
  await page.evaluate(() => { HTMLMediaElement.prototype.play = async () => {}; });
  await page.touchscreen.tap(195, 260); await page.waitForTimeout(200);
  if (!(await on())) r.error('Home: tapping the film scene does not play the song', 'See data-tap in src/components/Report.astro.');
  await page.touchscreen.tap(195, 260); await page.waitForTimeout(200);
  if (await on()) r.error('Home: tapping the scene again does not stop the song', 'See data-tap in src/components/Report.astro.');
  for (const [u, sel] of [['/en/music/killer-maze/', '.cover'], ['/en/about/', '.man .face'], ['/en/press/', '.qr-figure img'], ['/en/press/', '.photo img'], ['/comic/ep-9/', '.panels img']]) {
    await page.goto(base + u);
    if (!(await page.locator(sel).evaluateAll((es) => es.length && es.every((e) => e.closest('a[href]'))))) r.error(`${u}: a picture (${sel}) looks pressable but is not`, 'Wrap it in a link.');
  }
  await ctx.close();
}

async function oldBrowser() {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 780 }, hasTouch: true, isMobile: true, serviceWorkers: 'block' }), page = await ctx.newPage();
  await page.addInitScript(() => { for (const k of ['popover', 'showPopover', 'hidePopover', 'togglePopover']) delete HTMLElement.prototype[k]; });
  await page.route(`${base}/en/`, async (q) => { const a = await q.fetch(); await q.fulfill({ response: a, body: (await a.text()).replace(/(<[^>]*\sid="(?:site-menu|explore|dom-panel)"[^>]*?)\spopover(?=[\s>])/g, '$1') }); });
  await page.goto(`${base}/en/`); await page.waitForTimeout(600);
  for (const [open, panel] of [['.menu-btn', '#site-menu'], ['.drawer-tab', '#explore'], ['.dom-open', '#dom-panel']]) {
    const p = page.locator(panel);
    if (await p.evaluate((e) => e.hasAttribute('popover'))) { r.error(`Old browser test: ${panel} still has the popover attribute`, 'Fix the test.'); continue; }
    // wait for the state, not a fixed sleep: the panels slide for 0.32 s and a busy machine runs that late (26 Dec)
    const hidden = () => p.waitFor({ state: 'hidden', timeout: 3000 }).then(() => true, () => false);
    if (!(await hidden())) r.error(`Old browser: ${panel} is open before anyone presses`, 'See .pop-fallback in global.css.');
    await page.locator(open).first().tap();
    if (!(await p.waitFor({ state: 'visible', timeout: 3000 }).then(() => true, () => false))) { r.error(`Old browser: ${open} does not open ${panel}`, 'See the fallback in src/components/Header.astro.'); continue; }
    await p.locator('[popovertargetaction=hide]').first().tap(); await page.waitForTimeout(600);
    if (!(await hidden())) r.error(`Old browser: ${panel} does not close`, 'See the fallback in src/components/Header.astro.');
  }
  await ctx.close();
}

const jobs = [...REACH.flatMap((u) => [390, 1280].map((w) => () => visit(u, w))), pictures, oldBrowser];
await Promise.all(Array.from({ length: 10 }).map(async () => { while (jobs.length) await jobs.shift()().catch((e) => r.error(`Check stopped: ${String(e).slice(0, 160)}`, 'Run it again; if it repeats, look at the page.')); }));
const first = [controls, pressed];
for (const [u, w] of again.values()) await visit(u, w, true);
if (again.size) { [controls, pressed] = first; r.note(`Pressed again alone after a timeout: ${[...again].map(([k, v]) => `${k} ${v[2]}`).join(', ')}.`); }
r.note(`${controls} controls reachable on ${REACH.length} pages × 2 screens; ${pressed} buttons pressed.`);
await browser.close(); server.close();
r.finish();
process.exit(); // keeps the exit code; a half-sent video would otherwise hold the door open
