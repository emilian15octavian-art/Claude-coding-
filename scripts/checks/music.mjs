// Music playlist, tested in a real browser at phone and desktop width: one play button per song loads the player
// only after the tap, a second song stops the first, descriptions open and close with the right state, the
// Linktree link and member Instagram links are there, and nothing makes the page scroll sideways.
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { chromium } from 'playwright';
import { langs, result, requireDist } from './lib.mjs';
import { startServer } from './serve.mjs';
const r = result('music', 'Music playlist: play, one song at a time, descriptions, links, no sideways scroll');
requireDist(r);
const server = await startServer(4420);
const b = await chromium.launch({ args: ['--no-sandbox'] });
const ok = (c, m) => { if (!c) r.error(m, 'Check src/components/SongList.astro and the page named here.'); };
try {
  for (const w of [360, 1280]) {
    const p = await b.newPage({ viewport: { width: w, height: 800 } });
    const errs = []; p.on('pageerror', (e) => errs.push(e.message));
    let soundcloudBefore = 0; p.on('request', (q) => { if (/soundcloud\.com/.test(q.url())) soundcloudBefore++; });
    await p.route(/soundcloud\.com/, (q) => q.fulfill({ contentType: 'text/html', body: '<p>player</p>' }));
    for (const url of ['/en/music/', '/en/']) {
      soundcloudBefore = 0;
      await p.goto(`http://localhost:4420${url}`, { waitUntil: 'networkidle' });
      const rows = p.locator('[data-songs] .song');
      const n = await rows.count();
      ok(n >= 4, `${url} @${w}: expected at least 4 songs in the playlist, found ${n}`);
      ok(soundcloudBefore === 0, `${url} @${w}: SoundCloud was contacted before anyone pressed play`);
      // each title appears once inside its row
      for (let i = 0; i < n; i++) { const title = (await rows.nth(i).locator('.title').innerText()).trim(); const text = await rows.nth(i).innerText(); ok(text.split(title).length - 1 === 1, `${url} @${w}: "${title}" appears more than once in its row`); }
      // play first, then second: only one player at a time
      await rows.nth(0).locator('.play').click();
      ok(await rows.nth(0).locator('[data-player] iframe').count() === 1, `${url} @${w}: pressing play does not load the player`);
      ok(await rows.nth(0).locator('.play').getAttribute('aria-pressed') === 'true', `${url} @${w}: the playing song is not marked as pressed`);
      await rows.nth(1).locator('.play').click();
      ok(await p.locator('[data-songs] [data-player] iframe').count() === 1 && await rows.nth(1).locator('iframe').count() === 1, `${url} @${w}: two songs can play at once`);
      await rows.nth(1).locator('.play').click();
      ok(await p.locator('[data-songs] iframe').count() === 0, `${url} @${w}: pressing play again does not stop the song`);
      // description toggle
      const tg = rows.nth(0).locator('.toggle');
      if (await tg.count()) {
        const desc = rows.nth(0).locator('.desc');
        ok(!(await desc.isVisible()), `${url} @${w}: the description is open before anyone asked`);
        await tg.click();
        ok(await desc.isVisible() && await tg.getAttribute('aria-expanded') === 'true' && /Hide/.test(await tg.innerText()), `${url} @${w}: "Show description" does not open it`);
        await tg.click();
        ok(!(await desc.isVisible()) && await tg.getAttribute('aria-expanded') === 'false', `${url} @${w}: "Hide description" does not close it`);
      }
      const over = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      ok(over <= 1, `${url} @${w}: the page scrolls sideways by ${over}px`);
    }
    // feature hub: every tile reachable, anchors exist, Mr. D.O.M. tile opens the chat
    await p.goto('http://localhost:4420/en/', { waitUntil: 'networkidle' });
    ok(await p.evaluate(() => getComputedStyle(document.querySelector('.site-header')).position) === 'sticky', `home @${w}: the header does not stay on screen`);
    await p.mouse.wheel(0, 2500); await p.waitForTimeout(400);
    ok(await p.locator('.site-header').evaluate((h) => h.getBoundingClientRect().top >= -1), `home @${w}: the header disappears when scrolling down`);
    await p.mouse.wheel(0, -2500); await p.waitForTimeout(200);
    // the Explore drawer: tab opens it, drag on the tab opens it too, Esc closes
    await p.click('[data-drawer-tab]');
    ok(await p.locator('#explore').evaluate((el) => el.matches(':popover-open')), `home @${w}: the side tab does not open the Explore drawer`);
    await p.keyboard.press('Escape');
    ok(!(await p.locator('#explore').evaluate((el) => el.matches(':popover-open'))), `home @${w}: Esc does not close the drawer`);
    const tb = await p.locator('[data-drawer-tab]').boundingBox();
    await p.mouse.move(tb.x + 5, tb.y + tb.height / 2); await p.mouse.down(); await p.mouse.move(tb.x + 120, tb.y + tb.height / 2, { steps: 6 }); await p.mouse.up();
    ok(await p.locator('#explore').evaluate((el) => el.matches(':popover-open')), `home @${w}: dragging the side tab does not open the drawer`);
    const tiles = await p.locator('.hub .tile').count();
    ok(tiles >= 10, `home @${w}: the feature hub has only ${tiles} tiles`);
    for (const href of await p.locator('.hub a.tile[href^="#"]').evaluateAll((as) => as.map((a) => a.getAttribute('href')))) ok(await p.locator(href).count() === 1, `home @${w}: hub link ${href} points nowhere`);
    await p.locator('.hub button.tile').click();
    ok(!(await p.locator('#explore').evaluate((el) => el.matches(':popover-open'))), `home @${w}: the drawer stays open over the chat`);
    ok(await p.locator('#dom-panel').evaluate((el) => el.matches(':popover-open')), `home @${w}: the Mr. D.O.M. tile does not open the chat`);
    await p.goto('http://localhost:4420/en/music/');
    ok(await p.locator('a[href*="linktr.ee"]').count() > 0, `music @${w}: the Linktree link is missing`);
    await p.goto('http://localhost:4420/en/about/');
    ok(await p.locator('.men a[href^="https://www.instagram.com/"]').count() >= 2, `about @${w}: each member needs an Instagram link`);
    await p.goto('http://localhost:4420/en/gallery/', { waitUntil: 'networkidle' });
    ok(await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth) <= 1, `gallery @${w}: the page scrolls sideways`);
    // Gallery: one chapter per song, named as released, six photos first; every photo is still there and opens
    const files = fs.readdirSync('src/content/gallery').filter((f) => f.endsWith('.json') && !f.startsWith('example-')).length;
    const gal = await p.evaluate(() => ({ names: [...document.querySelectorAll('.session h2')].map((h) => h.textContent), top: [...document.querySelectorAll('.top')].map((u) => u.children.length), all: document.querySelectorAll('[data-gallery] > li').length }));
    ok(gal.names.join('|') === 'Killer Maze|cornucopium|Gray Gatz Be|InsurREXion (MANIA)' && gal.top.every((n) => n === 6) && gal.all === files, `gallery @${w}: chapters or photos are wrong (${JSON.stringify(gal)}, ${files} photos in the content folder)`);
    await p.locator('.rest summary').first().click();
    ok(await p.locator('.rest [data-gallery] a').first().isVisible(), `gallery @${w}: "All photos" does not open the rest`);
    for (const e of errs) r.error(`script error @${w}: ${e}`, 'Open the page with the console and fix it.');
    await p.close();
  }
  // Lyrics: every line of the band's sheets is on its song page, in order, word for word; the finder and share links work; titles stay as released
  const fixL = 'Check src/lib/lyrics.ts, src/components/Lyrics.astro, LyricFinder.astro and content-lyrics/.';
  const okL = (c, m) => { if (!c) r.error(m, fixL); };
  const p = await b.newPage({ viewport: { width: 360, height: 800 } });
  await p.addInitScript(() => { delete Navigator.prototype.share; Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (x) => { window.__copied = x; } } }); });
  await p.route(/^https?:\/\/(?!localhost)/, (q) => q.abort());
  const titles = { cornucopium: 'cornucopium', 'gray-gatz-be': 'Gray Gatz Be', 'insurrexion-mania': 'InsurREXion (MANIA)', 'killer-maze': 'Killer Maze' };
  let lines = 0;
  for (const [song, title] of Object.entries(titles)) {
    const sheet = fs.readFileSync(path.resolve(`content-lyrics/${song}.txt`), 'utf8').split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#'));
    await p.goto(`http://localhost:4420/en/music/${song}/`);
    const got = await p.evaluate(() => ({ h1: document.querySelector('h1 [translate="no"]').textContent, title: document.title, parts: [...document.querySelectorAll('#lyrics .part')].map((d) => ({ id: d.id, share: !!d.querySelector('[data-send]'), lines: d.querySelector('.words').innerText.split('\n').map((x) => x.trim()) })), ld: JSON.parse(document.querySelector('script[type="application/ld+json"]').textContent)['@graph'].find((n) => n.recordingOf)?.recordingOf?.lyrics?.text || '', wide: document.documentElement.scrollWidth - document.documentElement.clientWidth }));
    okL(got.h1 === title && got.title.startsWith(title), `${song}: the title is "${got.h1}" / "${got.title}", not "${title}" (DIP, 23 Dec: never change the spelling of a song title)`);
    const own = got.parts.filter((x, i) => got.parts.findIndex((y) => y.lines.join() === x.lines.join()) === i || !/repeat\)/.test(fs.readFileSync(path.resolve(`content-lyrics/${song}.txt`), 'utf8')));
    okL(own.flatMap((x) => x.lines).join('\n') === sheet.join('\n'), `${song}: the lyrics on the page are not the band's sheet, word for word`);
    okL(sheet.every((l) => got.ld.includes(l)), `${song}: the lyrics are missing from the structured data`);
    okL(got.parts.length > 2 && got.parts.filter((x) => x.share).length > 1, `${song}: too few parts or share buttons`);
    okL(got.wide <= 1, `${song}: the lyrics make the page scroll sideways by ${got.wide}px`);
    lines += sheet.length;
  }
  await p.locator('[data-send]').first().click();
  okL(/Cutting winds approaching[\s\S]*Killer Maze[\s\S]*\/en\/music\/killer-maze\/#part-1$/.test(await p.evaluate(() => window.__copied || '')), 'Share this part does not copy the lines with the link to that part');
  // Send as a picture: a real 1080x1350 JPEG with the words, the song's colour and no error, on the longest part of every song
  for (const song of Object.keys(titles)) {
    await p.goto(`http://localhost:4420/en/music/${song}/`);
    const i = await p.evaluate(() => { const c = [...document.querySelectorAll('[data-card]')], n = c.map((b) => b.closest('.part').innerText.length); return n.indexOf(Math.max(...n)); });
    const file = await Promise.all([p.waitForEvent('download', { timeout: 15000 }), p.locator('[data-card]').nth(i).click()]).then(([d]) => d.path()).catch(() => null);
    const m = file && await sharp(file).metadata(), dark = file && (await sharp(await sharp(file).extract({ left: 0, top: 1290, width: 1080, height: 60 }).png().toBuffer()).stats()).channels[0].mean;
    okL(m?.width === 1080 && m?.height === 1350 && m?.format === 'jpeg' && dark < 60, `${song}: "Send as a picture" does not make the picture (${JSON.stringify(m && [m.width, m.height, m.format, dark])})`);
  }
  await p.goto('http://localhost:4420/en/music/#lyrics');
  const search = async (q) => { await p.fill('#line-q', q); return p.locator('[data-hits] a').evaluateAll((as) => as.map((x) => [x.getAttribute('href'), x.innerText])); };
  let hit = await search('BLURRY gates');
  okL(/killer-maze\/#part-1$/.test(hit[0]?.[0] || ''), `the lyric finder does not find "blurry gates" (${JSON.stringify(hit)})`);
  await p.locator('[data-hits] a').first().click(); await p.waitForURL(/killer-maze\/#part-1$/);
  okL(await p.locator('#part-1').isVisible(), 'a lyric finder link does not open that part of the song');
  await p.goto('http://localhost:4420/en/music/');
  hit = await search('cant fly to mars'); okL(hit.length === 0 && /No line/.test(await p.textContent('[data-status]')), 'the lyric finder does not say when nothing matches');
  hit = await search("im gonna give"); okL(/cornucopium/.test(hit[0]?.[0] || ''), 'the lyric finder does not ignore apostrophes');
  // home on a phone: the side tab must not cover the first screen's words or buttons
  for (const lang of ['en', 'ar']) {
    await p.goto(`http://localhost:4420/${lang}/?home`);
    const cover = await p.evaluate(() => { const a = document.querySelector('[data-drawer-tab]').getBoundingClientRect(); return [...document.querySelectorAll('.hero h1, .hero p, .hero .btn')].filter((e) => { const b = e.getBoundingClientRect(); return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top; }).map((e) => e.className || e.tagName); });
    if (cover.length) r.error(`home ${lang} @360: the side tab covers ${cover.join(', ')}`, 'Check .drawer-tab in src/views/Home.astro.');
  }
  await p.close();
  // Guides: every quoted lyric is an unbroken run of lines from one band sheet; every quote the page gives as the band's words exists in the band's own texts
  const fixG = 'Edit src/content/guides/<lang>/. Copy lyrics from content-lyrics/ and statements from the bio, band.json or the i18n files; never write a quote ourselves.';
  const flatText = (x) => (typeof x === 'string' ? [x] : x && typeof x === 'object' ? Object.values(x).flatMap(flatText) : []);
  const norm = (x) => x.replace(/<[^>]+>/g, '').replace(/[’‘]/g, "'").replace(/\s+/g, ' ').trim().toLowerCase();
  const sheets = fs.readdirSync('content-lyrics').filter((f) => f.endsWith('.txt')).map((f) => fs.readFileSync(`content-lyrics/${f}`, 'utf8').split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#')).join('\n'));
  const dirs = langs.map((l) => [l, `src/content/guides/${l}`]);
  const keys = dirs.map(([, dir]) => fs.readdirSync(dir).sort().join());
  dirs.forEach(([l], i) => { if (keys[i] !== keys[0]) r.error(`Guides: ${l} does not have the same guides as English`, fixG); });
  const folders = Object.fromEntries([...fs.readFileSync('src/lib/guides.ts', 'utf8').match(/const folder[^{]*\{([^}]+)\}/)[1].matchAll(/(\w+): '([^']+)'/g)].map((m) => [m[1], m[2]]));
  let quotes = 0;
  for (const [l, dir] of dirs) {
    const own = norm([fs.readFileSync(`src/content/pages/${l}/bio.md`, 'utf8'), ...flatText(JSON.parse(fs.readFileSync(`src/content/i18n/${l}.json`, 'utf8'))),
      ...flatText(JSON.parse(fs.readFileSync('src/content/band/band.json', 'utf8'))), ...fs.readdirSync('src/content/releases').filter((f) => f.endsWith('.json')).flatMap((f) => flatText(JSON.parse(fs.readFileSync(`src/content/releases/${f}`, 'utf8'))))].join('\n'));
    for (const f of fs.readdirSync(dir)) {
      const raw = fs.readFileSync(`${dir}/${f}`, 'utf8');
      const page = path.join(process.env.OUT_DIR || 'dist', l, folders[l], raw.match(/^urlName: (.+)$/m)?.[1] ?? '?', 'index.html');
      if (!fs.existsSync(page)) r.error(`Guide ${l}/${f}: no page was built at ${page}`, fixG);
      const text = raw.replace(/^---[\s\S]*?\n---\n/, '');
      for (const [, q] of text.matchAll(/<blockquote class="lyric"[^>]*><p>(.*?)<\/p>/g)) { quotes++; if (!sheets.some((x) => `\n${x}\n`.includes(`\n${q.replaceAll('<br>', '\n')}\n`))) r.error(`Guide ${l}/${f}: this lyric is not in the band's sheets: ${q}`, fixG); }
      for (const [, q] of text.replace(/<[^>]+>/g, '').matchAll(/[“"„«]([^“”"„«»]+)[”“"»]/g)) { quotes++; if (!own.includes(norm(q).replace(/\.$/, ''))) r.error(`Guide ${l}/${f}: this quote is not in the band's own texts: ${q}`, fixG); }
    }
  }
  r.note(`Guides: ${quotes} quotes match the band's sheets and texts.`);
  r.note(`Lyrics: ${lines} lines on 4 song pages match the band's sheets; finder and share links work.`);
  r.note('Music page and homepage playlist at 360px and 1280px; gallery and member links checked.');
} finally { await b.close(); server.close(); }
r.finish();
