// /play/ in a real browser: each game starts, takes input, ends, awards puzzle pieces, and sends a score; the
// photo puzzle can be solved; the leaderboard shows; the worker refuses impossible and rude scores.
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { chromium } from 'playwright';
import { result, root, requireDist } from './lib.mjs';
import { startServer } from './serve.mjs';
import { makeEnv } from './mock-cf.mjs';
const r = result('play', 'Play: eight games, heroes, music, easter egg, library puzzle; leaderboard refuses cheats');
requireDist(r);
const ok = (c, m) => { if (!c) r.error(m, 'Check public/play/ or worker/games.js.'); };

// worker: real code, simulated storage
const { games } = await import(path.join(root, 'worker/games.js'));
const env = makeEnv();
const call = (body, ip = '10.1.1.1') => games(new Request('https://x/api/games', { method: 'POST', headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': ip }, body: JSON.stringify(body) }), env);
let res = await call({ game: 'runner', name: 'RiffMonkey', score: 1500, seconds: 40 });
ok(res.status === 200 && (await res.json()).week?.[0]?.name === 'RiffMonkey', 'A fair score is not saved');
ok((await call({ game: 'runner', name: 'Cheater', score: 999999, seconds: 10 }, '10.1.1.2')).status === 400, 'An impossible score is accepted');
ok((await call({ game: 'runner', name: 'x', score: 100, seconds: 10 }, '10.1.1.3')).status === 400, 'A one-letter name is accepted');
ok((await call({ game: 'tetris', name: 'Someone', score: 100, seconds: 10 }, '10.1.1.4')).status === 400, 'An unknown game is accepted');
ok((await call({ game: 'runner', name: 'RiffMonkey', score: 1600, seconds: 40 })).status === 429, 'Score spam (twice in 10 s) is not slowed down');
res = await games(new Request('https://x/api/games?game=runner'), env);
ok((await res.json()).all?.length === 1, 'The leaderboard does not list scores');

const server = await startServer(4440);
const b = await chromium.launch({ args: ['--no-sandbox'] });
try {
  for (const w of [380, 1280]) {
    const p = await b.newPage({ viewport: { width: w, height: 860 } });
    const errs = []; p.on('pageerror', (e) => errs.push(e.message));
    const posted = [];
    await p.route('**/api/games**', async (q) => { if (q.request().method() === 'POST') { posted.push(JSON.parse(q.request().postData())); return q.fulfill({ json: { ok: true, rank: 1, week: [{ name: 'Tester', score: 1234 }], all: [] } }); } return q.fulfill({ json: { week: [{ name: 'Top', score: 5000 }], all: [] } }); });
    await p.goto('http://localhost:4440/play/', { waitUntil: 'networkidle' });
    await p.evaluate(() => localStorage.clear());
    await p.reload({ waitUntil: 'networkidle' });
    ok(await p.locator('[data-sb-list] li').first().innerText().then((t) => t.includes('Top')), `@${w}: the leaderboard does not load`);
    ok(await p.locator('[data-game="platform"]').isVisible(), `@${w}: D.O.M.'s Climb is not the first game`);
    // the band's logo is really drawn (until 25 Dec 2026 it was an <img> of a bare <symbol>: an empty space), every game shows a picture of itself
    const logo = await p.locator('.home svg').screenshot(); const px = (await sharp(logo).greyscale().stats()).channels[0];
    ok(px.stdev > 40, `@${w}: the band's logo is not visible in the games header (contrast ${px.stdev.toFixed(0)})`);
    ok(await p.evaluate(async () => { const im = [...document.querySelectorAll('[data-tab] img')]; await Promise.all(im.map((i) => i.decode().catch(() => {}))); return im.length === 9 && im.every((i) => i.naturalWidth > 0); }), `@${w}: a game has no picture (scripts/tools/make-game-pictures.mjs)`);
    // heroes: pick RUSH, it is remembered
    await p.click('[data-hero="rush"]');
    ok(await p.evaluate(() => window.__play.hero) === 'rush' && /RUSH/.test(await p.locator('[data-hero-perk]').innerText()), `@${w}: picking a hero does not work`);
    // sound button toggles and music module exists
    ok(await p.evaluate(() => typeof window.Chip?.play === 'function' && window.Chip.THEMES.length >= 4), `@${w}: the 8-bit music player is missing`);
    const snd = await p.locator('[data-mute]').getAttribute('aria-pressed');
    await p.click('[data-mute]'); ok(await p.locator('[data-mute]').getAttribute('aria-pressed') !== snd, `@${w}: the sound button does not switch the music`);
    await p.click('[data-mute]');
    // platformer: run into the first gap until all lives are gone
    await p.click('[data-game="platform"] [data-start]');
    await p.keyboard.down('ArrowRight');
    await p.waitForSelector('[data-end][open]', { timeout: 60000 }).catch(() => {});
    await p.keyboard.up('ArrowRight');
    ok(await p.locator('[data-end][open]').count() === 1, `@${w}: D.O.M.'s Climb never ends`);
    ok((await p.locator('[data-end-fact]').innerText()).length > 10, `@${w}: no band fact on the end screen`);
    await p.click('[data-end] button[value="close"]');
    // runner: play, steer, then crash
    await p.click('[data-tab="runner"]');
    await p.click('[data-game="runner"] [data-start]');
    for (let i = 0; i < 6; i++) { await p.keyboard.press(i % 2 ? 'ArrowLeft' : 'ArrowRight'); await p.waitForTimeout(250); }
    await p.waitForSelector('[data-end][open]', { timeout: 60000 }).catch(() => {});
    ok(await p.locator('[data-end][open]').count() === 1, `@${w}: Riff Runner never ends`);
    const runScore = Number((await p.locator('[data-end-score]').innerText()).replace(/\D/g, ''));
    ok(runScore > 0, `@${w}: Riff Runner gives no points`);
    await p.fill('[data-name]', 'Tester'); await p.click('[data-submit]'); await p.waitForTimeout(300);
    ok(posted[0]?.game === 'runner' && posted[0]?.score === runScore && posted[0]?.seconds > 1, `@${w}: the runner score is not sent`);
    await p.click('[data-end] button[value="close"]');
    // blocks: hard-drop until the stack tops out
    await p.click('[data-tab="blocks"]'); await p.click('[data-game="blocks"] [data-start]');
    for (let i = 0; i < 80 && !(await p.locator('[data-end][open]').count()); i++) { await p.keyboard.press('Space'); await p.waitForTimeout(30); }
    ok(await p.locator('[data-end][open]').count() === 1, `@${w}: Debt Blocks never ends`);
    await p.click('[data-end] button[value="close"]');
    // the five newer games start, take input and run; the pet responds to care
    for (const g of ['rhythm', 'squad', 'sling', 'brawl']) {
      await p.evaluate((g) => document.querySelector(`[data-tab="${g}"]`).click(), g);
      await p.evaluate((g) => document.querySelector(`[data-game="${g}"] [data-start]`).click(), g);
      await p.keyboard.press('Space'); await p.waitForTimeout(500);
      ok(await p.evaluate((g) => window.__play.GAMES[g]?.running(), g), `@${w}: ${g} does not start`);
      await p.evaluate((g) => { window.__play.GAMES[g].stop(); document.body.classList.remove('playing'); document.querySelector('[data-exit]').hidden = true; }, g);
    }
    await p.evaluate(() => document.querySelector('[data-tab="pet"]').click());
    const xp0 = await p.evaluate(() => window.__pet.data.xp + window.__pet.data.lvl * 1000);
    await p.click('[data-pet="wash"]');
    ok(await p.evaluate(() => window.__pet.data.xp + window.__pet.data.lvl * 1000) > xp0, `@${w}: caring for Pet D.O.M. does nothing`);
    ok(await p.evaluate(() => document.querySelector('.scores').hidden), `@${w}: the pet shows a leaderboard`);
    // controls stabiliser: a held direction is released when the window loses focus (no drifting hero)
    await p.evaluate(() => document.querySelector('[data-tab="platform"]').click());
    await p.evaluate(() => document.querySelector('[data-game="platform"] [data-start]').click());
    await p.keyboard.down('ArrowRight'); await p.waitForTimeout(150);
    ok(await p.evaluate(() => window.__play.GAMES.platform.held()), `@${w}: holding → does not move the hero`);
    await p.evaluate(() => window.dispatchEvent(new Event('blur'))); await p.waitForTimeout(50);
    ok(!(await p.evaluate(() => window.__play.GAMES.platform.held())), `@${w}: a held control stays stuck after the window loses focus`);
    await p.keyboard.up('ArrowRight');
    // watchdog: a control held with no key or finger down is freed by itself
    await p.evaluate(() => window.__play.GAMES.platform.key('right', true)); await p.waitForTimeout(400);
    ok(!(await p.evaluate(() => window.__play.GAMES.platform.held())) && (await p.evaluate(() => window.__stab.stuck)) >= 1, `@${w}: the stuck-control watchdog does not free a ghost press`);
    await p.evaluate(() => { window.__play.GAMES.platform.stop(); document.body.classList.remove('playing'); document.querySelector('[data-exit]').hidden = true; });
    // easter egg: typing 316 shows the secret
    await p.keyboard.type('316'); await p.waitForTimeout(100);
    ok(/3:16/.test(await p.locator('[data-toast]').innerText()), `@${w}: the 316 easter egg does not fire`);
    // library: 3 pieces from each game complete photo 1, then put it together
    // the door from a game to its song: right name, a page that exists, in the visitor's language; none after a photo puzzle
    for (const [g, name, slug] of [['platform', 'Killer Maze', 'killer-maze'], ['runner', 'InsurREXion (MANIA)', 'insurrexion-mania'], ['blocks', 'cornucopium', 'cornucopium'], ['brawl', 'Gray Gatz Be', 'gray-gatz-be']]) for (const lang of ['en', 'ro', 'ar']) {
      const d = await p.evaluate(([game, l]) => {
        localStorage.setItem('bd316lang', l); document.querySelector(`[data-game="${game}"] [data-start]`).click(); window.__play.GAMES[game].stop(); window.__play.finish(game, 10, 1);
        const a = document.querySelector('[data-end-song]'); const out = [a.hidden, a.querySelector('b').textContent, a.getAttribute('href')]; document.querySelector('[data-end]').close(); return out;
      }, [g, lang]);
      ok(!d[0] && d[1] === name && d[2].startsWith(`/${lang}/`) && d[2].endsWith(`/${slug}/`) && fs.existsSync(path.join(root, 'dist', d[2], 'index.html')), `@${w}: the end screen of ${g} does not lead to ${name} in ${lang} (${d.join(' ')})`);
    }
    ok(await p.evaluate(() => { localStorage.setItem('bd316lang', 'en'); window.__play.finish('puzzle', 10, 1); const h = document.querySelector('[data-end-song]').hidden; document.querySelector('[data-end]').close(); return h; }), `@${w}: a photo puzzle shows a song that has nothing to do with it`);
    await p.click('[data-tab="library"]');
    // (from an empty library: on a slow machine the runs above sometimes win a real piece, and the count was then 10)
    await p.evaluate(() => { const l = window.__play.lib, d = l.data(); d.photos.forEach((x) => Object.assign(x, { platform: 0, runner: 0, blocks: 0, done: false })); l.save(d); });
    await p.evaluate(() => { for (const g of ['platform', 'runner', 'blocks']) for (let i = 0; i < 3; i++) window.__play.lib.award(g); });
    ok(await p.locator('[data-collection] .card').first().locator('button.build').count() === 1, `@${w}: 9 pieces do not unlock "Put it together"`);
    ok(Number(await p.locator('[data-pieces]').innerText()) === 9, `@${w}: the piece counter does not count`);
    await p.locator('[data-collection] .card').first().locator('button.build').click();
    await p.evaluate(() => { const tiles = () => [...document.querySelectorAll('[data-board] .tile')]; const pos = (t) => t.style.backgroundPosition; const want = tiles().map((_, i, a) => { const n = Math.sqrt(a.length); return `${((i % n) / (n - 1)) * 100}% ${(Math.floor(i / n) / (n - 1)) * 100}%`; });
      for (let i = 0; i < want.length; i++) { const cur = tiles(); if (pos(cur[i]) === want[i]) continue; const j = cur.findIndex((t, k) => k > i && pos(t) === want[i]); cur[i].click(); tiles()[j].click(); } });
    await p.waitForSelector('[data-end][open]', { timeout: 5000 }).catch(() => {});
    ok(/complete|personal best/i.test(await p.locator('[data-end-title]').innerText().catch(() => '')), `@${w}: solving the puzzle does not finish it`);
    await p.click('[data-end] button[value="close"]');
    ok(await p.locator('[data-collection] .card').first().locator('a.act[download]').count() === 1, `@${w}: a finished photo does not unlock its wallpaper`);
    // fan pass: the survey sends, rewards a badge and a bonus piece, and shows the results
    await p.route('**/api/survey', async (q) => q.fulfill({ json: q.request().method() === 'POST' ? { ok: true, round: 't', total: 5, song: { 'Killer Maze': 3, cornucopium: 2 }, more: { games: 4 }, found: {} } : { round: 't', total: 4, song: {}, more: {}, found: {} } }));
    await p.goto('http://localhost:4440/fan/', { waitUntil: 'networkidle' });
    ok(/Newcomer|Debt Collector|Riff/.test(await p.locator('[data-level]').innerText()), `@${w}: the fan pass does not show a level`);
    ok(await p.locator('[data-badges] li').count() >= 10, `@${w}: the badges are missing`);
    const piecesBefore = await p.evaluate(() => { const d = JSON.parse(localStorage.getItem('bd316play:library') || 'null'); return d ? d.photos.reduce((s, x) => s + x.platform + x.runner + x.blocks, 0) : 0; });
    await p.check('input[name="song"][value="Killer Maze"]'); await p.check('input[name="more[]"][value="games"]');
    await p.click('[data-form] button[type="submit"]'); await p.waitForTimeout(400);
    ok(await p.locator('[data-results]').isVisible(), `@${w}: the survey results do not show after answering`);
    ok(await p.evaluate(() => !!window.FanPass.data().badges.voice), `@${w}: answering the survey does not give the Fan voice badge`);
    const piecesAfter = await p.evaluate(() => { const d = JSON.parse(localStorage.getItem('bd316play:library') || 'null'); return d ? d.photos.reduce((s, x) => s + x.platform + x.runner + x.blocks, 0) : 0; });
    ok(piecesAfter === piecesBefore + 1, `@${w}: the survey bonus puzzle piece was not added (${piecesBefore} → ${piecesAfter})`);
    // Today widget: the compass turns with the phone's sensor (simulated), weather shows altitude
    await p.route('**/api/weather', (q) => q.fulfill({ json: { weather: { temp: 7, kind: 'clear', city: 'Cluj', elev: 412 } } }));
    await p.context().grantPermissions(['accelerometer', 'gyroscope', 'magnetometer']).catch(() => {}); // as a phone allows by default
    await p.goto('http://localhost:4440/today/', { waitUntil: 'networkidle' });
    ok(/412 m/.test(await p.locator('[data-alt]').innerText()), `@${w}: the Today widget does not show the altitude`);
    await p.click('[data-compass-start]'); await p.waitForTimeout(300);
    await p.evaluate(() => { const e = new Event('deviceorientationabsolute'); Object.assign(e, { alpha: 90, beta: 0, gamma: 0, absolute: true }); window.dispatchEvent(e); });
    await p.waitForTimeout(100);
    ok(/270° W/.test(await p.locator('[data-heading]').innerText()), `@${w}: the compass does not follow the sensor (${await p.locator('[data-heading]').innerText()})`);
    // self-healing: a corrupted save is removed on the next visit instead of breaking the page
    await p.goto('http://localhost:4440/play/', { waitUntil: 'networkidle' });
    await p.evaluate(() => localStorage.setItem('bd316play:library', '{broken'));
    await p.reload({ waitUntil: 'networkidle' });
    ok(await p.evaluate(() => localStorage.getItem('bd316play:library') === null || !localStorage.getItem('bd316play:library').startsWith('{broken')), `@${w}: a corrupted save is not repaired`);
    const over = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    ok(over <= 1, `@${w}: the games page scrolls sideways`);
    for (const e of errs) r.error(`script error @${w}: ${e}`, 'Open /play/ with the console.');
    await p.close();
  }
  // phones (touch): every game's controls fit the smallest common screen (320 px), are at least 44 px, and the
  // notifications never sit on top of them
  {
    const { devices } = await import('playwright');
    const ctx = await b.newContext(devices['iPhone SE']); const pp = await ctx.newPage();
    await pp.route('**/api/games**', (q) => q.fulfill({ json: { week: [], all: [] } }));
    await pp.goto('http://localhost:4440/play/', { waitUntil: 'networkidle' });
    for (const g of ['platform', 'runner', 'blocks', 'rhythm', 'squad', 'sling', 'brawl']) {
      await pp.evaluate((g) => document.querySelector(`[data-tab="${g}"]`).click(), g);
      await pp.evaluate((g) => document.querySelector(`[data-game="${g}"] [data-start]`).click(), g); await pp.waitForTimeout(250);
      await pp.evaluate(() => window.__play.lib.awardAny()); await pp.waitForTimeout(80);
      const r = await pp.evaluate((g) => {
        const vw = innerWidth, vh = innerHeight, pad = document.querySelector(`[data-game="${g}"] [data-pad]`);
        const ctrls = pad ? [...pad.querySelectorAll('button, .stick')].filter((e) => e.offsetParent).map((e) => e.getBoundingClientRect()) : [];
        const t = document.querySelector('[data-toast]:not([hidden])')?.getBoundingClientRect();
        return { cut: ctrls.filter((c) => c.left < -1 || c.right > vw + 1 || c.bottom > vh + 1 || c.width < 44 || c.height < 44).length, hit: !!t && ctrls.some((c) => t.left < c.right && c.left < t.right && t.top < c.bottom && c.top < t.bottom) };
      }, g);
      ok(!r.cut, `phone: ${r.cut} control(s) of ${g} are cut off or smaller than 44 px on a 320 px screen`);
      ok(!r.hit, `phone: a notification covers the ${g} controls`);
      await pp.evaluate((g) => { window.__play.GAMES[g].stop(); document.body.classList.remove('playing'); }, g);
    }
    // the Install button always answers: in-app browsers, iPhone, and when the one install prompt is used up
    for (const [label, dev, extraUa, want] of [['Instagram in-app', devices['Pixel 7'], ' Instagram 300.0 Android', 'installInapp'], ['iPhone', devices['iPhone 13'], '', 'installIos'], ['Android, prompt used up', devices['Pixel 7'], '', 'installMenu']]) {
      const c2 = await b.newContext({ ...dev, userAgent: dev.userAgent + extraUa }); const ip2 = await c2.newPage();
      await ip2.goto('http://localhost:4440/en/', { waitUntil: 'domcontentloaded' });
      const btn = ip2.locator('[data-install-btn]').first(); await btn.scrollIntoViewIfNeeded().catch(() => {});
      ok(await btn.isVisible(), `Install button hidden on ${label}`);
      await btn.click().catch(() => {}); await ip2.waitForTimeout(100);
      const shown = await ip2.evaluate(() => [...document.querySelectorAll('[data-install] .install-hint')].filter((h) => !h.hidden).map((h) => Object.keys(h.dataset)[0]));
      ok(shown.length === 1 && shown[0] === want, `Install on ${label} shows ${JSON.stringify(shown)} instead of ${want}`);
      await c2.close();
    }
    // DIP, 9 Dec 2026: "after installing the app it shows the browser version". A home-screen shortcut opens
    // /?source=app in a browser tab: the page must say it is a shortcut (Samsung: the Samsung steps) without a click.
    for (const [label, ua, want] of [['Chrome shortcut', devices['Pixel 7'].userAgent, 'installShortcut'], ['Samsung Internet shortcut', devices['Pixel 7'].userAgent + ' SamsungBrowser/27.0', 'installSamsung']]) {
      const c4 = await b.newContext({ ...devices['Pixel 7'], userAgent: ua }); const sp = await c4.newPage();
      await sp.goto('http://localhost:4440/en/?source=app', { waitUntil: 'domcontentloaded' });
      const shown = await sp.evaluate(() => [...document.querySelectorAll('[data-install] .install-hint')].filter((h) => !h.hidden).map((h) => Object.keys(h.dataset)[0]));
      ok(shown.length === 1 && shown[0] === want, `${label}: a browser tab opened from the home screen shows ${JSON.stringify(shown)} instead of ${want}`);
      await c4.close();
    }
    // the installed app itself (display-mode standalone): no Install box, no shortcut warning
    const c5 = await b.newContext({ ...devices['Pixel 7'] }); const ap = await c5.newPage();
    await ap.addInitScript(() => { const mm = window.matchMedia.bind(window); window.matchMedia = (q) => (/display-mode: (standalone|fullscreen|minimal-ui)/.test(q) ? { matches: true, media: q, addEventListener() {}, removeEventListener() {} } : mm(q)); });
    await ap.goto('http://localhost:4440/en/?source=app', { waitUntil: 'domcontentloaded' });
    ok(!(await ap.locator('[data-install]').first().isVisible()), 'The installed app (standalone) still shows the Install box');
    await c5.close();
    // DIP, 9 Dec 2026: the old workers.dev address stays on but people are moved to bleedingdebts316.com, and their
    // saved progress (fan pass, game saves) must come along. Both hosts are served from the local build here.
    {
      const OLD = 'https://claude-coding.bleedingdebts316.workers.dev', NEW = 'https://bleedingdebts316.com';
      const serve = async (ctx) => { for (const h of [OLD, NEW, 'https://www.bleedingdebts316.com']) await ctx.route(`${h}/**`, async (route) => { const u = new URL(route.request().url()); const r = await fetch(`http://localhost:4440${u.pathname}${u.search}`); await route.fulfill({ status: r.status, headers: Object.fromEntries(r.headers), body: Buffer.from(await r.arrayBuffer()) }); }); };
      const c6 = await b.newContext({ ...devices['Pixel 7'] }); await serve(c6);
      const seed = await c6.newPage(); // a test browser is never moved: use it to leave progress on the old address
      await seed.goto(`${OLD}/en/`, { waitUntil: 'domcontentloaded' });
      await seed.evaluate(() => localStorage.setItem('bd316fan', JSON.stringify({ points: 42 })));
      const fan = await c6.newPage(); await fan.addInitScript(() => Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false }));
      await fan.goto(`${OLD}/en/music/#songs`, { waitUntil: 'domcontentloaded' }); await fan.waitForURL(`${NEW}/**`, { timeout: 8000 }).catch(() => {});
      const u = new URL(fan.url());
      ok(u.origin === NEW && u.pathname === '/en/music/', `a browser visit to the old address ends on ${fan.url()} instead of ${NEW}/en/music/`);
      ok(u.hash === '#songs', `the page anchor was not kept after the move (hash "${u.hash}")`);
      const carried = await fan.evaluate(() => { try { return JSON.parse(localStorage.getItem('bd316fan') || '{}').points || 0; } catch { return -1; } });
      ok(carried >= 42, `saved fan progress did not come along to bleedingdebts316.com (points ${carried}, had 42; the daily visit may add a few)`);
      const app = await c6.newPage(); await app.addInitScript(() => { Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false }); const mm = window.matchMedia.bind(window); window.matchMedia = (q) => (/display-mode: standalone/.test(q) ? { matches: true, media: q, addEventListener() {}, removeEventListener() {} } : mm(q)); });
      await app.goto(`${OLD}/en/?source=app`, { waitUntil: 'domcontentloaded' }); await app.waitForTimeout(500);
      ok(new URL(app.url()).origin === OLD, 'an app installed from the old address was thrown out of its window to the new one');
      await c6.close();
    }
    // desktop without an install prompt (Safari, Firefox): no Install box with menu steps that do not exist there
    const c3 = await b.newContext({ viewport: { width: 1280, height: 800 } }); const dp = await c3.newPage();
    await dp.goto('http://localhost:4440/en/', { waitUntil: 'domcontentloaded' });
    ok(!(await dp.locator('[data-install]').first().isVisible()), 'The Install box shows on a desktop that cannot install');
    await c3.close();
    await ctx.close();
  }
  // home hero: with "reduce motion" or Data Saver the film stays off and its first picture is there instead
  for (const [label, opts, saveData] of [['reduce motion', { reducedMotion: 'reduce' }, false], ['Data Saver', {}, true]]) {
    const ctx = await b.newContext({ viewport: { width: 390, height: 800 }, ...opts }); const hp = await ctx.newPage();
    if (saveData) await hp.addInitScript(() => Object.defineProperty(navigator, 'connection', { value: { saveData: true, effectiveType: '4g' } }));
    await hp.goto('http://localhost:4440/en/', { waitUntil: 'networkidle' }); await hp.waitForTimeout(800);
    const h = await hp.evaluate(() => ({ still: document.querySelector('.hero .film img').naturalWidth > 0, film: !!document.querySelector('.hero video').src }));
    ok(h.still && !h.film, `The home hero with ${label} on: picture ${h.still ? 'shown' : 'missing'}, film ${h.film ? 'downloaded anyway' : 'off'}`);
    await ctx.close();
  }
  // page-change animations (View Transitions API): quick taps skip them ("Transition was skipped") and a page without
  // the opt-in aborts them ("Transition was aborted because of invalid state"); heal.js must turn both into nothing,
  // never an uncaught error or a Medic report, with and without "reduce motion"
  for (const [label, opts] of [['phone', {}], ['phone, reduce motion', { reducedMotion: 'reduce' }]]) {
    const ctx = await b.newContext({ viewport: { width: 390, height: 800 }, ...opts }); const vp = await ctx.newPage();
    const bad = []; const healed = [];
    vp.on('pageerror', (e) => bad.push(`pageerror: ${e.message}`));
    vp.on('console', (m) => { if (m.type() === 'error' && /uncaught|transition/i.test(m.text())) bad.push(`console: ${m.text()}`); });
    await vp.addInitScript(() => addEventListener('unhandledrejection', (e) => setTimeout(() => { if (!e.defaultPrevented) (window.__rej ??= []).push(String(e.reason?.message || e.reason)); })));
    await vp.route('**/api/heal', (q) => { healed.push(q.request().postData() || ''); return q.fulfill({ json: { ok: true } }); });
    await vp.route('**/api/games**', (q) => q.fulfill({ json: { week: [], all: [] } }));
    // /play/ opts in to page-to-page animations (like an older cached copy did), the next page does not
    await vp.route('**/play/', async (q) => { const res = await q.fetch(); return q.fulfill({ response: res, body: (await res.text()).replace('</head>', '<style>@view-transition { navigation: auto; }</style></head>') }); });
    await vp.goto('http://localhost:4440/play/', { waitUntil: 'networkidle' });
    const inPage = await vp.evaluate(async () => {
      if (!document.startViewTransition) return { supported: false };
      const vts = []; for (let i = 0; i < 5; i++) vts.push(document.startViewTransition(() => { document.body.dataset.vt = String(i); }));
      await new Promise((res) => setTimeout(res, 600));
      return { supported: true, last: document.body.dataset.vt, skipped: vts.length };
    });
    ok(!inPage.supported || inPage.last === '4', `View transitions (${label}): the page content is not updated (${JSON.stringify(inPage)})`);
    for (let i = 0; i < 3; i++) { // rapid navigation back and forth while animations start
      await vp.evaluate(() => { document.startViewTransition?.(() => {}); location.href = '/en/'; }).catch(() => {});
      await vp.waitForTimeout(120);
      await vp.goto('http://localhost:4440/play/', { waitUntil: 'commit' }).catch(() => {});
      await vp.waitForTimeout(120);
    }
    await vp.goto('http://localhost:4440/play/', { waitUntil: 'networkidle' });
    await vp.evaluate(() => { for (let i = 0; i < 3; i++) document.startViewTransition?.(() => {}); });
    await vp.waitForTimeout(600);
    const rej = await vp.evaluate(() => window.__rej ?? []);
    ok(!bad.length && !rej.length, `View transitions (${label}): uncaught errors on /play/: ${[...bad, ...rej].slice(0, 3).join(' | ')}`);
    ok(!healed.some((h) => /transition/i.test(h)), `View transitions (${label}): a skipped animation is reported to the Medic as a script error`);
    await ctx.close();
  }
  r.note('Worker rules and all eight games tested at 380px and 1280px.');
} finally { await b.close(); server.close(); }
r.finish();
