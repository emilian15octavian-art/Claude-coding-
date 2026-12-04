// 🐝 Hive admin supervisor suite (`npm run test:supervisor`).
// Headless Chromium drives the built admin page (dist/) against the REAL worker code on simulated Cloudflare
// storage (scripts/checks/mock-cf.mjs), with the live site's Content-Security-Policy, at desktop (1440x900) and
// phone (390x844) size, logged in as admin. Plain `playwright` (preinstalled), no @playwright/test: this file carries
// a tiny runner with the same semantics: test(), test.fail() (expected to fail, a pass is an error) and test.fixme()
// (pending: a feature that does not exist yet; listed loudly, and an error once the feature appears).
// Nothing leaves this machine: every request to another origin is blocked and listed.
// Rules for whoever edits this: never weaken an assertion to get green; fix the page or mark the test fail/fixme
// with the exact missing feature.
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { chromium } from 'playwright';
import { root, dist, reportDir } from '../scripts/checks/lib.mjs';
import { makeEnv, ADMIN_KEY } from '../scripts/checks/mock-cf.mjs';

const VIEWPORTS = [{ name: 'desktop', width: 1440, height: 900 }, { name: 'phone', width: 390, height: 844, isMobile: true, hasTouch: true }];
const only = process.argv.slice(2).find((a) => !a.startsWith('-')); // optional name filter: node tests/hive-supervisor.spec.mjs Lab

// ---------- clean local build required ----------
if (!fs.existsSync(path.join(dist, 'admin', 'index.html'))) { console.error('❌ No built admin page in dist/: run `npm run clean && npm run build` first.'); process.exit(1); }
const stale = ['admin.js', 'lab.js', 'reel.js', 'admin.css', 'index.html'].filter((f) => !fs.existsSync(path.join(dist, 'admin', f)) || !fs.readFileSync(path.join(root, 'public/admin', f)).equals(fs.readFileSync(path.join(dist, 'admin', f))));
if (stale.length) { console.error(`❌ dist/ is stale (public/admin/${stale.join(', public/admin/')} changed since the build): run \`npm run build\` first.`); process.exit(1); }

// ---------- the real worker behind a local server (env swappable per test) ----------
const realFetch = globalThis.fetch;
globalThis.fetch = async (u, o) => (/^https?:\/\/(127\.0\.0\.1|localhost)/.test(String(u)) ? realFetch(u, o) : Response.json({})); // worker's outside calls stay here
const index = await import(path.join(root, 'worker/index.js'));
let env = makeEnv();
const server = http.createServer(async (q, res) => {
  try {
    const chunks = []; for await (const c of q) chunks.push(c);
    const headers = new Headers(); for (const [k, v] of Object.entries(q.headers)) if (typeof v === 'string') headers.set(k, v);
    headers.set('CF-Connecting-IP', '10.9.9.8');
    const out = await index.default.fetch(new Request(`http://127.0.0.1:${server.address().port}${q.url}`, { method: q.method, headers, body: ['GET', 'HEAD'].includes(q.method) ? undefined : Buffer.concat(chunks) }), env, { waitUntil: (p) => { Promise.resolve(p).catch(() => {}); } });
    res.writeHead(out.status, Object.fromEntries(out.headers)); res.end(Buffer.from(await out.arrayBuffer()));
  } catch (e) { res.writeHead(500); res.end(String(e?.stack || e)); }
});
await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
const base = `http://127.0.0.1:${server.address().port}`;

// the live site's CSP (dist/_headers), as Cloudflare sends it: a CSP violation shows up as a console error here too
const headersFile = fs.existsSync(path.join(dist, '_headers')) ? fs.readFileSync(path.join(dist, '_headers'), 'utf8') : '';
const cspAt = (block) => (new RegExp(`^${block.replace(/[*/]/g, '\\$&')}\\n(?:[ \\t]+.*\\n)*?[ \\t]+Content-Security-Policy: (.+)$`, 'm').exec(headersFile) || [])[1];
const CSP = { site: cspAt('/*'), admin: cspAt('/admin/*'), clip: cspAt('/tools/clipper/*') };

// ---------- tiny runner ----------
const tests = [];
const test = (name, fn) => tests.push({ kind: 'test', name, fn });
test.fail = (name, todo, fn) => tests.push({ kind: 'fail', name, todo, fn });
test.fixme = (name, missing, stillMissing) => tests.push({ kind: 'fixme', name, missing, stillMissing });
const expect = (cond, msg) => { if (!cond) throw new Error(msg); };

async function session(browser, vp) {
  const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, isMobile: !!vp.isMobile, hasTouch: !!vp.hasTouch });
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: base }).catch(() => {});
  const w = { problems: [], external: new Set(), allowed: [], inflight: 0, notes: [] };
  // expected 4xx answers must be declared with a reason: anything else is a problem
  w.allow = (method, re, status, why) => w.allowed.push({ method, re, status, why, seen: 0 });
  // in-flight requests are counted here, from routing to the fulfilled answer. Not with page 'requestfinished': Chromium
  // never reports a request finished while the page leaves its answer body unread (e.g. `if (r.ok)` without r.json()),
  // so that counter stuck above 0, every settle() waited its full maximum and the suite outran the 10-minute command
  // limit, the likely way the browser got killed mid-test ("Target page, context or browser has been closed", phone (c))
  await ctx.route('**/*', async (route) => {
    w.inflight++;
    try {
      const u = route.request().url();
      if (!u.startsWith(base)) { if (!/^(data|blob):/.test(u)) w.external.add(u.split('?')[0]); await route.abort(); return; }
      const resp = await route.fetch(); const p = new URL(u).pathname;
      const h = { ...resp.headers() }; const csp = p.startsWith('/tools/clipper/') ? CSP.clip : p.startsWith('/admin/') ? CSP.admin || CSP.site : CSP.site; if (csp) h['content-security-policy'] = csp;
      await route.fulfill({ response: resp, headers: h });
    } catch (e) { if (!w.closing) w.notes.push(`a request ended before its answer (page navigated or reloaded): ${String(e?.message || e).split('\n')[0].slice(0, 160)}`); } finally { w.inflight--; }
  });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => w.problems.push(`pageerror: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error' && !/^Failed to load resource/.test(m.text())) w.problems.push(`console.error: ${m.text().slice(0, 240)}`); });
  page.on('response', (r) => {
    const u = new URL(r.url()); if (u.origin !== base || r.status() < 400) return;
    const m = r.request().method(), a = w.allowed.find((x) => x.method === m && x.re.test(u.pathname) && x.status === r.status());
    if (a) a.seen++; else w.problems.push(`HTTP ${r.status()} on ${m} ${u.pathname}`);
  });
  page.on('dialog', (d) => d.dismiss().catch(() => {})); // confirm() for deletes is answered "Cancel": nothing is removed
  // waits until the page has no request in flight for 300 ms (fetches started by a click included)
  w.settle = async (max = 10000) => { const t0 = Date.now(); let quiet = 0; while (Date.now() - t0 < max) { if (w.inflight <= 0) { if ((quiet += 50) >= 300) return; } else quiet = 0; await page.waitForTimeout(50); } };
  return { ctx, page, w };
}

async function login(page, w, { remember = false } = {}) {
  await page.goto(`${base}/admin/`);
  await page.fill('#key', ADMIN_KEY); if (remember) await page.check('#remember');
  await page.click('#enter');
  await page.waitForSelector('#panel:not([hidden])', { timeout: 15000 });
  await w.settle();
}
// opens every collapsible section with a real click on its summary (sections load their data when opened)
async function openAllDetails(page, w) {
  for (let pass = 0; pass < 3; pass++) {
    const n = await page.locator('#panel details:not([open]) > summary').count(); if (!n) return;
    for (let i = 0; i < n; i++) {
      const s = page.locator('#panel details:not([open]) > summary').first();
      if (!(await s.isVisible())) break;
      await s.click({ timeout: 3000 }).catch((e) => w.problems.push(`A section summary cannot be clicked: ${e.message.split('\n')[0]}`)); await w.settle(4000);
    }
  }
}
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60);

// ---------- (a) every section, tab, details and safe button: zero errors ----------
// Skipped buttons (and why). Everything else visible and enabled in the panel is clicked, one by one.
const SKIP = [
  [/^rl-/, 'Hook Reel studio: a real ffmpeg.wasm render takes minutes; covered end to end by `npm run check:admin` (hookReel)'],
  [/^lab-/, 'Photo & Video Lab: covered by the Lab smoke below and `npm run check:admin` (photoLab, AI super-resolution)'],
  [/^enter$/, 'login button: used by the login step'],
  [/^clear-cache$/, '🧹 Clear cache reloads the page (and logs out without "Remember"): covered by its own (b) test below'],
  [/^st-add$|^post$/, 'Schedule / Publish with an empty form only shows a validation message (clicked anyway in the second pass if filled); left out to keep the mock data stable for later sections'],
];
const skipReason = (id) => SKIP.find(([re]) => re.test(id || ''))?.[1];

test('(a) every admin section, tab, details and safe button: no console/page errors, no unexpected 4xx/5xx', async ({ page, w, vp }) => {
  // declared expected answers (each one shows a message in the page, asserted below)
  w.allow('POST', /^\/api\/fans\/admin\/connect$/, 400, '🔗 Connect without a Meta/Threads App ID in the mock: the page shows ❌ in #conn-msg');
  w.allow('POST', /^\/api\/fans\/admin\/ai-ask$/, 400, 'Ask with an empty question: the page shows the error in #ai-by');
  w.allow('POST', /^\/api\/fans\/admin\/studio$/, 400, 'Schedule with an empty Studio form: the page shows the reason in #st-msg');
  await login(page, w);
  await openAllDetails(page, w);
  const tabs = await page.locator('#panel .tab').count();
  for (let i = 0; i < tabs; i++) { await page.locator('#panel .tab').nth(i).click(); await w.settle(2000); expect((await page.locator('#panel .tab').nth(i).getAttribute('aria-pressed')) === 'true', `Tab ${i + 1} does not show as pressed after a click`); }
  await page.locator('#panel .tab').first().click();
  const clicked = new Set(), skipped = new Map(), navigated = [];
  for (let pass = 0; pass < 2; pass++) {
    const list = await page.evaluate(() => [...document.querySelectorAll('#panel button')].map((b, i) => { b.dataset.sv = String(i); return { i, id: b.id, label: (b.id || b.getAttribute('aria-label') || b.textContent).trim().slice(0, 40), on: b.offsetParent !== null && !b.disabled && !b.closest('[hidden]') }; }));
    for (const b of list) {
      const key = `${b.id || b.label}`;
      if (!b.on || clicked.has(key)) continue;
      const why = skipReason(b.id); if (why) { skipped.set(key, why); continue; }
      clicked.add(key);
      const loc = page.locator(`#panel button[data-sv="${b.i}"]`);
      if (!(await loc.count()) || !(await loc.isVisible())) continue; // re-rendered by an earlier click
      try { await loc.click({ timeout: 3000 }); } catch (e) { w.problems.push(`Button "${b.label}" cannot be clicked: ${(e.message.match(/(<[^>]+> (?:from .*? )?intercepts pointer events)/) || [e.message.split('\n')[0]])[0].slice(0, 200)}`); continue; }
      await w.settle(8000);
      if (!page.url().startsWith(`${base}/admin/`)) { navigated.push(`${b.label} → ${page.url()}`); await login(page, w); await openAllDetails(page, w); break; }
    }
  }
  if (await page.locator('#conn-meta').isVisible()) expect(/❌/.test(await page.textContent('#conn-msg')), '🔗 Connect failed with 400 but #conn-msg shows no ❌ reason');
  w.notes.push(`${vp.name}: clicked ${clicked.size} button(s) and ${tabs} tab(s); skipped ${skipped.size}: ${[...new Set(skipped.values())].map((v) => v.split(':')[0]).join(' · ')}${navigated.length ? `; navigated away: ${navigated.join(', ')}` : ''}`);
  expect(clicked.size >= 20, `Only ${clicked.size} buttons were clickable: the panel did not render`);
});

// ---------- (b) cache / state reset ----------
test('(b) stale saved state: an old admin key and broken saved data hydrate cleanly', async ({ page, w }) => {
  w.allow('POST', /^\/api\/wall\/admin\/check$/, 401, 'the seeded stale key is refused once: the login screen shows why');
  await page.goto(`${base}/admin/`);
  await page.evaluate(() => { localStorage.setItem('bd316-admin', 'stale-rotated-key'); localStorage.setItem('bd316-lab-tile-ms', 'not-a-number'); localStorage.setItem('bd316-supervisor-junk', '{broken json'); });
  await page.reload(); await w.settle();
  expect(await page.locator('#panel').isHidden(), 'A stale saved key opens the admin panel');
  expect((await page.textContent('#login-msg')).trim().length > 0, 'A stale saved key gives no message on the login screen');
  expect(w.allowed[0].seen === 1, `The stale key was tried ${w.allowed[0].seen} time(s), expected exactly 1`);
  await page.fill('#key', ADMIN_KEY); await page.click('#enter'); // no "Remember"
  await page.waitForSelector('#panel:not([hidden])', { timeout: 15000 }); await w.settle();
  const kept = await page.evaluate(() => localStorage.getItem('bd316-admin'));
  expect(kept !== 'stale-rotated-key', 'After logging in with the right key, the refused old key is still saved: it is retried on every visit and lab.js (adminKey) sends it to the AI helper');
  await page.reload(); await w.settle();
  expect(w.allowed[0].seen === 1, 'After a good login and a reload the old key is tried again (401 again)');
  expect(await page.locator('#login').isVisible(), 'Without "Remember" a reload must show the login screen');
  await login(page, w, { remember: true });
  expect((await page.evaluate(() => localStorage.getItem('bd316-admin'))) === ADMIN_KEY, '"Remember" does not save the working key');
});

// the button (1) removes the site's own bd316* localStorage/sessionStorage entries except the remembered key when the band
// ticks "Remember", (2) deletes Cache Storage entries and asks service workers to update (as public/heal.js does),
// (3) reloads, and (4) leaves the panel hydrated with fresh data and no errors
test('(b) 🧹 Clear-cache button resets saved state and reloads to a clean, hydrated panel',
  async ({ page, w }) => {
    await login(page, w, { remember: true });
    await page.evaluate(() => { localStorage.setItem('bd316-supervisor-junk', '{"old":1}'); sessionStorage.setItem('bd316heal:n', '9'); });
    const btn = page.locator('#panel button', { hasText: /clear (the )?cache/i });
    expect((await btn.count()) === 1, 'No "Clear cache" button in the admin panel');
    await btn.first().click(); await page.waitForLoadState('load'); await w.settle();
    expect((await page.evaluate(() => localStorage.getItem('bd316-supervisor-junk'))) === null, 'Clear cache left stale saved data behind');
    expect(await page.locator('#panel').isVisible(), 'After Clear cache the panel is not hydrated again');
  });

// ---------- (c) Studio / Connections ----------
const seedStudio = async (e) => {
  const soon = new Date(Date.now() + 6 * 864e5).toISOString();
  await e.WALL.put('connections', JSON.stringify({ date: new Date().toISOString(), report: {
    facebook: { ok: true, who: 'Bleeding Debts 316', reconnect: true, daysLeft: 6, expires: soon, canComment: false },
    threads: { ok: false, error: 'key expired' },
    bluesky: { ok: false, error: 'app password refused' },
    telegram: { ok: true, who: 'BD316 channel' },
  } }));
  await e.WALL.put('studio', JSON.stringify([{ id: 'svreel1', created: new Date().toISOString(), text: 'nobody tells you this about day jobs.\nwe still play.', media: { type: 'video', url: 'https://cdn.example/r.mp4' }, platforms: ['instagram'], when: new Date(Date.now() + 864e5).toISOString(), status: 'queued', results: {}, ig: { alt: ['The band in the rehearsal room'] } }]));
};
test('(c) Studio + Connections: health badges, Reconnect buttons, trial-reel switch, Instagram features save', async ({ page, w }) => {
  await seedStudio(env);
  await login(page, w);
  await page.waitForFunction(() => document.querySelectorAll('#st-health p').length >= 4, null, { timeout: 10000 }).catch(() => {});
  const rows = await page.$$eval('#st-health p', (ps) => ps.map((p) => ({ t: p.textContent, cls: p.className, btn: p.querySelector('button')?.textContent || '' })));
  const row = (p) => rows.find((r) => r.t.includes(p)) || {};
  expect(rows.length >= 4, `Connection health shows ${rows.length} badge(s), expected 4 (${JSON.stringify(rows).slice(0, 200)})`);
  expect(/^⏳ facebook: the key expires in 6 day/.test(row('facebook').t) && row('facebook').cls === 'warn' && row('facebook').btn === 'Reconnect facebook', `Expiring Facebook key: no ⏳ warning with a Reconnect button (${JSON.stringify(row('facebook'))})`);
  expect(/^❌ threads: key expired/.test(row('threads').t) && row('threads').btn === 'Reconnect threads', `Broken Threads key: no ❌ badge with Reconnect (${JSON.stringify(row('threads'))})`);
  expect(/^✅ telegram \(BD316 channel\)/.test(row('telegram').t) && !row('telegram').btn, `Healthy Telegram: no ✅ badge, or a needless Reconnect button (${JSON.stringify(row('telegram'))})`);
  const reBox = await page.$$eval('#st-health button', (bs) => bs.map((b) => b.getBoundingClientRect().height));
  expect(reBox.every((h) => h >= 43.5), `Reconnect buttons under 44 px: ${reBox.join(', ')}`);
  // Reconnect for a key-box platform opens the 🔑 box
  await page.evaluate(() => { document.getElementById('keys-box').open = false; });
  await page.click('#st-health button:has-text("Reconnect bluesky")'); await w.settle();
  expect(await page.evaluate(() => document.getElementById('keys-box').open), 'Reconnect bluesky does not open the 🔑 key box');
  // 🧪 trial-reel switch (Autopilot): off by default, saved, the strategy select follows it
  expect(!(await page.isChecked('#promo-trial')) && (await page.isDisabled('#promo-trial-how')), 'Trial reels are not off by default (or the strategy select is enabled while off)');
  await page.check('#promo-trial'); await w.settle();
  expect((JSON.parse(env.WALL.m.get('promo') || '{}')).trialReels === true, 'Ticking 🧪 trial reels is not saved');
  expect(!(await page.isDisabled('#promo-trial-how')), 'The trial strategy select stays disabled after switching trials on');
  await page.selectOption('#promo-trial-how', 'SS_PERFORMANCE'); await w.settle();
  expect((JSON.parse(env.WALL.m.get('promo') || '{}')).trialStrategy === 'SS_PERFORMANCE', 'The trial graduation strategy is not saved');
  // 📸 Instagram features panel on the queued reel: save trial + strategy + first comment + collaborator
  const panel = page.locator('#st-list details', { hasText: '📸 Instagram features' }).first();
  expect(await panel.count(), 'The queued Instagram reel has no 📸 Instagram features panel');
  await panel.locator('summary').click();
  await panel.locator('input[type=checkbox]').check();
  await panel.locator('select').selectOption('SS_PERFORMANCE');
  await panel.locator('textarea[aria-label="First comment"]').fill('Full song on our site: link in bio');
  await panel.locator('input[type=text]').fill('@bandfriend');
  await panel.locator('button', { hasText: 'Save Instagram features' }).click(); await w.settle();
  const it = JSON.parse(env.WALL.m.get('studio'))[0];
  expect(it.ig?.trial?.graduation_strategy === 'SS_PERFORMANCE' && it.ig.firstComment === 'Full song on our site: link in bio' && it.ig.collaborators?.[0] === 'bandfriend' && it.ig.alt?.[0] === 'The band in the rehearsal room', `Instagram features were not saved (${JSON.stringify(it.ig)})`);
  expect(/🧪 Trial reel \(graduates if it performs\)/.test(await page.textContent('#st-list')), 'After saving, the reel does not show the 🧪 Trial reel chip');
});

// ---------- (d) Lab smoke + Knowledge link refusal ----------
test('(d) Photo Lab smoke: drop an image, Auto, export a file', async ({ page, w }) => {
  await login(page, w);
  await page.selectOption('#lab-hires', 'orig').catch(() => {}); // the select is inside the hidden work area until a file arrives
  if (!(await page.isChecked('#lab-autodrop'))) await page.check('#lab-autodrop');
  await page.evaluate(async () => {
    const c = document.createElement('canvas'); c.width = 320; c.height = 240; const g = c.getContext('2d');
    const gr = g.createLinearGradient(0, 0, 320, 240); gr.addColorStop(0, '#202838'); gr.addColorStop(1, '#6a5030'); g.fillStyle = gr; g.fillRect(0, 0, 320, 240);
    const blob = await new Promise((ok) => c.toBlob(ok, 'image/png'));
    const dt = new DataTransfer(); dt.items.add(new File([blob], 'stage.png', { type: 'image/png' }));
    document.getElementById('lab-drop').dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true }));
  });
  await page.waitForSelector('#lab-work:not([hidden])', { timeout: 15000 });
  await page.waitForFunction(() => /Auto applied/.test(document.getElementById('lab-phase').textContent), null, { timeout: 15000 }).catch(async () => { throw new Error(`"Auto on drop" did not apply Auto (phase "${await page.textContent('#lab-phase')}", message "${await page.textContent('#lab-msg')}")`); });
  await page.click('#lab-auto');
  expect((await page.textContent('#lab-auto-out')).trim().length > 0, 'Tapping ✨ Auto shows no summary of what it changed');
  await page.selectOption('#lab-hires', 'orig'); await page.selectOption('#lab-format', 'png');
  await page.click('#lab-export');
  await page.waitForFunction(() => /^Done/.test(document.getElementById('lab-phase').textContent) || document.getElementById('lab-msg').textContent, null, { timeout: 60000 }).catch(() => {});
  const msg = await page.textContent('#lab-msg'); expect(!msg, `Lab export failed: ${msg}`);
  expect(/^blob:/.test((await page.getAttribute('#lab-download', 'href')) || ''), 'After export the Download link does not point to the file');
  expect(await page.isVisible('#lab-download'), 'The Download link is not visible after export');
});

test('(d) 🧠 Knowledge box refuses a link-only YouTube entry with a reason and keeps the fields', async ({ page, w }) => {
  await login(page, w);
  await page.fill('#kb-text', ''); await page.fill('#kb-src', 'https://www.youtube.com/watch?v=abc'); await page.click('#kb-add');
  await page.waitForFunction(() => /^Not learned: .*tactiq/.test(document.getElementById('kb-msg').textContent), null, { timeout: 10000 }).catch(() => {});
  expect(/^Not learned: .*tactiq/.test(await page.textContent('#kb-msg')), `A link-only YouTube entry gives no "paste the transcript" reason ("${await page.textContent('#kb-msg')}")`);
  expect((await page.inputValue('#kb-src')) === 'https://www.youtube.com/watch?v=abc', 'A refused link is wiped from the field');
  expect(!(await page.isDisabled('#kb-add')), 'The 🧠 Learn button stays disabled after a refusal');
  await page.fill('#kb-src', ''); await page.click('#kb-add');
  expect(/over 200 characters/.test(await page.textContent('#kb-msg')), 'An empty 🧠 Knowledge entry gives no hint');
});

// ---------- (e) layout ----------
test('(e) layout: no sideways scroll, no zero-size images/icons, no overlapping controls, touch targets >= 44 px', async ({ page, w, vp }) => {
  await seedStudio(env); // the Studio rows and Reconnect buttons are part of the layout under test
  await login(page, w);
  await openAllDetails(page, w);
  // measure from the top of the page: the sticky section menu (.jump) floats over whatever the last click scrolled to,
  // which is by design (the band can jump from anywhere); every control is still measured, in its normal place
  await page.evaluate(() => window.scrollTo(0, 0));
  const out = await page.evaluate(() => {
    const vis = (e) => { if (e.closest('[hidden]') || !e.getClientRects().length) return false; const s = getComputedStyle(e); return s.visibility !== 'hidden' && s.display !== 'none'; };
    const name = (e) => `${e.tagName.toLowerCase()}${e.id ? `#${e.id}` : ''}${!e.id && e.getAttribute('aria-label') ? `[${e.getAttribute('aria-label').slice(0, 30)}]` : ''}${!e.id && !e.getAttribute('aria-label') ? ` "${(e.textContent || e.value || '').trim().slice(0, 30)}"` : ''}`;
    const W = document.documentElement.clientWidth;
    const wide = document.documentElement.scrollWidth - W;
    const over = wide > 1 ? [...document.querySelectorAll('main *')].filter((e) => vis(e) && e.getBoundingClientRect().right > W + 1).slice(0, 6).map((e) => `${name(e)} (${Math.round(e.getBoundingClientRect().right - W)}px over)`) : [];
    const zero = [...document.querySelectorAll('main img, main svg, main video, main canvas, main picture')].filter((e) => vis(e) && (e.getBoundingClientRect().width < 1 || e.getBoundingClientRect().height < 1 || (e.tagName === 'IMG' && e.complete && e.naturalWidth === 0))).map(name);
    const ctl = [...document.querySelectorAll('#panel button, #panel a[href], #panel input:not([type=hidden]), #panel select, #panel textarea, #panel summary')].filter(vis);
    const box = (e) => { const r = e.getBoundingClientRect(); return { l: r.left + scrollX, t: r.top + scrollY, r: r.right + scrollX, b: r.bottom + scrollY, w: r.width, h: r.height }; };
    const bx = ctl.map(box), overlap = [];
    for (let i = 0; i < ctl.length; i++) for (let j = i + 1; j < ctl.length; j++) {
      const a = ctl[i], b = ctl[j]; if (a.contains(b) || b.contains(a)) continue;
      const A = bx[i], B = bx[j], ix = Math.min(A.r, B.r) - Math.max(A.l, B.l), iy = Math.min(A.b, B.b) - Math.max(A.t, B.t);
      if (ix > 2 && iy > 2) overlap.push(`${name(a)} × ${name(b)} (${Math.round(ix)}x${Math.round(iy)} px)`);
    }
    // touch targets: controls themselves; a checkbox/radio counts with its wrapping label; inline text links are exempt (WCAG 2.5.8 inline exception)
    const small = [];
    ctl.forEach((e, i) => {
      if (e.tagName === 'A' && !e.classList.contains('button') && !e.closest('nav')) return;
      const t = (e.type || '').toLowerCase();
      if (e.tagName === 'INPUT' && ['checkbox', 'radio'].includes(t)) { const l = e.closest('label'); const h = l ? l.getBoundingClientRect().height : bx[i].h; if (h < 43.5) small.push(`${name(e)} (label ${Math.round(h)}px)`); return; }
      if (e.tagName === 'INPUT' && t === 'range') { if (bx[i].h < 23.5) small.push(`${name(e)} (${Math.round(bx[i].h)}px slider)`); return; } // range: the thumb is dragged, 24 px minimum (WCAG 2.5.8)
      if (bx[i].h < 43.5 || bx[i].w < 43.5) small.push(`${name(e)} (${Math.round(bx[i].w)}x${Math.round(bx[i].h)})`);
    });
    return { wide, over, zero, overlap, small, n: ctl.length };
  });
  w.notes.push(`${vp.name}: ${out.n} visible controls measured`);
  const errs = [];
  if (out.wide > 1) errs.push(`page scrolls sideways by ${out.wide}px: ${out.over.join(', ')}`);
  if (out.zero.length) errs.push(`zero-size or broken images/icons: ${out.zero.slice(0, 8).join(', ')}`);
  if (out.overlap.length) errs.push(`${out.overlap.length} overlapping control pair(s): ${out.overlap.slice(0, 8).join('; ')}`);
  if (out.small.length) errs.push(`${out.small.length} touch target(s) under 44 px: ${out.small.slice(0, 12).join(', ')}`);
  expect(!errs.length, errs.join(' | '));
});

// ---------- pending: features from the band's spec that do not exist yet ----------
// Each one is listed in every run (never silently green). The probe returns true while the feature is still missing;
// once it appears, the run fails until a real test replaces the fixme.
test.fixme('OAuth 1-click connect for every network', [
  'one 🔗 Connect button per network (Facebook+Instagram, Threads, X, TikTok, YouTube, Bluesky) that completes the OAuth login without pasting an App ID/secret first',
  'a connected/expired badge per network right after the redirect back (/admin/?connect=…)',
  'today: only Meta and Threads have 🔗 Connect, and both need the App ID + secret pasted in the 🔑 box (400 "Could not start" otherwise)',
], (p) => p.evaluate(() => !document.querySelector('[data-connect="tiktok"], #conn-tiktok, #conn-x, #conn-youtube')));
test.fixme('Composer (one post, every network, per-network preview)', [
  'a composer with a live preview per network (character limits, crop, hashtags) and per-network caption overrides',
  'today: the Studio has one text box and platform tick boxes; no previews, no per-network caption editing in the page',
], (p) => p.evaluate(() => !document.querySelector('#composer, [data-feature="composer"]')));
test.fixme('Content calendar', [
  'a week/month calendar of queued, scheduled and published posts with drag-and-drop rescheduling',
  'today: #st-list and #promo-list are flat lists; the 📆 Season plan is text only',
], (p) => p.evaluate(() => !document.querySelector('#calendar, [data-feature="calendar"]')));
test.fixme('Media vault', [
  'a searchable library of the band\'s photos/videos/reels with tags, reuse in the composer and storage use shown',
  'today: media is picked from fan-wall posts (#st-media) or uploaded one file at a time (#st-file)',
], (p) => p.evaluate(() => !document.querySelector('#media-vault, #vault-media, [data-feature="media-vault"]')));
test.fixme('Analytics per post and per network', [
  'reach, plays, likes, comments, shares and follower change per post and per network, with a trend over time',
  'today: only the Learner\'s "learned from N posts / best hooks" line in the Autopilot status text',
], (p) => p.evaluate(() => !document.querySelector('#analytics, [data-feature="analytics"]')));

// ---------- run ----------
const browser = await chromium.launch({ args: ['--no-sandbox'] });
const lines = [], counts = { passed: 0, failed: 0, xfail: 0, pending: 0 };
const say = (s) => { lines.push(s); console.log(s); };
try {
  for (const t of tests) {
    if (only && !t.name.includes(only)) continue;
    if (t.kind === 'fixme') {
      env = makeEnv();
      const { ctx, page, w } = await session(browser, VIEWPORTS[0]);
      let still = true;
      try { await login(page, w); still = await t.stillMissing(page); } finally { w.closing = true; await ctx.close(); }
      if (still) { counts.pending++; say(`⏸️  PENDING  ${t.name}\n      missing: ${t.missing.join('\n      missing: ')}`); }
      else { counts.failed++; say(`❌ FAIL     ${t.name}: the feature now exists in the page: replace this test.fixme with a real test`); }
      continue;
    }
    for (const vp of VIEWPORTS) {
      env = makeEnv();
      const { ctx, page, w } = await session(browser, vp);
      let err = null;
      try {
        await t.fn({ page, w, vp });
        await w.settle();
        if (w.problems.length) err = new Error([...new Set(w.problems)].slice(0, 12).join(' | '));
      } catch (e) { err = e; if (w.problems.length) err.message += ` | also: ${[...new Set(w.problems)].slice(0, 6).join(' | ')}`; }
      if (w.external.size) w.notes.push(`blocked outside requests: ${[...w.external].slice(0, 5).join(', ')}`);
      const label = `${t.name} [${vp.name} ${vp.width}x${vp.height}]`;
      if (t.kind === 'fail') {
        if (err) { counts.xfail++; say(`⚠️  XFAIL    ${label}\n      (expected) ${err.message.split('\n')[0].slice(0, 300)}\n      ${t.todo}`); }
        else { counts.failed++; say(`❌ FAIL     ${label}: passed but is marked expected-to-fail: remove test.fail now that the feature works`); }
      } else if (err) {
        counts.failed++;
        const shot = path.join(reportDir, `supervisor-${slug(t.name)}-${vp.name}.png`);
        await page.screenshot({ path: shot, fullPage: true }).catch(() => {});
        say(`❌ FAIL     ${label}\n      ${err.message.split('\n')[0].slice(0, 1500)}\n      screenshot: ${path.relative(root, shot)}`);
      } else { counts.passed++; say(`✅ PASS     ${label}${w.notes.length ? `\n      note: ${w.notes.join('\n      note: ')}` : ''}`); }
      w.closing = true; await ctx.close();
    }
  }
} finally { await browser.close(); server.close(); globalThis.fetch = realFetch; }
say(`\nHive supervisor: ${counts.passed} passed, ${counts.failed} failed, ${counts.xfail} expected-to-fail (open features), ${counts.pending} pending (features not built yet)`);
fs.writeFileSync(path.join(reportDir, 'hive-supervisor.md'), `# Hive supervisor suite\n\n\`\`\`\n${lines.join('\n')}\n\`\`\`\n`);
process.exitCode = counts.failed ? 1 : 0;
