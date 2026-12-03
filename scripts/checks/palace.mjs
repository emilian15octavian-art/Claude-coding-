// The Palace (/palace/), played through in a real browser at phone (390x844) and desktop (1440x900) size:
// skip the Rust Gate intro (remembered for the session), solve the warehouse gate code (derived here from
// src/content, so the puzzle stays true to the band facts), walk the Killer Maze with keys, the arrow pad and taps
// until the Stage Door opens with 2 clues, open the Night-Shift Control Booth and play a real track in the audio
// deck (it keeps playing across zones), crack the sanctum cipher and check every reward download exists.
// Also: no console or page errors, no failed requests, no sideways scroll, touch targets >= 44 px, text mode,
// reduced motion, a translated + an RTL page, reset, and the home page Explore entry.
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
const smallTargets = (page) => page.evaluate(() => [...document.querySelectorAll('.pal button, .pal a.btn')]
  .filter((el) => { const b = el.getBoundingClientRect(); return b.width > 0 && b.height > 0 && !el.closest('dialog:not([open])') && (b.width < 43.5 || b.height < 43.5); })
  .map((el) => `${el.tagName.toLowerCase()}.${String(el.className).split(' ')[0]} "${(el.textContent || '').trim().slice(0, 30)}" ${Math.round(el.getBoundingClientRect().width)}x${Math.round(el.getBoundingClientRect().height)}`));
const visibleZone = (page) => page.evaluate(() => document.querySelector('[data-zone]:not([hidden])')?.getAttribute('data-zone') ?? null);
const readout = (page) => page.evaluate(() => document.querySelector('[data-zone]:not([hidden]) [data-read]')?.textContent ?? '');
const clickAction = async (page, text) => {
  const b = page.locator('[data-zone]:not([hidden]) [data-read] button', { hasText: text });
  await b.first().click();
};
const S = JSON.parse(fs.readFileSync(path.join(root, 'src/content/i18n/en.json'), 'utf8')).palace;

try {
  for (const [w, h] of [[390, 844], [1440, 900]]) {
    const tag = `${w}x${h}`;
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, hasTouch: w < 800 });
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
    for (const id of ['amp', 'flyer', 'sigil']) await page.locator(`[data-spot="${id}"]`).click();
    ok((await readout(page)).includes('month'), `${tag}: the chalk sigil text is missing`);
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
    await clickAction(page, S.enterMaze);
    ok((await visibleZone(page)) === 'maze', `${tag}: the steel door does not lead into the Killer Maze`);

    // Zone 2: fog of war, hint pulse, keyboard + arrow pad + taps, door needs 2 clues
    const shown = await page.locator('[data-node]:not([hidden])').count();
    ok(shown > 0 && shown < 6, `${tag}: fog of war shows ${shown} junctions at the start (expected only the current one and its neighbours)`);
    await page.locator('[data-hint]').click();
    ok(await page.locator('.node.pulse').count() === 1, `${tag}: the hint does not pulse the next junction in the maze`);
    await page.locator('[data-zone="maze"] .zone-title').focus();
    for (const k of ['ArrowRight', 'ArrowUp', 'ArrowLeft']) await page.keyboard.press(k);
    ok((await readout(page)).includes('Clue found (1'), `${tag}: the first maze alcove did not give a clue`);
    for (const k of ['d', 'w', 'd']) await page.keyboard.press(k);
    ok(await page.locator('[data-node="H"].here').count() === 1, `${tag}: WASD keys do not move through the maze`);
    await page.locator('[data-move="n"]').click();
    ok((await readout(page)).includes('Clue found (2'), `${tag}: the second clue alcove did not give a clue`);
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
    await page.locator('dialog[data-dlg="map"] [data-map="yard"]').click();
    await page.locator('[data-text]').click();
    ok(await page.locator('[data-spot="amp"] .spot-label').isVisible(), `${tag}: text mode does not show the hotspot labels`);
    const small = await smallTargets(page);
    ok(!small.length, `${tag}: touch targets under 44 px: ${small.join('; ')}`);
    await page.locator('[data-text]').click();

    // Reset clears progress and shows the intro again
    await page.locator('[data-open="reset"]').click();
    await Promise.all([page.waitForNavigation({ waitUntil: 'load' }), page.locator('[data-reset-yes]').click()]);
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('bd316palace') || '{}'));
    ok(!(saved.solved || []).length && (saved.clues || []).length === 0, `${tag}: reset did not clear the progress`);
    ok(await page.locator('[data-intro]').isVisible(), `${tag}: after reset the intro does not play again`);
    await page.keyboard.press('Enter');
    ok(await page.locator('[data-intro]').isHidden(), `${tag}: Enter does not skip the intro`);

    for (const e of errs) r.error(e, 'Open /palace/ with the browser console open and fix the error.');
    await ctx.close();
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
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
  const page = await ctx.newPage();
  const errs = watch(page, 'reduced motion');
  await page.goto(`${base}/palace/`, { waitUntil: 'load' });
  ok(await page.locator('[data-intro]').isVisible(), 'reduced motion: the intro is hidden instead of gentler');
  await page.locator('[data-skip]').click();
  ok((await page.locator('[data-fx]').getAttribute('aria-pressed')) === 'false', 'reduced motion: motion/FX does not start switched off');
  ok(await page.locator('.rain').count() === 1 && await page.locator('[data-spot]').count() >= 5, 'reduced motion: scene features are missing');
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
