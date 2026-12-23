// Experience guard (DIP, 23 Dec 2026): the site must feel like the band's own world on every device, and nothing the
// band ordered may end up built but unreachable (the comic was, for a month).
//  1. Devices: small, normal, large and folding phones, tablets, laptops and a TV-size screen open the main pages:
//     nothing scrolls sideways, the play button is on the first screen, big enough and not covered.
//  2. The film: loops play, stay off with reduced motion, "Hear it" shows the band's lines and stops again.
//  3. Poster lettering fits the narrowest phone in all 14 languages.
//  4. Every page can be reached by following links from the home page.
//  5. The comic: a note when the newest episode is over a month old.
// Only Chromium runs here: Safari and Firefox are not covered and need a look on real devices.
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';
import { dist, fileFor, htmlFiles, langs, result, root, urlOf } from './lib.mjs';
import { startServer } from './serve.mjs';
const r = result('experience', 'Experience: every device, the film, nothing unreachable');
const PORT = 4431, base = `http://localhost:${PORT}`;
const server = await startServer(PORT);
const b = await chromium.launch({ args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
const fix = 'See src/components/Report.astro and src/views/Home.astro.';
const devices = [
  ['small phone', 320, 568, 1], ['Android phone', 360, 740, 1], ['iPhone size', 390, 844, 1], ['large phone', 430, 932, 1], ['phone sideways', 844, 390, 1],
  ['fold, closed', 344, 882, 1], ['fold, open', 882, 1104, 1], ['tablet', 768, 1024, 1], ['tablet sideways', 1180, 820, 1],
  ['laptop', 1280, 720, 0], ['desktop', 1440, 900, 0], ['large desktop', 1920, 1080, 0], ['TV size', 2560, 1440, 0],
];
const pages = ['/en/', '/ru/', '/ar/', '/en/music/killer-maze/', '/en/music/', '/comic/', '/comic/ro/', '/en/about/', '/en/shows/'];
let views = 0;
const each = async (list, n, fn) => { const q = [...list]; await Promise.all(Array.from({ length: n }, async () => { while (q.length) await fn(q.shift()); })); };
const device = async ([name, width, height, touch]) => {
  const c = await b.newContext({ viewport: { width, height }, isMobile: !!touch, hasTouch: !!touch });
  await c.route(/^(?!http:\/\/localhost)/, (q) => q.abort());
  const p = await c.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  for (const url of pages) {
    await p.goto(base + url, { waitUntil: 'load' });
    const v = await p.evaluate(() => {
      const d = document.documentElement, h1 = document.querySelector('h1')?.getBoundingClientRect(), hear = document.querySelector('[data-hear]'), h = hear?.getBoundingClientRect();
      const top = h && document.elementFromPoint(h.left + h.width / 2, h.top + h.height / 2);
      return { over: d.scrollWidth - d.clientWidth, h1: !!h1 && h1.top < innerHeight && h1.right <= innerWidth + 1, full: (() => { const f = document.querySelector('a.full'), q = f?.getBoundingClientRect(); return !q || q.bottom > innerHeight || (f.scrollWidth <= f.clientWidth + 1 && ((t) => f.contains(t) || !!t?.closest('.tabbar'))(document.elementFromPoint(q.right - 6, q.top + q.height / 2))); })(), hear: h && { w: h.width, h: h.height, seen: h.bottom <= innerHeight, clear: !!top && hear.contains(top) } };
    });
    views++;
    if (v.over > 1) r.error(`${name} (${width}x${height}) ${url}: scrolls sideways by ${v.over}px`, fix);
    if (!v.h1) r.error(`${name} ${url}: the headline is not on the first screen, or is cut off`, fix);
    if (v.hear && height >= 560 && !(v.hear.seen && v.hear.clear)) r.error(`${name} ${url}: the play button is ${v.hear.seen ? 'covered by something' : 'below the first screen'}`, fix);
    if (!v.full) r.error(`${name} ${url}: "Play the full song" is cut off or covered`, fix);
    if (v.hear && (v.hear.w < 44 || v.hear.h < 44)) r.error(`${name} ${url}: the play button is too small to tap`, fix);
  }
  errs.forEach((e) => r.error(`${name}: script error: ${e}`, fix));
  await c.close();
};
const film = async () => {
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await c.route(/^(?!http:\/\/localhost)/, (q) => q.abort());
  const p = await c.newPage(); await p.goto(`${base}/en/`, { waitUntil: 'load' });
  await p.waitForFunction(() => document.querySelector('.hero video')?.classList.contains('on'), null, { timeout: 8000 }).catch(() => r.error('home: the opening film does not play', fix));
  await p.locator('.hero [data-hear]').click();
  await p.waitForFunction(() => /The time is now/.test(document.querySelector('.hero [data-line]')?.innerText ?? ''), null, { timeout: 8000 }).catch(() => r.error('home: "Hear it" does not show the first line of the song', fix));
  await p.locator('.hero [data-hear]').click();
  if (await p.evaluate(() => !!document.querySelector('.playing') || document.querySelector('.hero [data-line]').innerText.trim() !== '')) r.error('home: pressing Stop does not stop the song', fix);
  const songs = await p.locator('#chronicle a.full').evaluateAll((as) => new Set(as.map((x) => x.pathname)).size);
  if (songs !== 4) r.error('home: the four reports do not lead to the four songs', fix);
  await c.close();
  const calm = await b.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
  const q = await calm.newPage(); let mp4 = 0; q.on('request', (x) => { if (x.url().endsWith('.mp4')) mp4++; });
  await q.goto(`${base}/en/`, { waitUntil: 'load' }); await q.waitForTimeout(1200);
  if (mp4) r.error('home: films are downloaded although the visitor asked for less motion', fix);
  await calm.close();
};
// Feast-day bulletin: on its days only, Russian and Serbian Christmas on 7 January, card picture there
const feast = async () => {
  const c = await b.newContext({ viewport: { width: 390, height: 844 } });
  for (const [day, l, on] of [['2026-12-24', 'en', 0], ['2026-12-25', 'en', 1], ['2026-12-27', 'ro', 1], ['2026-12-28', 'en', 0], ['2026-12-25', 'sr', 0], ['2027-01-06', 'ru', 0], ['2027-01-07', 'ru', 1]]) {
    const p = await c.newPage(); await p.clock.setFixedTime(new Date(`${day}T12:00:00`)); await p.goto(`${base}/${l}/`);
    if (await p.locator('.bulletin').isVisible() !== !!on) r.error(`Christmas bulletin on ${day} for ${l}: ${on ? 'missing' : 'showing on the wrong day'}`, 'See src/data/feasts.ts.');
    await p.close();
  }
  for (const l of langs) if (!fs.existsSync(path.join(dist, `news/cards/christmas-${l}.jpg`))) r.error(`Christmas card missing for ${l}`, 'node scripts/tools/make-newsroom.mjs cards');
  await c.close();
};
const letters = async (l) => {
  const c = await b.newContext({ viewport: { width: 320, height: 640 }, isMobile: true, hasTouch: true });
  const p = await c.newPage(); await p.goto(`${base}/${l}/`, { waitUntil: 'load' });
  await p.evaluate(() => document.fonts.ready);
  const cut = await p.evaluate(() => [...document.querySelectorAll('.deed, .mast, .deed .song')].filter((e) => e.scrollWidth > e.clientWidth + 1 || e.getBoundingClientRect().right > innerWidth + 1).map((e) => e.innerText.slice(0, 40)));
  if (cut.length) r.error(`/${l}/ at 320px: lettering is wider than the screen: ${cut.join(' · ')}`, fix);
  await c.close();
};
await Promise.all([each(devices, 4, device), film(), feast(), each(langs, 2, letters)]);
await b.close(); server.close?.();

// Reachable: follow every link from the home page
const seen = new Set(), queue = ['/'];
while (queue.length) {
  const u = queue.pop(), f = fileFor(u); if (!f || seen.has(f)) continue; seen.add(f);
  if (!f.endsWith('.html')) continue;
  for (const m of fs.readFileSync(f, 'utf8').matchAll(/\bhref="(?:https:\/\/bleedingdebts316\.com)?(\/[^"#?]*)/g)) queue.push(m[1]);
}
const meant = /^\/(([a-z]{2}\/)?404|admin|tools|screens)\b/; // for the band, or shown by the server
const lost = htmlFiles().filter((f) => !seen.has(f)).map(urlOf).filter((u) => !meant.test(u));
if (lost.length) r.error(`${lost.length} page(s) nobody can reach by clicking: ${lost.slice(0, 12).join(', ')}`, 'Link the page from the menu, the home page or a related page, or remove it.');
const dates = [...fs.readFileSync(path.join(root, 'src/lib/comics.ts'), 'utf8').matchAll(/date: '(\d{4}-\d\d-\d\d)'/g)].map((m) => Date.parse(m[1]));
const age = Math.floor((Date.now() - Math.max(...dates)) / 864e5);
r.note(age > 31 ? `⚠️ COMIC LATE: the newest episode is ${age} days old; the band promised one a month. Write the next one in src/lib/comics.ts.` : `Comic: the newest episode is ${age} day(s) old (promise: one a month).`);
r.note(`${views} page views on ${devices.length} device sizes, lettering in ${langs.length} languages, ${seen.size} files reached by links. Chromium only: Safari and Firefox need real devices.`);
r.finish();
