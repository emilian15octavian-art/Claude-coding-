// Music playlist, tested in a real browser at phone and desktop width: one play button per song loads the player
// only after the tap, a second song stops the first, descriptions open and close with the right state, the
// Linktree link and member Instagram links are there, and nothing makes the page scroll sideways.
import { chromium } from 'playwright';
import { result, requireDist } from './lib.mjs';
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
    ok(await p.locator('.members a[href^="https://www.instagram.com/"]').count() >= 2, `about @${w}: each member needs an Instagram link`);
    await p.goto('http://localhost:4420/en/gallery/', { waitUntil: 'networkidle' });
    ok(await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth) <= 1, `gallery @${w}: the page scrolls sideways`);
    for (const e of errs) r.error(`script error @${w}: ${e}`, 'Open the page with the console and fix it.');
    await p.close();
  }
  r.note('Music page and homepage playlist at 360px and 1280px; gallery and member links checked.');
} finally { await b.close(); server.close(); }
r.finish();
