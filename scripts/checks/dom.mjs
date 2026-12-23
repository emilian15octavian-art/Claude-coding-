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
const b = await chromium.launch({ args: ['--no-sandbox'] });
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
    // memory across pages
    await p.goto('http://localhost:4430/en/', { waitUntil: 'networkidle' });
    await p.click('.dom-open');
    ok(await p.locator('.dom-log .msg.me').count() === 1, `@${w}: the conversation is lost when moving to another page`);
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
  r.note('Chat window tested at 360px and 1280px with a stubbed answer.');
} finally { await b.close(); server.close(); }
r.finish();
