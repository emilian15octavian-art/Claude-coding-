// Check 8b: the few interactive parts work (with a real browser): mobile menu, language notice,
// theme toggle (remembered), click-to-load embeds (nothing loads before the click), lightbox keyboard
// support in LTR and RTL, and that no third-party request happens before the visitor interacts.
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { dist, result, requireDist } from './lib.mjs';
import { startServer } from './serve.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');

const r = result('interactive', 'Interactive parts: menu, language notice, theme, embeds, lightbox');
requireDist(r);
const port = 4403;
const base = `http://localhost:${port}`;
const server = await startServer(port);
const browser = await chromium.launch();
const expect = (cond, msg, fix) => { if (!cond) r.error(msg, fix); };

// No third-party requests before interaction, on every key page
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await ctx.newPage();
  const external = new Set();
  page.on('request', (req) => { const u = new URL(req.url()); if (u.hostname !== 'localhost') external.add(u.hostname); });
  for (const p of ['/', '/en/', '/en/music/', '/en/videos/', '/en/shop/', '/en/gallery/', '/en/newsletter/', '/ar/', '/el/']) await page.goto(base + p, { waitUntil: 'networkidle' });
  const allowed = new Set(['static.cloudflareinsights.com', 'cloudflareinsights.com']);
  const bad = [...external].filter((h) => !allowed.has(h));
  expect(!bad.length, `Third-party requests before any click: ${bad.join(', ')}`, 'Embeds must use the click-to-load facade (src/components/Embed.astro). Nothing may load from other sites before consent.');
  await ctx.close();
}
// Mobile menu (popover), Escape closes it
{
  const ctx = await browser.newContext({ viewport: { width: 360, height: 800 } });
  const page = await ctx.newPage();
  await page.goto(base + '/en/');
  await page.click('.menu-btn');
  expect(await page.locator('#site-menu').evaluate((el) => el.matches(':popover-open')), 'Mobile menu does not open', 'Check the popover button in src/components/Header.astro.');
  await page.keyboard.press('Escape');
  expect(!(await page.locator('#site-menu').evaluate((el) => el.matches(':popover-open'))), 'Mobile menu does not close with Escape');
  // Theme toggle remembered across pages
  const before = await page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor /* the page colour lives on html since the aether light (26 Dec) */);
  await page.click('[data-theme-toggle]');
  const after = await page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor /* the page colour lives on html since the aether light (26 Dec) */);
  expect(before !== after, 'Theme toggle does not change the colours');
  await page.goto(base + '/en/music/');
  expect((await page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor /* the page colour lives on html since the aether light (26 Dec) */)) === after, 'Theme choice is not remembered on the next page');
  await ctx.close();
}
// One language at a time: posts, milestones and the launch title written on the admin page appear only in the page's language,
// also right after a language switch; an unknown (new) text shows the original instead of nothing
{
  const dir = 'src/content/live-i18n';
  const read = (f) => JSON.parse(fs.readFileSync(path.join(dir, `${f}.json`), 'utf8'));
  const src = read('_source');
  const newest = 'A brand-new post nobody has translated yet';
  const post = (id, title, text) => ({ id, title, text, date: '2026-11-07T12:00:00Z', image: null, video: null, embed: null, reactions: {}, comments: [] });
  const posts = [post('a', src.p2t, src.p2), post('b', src.p3t, src.p3), post('c', '', newest)];
  const slugs = { en: 'news', ro: 'noutati', de: 'news', ar: 'akhbar', sr: 'vesti', hu: 'hirek' };
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await ctx.route(/\/api\/wall(\/news)?(\?|$)/, (q) => q.fulfill({ json: { posts } }));
  await ctx.route('**/api/milestones', (q) => q.fulfill({ json: { milestones: [{ title: src.m2, current: 0, goal: 10, reward: src.r2 }] } }));
  await ctx.route('**/api/launch', (q) => q.fulfill({ json: { launch: { title: src.launch, date: new Date(Date.now() - 36e5).toISOString(), url: 'https://bleedingdebts316.com/' } } }));
  const page = await ctx.newPage();
  const squeeze = (x) => x.replace(/\s+/g, ' ').trim();
  for (const [l, slug] of Object.entries(slugs)) {
    const own = read(l);
    await page.goto(`${base}/${l}/${slug}/`);
    await page.waitForSelector('[data-news] .story');
    const news = squeeze(await page.locator('[data-news]').textContent());
    for (const k of ['p2t', 'p2', 'p3t', 'p3']) expect(news.includes(squeeze(own[k])), `/${l}/${slug}/: the post text "${k}" is not shown in ${l}`, 'Check src/scripts/live-i18n.ts and src/content/live-i18n/.');
    expect(!news.includes('🇷🇴') && (l === 'ro' || !news.includes('Doi băieți')), `/${l}/${slug}/: a post still shows a second language`);
    expect(news.includes(newest), `/${l}/${slug}/: a post without a translation disappeared instead of showing the original`);
    await page.goto(`${base}/${l}/`);
    await page.waitForSelector('[data-milestones]:not([hidden]) li');
    await page.waitForFunction((x) => document.querySelector('[data-l-title]')?.textContent === x, own.launch, { timeout: 8000 }).catch(() => r.error(`/${l}/: the launch title is not in ${l}`, 'A title remembered in another language must not be reused (LaunchCard.astro).'));
    const ms = squeeze(await page.locator('[data-milestones]').textContent());
    expect(ms.includes(own.m2) && ms.includes(own.r2), `/${l}/: milestones are not in ${l}`);
    const home = squeeze(await page.locator('main').textContent());
    expect(home.includes(own.p2t) && (l === 'en' || !home.includes(src.p2t)), `/${l}/: the home page shows a post title in another language`);
  }
  await ctx.close();
}
// Language notice on "/" with a French browser; never on /en/
{
  const ctx = await browser.newContext({ locale: 'fr-FR' });
  const page = await ctx.newPage();
  await page.goto(base + '/');
  const notice = page.locator('[data-lang-notice]');
  expect(await notice.isVisible(), 'Root page does not suggest French to a French browser', 'Check the script in src/pages/index.astro.');
  expect((await page.locator('[data-ln-link]').getAttribute('href')) === '/fr/', 'Language notice does not link to /fr/');
  expect(page.url() === base + '/', 'Root page redirected automatically (it must never redirect)');
  await page.click('[data-ln-dismiss]');
  await page.reload();
  expect(!(await notice.isVisible()), 'Dismissed language notice comes back after reload');
  await ctx.close();
}
// Embeds load only on click (needs example content with a video or release)
const hasVideo = fs.readFileSync(path.join(dist, 'en/videos/index.html'), 'utf8').includes('data-embed');
if (hasVideo) {
  const page = await browser.newPage();
  await page.route(/youtube-nocookie|spotify|bandcamp/, (route) => route.fulfill({ status: 200, body: 'ok' }));
  await page.goto(base + '/en/videos/');
  expect((await page.locator('iframe').count()) === 0, 'A video iframe exists before the click');
  await page.click('[data-embed-play]');
  expect((await page.locator('[data-embed] iframe').count()) === 1, 'Clicking the video facade does not load the player', 'Check the script in src/components/Embed.astro.');
  await page.close();
} else r.note('No videos yet: embed click test skipped (runs with `npm run check:examples`).');
// Lightbox: opens, arrow keys (mirrored in Arabic), Escape closes and returns focus
const hasGallery = fs.readFileSync(path.join(dist, 'en/gallery/index.html'), 'utf8').includes('data-lightbox');
if (hasGallery) {
  for (const [p, rtl] of [['/en/gallery/', false], ['/ar/maarad/', true]]) {
    const page = await browser.newPage();
    await page.goto(base + p);
    const first = page.locator('[data-gallery] a').first();
    await first.focus();
    await page.keyboard.press('Enter');
    expect(await page.locator('dialog[data-lightbox]').evaluate((d) => d.open), `${p}: lightbox does not open with Enter`);
    const n1 = await page.locator('[data-lb-count]').textContent();
    await page.keyboard.press(rtl ? 'ArrowLeft' : 'ArrowRight');
    const n2 = await page.locator('[data-lb-count]').textContent();
    expect(n1 !== n2 && /2/.test(n2 ?? ''), `${p}: ${rtl ? 'ArrowLeft (next in RTL)' : 'ArrowRight'} does not show the next photo (${n1} → ${n2})`);
    await page.keyboard.press('Escape');
    expect(!(await page.locator('dialog[data-lightbox]').evaluate((d) => d.open)), `${p}: Escape does not close the lightbox`);
    expect(await first.evaluate((el) => el === document.activeElement), `${p}: focus does not return to the photo after closing`);
    await page.close();
  }
} else r.note('No gallery photos yet: lightbox test skipped (runs with `npm run check:examples`).');
// The 404 page answers in the visitor's language
{
  const page = await browser.newPage();
  const res = await page.goto(base + '/ro/nu-exista/');
  expect(res.status() === 404 && (await page.getAttribute('html', 'lang')) === 'ro', 'A missing Romanian URL does not show the Romanian 404 page');
  await page.close();
}
// Latest updates panel (home, max 3 cards) and the blog paged by 3 with a deep link (DIP, 9 Dec 2026), phone + desktop
{
  const posts = Array.from({ length: 7 }, (_, i) => ({ id: `p${i}`, title: `Post ${i}`, text: i === 0 ? 'Long words '.repeat(80) : `Line for post ${i}`, date: new Date(Date.UTC(2026, 11, 9 - i)).toISOString() }));
  for (const viewport of [{ width: 390, height: 844 }, { width: 1280, height: 900 }]) {
    const ctx = await browser.newContext({ viewport, reducedMotion: viewport.width > 1000 ? 'reduce' : 'no-preference' });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.route('**/api/wall/news', (route) => route.fulfill({ json: { posts } }));
    await page.route(/\/api\/wall(\?|$)/, (route) => route.fulfill({ json: { posts: [] } }));
    const w = viewport.width;
    await page.goto(base + '/en/');
    await page.locator('[data-updates]:not([hidden])').waitFor({ timeout: 8000 }).catch(() => {});
    const cards = await page.locator('[data-updates] .up-card').count();
    expect(cards === 3, `Home ${w}px: the Updates panel shows ${cards} cards (want exactly 3 of 7 posts)`, 'See src/components/UpdatesPanel.astro.');
    expect((await page.locator('[data-updates] .up-card').first().getAttribute('href'))?.endsWith('/en/news/#post-p0'), `Home ${w}px: the first update does not link to its blog post`);
    expect(!(await page.locator('[data-blogpop]').count()), `Home ${w}px: the old corner pop-up is still there`);
    await page.goto(base + '/en/news/');
    await page.locator('.news-stage .story').first().waitFor({ timeout: 8000 }).catch(() => {});
    expect((await page.locator('.news-stage .story').count()) === 3, `Blog ${w}px: not 3 posts on the first page`);
    expect(/1 of 3/.test(await page.locator('[data-news-count]').textContent() ?? ''), `Blog ${w}px: the page counter is wrong`);
    expect(await page.locator('[data-newer]').isDisabled(), `Blog ${w}px: "Newer" works on the first page`);
    expect((await page.locator('.story-more').count()) === 1, `Blog ${w}px: the long post has no "Read more"`);
    await page.click('.story-more');
    expect(!(await page.locator('.story-text.folded').count()), `Blog ${w}px: "Read more" does not unfold the text`);
    await page.click('[data-older]');
    await page.waitForFunction(() => /2 of 3/.test(document.querySelector('[data-news-count]')?.textContent ?? ''), null, { timeout: 3000 }).catch(() => {});
    expect((await page.locator('#post-p3').count()) === 1 && !(await page.locator('#post-p0').count()), `Blog ${w}px: "Older" does not show posts 4 to 6`);
    await page.click('[data-older]');
    await page.waitForFunction(() => /3 of 3/.test(document.querySelector('[data-news-count]')?.textContent ?? ''), null, { timeout: 3000 }).catch(() => {});
    expect((await page.locator('.news-stage .story').count()) === 1 && await page.locator('[data-older]').isDisabled(), `Blog ${w}px: the last page is wrong`);
    const pw = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    expect(pw <= 1, `Blog ${w}px: the page scrolls sideways by ${pw}px`);
    await page.goto(base + '/en/news/#post-p5');
    await page.locator('#post-p5').waitFor({ timeout: 8000 }).catch(() => {});
    expect((await page.locator('#post-p5').count()) === 1 && /2 of 3/.test(await page.locator('[data-news-count]').textContent() ?? ''), `Blog ${w}px: a #post link does not open the page holding that post`);
    expect(!errors.length, `Updates/blog ${w}px: page errors: ${errors.join('; ')}`);
    await ctx.close();
  }
}
await browser.close();
server.close();
r.finish();
