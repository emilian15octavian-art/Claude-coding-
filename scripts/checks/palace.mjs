// The Palace (/palace/), played through in a real browser at phone (390x844) and desktop (1440x900) size:
// skip the Rust Gate intro (remembered for the session), solve the warehouse gate code (derived here from
// src/content, so the puzzle stays true to the band facts), walk the Killer Maze with keys, the arrow pad and taps
// until the Stage Door opens with 2 clues, open the Night-Shift Control Booth and play a real track in the audio
// deck (it keeps playing across zones), crack the sanctum cipher and check every reward download exists.
// Also: no console or page errors, no failed requests, no sideways scroll, touch targets >= 44 px, text mode,
// reduced motion, a translated + an RTL page, reset, and the home page Explore entry.
// Front door: a session's first home visit opens the Palace (webdriver hidden), never for robots, the app, deep links,
// ?home, a same-site referrer, the second page of a session or "straight to the website"; the way out is always there.
// Screenshots of every zone go to reports/palace/ (or the folder in PALACE_SHOTS).
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { chromium } from 'playwright';
import { dist, requireDist, reportDir, result, root } from './lib.mjs';
import { startServer } from './serve.mjs';

const { AxeBuilder } = createRequire(import.meta.url)('@axe-core/playwright');
const r = result('palace', 'The Palace: intro, gate code, Killer Maze, secret rooms, audio deck (real browser)');
requireDist(r);
if (!fs.existsSync(path.join(dist, 'palace', 'index.html'))) { r.error('dist/palace/index.html is missing.', 'Check src/pages/palace/index.astro and run `npm run build`.'); r.finish(); process.exit(1); }
const shots = process.env.PALACE_SHOTS || path.join(reportDir, 'palace');
fs.mkdirSync(shots, { recursive: true });
const ok = (cond, msg, fix = 'See src/components/Palace.astro and src/scripts/palace/.') => { if (!cond) r.error(msg, fix); return !!cond; };

// The gate code from the content files: members on the amp, singles on the flyer, release month in the chalk.
const readDir = (d) => fs.readdirSync(path.join(root, d)).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(fs.readFileSync(path.join(root, d, f), 'utf8')));
const members = readDir('src/content/members');
const releases = readDir('src/content/releases');
const firstDate = releases.map((x) => x.date).sort()[0];
const code = [members.length, releases.length, Number(firstDate.slice(5, 7))].map((n) => String(n).slice(-1)).join('');

// home page Explore drawer links to the Palace in every language
for (const l of ['en', 'fr', 'ro', 'it', 'es', 'de', 'nl', 'pl', 'hu', 'ar', 'ru', 'bg', 'sr', 'el']) {
  const html = fs.readFileSync(path.join(dist, l, 'index.html'), 'utf8');
  const href = l === 'en' ? '/palace/' : `/palace/${l}/`;
  ok(html.includes(`href="${href}"`), `/${l}/: the Explore drawer has no link to ${href}`, 'Add the Palace tile in src/views/Home.astro.');
}

const port = 4431;
const server = await startServer(port);
const base = `http://localhost:${port}`;
const browser = await chromium.launch({ args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });

const watch = (page, label) => {
  const errs = [];
  page.on('pageerror', (e) => errs.push(`${label}: page error: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') errs.push(`${label}: console error: ${m.text()}`); });
  page.on('response', (res) => { if (res.status() >= 400 && res.url().startsWith(base)) errs.push(`${label}: ${res.status()} for ${res.url().slice(base.length)}`); });
  return errs;
};
const axe = async (page, where) => {
  const res = await new AxeBuilder({ page }).include('.pal').withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  for (const v of res.violations) r.error(`${where}: ${v.help} [${v.id}] on ${v.nodes.length} element(s), e.g. ${v.nodes[0]?.target.join(' ')}`, v.helpUrl);
};
const noOverflow = async (page, where) => ok(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1), `${where}: the page scrolls sideways`, 'Something is wider than the screen; check the Palace CSS.');
const smallTargets = (page) => page.evaluate(() => [...document.querySelectorAll('.pal button, .pal a.btn, .pal a.exit')]
  .filter((el) => { const b = el.getBoundingClientRect(); return b.width > 0 && b.height > 0 && !el.closest('dialog:not([open])') && (b.width < 43.5 || b.height < 43.5); })
  .map((el) => `${el.tagName.toLowerCase()}.${String(el.className).split(' ')[0]} "${(el.textContent || '').trim().slice(0, 30)}" ${Math.round(el.getBoundingClientRect().width)}x${Math.round(el.getBoundingClientRect().height)}`));
const visibleZone = (page) => page.evaluate(() => document.querySelector('[data-zone]:not([hidden])')?.getAttribute('data-zone') ?? null);
const readout = (page) => page.evaluate(() => document.querySelector('[data-zone]:not([hidden]) [data-read]')?.textContent ?? '');
const clickAction = async (page, text) => {
  const b = page.locator('[data-zone]:not([hidden]) [data-read] button', { hasText: text });
  await b.first().click();
};
const S = JSON.parse(fs.readFileSync(path.join(root, 'src/content/i18n/en.json'), 'utf8')).palace;
const hookLines = new Set(Object.values(JSON.parse(fs.readFileSync(path.join(root, 'content-lyrics/hooks.json'), 'utf8'))).flatMap((x) => (x && x.lines) || []));
// phones: record navigator.vibrate calls instead of buzzing
const recordVibes = () => { window.__vibes = []; navigator.vibrate = (p) => { window.__vibes.push(p); return true; }; };
// watchFor: start before an action; happened() is true once an element matching the selector showed up within 3 s
const watchFor = (page, sel) => page.evaluateHandle((q) => ({ p: new Promise((res) => {
  if (document.querySelector(q)) { res(true); return; }
  const o = new MutationObserver(() => { if (document.querySelector(q)) { o.disconnect(); res(true); } });
  o.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
  setTimeout(() => { o.disconnect(); res(false); }, 3000);
}) }), sel);
const happened = (handle) => handle.evaluate((o) => o.p);

// Front door: a person's first home visit of a session opens the Palace; robots, the app, deep links, ?home, the
// second page of a session, same-site navigation and "straight to the website" always get the home page.
const human = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
const hideRobot = () => Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false });
const landing = async (ctx, url, before) => {
  const p = await ctx.newPage();
  if (before) await before(p);
  await p.goto(base + url, { waitUntil: 'load' });
  await p.waitForTimeout(150);
  const at = new URL(p.url());
  return { p, at: at.pathname + at.search };
};
const frontDoor = async () => {
  const fix = 'See frontDoorScript in src/data/palaceWorld.ts (placed by src/views/Home.astro).';
  const people = await browser.newContext({ viewport: { width: 390, height: 844 }, userAgent: human, hasTouch: true });
  await people.addInitScript(hideRobot);
  let v = await landing(people, '/');
  ok(v.at === '/palace/', `front door: a first visit to / ends at ${v.at}, expected /palace/`, fix);
  await v.p.goto(`${base}/`, { waitUntil: 'load' });
  ok(new URL(v.p.url()).pathname === '/', 'front door: the second home visit of the same session is sent to the Palace again', fix);
  await v.p.close();
  v = await landing(people, '/ro/');
  ok(v.at === '/palace/ro/', `front door: a first visit to /ro/ ends at ${v.at}, expected /palace/ro/`, fix);
  await v.p.close();
  v = await landing(people, '/en/');
  ok(v.at === '/palace/', `front door: a first visit to /en/ ends at ${v.at}, expected /palace/`, fix);
  await v.p.close();
  for (const url of ['/?home', '/fr/?home', '/?source=app', '/#music', '/en/music/']) {
    v = await landing(people, url);
    ok(!v.at.startsWith('/palace/'), `front door: ${url} was sent to the Palace (deep links, ?home and the app must stay)`, fix);
    await v.p.close();
  }
  // navigation inside the site (same-origin referrer) is never redirected, even on a fresh tab
  v = await landing(people, '/en/music/');
  await Promise.all([v.p.waitForNavigation({ waitUntil: 'load' }), v.p.evaluate(() => { location.href = '/'; })]);
  await v.p.waitForTimeout(150);
  ok(new URL(v.p.url()).pathname === '/', 'front door: going home from another page of the site (same-origin referrer) opened the Palace', fix);
  await v.p.close();
  // the installed app (display-mode: standalone / navigator.standalone) stays on the website
  v = await landing(people, '/', (p) => p.addInitScript(() => Object.defineProperty(Navigator.prototype, 'standalone', { get: () => true })));
  ok(v.at === '/', 'front door: the installed app was sent to the Palace', fix);
  await v.p.close();

  // the Palace intro: the way out first in tab order, >= 44 px, Esc leaves, the tick box remembers the choice
  v = await landing(people, '/');
  const p = v.p;
  const exit = p.locator('[data-intro] [data-exit]');
  ok(await exit.isVisible(), 'front door: "Enter the website" is not visible on the intro');
  const box = await exit.boundingBox();
  ok(box && box.width >= 44 && box.height >= 44, `front door: "Enter the website" is smaller than 44 px (${box && `${Math.round(box.width)}x${Math.round(box.height)}`})`);
  const first = await p.evaluate(() => [...document.querySelectorAll('a[href], button, input, select, textarea, [tabindex]')]
    .find((el) => el.tabIndex >= 0 && !el.closest('[inert], [hidden], dialog:not([open])') && el.getClientRects().length)?.hasAttribute('data-exit'));
  ok(first, 'front door: "Enter the website" is not first in the tab order of the intro');
  ok((await exit.getAttribute('href')) === '/en/?home', `front door: "Enter the website" goes to ${await exit.getAttribute('href')}, expected /en/?home`);
  await p.keyboard.press('Escape');
  await p.waitForURL((u) => u.pathname === '/en/', { timeout: 5000 }).catch(() => null);
  ok(new URL(p.url()).pathname === '/en/', `front door: Esc on the intro does not go to the website (at ${new URL(p.url()).pathname})`);
  await p.close();

  v = await landing(people, '/');
  await v.p.locator('[data-intro] [data-entry-pref]').check();
  ok(await v.p.locator('[data-intro]').isVisible(), 'front door: ticking "straight to the website" closed the intro');
  ok((await v.p.evaluate(() => localStorage.getItem('bd316entry'))) === 'site', 'front door: the "straight to the website" choice is not saved');
  await Promise.all([v.p.waitForNavigation({ waitUntil: 'load' }), v.p.locator('[data-intro] [data-exit]').click()]);
  ok(new URL(v.p.url()).pathname === '/en/', 'front door: clicking "Enter the website" does not open the home page');
  await v.p.close();
  v = await landing(people, '/');
  ok(v.at === '/', 'front door: a visitor who chose "straight to the website" was still sent to the Palace', fix);
  await v.p.close();
  // the settings dialog shows and changes the same choice; reset progress keeps it
  v = await landing(people, '/palace/');
  await v.p.locator('[data-skip]').click();
  ok(await v.p.locator('.hud [data-exit]').isVisible(), 'front door: "Enter the website" is not in the HUD during play');
  await v.p.locator('[data-open="settings"]').click();
  const pref = v.p.locator('dialog[data-dlg="settings"] [data-entry-pref]');
  ok(await pref.isChecked(), 'front door: the settings dialog does not show the "straight to the website" choice');
  await pref.uncheck();
  ok((await v.p.evaluate(() => localStorage.getItem('bd316entry'))) === 'palace', 'front door: the settings dialog does not change the choice');
  await v.p.close();
  await people.close();

  // robots: webdriver (default Playwright), bot user agents, no JavaScript
  for (const [what, opts, init] of [
    ['a test robot (navigator.webdriver)', { userAgent: human }, null],
    ['Googlebot', { userAgent: 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)' }, hideRobot],
    ['Google URL inspection', { userAgent: 'Mozilla/5.0 (Linux; Android 6.0.1; Nexus 5X) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Mobile Safari/537.36 (compatible; Google-InspectionTool/1.0)' }, hideRobot],
    ['a headless browser', {}, hideRobot],
    ['a browser without JavaScript', { userAgent: human, javaScriptEnabled: false }, null],
  ]) {
    const c = await browser.newContext({ viewport: { width: 390, height: 844 }, ...opts });
    if (init) await c.addInitScript(init);
    const b = await landing(c, '/');
    ok(b.at === '/', `front door: ${what} was sent to the Palace (robots must see and index the home page)`, fix);
    await c.close();
  }
};

// Liminal layer: synthesized room tone only after a gesture (no audio files), own volumes + remembered mute, the lamp
// colour follows the local hour, empty taps answer quietly, a returning visitor is noticed.
const liminal = async () => {
  const c = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true });
  await c.addInitScript(() => {
    const A = window.AudioContext; let made = 0;
    Object.defineProperty(window, '__audioContexts', { get: () => made });
    window.AudioContext = class extends A { constructor(...a) { super(...a); made++; window.__lastAudio = this; } };
  });
  const p = await c.newPage();
  const errs = watch(p, 'liminal');
  const media = [];
  p.on('request', (q) => { if (/\.(mp3|wav|ogg|m4a|flac|aac|opus)(\?|$)/i.test(q.url())) media.push(q.url()); });
  await p.clock.setFixedTime(new Date(2026, 11, 3, 23, 30));
  await p.goto(`${base}/palace/`, { waitUntil: 'load' });
  ok((await p.evaluate(() => window.__audioContexts)) === 0, 'liminal: audio starts before any tap (autoplay rules: only after a gesture)');
  ok(await p.locator('.pal.hour-night').count() === 1, 'liminal: at 23:30 the lamp does not take its night colour (hour-night)');
  await p.locator('[data-skip]').click();
  ok((await p.evaluate(() => window.__audioContexts)) >= 1, 'liminal: the room tone does not start after the first tap');
  // a hidden page (background tab, locked phone) goes silent and comes back when shown
  const audioState = async (hidden) => p.evaluate(async (h) => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => h });
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (h ? 'hidden' : 'visible') });
    document.dispatchEvent(new Event('visibilitychange'));
    await new Promise((r) => setTimeout(r, 300));
    return window.__lastAudio?.state;
  }, hidden);
  ok((await audioState(true)) === 'suspended', 'liminal: the room tone keeps playing while the page is hidden (battery drain)');
  ok((await audioState(false)) === 'running', 'liminal: the room tone does not come back when the page is shown again');
  const scene = p.locator('[data-zone="yard"] [data-scene]');
  await scene.click({ position: { x: 6, y: 6 } });
  const empty = ['empty1', 'empty2', 'empty3', 'empty4'].map((k) => S[k]);
  ok(empty.includes((await p.locator('[data-zone="yard"] [data-whisper]').textContent()).trim()), 'liminal: a tap on empty space does not answer quietly ("Only dust here.")');
  ok(await p.locator('[data-zone="yard"] .dust').count() === 1, 'liminal: the yard has no drifting dust');
  await p.locator('[data-open="settings"]').click();
  await p.locator('[data-vol="tone"]').fill('30');
  ok((await p.evaluate(() => JSON.parse(localStorage.getItem('bd316palace')).tone)) === 0.3, 'liminal: the room tone volume is not saved');
  await p.locator('[data-mute]').check();
  ok(await p.locator('[data-vol="sound"]').isDisabled(), 'liminal: mute does not silence the volume sliders');
  await p.keyboard.press('Escape');
  await p.locator('[data-spot="amp"]').click();
  await p.reload({ waitUntil: 'load' });
  await p.locator('[data-open="settings"]').click();
  ok(await p.locator('[data-mute]').isChecked(), 'liminal: mute is not remembered after a reload');
  ok((await p.locator('[data-vol="tone"]').inputValue()) === '30', 'liminal: the room tone volume is not remembered after a reload');
  await p.keyboard.press('Escape');
  // a new session (new tab) is noticed once through the gate
  const q = await c.newPage();
  await q.goto(`${base}/palace/`, { waitUntil: 'load' });
  await q.locator('[data-skip]').click();
  const back = ['return1', 'return2', 'return3'].map((k) => S[k]);
  const said = await readout(q);
  ok(back.some((l) => said.includes(l)), `liminal: a returning visitor is not noticed (readout: ${said.slice(0, 80)})`);
  ok(!media.length, `liminal: the Palace requested audio files (${media.join(', ')}); room tone must be synthesized`);
  for (const e of errs) r.error(e, 'Open /palace/ with the browser console open and fix the error.');
  await c.close();
};

try {
  await frontDoor();
  await liminal();
  for (const [w, h] of [[390, 844], [1440, 900]]) {
    const tag = `${w}x${h}`;
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, hasTouch: w < 800 });
    await ctx.addInitScript(recordVibes);
    const page = await ctx.newPage();
    const errs = watch(page, tag);
    await page.goto(`${base}/palace/`, { waitUntil: 'load' });

    // Stage 0: intro shows, skip works, the session remembers it
    ok(await page.locator('[data-intro]').isVisible(), `${tag}: the Rust Gate intro does not show on the first visit`);
    await page.waitForTimeout(1700);
    await page.screenshot({ path: path.join(shots, `palace-0-gate-${w}.png`) });
    await page.locator('[data-skip]').click();
    ok(await page.locator('[data-intro]').isHidden(), `${tag}: [SKIP >>] does not close the intro`);
    ok((await page.evaluate(() => sessionStorage.getItem('bd316palace-intro'))) === '1', `${tag}: the intro skip is not remembered in sessionStorage`);
    ok((await visibleZone(page)) === 'yard', `${tag}: after the intro the warehouse yard is not shown`);
    await page.reload({ waitUntil: 'load' });
    ok(await page.locator('[data-intro]').isHidden(), `${tag}: the intro plays again in the same session`);

    // Zone 1: hotspots give the digits, wrong code refused, right code opens the door
    const objective = () => page.locator('[data-zone]:not([hidden]) [data-objective]').textContent();
    if (w < 800) {
      // the signal lamp blinks the gate code: groups of short blinks (watched for one full cycle)
      const groups = await page.evaluate(() => new Promise((res) => {
        const bulb = document.querySelector('[data-signal] .signal-bulb');
        const ons = []; let was = bulb.classList.contains('on');
        const o = new MutationObserver(() => { const on = bulb.classList.contains('on'); if (on && !was) ons.push(performance.now()); was = on; });
        o.observe(bulb, { attributes: true, attributeFilter: ['class'] });
        setTimeout(() => {
          o.disconnect();
          const sizes = []; let n = 0;
          ons.forEach((t, i) => { n++; if (i === ons.length - 1 || ons[i + 1] - t > 900) { sizes.push(n); n = 0; } });
          res(sizes);
        }, 12500);
      }));
      const inner = groups.slice(1, -1).join('');
      ok(inner.length >= 2 && (code + code + code).includes(inner), `${tag}: the signal lamp does not blink the gate code ${code} (saw groups ${groups.join(',')})`);
      await page.locator('[data-signal]').click();
      ok((await readout(page)).includes(S.tSignal), `${tag}: tapping the signal lamp says nothing`);
    }
    ok((await objective()).includes(S.oDigits.replace('{n}', '0')), `${tag}: the yard has no objective line ("find the three digits (0/3)")`);
    const flew = await watchFor(page, '.fly');
    const ticked = await watchFor(page, '[data-saved].show');
    for (const id of ['amp', 'flyer', 'sigil']) await page.locator(`[data-spot="${id}"]`).click();
    ok(await happened(flew), `${tag}: a found item does not fly into the inventory`);
    ok(await happened(ticked), `${tag}: the small "saved" tick does not show after progress`);
    ok((await page.locator('[data-hud-prog]').textContent()).includes(S.progress.replace('{n}', '3').replace('{total}', '5')), `${tag}: the HUD does not show the yard progress (3/5 found)`);
    ok((await page.locator('[data-zone="yard"] [data-zone-prog]').textContent()).includes('3/5'), `${tag}: the zone header does not show 3/5 found`);
    ok((await objective()) === S.oCode, `${tag}: the objective does not move on to "open the padlock" after the three digits`);
    if (w < 800) ok((await page.evaluate(() => window.__vibes.length)) >= 3, `${tag}: finds do not give a light vibration on phones`);
    ok((await readout(page)).includes('month'), `${tag}: the chalk sigil text is missing`);
    for (let i = 0; i < 3; i++) await page.locator('[data-hint]').click();
    ok((await readout(page)).includes(S.hintCode.replace('{code}', code)), `${tag}: the third yard hint does not reveal the padlock code (no dead end)`);
    await page.locator('[data-spot="flyer"]').click();
    ok((await readout(page)).includes(`${releases.length} singles`), `${tag}: the tour flyer does not show the real number of singles (${releases.length})`);
    await page.locator('[data-spot="door"]').click();
    ok((await readout(page)).includes(S.tDoorLocked), `${tag}: the steel door is not locked before the code`);
    await page.locator('[data-spot="padlock"]').click();
    ok(await page.locator('#pal-code').isVisible(), `${tag}: the padlock does not show the code field`);
    await page.locator('#pal-code').fill(code === '000' ? '111' : '000');
    await page.locator('[data-code] button[type=submit]').click();
    ok((await readout(page)).includes(S.codeWrong), `${tag}: a wrong gate code is not refused`);
    await page.screenshot({ path: path.join(shots, `palace-1-yard-${w}.png`) });
    await noOverflow(page, `${tag} yard`);
    await axe(page, `${tag} yard`);
    await page.locator('#pal-code').fill(code);
    await page.locator('[data-code] button[type=submit]').click();
    ok((await readout(page)).includes(S.codeRight), `${tag}: the right gate code (${code}) does not open the padlock`);
    ok(await page.locator('[data-zone="yard"] [data-stamp]').isVisible(), `${tag}: the yard shows no "cleared" stamp after all 5 finds`);
    await clickAction(page, S.enterMaze);
    ok((await visibleZone(page)) === 'maze', `${tag}: the steel door does not lead into the Killer Maze`);

    // Zone 2: fog of war, hint pulse, keyboard + arrow pad + taps, door needs 2 clues
    const shown = await page.locator('[data-node]:not([hidden])').count();
    ok(shown > 0 && shown < 6, `${tag}: fog of war shows ${shown} junctions at the start (expected only the current one and its neighbours)`);
    // hint ladder: nudge (text) → glow → reveal
    await page.locator('[data-hint]').click();
    ok((await readout(page)).includes(S.hintMaze) && await page.locator('.node.pulse').count() === 0, `${tag}: the first hint is not a text nudge`);
    await page.locator('[data-hint]').click();
    ok(await page.locator('.node.pulse').count() === 1, `${tag}: the second hint does not pulse the next junction in the maze`);
    await page.locator('[data-hint]').click();
    ok((await readout(page)).includes(S.hintWay.replace('{dir}', S.goE)), `${tag}: the third hint does not reveal the next step (${S.goE})`);
    await page.locator('[data-zone="maze"] .zone-title').focus();
    for (const k of ['ArrowRight', 'ArrowUp', 'ArrowLeft']) await page.keyboard.press(k);
    ok((await readout(page)).includes('Clue found (1'), `${tag}: the first maze alcove did not give a clue`);
    for (const k of ['d', 'w', 'd']) await page.keyboard.press(k);
    ok(await page.locator('[data-node="H"].here').count() === 1, `${tag}: WASD keys do not move through the maze`);
    // today's note: only lines from hooks.json and facts from src/content, one per local day
    const notes = JSON.parse(await page.locator('[data-note]').getAttribute('data-notes'));
    ok(notes.length > 4 && notes.filter((n) => n.kind === 'line').every((n) => hookLines.has(n.text)), `${tag}: the daily note pool has lines that are not in content-lyrics/hooks.json`);
    ok(notes.some((n) => n.kind === 'fact' && n.text.includes(releases[0].title)), `${tag}: the daily note pool has no release facts from src/content`);
    await page.locator('[data-note]').click();
    const now = new Date();
    const today = notes[Math.floor((now.getTime() - now.getTimezoneOffset() * 60000) / 86400000) % notes.length];
    const noteSaid = await readout(page);
    ok(noteSaid.includes(S.noteIntro) && noteSaid.includes(today.text), `${tag}: the maze note does not show today's note ("${today.text}")`);
    await page.locator('[data-move="n"]').click();
    ok((await readout(page)).includes('Clue found (2'), `${tag}: the second clue alcove did not give a clue`);
    ok((await objective()) === S.oStage, `${tag}: the maze objective does not say "reach the Stage Door" after 2 clues`);
    await page.locator('[data-move="s"]').click();
    await page.locator('[data-node="J"]').click();
    await page.locator('[data-node="K"]').click();
    await page.screenshot({ path: path.join(shots, `palace-2-maze-${w}.png`) });
    await noOverflow(page, `${tag} maze`);
    await axe(page, `${tag} maze`);
    for (const n of ['N', 'O', 'P']) await page.locator(`[data-node="${n}"]`).click();
    ok((await readout(page)).includes(S.doorOpen), `${tag}: the Stage Door does not open with 2 clues`);
    await clickAction(page, S.doorOpen);
    ok((await visibleZone(page)) === 'backstage', `${tag}: the Stage Door does not lead backstage`);

    // Zone 3: console key → Control Booth, play a real track
    await page.locator('[data-spot="console"]').click();
    ok((await readout(page)).includes(S.tConsoleNeed), `${tag}: the console is not locked before the key`);
    await page.locator('[data-spot="amps"]').click();
    ok((await readout(page)).includes(S.tAmpsKey), `${tag}: the amps do not hide the console key`);
    await page.locator('[data-spot="curtains"]').click();
    await page.locator('[data-spot="console"]').click();
    ok((await readout(page)).includes(S.tConsoleOpen), `${tag}: the key does not unlock the console`);
    await page.waitForTimeout(1400);
    await page.screenshot({ path: path.join(shots, `palace-3-backstage-${w}.png`) });
    await noOverflow(page, `${tag} backstage`);
    await axe(page, `${tag} backstage`);
    await page.locator('[data-spot="notebook"]').click();
    const lines = await page.locator('dialog[data-dlg="notebook"] .note-line').allTextContents();
    const hooks = JSON.parse(fs.readFileSync(path.join(root, 'content-lyrics/hooks.json'), 'utf8'));
    const allowed = new Set(Object.values(hooks).flatMap((x) => (x && x.lines) || []));
    ok(lines.length > 0 && lines.every((l) => allowed.has(l)), `${tag}: the lyric notebook shows lines that are not in content-lyrics/hooks.json`);
    await page.keyboard.press('Escape');
    await clickAction(page, S.enterBooth);
    ok((await visibleZone(page)) === 'booth', `${tag}: the console does not open the Night-Shift Control Booth`);
    await page.locator('[data-play="killer-maze"]').click();
    const played = await page.waitForFunction(() => { const a = document.querySelector('[data-audio]'); return a && !a.paused && a.currentTime > 0.3; }, null, { timeout: 8000 }).then(() => true, () => false);
    const src = await page.evaluate(() => document.querySelector('[data-audio]').getAttribute('src'));
    ok(played, `${tag}: the audio deck did not play the Killer Maze clip (${src})`);
    ok(src && fs.existsSync(path.join(root, 'public', src)), `${tag}: the deck plays a file that is not in public/ (${src})`);
    await page.screenshot({ path: path.join(shots, `palace-4-booth-${w}.png`) });
    await noOverflow(page, `${tag} booth`);
    await axe(page, `${tag} booth`);

    // Sanctum: cipher (wrong, then right), rewards, deck still playing
    await page.locator('[data-zone="booth"] [data-go="backstage"]').click();
    await page.locator('[data-spot="sanctumDoor"]').click();
    ok(await page.locator('dialog[data-dlg="cipher"]').isVisible(), `${tag}: the sanctum door does not open the cipher lock`);
    await page.locator('dialog[data-dlg="cipher"] input[name=word][value="nothing"]').check();
    await page.locator('dialog[data-dlg="cipher"] input[name=song][value="cornucopium"]').check();
    await page.locator('dialog[data-dlg="cipher"] button[type=submit]').click();
    ok((await page.locator('[data-cipher-msg]').textContent()).includes(S.cipherWrong), `${tag}: a wrong cipher answer is not refused`);
    await page.locator('dialog[data-dlg="cipher"] input[name=word][value="approaching"]').check();
    await page.locator('dialog[data-dlg="cipher"] input[name=song][value="killer-maze"]').check();
    await page.locator('dialog[data-dlg="cipher"] button[type=submit]').click();
    await page.waitForTimeout(800);
    await clickAction(page, S.enterSanctum);
    ok((await visibleZone(page)) === 'sanctum', `${tag}: the cipher does not open the Grace & Rebirth Sanctum`);
    ok(await page.evaluate(() => !document.querySelector('[data-audio]').paused), `${tag}: the audio deck stopped when changing zones`);
    const rewards = await page.locator('[data-zone="sanctum"] .rewards a').evaluateAll((as) => as.map((a) => a.getAttribute('href')));
    ok(!rewards.some((u) => /spotify/i.test(u)), `${tag}: a reward links to Spotify`);
    for (const u of rewards) {
      const res = await page.request.get(base + u);
      ok(res.status() === 200, `${tag}: reward ${u} answers ${res.status()}`, 'Rewards must be files and pages that already exist on the site.');
    }
    const dossier = await page.locator('dialog[data-dlg="dossier"] a').evaluateAll((as) => as.map((a) => a.getAttribute('href')));
    ok(dossier.length > 2 && !dossier.some((u) => /spotify/i.test(u)), `${tag}: the Debt Collectors dossier is empty or links to Spotify`);
    await page.screenshot({ path: path.join(shots, `palace-5-sanctum-${w}.png`) });
    await noOverflow(page, `${tag} sanctum`);
    await axe(page, `${tag} sanctum`);

    // HUD: map, inventory, text mode, touch targets
    await page.locator('[data-open="inv"]').click();
    ok((await page.locator('dialog[data-dlg="inv"] [data-clues] li').count()) >= 2, `${tag}: the inventory does not list the clues found`);
    await page.keyboard.press('Escape');
    await page.locator('[data-open="map"]').click();
    ok(await page.locator('dialog[data-dlg="map"] [data-map]:not([disabled])').count() === 6, `${tag}: the map does not offer every unlocked zone`);
    ok((await page.locator('dialog[data-dlg="map"] [data-map="yard"]').textContent()).includes('✓ 5/5'), `${tag}: the map does not show the yard as complete (✓ 5/5)`);
    ok((await page.locator('dialog[data-dlg="map"] [data-map="maze"]').textContent()).includes('/7'), `${tag}: the map does not show the maze progress`);
    await page.locator('dialog[data-dlg="map"] [data-map="yard"]').click();
    await page.locator('[data-text]').click();
    ok(await page.locator('[data-spot="amp"] .spot-label').isVisible(), `${tag}: text mode does not show the hotspot labels`);
    const small = await smallTargets(page);
    ok(!small.length, `${tag}: touch targets under 44 px: ${small.join('; ')}`);
    await page.locator('[data-text]').click();

    // Return visit in a new tab (new session): the intro offers "Continue where you left off" with the progress
    const again = await ctx.newPage();
    await again.goto(`${base}/palace/`, { waitUntil: 'load' });
    await again.waitForTimeout(1800);
    const cont = again.locator('[data-continue]');
    ok(await cont.isVisible() && /\d+\s?%/.test(await cont.textContent()), `${tag}: the intro does not offer "Continue where you left off" with the % found`);
    ok(await again.locator('[data-intro] [data-exit]').isVisible(), `${tag}: "Enter the website" is missing on the intro`);
    await again.screenshot({ path: path.join(shots, `palace-0-intro-${w}.png`) });
    await axe(again, `${tag} intro`);
    await noOverflow(again, `${tag} intro`);
    await cont.click();
    ok(await again.locator('[data-intro]').isHidden(), `${tag}: "Continue where you left off" does not close the intro`);
    await again.close();

    // Settings: text size; keyboard help with ?, map with M
    await page.locator('[data-open="settings"]').click();
    await page.locator('input[name="pal-size"][value="2"]').check();
    ok(await page.evaluate(() => document.documentElement.classList.contains('pal-size-2')), `${tag}: "Larger" text size does not enlarge the text`);
    await noOverflow(page, `${tag} larger text`);
    ok((await page.evaluate(() => JSON.parse(localStorage.getItem('bd316palace')).size)) === 2, `${tag}: the text size is not saved`);
    await page.locator('input[name="pal-size"][value="0"]').check();
    await page.keyboard.press('Escape');
    await page.keyboard.press('?');
    ok(await page.locator('dialog[data-dlg="keys"]').isVisible(), `${tag}: ? does not open the keyboard help`);
    await page.screenshot({ path: path.join(shots, `palace-7-keys-${w}.png`) });
    await axe(page, `${tag} keyboard help`);
    await page.keyboard.press('Escape');
    await page.keyboard.press('m');
    ok(await page.locator('dialog[data-dlg="map"]').isVisible(), `${tag}: M does not open the map`);
    await page.keyboard.press('Escape');

    // Reset (in the settings dialog) clears progress and shows the intro again
    await page.locator('[data-open="settings"]').click();
    await page.screenshot({ path: path.join(shots, `palace-6-settings-${w}.png`) });
    await axe(page, `${tag} settings`);
    await page.locator('dialog[data-dlg="settings"] [data-open="reset"]').click();
    await Promise.all([page.waitForNavigation({ waitUntil: 'load' }), page.locator('[data-reset-yes]').click()]);
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('bd316palace') || '{}'));
    ok(!(saved.solved || []).length && (saved.clues || []).length === 0, `${tag}: reset did not clear the progress`);
    ok(await page.locator('[data-intro]').isVisible(), `${tag}: after reset the intro does not play again`);
    await page.keyboard.press('Enter');
    ok(await page.locator('[data-intro]').isHidden(), `${tag}: Enter does not skip the intro`);

    for (const e of errs) r.error(e, 'Open /palace/ with the browser console open and fix the error.');
    await ctx.close();
  }

  // the third secret: every relic found opens the epilogue card (real links, no Spotify, the newsletter)
  {
    const c = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true });
    const seed = JSON.stringify({ v: 1, zone: 'maze', open: ['gate', 'yard', 'maze'], solved: ['gate'], found: ['amp', 'flyer', 'sigil', 'padlock', 'door'], node: 'B', visited: ['A', 'B'], relics: ['F', 'L'], clues: [], items: [] });
    await c.addInitScript((v) => { if (!sessionStorage.getItem('seeded')) { localStorage.setItem('bd316palace', v); sessionStorage.setItem('seeded', '1'); } }, seed);
    const p = await c.newPage();
    const pe = watch(p, 'epilogue');
    await p.goto(`${base}/palace/`, { waitUntil: 'load' });
    await p.keyboard.press('Enter');
    await p.locator('[data-node="Q"]').click();
    const ep = p.locator('dialog[data-dlg="epilogue"]');
    await ep.waitFor({ state: 'visible', timeout: 4000 }).catch(() => null);
    ok(await ep.isVisible(), 'epilogue: finding the last relic does not open the epilogue card');
    const links = await ep.locator('a').evaluateAll((as) => as.map((a) => a.getAttribute('href')));
    ok(links.length > 3 && !links.some((u) => /spotify/i.test(u)) && links.some((u) => /newsletter/.test(u)), `epilogue: the card should list the band's links (no Spotify) and the newsletter (got ${links.join(', ')})`);
    await p.screenshot({ path: path.join(shots, 'palace-8-epilogue-390.png') });
    await axe(p, 'epilogue');
    await p.keyboard.press('Escape');
    await p.locator('[data-open="inv"]').click();
    ok(await p.locator('dialog[data-dlg="inv"] [data-epilogue-open]').isVisible(), 'epilogue: the inventory does not offer the epilogue again');
    for (const e of pe) r.error(e, 'Open /palace/ and fix the error.');
    await c.close();
  }

  // broken or edited saves never leave a blank screen
  for (const [what, raw] of [['broken JSON', '{not json'], ['a zone it never unlocked', '{"v":1,"zone":"sanctum"}']]) {
    const c = await browser.newContext({ viewport: { width: 390, height: 844 } });
    await c.addInitScript((v) => { try { if (!sessionStorage.getItem('bd316palace-seeded')) { localStorage.setItem('bd316palace', v); sessionStorage.setItem('bd316palace-seeded', '1'); } } catch (e) { console.warn(e); } }, raw);
    // heal.js repairs a broken save and reports it to /api/heal; the static test server has no worker, so answer as it does
    await c.route('**/api/heal', (route) => route.fulfill({ status: 204 }));
    const p = await c.newPage();
    const pe = watch(p, `save with ${what}`);
    await p.goto(`${base}/palace/`, { waitUntil: 'load' });
    await p.keyboard.press('Enter');
    ok(await p.locator('[data-spot="amp"]').isVisible(), `a save with ${what} leaves the warehouse yard hidden (blank screen)`);
    ok(/Locked/.test(await p.locator('[data-spot="door"]').getAttribute('aria-label') || ''), `the locked steel door does not tell screen readers it is locked (save with ${what})`);
    for (const e of pe) r.error(e, 'Open /palace/ with a broken localStorage save and fix the error.');
    await c.close();
  }

  // reduced motion: gentler, nothing hidden; translated and RTL pages
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce', hasTouch: true });
  await ctx.addInitScript(recordVibes);
  const page = await ctx.newPage();
  const errs = watch(page, 'reduced motion');
  await page.goto(`${base}/palace/`, { waitUntil: 'load' });
  ok(await page.locator('[data-intro]').isVisible(), 'reduced motion: the intro is hidden instead of gentler');
  await page.locator('[data-skip]').click();
  ok(!(await page.locator('[data-fx]').isChecked()), 'reduced motion: motion/FX does not start switched off');
  ok(await page.locator('.rain').count() === 1 && await page.locator('[data-spot]').count() >= 5, 'reduced motion: scene features are missing');
  const bumped = await watchFor(page, '[data-open="inv"].bump');
  await page.locator('[data-spot="amp"]').click();
  ok(await happened(bumped), 'reduced motion: a find gives no feedback at the inventory (it should glow instead of flying)');
  ok(await page.locator('.fly').count() === 0, 'reduced motion: a found item still flies across the screen');
  ok((await page.evaluate(() => window.__vibes.length)) === 0, 'reduced motion: the phone vibrates although effects are off');
  ok((await page.locator('[data-hud-prog]').textContent()).includes('1/5'), 'reduced motion: the HUD progress is missing');
  const dust = await page.evaluate(() => [...document.querySelectorAll('[data-zone="yard"] .dust')].map((d) => getComputedStyle(d).animationName));
  ok(dust.length === 1 && dust[0] === 'none', `reduced motion: the dust is missing or still drifting (${dust.join(', ') || 'none found'}); it should stay, but still`);
  for (const [l, dir] of [['ro', 'ltr'], ['sr', 'ltr'], ['ar', 'rtl']]) {
    await page.goto(`${base}/palace/${l}/`, { waitUntil: 'load' });
    const at = await page.evaluate(() => [document.documentElement.lang, document.documentElement.dir]);
    ok(at[0] === l && at[1] === dir, `/palace/${l}/: lang/dir is ${at.join('/')}, expected ${l}/${dir}`);
    await noOverflow(page, `/palace/${l}/ 390`);
  }
  for (const e of errs) r.error(e, 'Open /palace/ with the browser console open and fix the error.');
  await ctx.close();
} catch (e) {
  r.error(`The playthrough stopped: ${e.message.split('\n')[0]}`, 'Run `npm run check:palace` and look at the step named above.');
}
await browser.close();
server.close();
r.note(`Gate code from content: ${code}. Screenshots: ${path.relative(root, shots) || shots}`);
r.finish();
