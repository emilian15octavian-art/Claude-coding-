// Mr. D.O.M. in a real browser (answers come from a stub, so this tests the chat window, not the AI): opening puts
// the cursor in the box, Enter sends, the reply writes out, page links become buttons, 👍/👎 is sent, follow-up
// suggestions appear, the page being read is sent along, errors offer "Try again", "New chat" clears, and the
// conversation survives moving to another page.
import { chromium } from 'playwright';
import { result, requireDist } from './lib.mjs';
import { startServer } from './serve.mjs';
const r = result('dom', 'Mr. D.O.M. chat: send, reply, page buttons, feedback, follow-ups, retry, new chat, memory');
requireDist(r);
const server = await startServer(4430);
const b = await chromium.launch({ args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
const ok = (c, m) => { if (!c) r.error(m, 'Check src/components/DomChat.astro.'); };
try {
  for (const w of [360, 1280]) {
    const p = await b.newPage({ viewport: { width: w, height: 800 } });
    const errs = []; p.on('pageerror', (e) => errs.push(e.message));
    const sent = []; const fb = []; let fail = false;
    await p.route('**/api/dom', async (q) => { sent.push(JSON.parse(q.request().postData())); if (fail) return q.abort(); await q.fulfill({ json: { reply: '🐒 The next show is not announced yet. Check /en/shows/ and the newsletter /en/newsletter/', source: 'ai' } }); });
    await p.route('**/api/dom/feedback', async (q) => { fb.push(JSON.parse(q.request().postData())); await q.fulfill({ json: { ok: true } }); });
    await p.goto('http://localhost:4430/en/music/', { waitUntil: 'networkidle' });
    await p.evaluate(() => sessionStorage.clear());
    await p.click('.dom-open');
    ok(await p.locator('#dom-panel').evaluate((el) => el.matches(':popover-open')), `@${w}: the chat does not open`);
    await p.waitForTimeout(80);
    ok(await p.evaluate(() => document.activeElement?.id === 'dom-q'), `@${w}: opening the chat does not put the cursor in the text box`);
    await p.fill('#dom-q', 'When is the next show?'); await p.keyboard.press('Enter');
    await p.waitForSelector('.dom-log .actions .go', { timeout: 8000 }).catch(() => {});
    ok(sent[0]?.page?.path === '/en/music/' && /Music/.test(sent[0]?.page?.title || ''), `@${w}: the page being read is not sent along`);
    ok(await p.locator('.dom-log .msg.me').count() === 1, `@${w}: Enter does not send the question`);
    const goes = await p.locator('.dom-log .actions .go').allTextContents();
    ok(goes.length === 2 && goes.some((g) => /Shows/.test(g)), `@${w}: page links in the reply do not become buttons (${goes.join(' | ')})`);
    ok(await p.locator('.dom-log .msg.bot a[href="/en/shows/"]').count() === 1, `@${w}: the link inside the reply is not clickable`);
    ok(await p.locator('.dom-log [data-chips] .chip').count() >= 1, `@${w}: no follow-up suggestions after the answer`);
    await p.locator('.dom-log .rate button').last().click();
    await p.waitForTimeout(150);
    ok(fb[0]?.vote === 'down' && fb[0]?.q === 'When is the next show?', `@${w}: 👎 is not sent`);
    // what the script adds to the window wears the same clothes as what the page came with (24 Dec: blank grey buttons)
    const bare = await p.evaluate(() => [...document.querySelectorAll('.dom-log .msg, .dom-log .chip, .dom-log .go')].filter((e) => {
      const c = getComputedStyle(e), n = (v) => (v.match(/[\d.]+/g) || []).map(Number), lum = (v) => { const [x, y, z] = n(v).map((k) => { k /= 255; return k <= 0.03928 ? k / 12.92 : ((k + 0.055) / 1.055) ** 2.4; }); return 0.2126 * x + 0.7152 * y + 0.0722 * z; };
      let bg = c.backgroundColor, up = e; while (n(bg)[3] === 0 && up.parentElement) { up = up.parentElement; bg = getComputedStyle(up).backgroundColor; }
      const [hi, lo] = [lum(c.color), lum(bg)].sort((x, y) => y - x); return (hi + 0.05) / (lo + 0.05) < 4.5 || c.borderRadius === '0px';
    }).map((e) => `${e.className}: ${e.textContent.slice(0, 30)}`));
    ok(!bare.length, `@${w}: unreadable or unstyled in the chat: ${bare.join(' · ')}`);
    // memory across pages
    await p.goto('http://localhost:4430/en/', { waitUntil: 'networkidle' });
    await p.click('.dom-open');
    await p.locator('.dom-log .msg.me').waitFor({ timeout: 5000 }).catch(() => {});
    ok(await p.locator('.dom-log .msg.me').count() === 1, `@${w}: the conversation is lost when moving to another page`);
    // without the AI: a song with its lines, the quiz to the end, a moving picture; closing the window stops the music
    const asked = sent.length, dock = p.locator('[data-dock] button');
    await dock.first().waitFor({ timeout: 5000 }).catch(() => {});
    ok(await dock.count() === 3, `@${w}: the song, quiz and smile buttons are missing (${await dock.count()})`);
    ok(await p.evaluate(() => { const d = document.querySelector('[data-dock]').getBoundingClientRect(); return [...document.querySelectorAll('[data-dock] button')].every((x) => { const k = x.getBoundingClientRect(); return k.left >= d.left && k.right <= d.right + 1 && k.height >= 44; }); }), `@${w}: a button under the chat is cut off or too small`);
    await dock.nth(0).click();
    await p.waitForFunction(() => document.querySelector('.tune.playing .sung')?.textContent.length > 3, null, { timeout: 8000 }).catch(() => {});
    ok(await p.locator('.tune.playing .sung').count() === 1, `@${w}: "Play a song" does not play with its lines`);
    await dock.nth(1).click();
    ok(await p.locator('.tune.playing').count() === 0, `@${w}: the song keeps playing under the quiz`);
    for (let i = 0; i < 4; i++) {
      await p.waitForFunction((k) => document.querySelectorAll('.opts').length === k, i + 1, { timeout: 5000 }).catch(() => {});
      const o = p.locator('.opts').last(); ok(await o.locator('button').count() === 4, `@${w}: quiz question ${i + 1} has no four answers`);
      const title = await p.locator('.quote').last().textContent(); ok(!/insur|cornuc|gray g|killer/i.test(title), `@${w}: the quiz line gives the title away: ${title}`);
      await o.locator('button').first().click(); await p.waitForSelector('.opts:last-of-type .yes, .opts .yes', { timeout: 3000 }).catch(() => {});
      if (i < 3) { await p.locator('.dom-log > .chip').last().click({ timeout: 5000 }).catch(() => {}); }
    }
    await p.waitForFunction(() => /\d out of 4/.test(document.querySelector('.dom-log').textContent), null, { timeout: 6000 }).catch(() => {});
    ok(/1 out of 4/.test(await p.locator('.dom-log').textContent()), `@${w}: the quiz does not end with the right score (always the first answer must give 1 out of 4)`);
    await dock.nth(2).click(); ok(await p.locator('.dom-log .gif').count() === 1, `@${w}: no moving picture`);
    ok(sent.length === asked, `@${w}: songs, quiz or pictures were sent to the AI`);
    await p.locator('.tune-btn').first().click(); await p.locator('#dom-panel [popovertargetaction=hide]').click(); await p.waitForTimeout(200);
    ok(await p.locator('.tune.playing').count() === 0, `@${w}: the song keeps playing after the chat is closed`);
    await p.click('.dom-open'); await p.click('[data-new]');
    // error -> retry
    fail = true;
    await p.locator('.dom-log .chip').first().click();
    await p.waitForSelector('.dom-log .retry', { timeout: 5000 }).catch(() => {});
    ok(await p.locator('.dom-log .retry').count() === 1, `@${w}: a failed answer does not offer "Try again"`);
    fail = false;
    await p.locator('.dom-log .retry').click();
    await p.waitForTimeout(1500);
    ok(await p.locator('.dom-log .retry').count() === 0 && sent.length >= 3, `@${w}: "Try again" does not ask again`);
    // new chat
    await p.click('[data-new]');
    ok(await p.locator('.dom-log .msg.me').count() === 0 && await p.evaluate(() => sessionStorage.getItem('domChat')) === '[]', `@${w}: "New chat" does not clear the conversation`);
    // proactive bubble: appears (sped up for the test), opens the chat with its message, and stops after the chat opens
    const q2 = await b.newPage({ viewport: { width: w, height: 800 } });
    await q2.addInitScript(() => { window.__domNudgeFirst = 400; });
    await q2.goto('http://localhost:4430/en/', { waitUntil: 'networkidle' });
    await q2.evaluate(() => { sessionStorage.clear(); });
    await q2.reload({ waitUntil: 'networkidle' });
    await q2.evaluate(() => document.querySelector('#faith').scrollIntoView({ block: 'center', behavior: 'instant' })); // the bubble waits while a film scene fills the screen
    await q2.waitForSelector('[data-nudge]:not([hidden])', { timeout: 5000 }).catch(() => {});
    const nt = (await q2.locator('[data-nudge-open]').textContent().catch(() => '')) || '';
    ok(nt.length > 10, `@${w}: Mr. D.O.M.'s bubble does not appear`);
    await q2.locator('[data-nudge-open]').click().catch(() => {});
    const opened = await q2.locator('#dom-panel').evaluate((el) => el.matches(':popover-open')) || await q2.locator('#explore').evaluate((el) => el.matches(':popover-open'));
    ok(opened, `@${w}: tapping the bubble opens nothing`);
    ok(await q2.evaluate(() => JSON.parse(sessionStorage.getItem('domNudge') || '{}').n) === 1, `@${w}: the bubble count is not kept (it could nag)`);
    await q2.close();
    const over = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    ok(over <= 1, `@${w}: the page scrolls sideways with the chat open`);
    for (const e of errs) r.error(`script error @${w}: ${e}`, 'Open the page with the console.');
    await p.close();
  }
  // phones: the window fills the screen, in Arabic too
  for (const l of ['en', 'ar']) {
    const c = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }), p = await c.newPage(); await p.goto(`http://localhost:4430/${l}/`, { waitUntil: 'load' }); await p.click('.dom-open'); await p.waitForTimeout(400);
    const x = await p.locator('#dom-panel').evaluate((e) => { const k = e.getBoundingClientRect(); return [k.left, k.top, k.width, k.height].map(Math.round).join(); });
    ok(x === '0,0,390,844', `/${l}/ on a phone: the chat does not fill the screen (${x})`);
    await c.close();
  }
  r.note('Chat window tested at 360px and 1280px with a stubbed answer, and full screen on a phone in English and Arabic.');
} finally { await b.close(); server.close(); }
r.finish();
