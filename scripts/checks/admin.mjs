// Admin page, tested for real: a browser opens /admin/ against the REAL worker code (running here on simulated
// Cloudflare storage), logs in, opens every section and uses the newest features. Catches what unit tests cannot:
// a button wired to an element that does not exist, an endpoint the page calls but the worker does not have,
// a script error that silently kills half the page.
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { chromium } from 'playwright';
import { result, root, dist, requireDist } from './lib.mjs';
import { makeEnv, ADMIN_KEY } from './mock-cf.mjs';

const r = result('admin', 'Admin page: logs in, every section opens, no script errors, no missing endpoints');
requireDist(r);

// ---------- 1) static: every element the scripts reach for exists in the page ----------
for (const [js, html] of [['public/admin/admin.js', 'public/admin/index.html'], ['public/admin/reel.js', 'public/admin/index.html'], ['public/admin/lab.js', 'public/admin/index.html'], ['public/admin/templates.js', 'public/admin/index.html'], ['public/tools/clipper/clipper.js', 'public/tools/clipper/index.html']]) {
  const code = fs.readFileSync(path.join(root, js), 'utf8'), page = fs.readFileSync(path.join(root, html), 'utf8');
  const ids = new Set([...page.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]));
  const used = new Set([...code.matchAll(/(?:\$|getElementById)\('([A-Za-z0-9_-]+)'\)/g)].map((m) => m[1]));
  // ids built at runtime (e.g. 'st' + i) and elements the script creates itself are not in the static HTML
  const made = new Set([...code.matchAll(/\.id\s*=\s*'([^']+)'/g)].map((m) => m[1]));
  for (const id of used) if (!ids.has(id) && !made.has(id)) r.error(`${js} uses #${id}, which is not in ${html}`, 'Add the element to the HTML or remove the code: one missing element stops the whole script.');
}

// ---------- 1b) admin cores (templates, Lyric Studio): unit + property tests (fast-check) + coverage floor ----------
{
  const files = ['tests/templates.test.mjs', 'tests/lyric.test.mjs', 'tests/templates.prop.mjs', 'tests/media-store.test.mjs', 'tests/viral.test.mjs', 'tests/menu.test.mjs', 'tests/connections.test.mjs'];
  const t = spawnSync(process.execPath, ['--test', '--experimental-test-coverage', '--test-coverage-include=public/admin/*-core.mjs',
    '--test-coverage-lines=90', '--test-coverage-branches=80', '--test-coverage-functions=90', ...files], { cwd: root, encoding: 'utf8' });
  const out = t.stdout + t.stderr;
  if (t.status !== 0) r.error(`Admin cores: ${out.split('\n').filter((l) => /BAD|counterexample|threshold|not ok|Error/.test(l)).slice(0, 5).join(' | ') || 'tests failed'}`, 'Run the node test files named here and fix public/admin/*-core.mjs (a coverage drop means new code without tests).');
  const cov = out.match(/all files\s*\|\s*([\d.]+)\s*\|\s*([\d.]+)\s*\|\s*([\d.]+)/);
  r.note(`Admin cores: unit + property tests ${t.status === 0 ? 'passed' : 'FAILED'}${cov ? `, coverage lines ${cov[1]} % · branches ${cov[2]} % · functions ${cov[3]} %` : ''}.`);
}

// ---------- 1c) visual regression: each studio at 375 / 390 / 1440 px against tests/visual (pixelmatch) ----------
// Separate process (own server + browser). After an INTENDED look change: run
// `node scripts/tools/admin-shots.mjs reports/admin-shots --update tests/visual`, look at the new images, commit them.
if (fs.existsSync(path.join(root, 'tests/visual')) && fs.existsSync(path.join(dist, 'admin/index.html'))) {
  const v = spawnSync(process.execPath, ['--no-warnings', 'scripts/tools/admin-shots.mjs', 'reports/admin-shots', '--compare', 'tests/visual'], { cwd: root, encoding: 'utf8', timeout: 180000 });
  let rep = null; try { rep = JSON.parse(v.stdout.slice(v.stdout.indexOf('{'))); } catch { /* reported below */ }
  const vis = rep?.visual || [], bad = vis.filter((x) => x.fail);
  if (v.status !== 0 || !vis.length) r.error(`Visual regression: ${bad.map((x) => `${x.f} ${x.fail}`).slice(0, 4).join(' | ') || (v.stderr || 'no report').slice(0, 300)}`, 'Open the *-diff.png in reports/admin-shots. A bug: fix the CSS/HTML. An intended change: re-run admin-shots with --update tests/visual after checking the images.');
  r.note(`Visual regression: ${vis.length - bad.length}/${vis.length} studio screenshots match tests/visual.`);
}

// ---------- 2) live: the real worker behind a local server ----------
const realFetch = globalThis.fetch;
globalThis.fetch = async (u, o) => (/^https?:\/\/(127\.0\.0\.1|localhost)/.test(String(u)) ? realFetch(u, o) : Response.json({})); // nothing leaves this machine
const index = await import(path.join(root, 'worker/index.js'));
const env = makeEnv();
const server = http.createServer(async (q, res) => {
  try {
    const chunks = []; for await (const c of q) chunks.push(c);
    const body = chunks.length ? Buffer.concat(chunks) : undefined;
    const headers = new Headers(); for (const [k, v] of Object.entries(q.headers)) if (typeof v === 'string') headers.set(k, v);
    headers.set('CF-Connecting-IP', '10.9.9.9');
    const out = await index.default.fetch(new Request(`http://127.0.0.1:${server.address().port}${q.url}`, { method: q.method, headers, body: ['GET', 'HEAD'].includes(q.method) ? undefined : body }), env, { waitUntil: (p) => { Promise.resolve(p).catch(() => {}); } });
    res.writeHead(out.status, Object.fromEntries(out.headers)); res.end(Buffer.from(await out.arrayBuffer()));
  } catch (e) { res.writeHead(500); res.end(String(e?.stack || e)); }
});
await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
const base = `http://127.0.0.1:${server.address().port}`;

const browser = await chromium.launch({ args: ['--no-sandbox'] });
try {
  const page = await browser.newPage({ viewport: { width: 420, height: 900 } });
  const problems = [];
  page.on('pageerror', (e) => problems.push(`script error: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) problems.push(`console error: ${m.text().slice(0, 200)}`); });
  page.on('response', (resp) => { const u = new URL(resp.url()); if (u.origin === base && u.pathname.startsWith('/api/') && (resp.status() === 404 || resp.status() >= 500)) problems.push(`${resp.request().method()} ${u.pathname} answered ${resp.status()}`); });
  page.on('dialog', (d) => d.dismiss().catch(() => {}));
  const settle = () => page.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {});

  await page.goto(`${base}/admin/`);
  // wrong key first: must be refused with a message, panel stays closed
  await page.fill('#key', 'wrong-key'); await page.click('#enter');
  await page.waitForFunction(() => document.getElementById('login-msg').textContent.length > 0, null, { timeout: 10000 }).catch(() => r.error('A wrong admin key gives no message', 'Check the login code in public/admin/admin.js.'));
  if (!(await page.locator('#panel').isHidden())) r.error('A wrong admin key opens the admin panel', 'adminGate in worker/wall.js must refuse it.');
  await page.fill('#key', ADMIN_KEY); await page.check('#remember'); await page.click('#enter');
  await page.waitForSelector('#panel:not([hidden])', { timeout: 15000 }).catch(() => r.error('Login with the right key does not open the admin panel', 'Check /api/wall/admin/check and the login code.'));
  await settle();

  // 🧭 decluttered menu: opens on one category with folded cards; search finds tools by plain words; a link opens its card
  {
    const m = await page.evaluate(() => ({ api: !!window.AdminMenu, cards: document.querySelectorAll('.adm-card').length, shown: [...document.querySelectorAll('.adm-card')].filter((c) => !c.hidden).length, open: [...document.querySelectorAll('.adm-body')].filter((b) => !b.hidden).length, tabs: document.querySelectorAll('.adm-tab').length, h: document.documentElement.scrollHeight }));
    if (!m.api || m.cards < 25 || m.tabs !== 6) r.error(`Admin menu: ${m.cards} cards, ${m.tabs} tabs`, 'Check public/admin/menu.js / menu-core.mjs.');
    if (m.shown >= m.cards / 2) r.error(`Admin menu: ${m.shown} of ${m.cards} cards shown at start (one category should be)`, 'Check show() in menu.js.');
    await page.fill('#adm-search', 'lyrics karaoke'); await page.waitForTimeout(300);
    const hits = await page.evaluate(() => [...document.querySelectorAll('.adm-card')].filter((c) => !c.hidden).map((c) => c.dataset.sec));
    if (!hits.includes('reel')) r.error(`Admin search "lyrics karaoke" shows [${hits.join(', ')}], not the Hook Reel studio`, 'Check search() and the aliases in menu-core.mjs.');
    await page.fill('#adm-search', 'token'); await page.waitForTimeout(300);
    if (!(await page.evaluate(() => !document.querySelector('.adm-card[data-sec="keys"]').hidden))) r.error('Admin search "token" does not find Connections and keys', 'Check the aliases in menu-core.mjs.');
    await page.fill('#adm-search', ''); await page.waitForTimeout(200);
    await page.click('#studio-dock a[href="#studio"]'); await page.waitForTimeout(300);
    if (!(await page.evaluate(() => { const c = document.querySelector('.adm-card[data-sec="studio"]'); return !c.hidden && !c.querySelector('.adm-body').hidden; }))) r.error('The dock link to the Studio does not open its card', 'Check reveal() in menu.js.');
    const small = await page.evaluate(() => [...document.querySelectorAll('.adm-tab, .adm-toggle, #adm-search')].filter((b) => b.offsetParent !== null && b.getBoundingClientRect().height < 44).length); // folded / hidden cards measure 0: only visible controls count
    if (small) r.error(`Admin menu: ${small} control(s) under 44 px`, 'Check .adm-tab / .adm-toggle in admin.css.');
    r.note(`Admin menu: ${m.cards} tools in 5 categories, ${m.shown} shown at start, page ${m.h} px folded; search and dock links open the right card.`);
    await page.evaluate(() => window.AdminMenu.openAll()); // the rest of this check uses every section
  }
  // AS-1 phone dock: visible at phone width, every link ≥ 44 px and pointing at a section that exists
  const dock = await page.evaluate(() => { const d = document.getElementById('studio-dock'); if (!d) return null; const links = [...d.querySelectorAll('a')];
    return { shown: getComputedStyle(d).display !== 'none', links: links.length, small: links.filter((a) => a.getBoundingClientRect().height < 44).length, dead: links.filter((a) => !document.querySelector(a.getAttribute('href'))).map((a) => a.getAttribute('href')) }; });
  if (!dock || !dock.shown || dock.links < 5) r.error('The phone studio dock is missing or hidden at phone width', 'Check #studio-dock in index.html and .dock in admin.css.');
  else { if (dock.small) r.error(`Studio dock: ${dock.small} link(s) under 44 px`, 'Check .dock a in admin.css.'); if (dock.dead.length) r.error(`Studio dock links to missing sections: ${dock.dead.join(', ')}`, 'Give those h2s their id in index.html.'); }
  // AS-3 music templates: build the hook-first template from a photo, save it, and the server accepts it
  {
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
    await page.waitForFunction(() => document.querySelectorAll('#tp-song option').length >= 2 && document.querySelectorAll('#tp-list button').length >= 15, null, { timeout: 10000 })
      .catch(() => r.error('Music templates: the 15 templates or the band songs did not load', 'Check templates.js and /tools/clipper/hooks.json.'));
    await page.selectOption('#tp-song', 'killer-maze').catch(() => {});
    await page.setInputFiles('#tp-files', [{ name: 'promo.png', mimeType: 'image/png', buffer: png }]);
    await page.click('#tp-build');
    await page.waitForFunction(() => /^Built 1 timeline/.test(document.getElementById('tp-msg').textContent) && document.querySelectorAll('#tp-out .tp-shots li').length > 3, null, { timeout: 10000 })
      .catch(async () => r.error(`Music templates: Build did not produce a storyboard (${await page.textContent('#tp-msg')})`, 'Check templates.js / templates-core.mjs.'));
    const viral = await page.textContent('#tp-out .tp-viral').catch(() => '');
    if (!/Viral check 10\/10/.test(viral || '')) r.error(`Music templates: the built reel scores "${viral}" on the viral check, want 10/10`, 'Check viral-core.mjs and the template recipe.');
    await page.click('#tp-save');
    await page.waitForFunction(() => /Saved in the hive/.test(document.getElementById('tp-msg').textContent), null, { timeout: 10000 })
      .catch(async () => r.error(`Music templates: saving was refused (${await page.textContent('#tp-msg')})`, 'The timeline must pass worker/timeline.js validate() via POST /api/fans/admin/timeline.'));
    // handoff to the Hook Reel studio: every template shot arrives with its exact length, plus the lyric lines and the window
    const shots = await page.locator('#tp-out .tp-shots li').count();
    await page.click('#tp-reel');
    const got = await page.evaluate(() => ({ items: document.querySelectorAll('#rl-list li').length, lyr: document.getElementById('rl-lyrics').value.split('\n').filter(Boolean).length, len: +document.getElementById('rl-len').value, fmt: document.getElementById('rl-format').value, msg: document.getElementById('tp-msg').textContent }));
    if (got.items !== shots) r.error(`Music templates → Hook Reel: ${got.items} clips arrived for ${shots} template shots (${got.msg})`, 'Check toReel in templates.js and HookReel.load in reel.js.');
    if (!got.lyr) r.error('Music templates → Hook Reel: the lyric lines did not arrive', 'Check toReel lyrics in templates.js.');
    if (!(got.len >= 8 && got.len <= 10) || got.fmt !== '9:16') r.error(`Music templates → Hook Reel: window ${got.len} s / format ${got.fmt} (expected ~9 s, 9:16 for hook-first)`, 'Check toReel in templates.js.');
  }
  // 🔌 Connections hub: one honest row per platform (7), loaded after login
  {
    await page.waitForFunction(() => document.querySelectorAll('#hub-list .conn-row').length === 7 && /of 7 platforms/.test(document.getElementById('hub-msg').textContent), null, { timeout: 10000 })
      .catch(async () => r.error(`Connections hub: ${await page.locator('#hub-list .conn-row').count()} rows, "${await page.textContent('#hub-msg')}"`, 'Check public/admin/connections.js.'));
    const tk = await page.evaluate(() => document.querySelector('#hub-list [data-platform="tiktok"]')?.textContent || '');
    if (!/Not connected/.test(tk)) r.error(`Connections hub: TikTok row says "${tk.slice(0, 80)}" (it must not claim posting before the hive connector exists)`, 'Check rowState() in connections.js.');
  }
  // E0 gallery bridge: no media input may open Android's raw file explorer; the tray caches, numbers and hands over picks;
  // the AI-Hive share target stores shared files and reopens the page with them picked.
  await gallery(page, base);
  // 🎤 Lyric Studio (AS-4): .lrc import shifted to the window, ±50 ms nudge, off-sheet warning, tap-to-time on the real player
  {
    const L = async (sel) => page.locator(sel);
    if (!(await (await L('#ls-box')).count())) r.error('Lyric Studio: the panel is missing under the Hook Reel lyrics', 'Check public/admin/lyric-studio.js.');
    else {
      await page.selectOption('#rl-song', 'killer-maze').catch(() => {});
      await page.fill('#rl-lyrics', '[00:01.00]Not a line of ours\n[00:02.50]Another invented line');
      await page.evaluate(() => { document.getElementById('rl-start').value = '0'; });
      await page.click('#ls-import');
      const rows = await page.inputValue('#rl-lyrics');
      if (!/^1\.00 \| Not a line of ours\n2\.50 \| Another invented line$/.test(rows)) r.error(`Lyric Studio: .lrc import gave "${rows.slice(0, 80)}"`, 'Check the import in lyric-studio.js / fromLrc.');
      await page.evaluate(() => { const t = document.getElementById('rl-lyrics'); t.focus(); t.setSelectionRange(0, 0); });
      await page.click('#ls-plus');
      if (!(await page.inputValue('#rl-lyrics')).startsWith('1.05 | ')) r.error(`Lyric Studio: +50 ms did not move line 1 (${(await page.inputValue('#rl-lyrics')).slice(0, 30)})`, 'Check nudgeBy() in lyric-studio.js.');
      const warn = await page.textContent('#ls-warn');
      if (!/Not on the band's sheet/.test(warn || '')) r.error('Lyric Studio: invented lines were not flagged as off-sheet', 'Check refresh() and window.HookReelHooks.');
      // tap-to-time on a real sound: a generated 4 s tone (the gallery's bank sound is gone after the share-test reload)
      const tone = path.join(os.tmpdir(), 'bd316-lyric-tone.wav');
      if (spawnSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'sine=f=220:d=4', tone]).status === 0) await page.setInputFiles('#rl-audio', tone);
      if (await page.evaluate(() => !!document.getElementById('rl-audio').files[0])) {
        await page.fill('#rl-lyrics', 'Line one\nLine two');
        await page.click('#ls-tap-start');
        const started = await page.waitForFunction(() => !document.getElementById('rl-player').paused, null, { timeout: 5000 }).then(() => true).catch(() => false);
        if (!started) r.note('Lyric Studio: this headless browser would not play the sound, so tap-to-time was not exercised.');
        else {
          await page.waitForTimeout(400); await page.dispatchEvent('#ls-tap', 'pointerdown');
          await page.waitForTimeout(400); await page.dispatchEvent('#ls-tap', 'pointerdown');
          const tapped = (await page.inputValue('#rl-lyrics')).split('\n').map((x) => +x.split('|')[0]);
          if (!(tapped.length === 2 && tapped[0] > 0.1 && tapped[1] > tapped[0] + 0.2)) r.error(`Lyric Studio: tap-to-time gave ${tapped.join(', ')}`, 'Check tap() / stopTap() in lyric-studio.js.');
          else r.note(`Lyric Studio: .lrc import, nudge, off-sheet warning and tap-to-time (${tapped.join(' s, ')} s) work.`);
        }
      }
      await page.fill('#rl-lyrics', '');
    }
  }
  // open every collapsible section (each one loads its data when opened)
  const n = await page.locator('#panel details').count();
  await page.evaluate(() => document.querySelectorAll('#panel details').forEach((d) => { d.open = true; }));
  await settle();

  // 🤖 Claude desk: a job appears, and is still there after a reload (it must load at login)
  await page.fill('#cd-text', 'Test job for Claude from the admin check'); await page.click('#cd-add');
  await page.waitForFunction(() => document.getElementById('cd-list').textContent.includes('Test job for Claude'), null, { timeout: 10000 }).catch(() => r.error('A job written on the Claude desk does not appear in the list', 'Check loadDesk in admin.js and /api/fans/admin/claude-desk.'));
  await page.waitForFunction(() => /^\d+ of \d{3} free resources/.test(document.getElementById('cy-count').textContent), null, { timeout: 10000 }).catch(() => r.error('The 🕊️ Holy Ghost cyber-security library does not load', 'postbuild copies .claude/shield/cyber-resources.json to dist/admin/data/; loadCyber in admin.js reads it.'));
  await page.fill('#cy-q', 'MCP');
  await page.waitForFunction(() => { const n = document.querySelectorAll('#cy-list li').length; return n > 0 && n < 100 && [...document.querySelectorAll('#cy-list a')].every((a) => a.rel.includes('noopener') && a.href.startsWith('https://')); }, null, { timeout: 5000 }).catch(() => r.error('Searching the cyber-security library for "MCP" does not narrow the list to safe https links', 'Check showCyber in admin.js.'));
  await page.fill('#cy-q', '');
  await page.waitForFunction(() => /Live version: \w+/.test(document.getElementById('live-ver').textContent), null, { timeout: 10000 }).catch(() => r.error('The admin page does not show which version is live', 'postbuild must write dist/version.json and admin.js must read it.'));
  // 🧠 AI switchboard: status lists the providers; asking gives an answer and names the provider
  await page.waitForFunction(() => /Cloudflare Workers AI/.test(document.getElementById('ai-list').textContent), null, { timeout: 10000 }).catch(() => r.error('The AI switchboard status does not load', 'Check aiShow in admin.js and /api/fans/admin/ai-status.'));
  await page.fill('#ai-q', 'Write one hook'); await page.click('#ai-go');
  await page.waitForFunction(() => document.getElementById('ai-a').textContent.includes('Banana') && /Answered by: cf/.test(document.getElementById('ai-by').textContent), null, { timeout: 15000 }).catch(() => r.error('Asking the AI from the admin page gives no answer', 'Check /api/fans/admin/ai-ask and the #ai-go handler.'));
  // 🔑 key box: an empty key is refused with a message (and nothing crashes)
  await page.selectOption('#key-plat', 'groq'); await page.fill('#key-val', ''); await page.click('#key-save');
  await page.waitForFunction(() => document.getElementById('key-msg').textContent.startsWith('❌'), null, { timeout: 10000 }).catch(() => r.error('Saving an empty key shows no error', 'Check the key box handler.'));
  // 🧠 Knowledge: a link alone is accepted (no transcript); a YouTube link is refused with the transcript hint, the
  // fields stay filled; the add button is a real touch target
  await page.fill('#kb-text', ''); await page.fill('#kb-src', 'https://www.youtube.com/watch?v=abc'); await page.click('#kb-add');
  await page.waitForFunction(() => /^Not learned: .*tactiq/.test(document.getElementById('kb-msg').textContent), null, { timeout: 10000 }).catch(() => r.error('A link-only YouTube entry in 🧠 Knowledge gives no "paste the transcript" reason', 'Check the kb-add handler in admin.js and readLink in worker/linkreader.js.'));
  if ((await page.inputValue('#kb-src')) !== 'https://www.youtube.com/watch?v=abc') r.error('A refused 🧠 Knowledge link is wiped from the field', 'Keep the fields filled when d.link.ok is false.');
  if (((await page.locator('#kb-add').boundingBox())?.height ?? 0) < 44) r.error('The 🧠 Learn button is smaller than 44 px', 'Keep it a .ghost button (min-block-size: 44px).');
  await page.fill('#kb-src', ''); await page.click('#kb-add');
  await page.waitForFunction(() => /over 200 characters/.test(document.getElementById('kb-msg').textContent), null, { timeout: 5000 }).catch(() => r.error('An empty 🧠 Knowledge entry gives no hint', 'Check the kb-add handler in admin.js.'));
  await settle();

  await page.reload(); await page.waitForSelector('#panel:not([hidden])', { timeout: 15000 }).catch(() => r.error('“Remember” does not log in again after a reload', 'Check the localStorage login in admin.js.'));
  await page.evaluate(() => window.AdminMenu?.openAll()); // folded cards: open every section for the test
  await settle();
  if (!(await page.locator('#cd-list').textContent()).includes('Test job for Claude')) r.error('The Claude desk is empty after a reload: jobs are only shown after adding one', 'Call loadDesk() at login in admin.js.');

  // every button is reachable: none is covered by a broken layout at phone width (zero-size visible buttons)
  const dead = await page.evaluate(() => [...document.querySelectorAll('#panel button')].filter((b) => !b.closest('[hidden]') && b.offsetParent !== null && (b.offsetWidth < 8 || b.offsetHeight < 8)).map((b) => b.id || b.textContent.slice(0, 20)));
  if (dead.length) r.error(`Buttons with no size on a phone screen: ${dead.join(', ')}`, 'Fix the layout in public/admin/.');
  const wide = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  if (wide > 4) {
    const who = await page.evaluate(() => { const w = document.documentElement.clientWidth; return [...document.querySelectorAll('#panel *')].filter((e) => e.offsetParent !== null && e.getBoundingClientRect().right > w + 2).slice(0, 6).map((e) => `${e.tagName.toLowerCase()}${e.id ? '#' + e.id : ''}${e.className ? '.' + String(e.className).split(' ')[0] : ''} (${Math.round(e.getBoundingClientRect().right - w)}px over)`); });
    r.error(`The admin page scrolls sideways on a phone (${wide}px too wide): ${who.join(', ')}`, 'Make that element wrap or shrink in public/admin/.');
  }

  // 🎬 Hook Reel studio: a real render with ffmpeg.wasm, under the live site's Content-Security-Policy headers
  // (this local server sends none, so they are read from dist/_headers and added here: the admin page gets the
  // site-wide policy, the engine files under /tools/clipper/ get the Clipper's own one, as on Cloudflare).
  await hookReel(browser, problems);
  // 🎨 Photo & Video Lab: Auto, prompt box, photo export (also hi-res), a video through Auto + export, same CSP
  await photoLab(browser, problems);

  for (const p of [...new Set(problems)].slice(0, 15)) r.error(p, 'Open /admin/ with the browser console and fix the cause.');
  r.note(`Logged in, opened ${n} sections, used the Claude desk, the AI box and the key box; ${problems.length} problem(s).`);
} finally { await browser.close(); server.close(); globalThis.fetch = realFetch; }
r.finish();

async function hookReel(browser, problems) {
  const sh = (args) => spawnSync('ffmpeg', ['-v', 'error', '-y', ...args], { encoding: 'utf8' });
  if (spawnSync('ffmpeg', ['-version']).status !== 0) { r.note('Hook Reel studio: ffmpeg is not installed here, so the render test was skipped.'); return; }
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'hookreel-'));
  const vid = path.join(tmp, 'clip.mp4'), img = path.join(tmp, 'photo.png'), snd = path.join(tmp, 'song.flac');
  sh(['-f', 'lavfi', '-i', 'color=c=0x223355:s=640x360:r=30:d=3', // no yellow in the footage: yellow pixels later = the lyric line
     '-f', 'lavfi', '-i', 'sine=f=330:d=3', '-c:v', 'libx264', '-preset', 'ultrafast', '-c:a', 'aac', '-shortest', vid]);
  sh(['-f', 'lavfi', '-i', 'color=c=0x335522:s=800x600', '-frames:v', '1', img]);
  sh(['-f', 'lavfi', '-i', 'sine=f=220:d=70', '-ar', '22050', '-ac', '1', snd]); // a "master" long enough for the Killer Maze hook (55.9 s)
  const headers = fs.readFileSync(path.join(dist, '_headers'), 'utf8');
  const cspAt = (block) => (new RegExp(`^${block.replace(/[*/]/g, '\\$&')}\\n(?:[ \\t]+.*\\n)*?[ \\t]+Content-Security-Policy: (.+)$`, 'm').exec(headers) || [])[1];
  const siteCsp = cspAt('/*'), clipCsp = cspAt('/tools/clipper/*');
  if (!siteCsp || !clipCsp) r.error('Could not read the Content-Security-Policy lines from dist/_headers', 'The Hook Reel test needs them to behave like the live site.');
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  try {
    await ctx.route(`${base}/**`, async (route) => {
      const resp = await route.fetch(); const p = new URL(route.request().url()).pathname;
      const h = { ...resp.headers() }; const csp = p.startsWith('/tools/clipper/') ? clipCsp : p.startsWith('/admin/') ? cspAt('/admin/*') || siteCsp : siteCsp; if (csp) h['content-security-policy'] = csp;
      await route.fulfill({ response: resp, headers: h });
    });
    await ctx.addInitScript((k) => { try { localStorage.setItem('bd316-admin', k); } catch { /* none */ } }, ADMIN_KEY);
    const page = await ctx.newPage();
    page.on('pageerror', (e) => problems.push(`Hook Reel: script error: ${e.message}`));
    page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) problems.push(`Hook Reel: console error: ${m.text().slice(0, 200)}`); });
    await page.goto(`${base}/admin/`);
    await page.waitForSelector('#panel:not([hidden])', { timeout: 15000 });
    await page.evaluate(() => window.AdminMenu?.openAll()); // folded cards: open every section for the test
    await page.waitForFunction(() => document.querySelectorAll('#rl-song option').length >= 5 && document.querySelectorAll('#rl-look option').length >= 6, null, { timeout: 10000 })
      .catch(() => r.error('Hook Reel studio: the band song hooks or the colour grades did not load', 'Check /tools/clipper/hooks.json, /tools/clipper/looks.js and reel.js.'));
    await page.setInputFiles('#rl-files', [vid, img]);
    if ((await page.locator('#rl-list li').count()) !== 2) r.error('Hook Reel studio: adding a video and a photo does not list 2 clips', 'Check addFiles in public/admin/reel.js.');
    await page.click('#rl-list li:nth-child(2) button[aria-label^="Move clip 2 up"]'); // photo first
    const layout = await page.evaluate(() => ({ wide: document.documentElement.scrollWidth - document.documentElement.clientWidth, small: [...document.querySelectorAll('#rl-box button, #rl-box select, #rl-box input:not([type=checkbox]):not([type=range]):not(.sr-file), label[for=rl-files]')].filter((e) => e.offsetParent !== null && e.getBoundingClientRect().height < 43.5).map((e) => e.id || e.getAttribute('aria-label') || e.tagName) }));
    if (layout.wide > 4) r.error(`Hook Reel studio: the page scrolls sideways on a phone with clips listed (${layout.wide}px)`, 'Fix .rl-item in public/admin/admin.css.');
    if (layout.small.length) r.error(`Hook Reel studio: touch targets under 44 px: ${layout.small.slice(0, 6).join(', ')}`, 'Give them min-block-size: 44px in admin.css.');
    if (!/photo/.test(await page.textContent('#rl-list li:first-child .rl-name'))) r.error('Hook Reel studio: ▲ does not move a clip up', 'Check move() in reel.js.');
    await page.setInputFiles('#rl-audio', snd);
    await page.selectOption('#rl-song', 'killer-maze'); await page.check('#rl-loop');
    const lyr = await page.inputValue('#rl-lyrics'), look = await page.inputValue('#rl-look'), len = +(await page.inputValue('#rl-len')), start = +(await page.inputValue('#rl-start'));
    if (!/Cutting winds approaching/.test(lyr) || look !== 'killer-maze' || Math.abs(len - 9.2) > 0.01 || Math.abs(start - 55.9) > 0.01) r.error(`Hook Reel studio: picking Killer Maze (short loop) gave start ${start}, length ${len}, look ${look}, lyrics "${lyr.slice(0, 40)}"`, 'applySong in reel.js must use loopAt/loopDur, the lines and the song look.');
    await page.fill('#rl-hook', 'Wait for the chorus');
    // AS-4: the lyric motion picker offers 5 styles; this render uses the motion named in BD316_RL_MOTION (default typewriter)
    const motions = await page.$$eval('#rl-motion option', (o) => o.map((x) => x.value));
    if (motions.join() !== 'fade,karaoke,pop,typewriter,bounce') r.error(`Hook Reel studio: lyric motion options are [${motions}]`, 'Check #rl-motion in public/admin/index.html.');
    await page.selectOption('#rl-motion', process.env.BD316_RL_MOTION || 'typewriter');
    const t0 = Date.now();
    await page.click('#rl-render');
    await page.waitForFunction(() => /^Done/.test(document.getElementById('rl-phase').textContent) || document.getElementById('rl-msg').textContent, null, { timeout: 360000 }).catch(() => {});
    const err = await page.textContent('#rl-msg');
    if (err) { r.error(`Hook Reel studio: the render failed: ${err}`, 'Open /admin/, make a reel with the console open and fix the cause in reel.js.'); return; }
    await page.waitForFunction(() => { const v = document.getElementById('rl-out'); return v.readyState >= 1 && v.duration > 0; }, null, { timeout: 15000 }).catch(() => {});
    const out = await page.evaluate(async () => {
      const v = document.getElementById('rl-out');
      const res = { dur: v.duration, w: v.videoWidth, h: v.videoHeight, href: document.getElementById('rl-download').getAttribute('href') };
      // the first lyric line (0.8 s to 4.9 s) must be on screen at 2 s, in the lemon yellow, low in the frame
      await new Promise((ok) => { v.onseeked = ok; v.currentTime = 2; setTimeout(ok, 4000); });
      const c = document.createElement('canvas'); c.width = v.videoWidth; c.height = v.videoHeight; const g = c.getContext('2d'); g.drawImage(v, 0, 0);
      const d = g.getImageData(0, Math.round(c.height * 0.55), c.width, Math.round(c.height * 0.25)).data; let yellow = 0;
      for (let i = 0; i < d.length; i += 4) if (d[i] > 190 && d[i + 1] > 190 && d[i + 2] < 120) yellow++;
      res.yellow = yellow; return res;
    });
    r.note(`Hook Reel studio (${process.env.BD316_RL_MOTION || 'typewriter'} lyrics): rendered ${out.dur?.toFixed(2)} s at ${out.w}x${out.h} in ${Math.round((Date.now() - t0) / 1000)} s, ${out.yellow} lyric-yellow pixels at 2 s.`);
    if (!(out.dur > 0)) r.error('Hook Reel studio: the finished reel has no duration', 'Check the ffmpeg arguments in reel.js.');
    else if (Math.abs(out.dur - 9.2) > 0.3) r.error(`Hook Reel studio: the reel is ${out.dur.toFixed(2)} s long, not the 9.2 s short loop`, 'Check -t and the clip timing in reel.js.');
    if (out.w !== 720 || out.h !== 1280) r.error(`Hook Reel studio: the reel is ${out.w}x${out.h}, not 720x1280 (9:16, fast)`, 'Check FORMATS in reel.js.');
    if (!(out.yellow > 300)) r.error('Hook Reel studio: no yellow lyric line on screen at 2 s', 'Check the lyric overlays in reel.js.');
    if (!/^blob:/.test(out.href || '')) r.error('Hook Reel studio: the Download link does not point to the finished reel', 'Set #rl-download href in reel.js.');
    // 🧩 template → Hook Reel → MP4: the hook-first template rendered end to end has the template's exact length
    await page.setInputFiles('#tp-files', [vid, img]);
    await page.selectOption('#tp-song', 'killer-maze');
    await page.click('#tp-build');
    await page.waitForFunction(() => /^Built 1 timeline/.test(document.getElementById('tp-msg').textContent), null, { timeout: 10000 });
    const want = await page.evaluate(() => +(/· ([\d.]+) s ·/.exec(document.querySelector('#tp-out .tp-card p').textContent) || [])[1]);
    await page.click('#tp-reel');
    const prevSrc = await page.evaluate(() => document.getElementById('rl-out').currentSrc || document.getElementById('rl-out').src);
    const t1 = Date.now();
    await page.click('#rl-render');
    // wait for a NEW finished video (the previous render's "Done" and video are still on the page)
    await page.waitForFunction((prev) => { const v = document.getElementById('rl-out'); return ((v.currentSrc || v.src) !== prev && v.readyState >= 1 && v.duration > 0) || /fail|error|❌/i.test(document.getElementById('rl-msg').textContent); }, prevSrc, { timeout: 360000 })
      .catch(async () => r.error(`Music template → MP4: no new render finished (${await page.textContent('#rl-msg')})`, 'Check HookReel.load and the Make the reel button in reel.js.'));
    const tdur = await page.evaluate(() => document.getElementById('rl-out').duration);
    r.note(`Music template → MP4: hook-first rendered ${tdur?.toFixed(2)} s (template ${want} s) in ${Math.round((Date.now() - t1) / 1000)} s.`);
    if (!(Math.abs(tdur - want) <= 0.3)) r.error(`Music template → MP4: the render is ${tdur?.toFixed(2)} s, the template is ${want} s`, 'Check HookReel.load (exact shot lengths) in reel.js and toReel in templates.js.');
  } catch (e) {
    r.error(`Hook Reel studio test crashed: ${String(e?.message || e).slice(0, 200)}`, 'Run npm run check:admin and fix the cause.');
  } finally { await ctx.close(); fs.rmSync(tmp, { recursive: true, force: true }); }
}

// ✨ Hi-res (AI) on a generated 64x48 photo: the AI result must be exactly 4x, clearly different from a plain
// high-quality (bicubic-like) 4x of the same pixels but close to it in colour, and the 2x export must be fitted from it.
async function labAi(page, width, withStop) {
  const where = `Photo Lab AI hi-res (${width} px)`;
  const png = (w, h) => page.evaluate(async ([w2, h2]) => {
    const c = document.createElement('canvas'); c.width = w2; c.height = h2; const g = c.getContext('2d');
    g.fillStyle = '#20304a'; g.fillRect(0, 0, w2, h2); g.fillStyle = '#ffd166'; g.font = 'bold 18px sans-serif'; g.fillText('BD316', 4, 22);
    g.fillStyle = '#e5383b'; for (let x = 0; x < w2; x += 6) g.fillRect(x, 30, 3, Math.max(4, h2 - 34));
    const b = await new Promise((ok) => c.toBlob(ok, 'image/png')); return [...new Uint8Array(await b.arrayBuffer())];
  }, [w, h]);
  const open = async (bytes, name) => { await page.setInputFiles('#lab-file', { name, mimeType: 'image/png', buffer: Buffer.from(bytes) }); await page.waitForSelector('#lab-sr-box:not([hidden])', { timeout: 15000 }); await page.selectOption('#lab-hires', '2x'); await page.selectOption('#lab-format', 'png'); };
  const settled = () => page.waitForFunction(() => /^(Done|Stopped)/.test(document.getElementById('lab-phase').textContent) || document.getElementById('lab-msg').textContent, null, { timeout: 180000 }).catch(() => {});
  await page.uncheck('#lab-autodrop');
  if (withStop) { // Stop in the middle of a 9-tile run: stopped cleanly, no error, nothing kept
    await open(await png(256, 192), 'stop.png');
    await page.click('#lab-sr');
    await page.waitForFunction(() => /tile \d+ of/.test(document.getElementById('lab-phase').textContent), null, { timeout: 120000 }).catch(() => {});
    await page.click('#lab-stop'); await settled();
    const ph = await page.textContent('#lab-phase'), m = await page.textContent('#lab-msg'), kept = await page.evaluate(() => !!window.__lab.ai());
    if (!/^Stopped/.test(ph) || m || kept) r.error(`${where}: Stop did not cancel cleanly (phase "${ph}", message "${m}", result kept: ${kept})`, 'Check the lab-stop handler, stopAi and aiReject in lab.js.');
    if (await page.isDisabled('#lab-export')) r.error(`${where}: after Stop the export button stays disabled`, 'working(false) must run after a stop.');
  }
  const bytes = await png(64, 48);
  await open(bytes, 'tiny.png');
  const info = await page.textContent('#lab-sr-info');
  if (!/about \d+ (s|min)/.test(info)) r.error(`${where}: no time estimate next to the button ("${info}")`, 'Check aiInfo in lab.js.');
  const t0 = Date.now();
  await page.click('#lab-sr'); await settled();
  const err = await page.textContent('#lab-msg');
  if (err) { r.error(`${where}: ${err}`, 'Open /admin/ with the console, press ✨ Hi-res (AI) and fix the cause (sr-worker.js, /admin/* CSP, vendored files).'); return; }
  const res = await page.evaluate(async (u) => {
    const a = window.__lab.ai(); if (!a) return null;
    const src = await createImageBitmap(new Blob([new Uint8Array(u)], { type: 'image/png' }));
    const W = a.canvas.width, H = a.canvas.height, b = document.createElement('canvas'); b.width = W; b.height = H;
    const g = b.getContext('2d'); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.drawImage(src, 0, 0, W, H);
    const A = a.canvas.getContext('2d').getImageData(0, 0, W, H).data, B = g.getImageData(0, 0, W, H).data;
    let diff = 0, ma = 0, mb = 0, n = 0;
    for (let i = 0; i < A.length; i += 4) for (let k = 0; k < 3; k++) { diff += Math.abs(A[i + k] - B[i + k]); ma += A[i + k]; mb += B[i + k]; n++; }
    const out = await createImageBitmap(window.__lab.out());
    return { sw: src.width, sh: src.height, W, H, diff: diff / n, dmean: Math.abs(ma - mb) / n, ms: a.ms, tiles: a.tiles, ow: out.width, oh: out.height, label: document.getElementById('lab-res').textContent };
  }, bytes);
  if (!res) { r.error(`${where}: no AI result was kept after ✨ Hi-res (AI)`, 'Check runAi in lab.js.'); return; }
  r.note(`${where}: ${res.sw}x${res.sh} → ${res.W}x${res.H} in ${res.ms} ms for ${res.tiles} tile(s) incl. engine start (${Date.now() - t0} ms for the whole button); mean |AI − bicubic| ${res.diff.toFixed(2)}/255, colour drift ${res.dmean.toFixed(2)}; export ${res.ow}x${res.oh} "${res.label}".`);
  if (res.W !== res.sw * 4 || res.H !== res.sh * 4) r.error(`${where}: AI result is ${res.W}x${res.H}, not 4x ${res.sw}x${res.sh}`, 'Check the tiling in sr-worker.js.');
  if (!(res.diff > 1.5)) r.error(`${where}: the AI result is practically the plain upscale (mean difference ${res.diff.toFixed(2)})`, 'The model did not run: check sr-worker.js.');
  if (!(res.dmean < 12)) r.error(`${where}: the AI result changed the colours (mean drift ${res.dmean.toFixed(2)})`, 'Check the RGB order and 0..1 range in sr-worker.js.');
  if (res.ow !== 128 || res.oh !== 96 || !/AI 4x/.test(res.label)) r.error(`${where}: the 2x export is ${res.ow}x${res.oh} ("${res.label}"), expected 128x96 from the AI result`, 'Check fit/exportImage in lab.js.');
  const small = await page.evaluate(() => [...document.querySelectorAll('#lab-sr-box button')].filter((e) => e.getBoundingClientRect().height < 43.5).length);
  const wide = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  if (small || wide > 4) r.error(`${where}: layout problem (buttons under 44 px: ${small}, sideways scroll ${wide}px)`, 'Fix .lab-sr in admin.css.');
  if (withStop) await labAiMore(page, where, open, settled);
}

// ✨ Hi-res (AI), the harder cases (once, phone width): a 300x200 photo (6 tiles, run to the end) must come out exactly
// 4x with no colour step at the tile borders; a cut-out must get no dark fringe; a 12 MP photo must not run the AI.
async function labAiMore(page, where, open, settled) {
  const make = (w, h, kind) => page.evaluate(async ([w2, h2, k]) => {
    const c = document.createElement('canvas'); c.width = w2; c.height = h2; const g = c.getContext('2d');
    if (k === 'smooth') { // soft gradients only: any seam between tiles shows as a column step
      const lg = g.createLinearGradient(0, 0, w2, h2); lg.addColorStop(0, '#203a5c'); lg.addColorStop(0.5, '#b04a4c'); lg.addColorStop(1, '#e8c070');
      g.fillStyle = lg; g.fillRect(0, 0, w2, h2);
    } else if (k === 'cutout') { g.fillStyle = '#ffffff'; g.fillRect(w2 / 2, 0, w2 / 2, h2); } // left half fully transparent
    else { g.fillStyle = '#20304a'; g.fillRect(0, 0, w2, h2); g.fillStyle = '#ffd166'; g.font = 'bold 200px sans-serif'; g.fillText('BD316', 200, 400); }
    const b = await new Promise((ok) => c.toBlob(ok, 'image/png')); return [...new Uint8Array(await b.arrayBuffer())];
  }, [w, h, kind]);
  // 1. 300x200: 3x2 tiles, borders at output x 448-512 (input 112-128) and 688-960
  await open(await make(300, 200, 'smooth'), 'tiles.png');
  await page.click('#lab-sr'); await settled();
  let err = await page.textContent('#lab-msg');
  if (err) { r.error(`${where} 300x200: ${err}`, 'Check runAi in lab.js and the tiling in sr-worker.js.'); return; }
  const t = await page.evaluate(() => {
    const a = window.__lab.ai(); if (!a) return null;
    const W = a.canvas.width, H = a.canvas.height, d = a.canvas.getContext('2d').getImageData(0, 0, W, H).data;
    const step = (x) => { let s = 0; for (let y = 0; y < H; y++) { const i = (y * W + x) * 4; for (let k = 0; k < 3; k++) s += Math.abs(d[i + k] - d[i + 4 + k]); } return s / H; };
    let border = 0, inside = 0;
    for (let x = 440; x < 520; x++) border = Math.max(border, step(x));
    for (let x = 300; x < 380; x++) inside = Math.max(inside, step(x));
    return { W, H, tiles: a.tiles, border, inside, label: document.getElementById('lab-res').textContent };
  });
  if (!t) { r.error(`${where} 300x200: no AI result was kept`, 'Check runAi in lab.js.'); return; }
  r.note(`${where} 300x200: ${t.W}x${t.H}, ${t.tiles} tiles, largest column step at the tile border ${t.border.toFixed(2)} vs ${t.inside.toFixed(2)} inside a tile (sum of RGB, /255).`);
  if (t.W !== 1200 || t.H !== 800 || t.tiles !== 6) r.error(`${where} 300x200: AI result ${t.W}x${t.H} from ${t.tiles} tiles, expected 1200x800 from 6`, 'Check starts()/the tile loop in sr-worker.js.');
  if (!(t.border < Math.max(4, 3 * t.inside))) r.error(`${where} 300x200: colour step ${t.border.toFixed(2)} at the tile border (x 448-512), inside a tile ${t.inside.toFixed(2)}`, 'Check the margin/cross-fade (ramp) in sr-worker.js.');
  if (!/AI 4x/.test(t.label)) r.error(`${where} 300x200: export not made from the AI result ("${t.label}")`, 'Check aiHelps/exportImage in lab.js.');
  // 2. cut-out: the opaque white next to the transparent half must stay white (no dark fringe), alpha stays 0 far left
  await open(await make(64, 48, 'cutout'), 'cutout.png');
  await page.click('#lab-sr'); await settled();
  err = await page.textContent('#lab-msg');
  if (err) r.error(`${where} cut-out: ${err}`, 'Check the alpha handling in sr-worker.js.');
  else {
    const f = await page.evaluate(() => {
      const a = window.__lab.ai(); if (!a) return null;
      const W = a.canvas.width, H = a.canvas.height, d = a.canvas.getContext('2d').getImageData(0, 0, W, H).data;
      let dark = 255, left = 0;
      for (let y = 8; y < H - 8; y++) for (let x = 0; x < W; x++) {
        const i = (y * W + x) * 4;
        if (d[i + 3] >= 128) dark = Math.min(dark, d[i], d[i + 1], d[i + 2]);
        if (x < W / 2 - 8) left = Math.max(left, d[i + 3]);
      }
      return { dark, left };
    });
    if (!f) r.error(`${where} cut-out: no AI result was kept`, 'Check runAi in lab.js.');
    else {
      r.note(`${where} cut-out: darkest opaque pixel ${f.dark}/255, max alpha in the transparent half ${f.left}.`);
      if (f.dark < 200 || f.left > 8) r.error(`${where} cut-out: dark fringe or lost transparency (darkest opaque ${f.dark}, alpha in the empty half ${f.left})`, 'Premultiply the colour and upscale alpha bilinearly in sr-worker.js.');
    }
  }
  // 3. 12 MP: the reduced AI input has less real detail than the photo, so no AI run for the 4K (or 2x) target
  await page.setInputFiles('#lab-file', { name: 'big.png', mimeType: 'image/png', buffer: Buffer.from(await make(4000, 3000, 'big')) });
  await page.waitForFunction(() => /4000×3000/.test(document.getElementById('lab-meta').textContent) && !document.getElementById('lab-sr-box').hidden, null, { timeout: 60000 });
  for (const mode of ['4k', '2x']) {
    await page.selectOption('#lab-hires', mode);
    await page.click('#lab-sr'); await page.waitForTimeout(500);
    const b = await page.evaluate(() => ({ info: document.getElementById('lab-sr-info').textContent, btn: document.getElementById('lab-sr').textContent, msg: document.getElementById('lab-msg').textContent, phase: document.getElementById('lab-phase').textContent, kept: !!window.__lab.ai() }));
    if (b.kept || /tile \d|Loading the AI/.test(b.phase) || !/already has enough pixels/.test(b.msg + b.info) || !/not needed/.test(b.btn)) r.error(`${where} 12 MP (${mode}): the AI ran or was offered (button "${b.btn}", info "${b.info}", phase "${b.phase}", result kept: ${b.kept})`, 'Check aiHelps in lab.js.');
  }
  r.note(`${where} 12 MP: AI not run for the 4K and 2x targets.`);
}

async function photoLab(browser, problems) {
  const headers = fs.readFileSync(path.join(dist, '_headers'), 'utf8');
  const cspAt = (block) => (new RegExp(`^${block.replace(/[*/]/g, '\\$&')}\\n(?:[ \\t]+.*\\n)*?[ \\t]+Content-Security-Policy: (.+)$`, 'm').exec(headers) || [])[1];
  const siteCsp = cspAt('/*'), clipCsp = cspAt('/tools/clipper/*');
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'lab-'));
  try {
    await ctx.route(`${base}/**`, async (route) => {
      const resp = await route.fetch(); const p = new URL(route.request().url()).pathname;
      const h = { ...resp.headers() }; const csp = p.startsWith('/tools/clipper/') ? clipCsp : p.startsWith('/admin/') ? cspAt('/admin/*') || siteCsp : siteCsp; if (csp) h['content-security-policy'] = csp;
      await route.fulfill({ response: resp, headers: h });
    });
    await ctx.addInitScript((k) => { try { localStorage.setItem('bd316-admin', k); } catch { /* none */ } }, ADMIN_KEY);
    const page = await ctx.newPage();
    page.on('pageerror', (e) => problems.push(`Photo Lab: script error: ${e.message}`));
    page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) problems.push(`Photo Lab: console error: ${m.text().slice(0, 200)}`); });
    await page.goto(`${base}/admin/`);
    await page.waitForSelector('#panel:not([hidden])', { timeout: 15000 });
    await page.evaluate(() => window.AdminMenu?.openAll()); // folded cards: open every section for the test
    if ((await page.locator('#lab-looks button').count()) < 6) r.error('Photo Lab: the band looks are not offered as buttons', 'Check /tools/clipper/looks.js and the looks loop in lab.js.');

    // a neutral test scene (gray ramp + balanced colour patches) with a dark blue cast, made in the page
    const castPng = await page.evaluate(async () => {
      const c = document.createElement('canvas'); c.width = 640; c.height = 480; const g = c.getContext('2d');
      const gr = g.createLinearGradient(0, 0, 640, 0); gr.addColorStop(0, '#101010'); gr.addColorStop(1, '#f0f0f0'); g.fillStyle = gr; g.fillRect(0, 0, 640, 480);
      [['#c03030', 40], ['#30c030', 200], ['#3030c0', 360], ['#c0c030', 520]].forEach(([col, x]) => { g.fillStyle = col; g.fillRect(x, 300, 80, 120); });
      const im = g.getImageData(0, 0, 640, 480), d = im.data;
      for (let i = 0; i < d.length; i += 4) { d[i] *= 0.45; d[i + 1] *= 0.55; d[i + 2] *= 0.75; }
      g.putImageData(im, 0, 0);
      const b = await new Promise((ok) => c.toBlob(ok, 'image/png'));
      return [...new Uint8Array(await b.arrayBuffer())];
    });
    const castFile = { name: 'cast.png', mimeType: 'image/png', buffer: Buffer.from(castPng) };
    // stats of an image ('out' = the Lab's last export, or PNG bytes): spread of the R/G/B means and median brightness,
    // its size, file size and type. No fetch() of blob: URLs: the admin CSP (connect-src) rightly forbids that.
    const stats = (src) => page.evaluate(async (u) => {
      const blob = u === 'out' ? window.__lab.out() : new Blob([new Uint8Array(u)], { type: 'image/png' });
      const b = await createImageBitmap(blob); const s = Math.min(1, 320 / b.width);
      const c = document.createElement('canvas'); c.width = Math.round(b.width * s); c.height = Math.round(b.height * s); const g = c.getContext('2d'); g.drawImage(b, 0, 0, c.width, c.height);
      const d = g.getImageData(0, 0, c.width, c.height).data, m = [0, 0, 0], L = []; let n = 0;
      for (let i = 0; i < d.length; i += 4) { m[0] += d[i]; m[1] += d[i + 1]; m[2] += d[i + 2]; L.push((0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]) / 255); n++; }
      L.sort((a, b2) => a - b2); const mm = m.map((x) => x / n / 255);
      return { w: b.width, h: b.height, spread: Math.max(...mm) - Math.min(...mm), median: L[Math.floor(L.length / 2)], size: blob.size, type: blob.type };
    }, src);
    const input = await stats(castPng);
    const exportImg = async () => {
      await page.click('#lab-export');
      await page.waitForFunction(() => /^Done/.test(document.getElementById('lab-phase').textContent) || document.getElementById('lab-msg').textContent, null, { timeout: 60000 }).catch(() => {});
      const err = await page.textContent('#lab-msg'); if (err) throw new Error(`export failed: ${err}`);
      if (!/^blob:/.test((await page.getAttribute('#lab-download', 'href')) || '')) throw new Error('the Download link does not point to the export');
      return 'out';
    };

    // A0) a real drag-and-drop of the generated photo; the preview pixels (split line at 0 = all "after") must react
    // to AUTO, to a slider and to the prompt "warmer" (more red, less blue)
    await page.uncheck('#lab-autodrop');
    await page.evaluate((bytes) => {
      const dt = new DataTransfer(); dt.items.add(new File([new Uint8Array(bytes)], 'drop.png', { type: 'image/png' }));
      document.getElementById('lab-drop').dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true }));
    }, castPng);
    await page.waitForSelector('#lab-work:not([hidden])', { timeout: 15000 });
    const preview = () => page.evaluate(async () => {
      const s = document.getElementById('lab-split'); s.value = '0'; s.dispatchEvent(new Event('input'));
      for (let i = 0; i < 3; i++) await new Promise((ok) => requestAnimationFrame(ok));
      const c = document.getElementById('lab-cv'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data, m = [0, 0, 0]; let n = 0;
      for (let i = 0; i < d.length; i += 16) { m[0] += d[i]; m[1] += d[i + 1]; m[2] += d[i + 2]; n++; }
      return m.map((x) => x / n);
    });
    const p0 = await preview();
    await page.click('#lab-auto'); const p1 = await preview();
    if (!(p1.reduce((a, v, i) => a + Math.abs(v - p0[i]), 0) > 10)) r.error(`Photo Lab: AUTO did not change the preview pixels (${p0.map(Math.round)} → ${p1.map(Math.round)})`, 'Check runAuto/drawAfter in lab.js.');
    await page.click('#lab-reset'); const pr = await preview();
    await page.locator('#lab-s-brightness').fill('60'); const pb = await preview();
    if (!(pb[1] > pr[1] + 5)) r.error(`Photo Lab: the Brightness slider did not brighten the preview (G ${pr[1].toFixed(1)} → ${pb[1].toFixed(1)})`, 'Check the slider input handler and schedule() in lab.js.');
    await page.click('#lab-reset'); const pw0 = await preview();
    await page.fill('#lab-prompt', 'warmer'); await page.click('#lab-apply'); const pw = await preview();
    if (!(pw[0] > pw0[0] + 1 && pw[2] < pw0[2] - 1)) r.error(`Photo Lab: the prompt "warmer" did not raise red and lower blue in the preview (R ${pw0[0].toFixed(1)} → ${pw[0].toFixed(1)}, B ${pw0[2].toFixed(1)} → ${pw[2].toFixed(1)})`, 'Check parsePrompt/gainsOf in lab.js.');
    await page.fill('#lab-prompt', 'brighten faces'); await page.click('#lab-apply');
    if (!/shadows \+/.test(await page.textContent('#lab-understood'))) r.error(`Photo Lab: "brighten faces" was not understood: "${await page.textContent('#lab-understood')}"`, 'Check the faces rule in lab.js.');
    r.note(`Photo Lab: preview R/G/B ${p0.map(Math.round)} → AUTO ${p1.map(Math.round)}; brightness +60 G ${pr[1].toFixed(0)} → ${pb[1].toFixed(0)}; "warmer" R ${pw0[0].toFixed(0)} → ${pw[0].toFixed(0)}, B ${pw0[2].toFixed(0)} → ${pw[2].toFixed(0)}.`);
    await page.click('#lab-reset');

    // A) Auto on drop off, original size: press AUTO, then the prompt, then export a JPG
    await page.selectOption('#lab-hires', 'orig');
    await page.setInputFiles('#lab-file', castFile);
    await page.waitForSelector('#lab-work:not([hidden])', { timeout: 15000 });
    await page.click('#lab-auto');
    const auto = await page.evaluate(() => window.__lab.get());
    if (!auto.levels || !(auto.exposure > 0)) r.error(`Photo Lab: AUTO on a dark photo did not set levels and raise exposure (exposure ${auto.exposure})`, 'Check autoFrom in lab.js.');
    const outA = await stats(await exportImg());
    r.note(`Photo Lab: cast photo R/G/B spread ${input.spread.toFixed(3)} → ${outA.spread.toFixed(3)} after AUTO, median ${input.median.toFixed(3)} → ${outA.median.toFixed(3)} (target 0.475); AUTO chose exposure ${auto.exposure}, warmth ${auto.warmth}, tint ${auto.tint}, contrast ${auto.contrast}.`);
    if (!(outA.spread < input.spread * 0.5)) r.error(`Photo Lab: AUTO did not reduce the colour cast enough (R/G/B spread ${input.spread.toFixed(3)} → ${outA.spread.toFixed(3)})`, 'Check the levels and white balance in lab.js.');
    if (!(Math.abs(outA.median - 0.475) < Math.abs(input.median - 0.475) * 0.5)) r.error(`Photo Lab: AUTO did not move the median brightness toward 0.475 (${input.median.toFixed(3)} → ${outA.median.toFixed(3)})`, 'Check the auto exposure in lab.js.');
    if (outA.w !== 640 || outA.h !== 480) r.error(`Photo Lab: "Original size" exported ${outA.w}x${outA.h}, not 640x480`, 'Check imgTarget in lab.js.');
    await page.fill('#lab-prompt', 'warmer and a bit darker'); await page.click('#lab-apply');
    const afterPrompt = await page.evaluate(() => window.__lab.get()), understood = await page.textContent('#lab-understood');
    if (!(afterPrompt.warmth > auto.warmth) || !(afterPrompt.exposure < auto.exposure)) r.error(`Photo Lab: "warmer and a bit darker" gave warmth ${auto.warmth} → ${afterPrompt.warmth}, exposure ${auto.exposure} → ${afterPrompt.exposure}`, 'Check parsePrompt in lab.js.');
    if (!/warmth \+15/.test(understood) || !/exposure −0\.15/.test(understood)) r.error(`Photo Lab: the prompt box does not say what it understood: "${understood}"`, 'applyPrompt in lab.js must list the changes.');
    await page.fill('#lab-prompt', 'zorbify the flux'); await page.click('#lab-apply');
    if (!/I understand:/.test(await page.textContent('#lab-understood'))) r.error('Photo Lab: unknown words give no hint of what the prompt box understands', 'Show HINT in applyPrompt.');
    // the free AI helper (existing /api/fans/admin/ai-ask; the mock AI answers nonsense): sends only text, its answer
    // goes back through the word parser, the typed prompt stays in the box
    if (await page.locator('#lab-ai').isHidden()) r.error('Photo Lab: unknown words do not offer the free AI helper', 'Unhide #lab-ai in applyPrompt.');
    else {
      const sent = page.waitForRequest((q) => q.url().endsWith('/api/fans/admin/ai-ask'), { timeout: 10000 }).catch(() => null);
      await page.click('#lab-ai'); const q = await sent;
      await page.waitForFunction(() => !/^Asking/.test(document.getElementById('lab-understood').textContent), null, { timeout: 10000 }).catch(() => {});
      const said = await page.textContent('#lab-understood'), body = q?.postData() || '';
      if (!q || body.length > 2000 || /data:image|blob:/.test(body)) r.error(`Photo Lab: the AI helper request is missing or carries more than the words (${body.length} bytes)`, 'askAi in lab.js must send only the prompt text.');
      if (/did not answer|Could not reach|Log in/.test(said)) r.error(`Photo Lab: the AI helper failed: "${said.slice(0, 120)}"`, 'Check askAi in lab.js.');
      if ((await page.inputValue('#lab-prompt')) !== 'zorbify the flux') r.error('Photo Lab: the AI helper replaced what was typed', 'Restore the prompt in askAi.');
    }
    const jpg = await stats(await exportImg());
    if (!(jpg.size > 1000) || jpg.type !== 'image/jpeg') r.error(`Photo Lab: the JPG export is ${jpg.size} bytes (${jpg.type})`, 'Check exportImage in lab.js.');

    // B) Auto on drop + Hi-res 4K (the defaults): a 640x480 photo comes out 3840x2880 with the cast reduced
    await page.check('#lab-autodrop'); await page.selectOption('#lab-hires', '4k');
    await page.setInputFiles('#lab-file', castFile);
    await page.waitForFunction(() => /Auto applied/.test(document.getElementById('lab-phase').textContent), null, { timeout: 15000 }).catch(() => r.error('Photo Lab: "Auto on drop" did not apply Auto to a dropped photo', 'Check openFile in lab.js.'));
    const t0 = Date.now(), outB = await stats(await exportImg());
    r.note(`Photo Lab: hi-res export ${outB.w}x${outB.h} in ${Date.now() - t0} ms, R/G/B spread ${outB.spread.toFixed(3)}, label "${await page.textContent('#lab-res')}".`);
    if (outB.w !== 3840 || outB.h !== 2880) r.error(`Photo Lab: Hi-res 4K exported ${outB.w}x${outB.h}, not 3840x2880`, 'Check imgTarget/upscale in lab.js.');
    if (!(outB.spread < input.spread * 0.5)) r.error(`Photo Lab: with Auto on drop the colour cast is not reduced (${input.spread.toFixed(3)} → ${outB.spread.toFixed(3)})`, 'Check openFile → runAuto in lab.js.');
    if (!/3840×2880/.test(await page.textContent('#lab-res'))) r.error('Photo Lab: the output resolution is not shown next to Download', 'Fill #lab-res in showResult.');

    // B2) WebP at "at least 2048 px": 640x480 comes out 2048x1536 as image/webp
    await page.selectOption('#lab-hires', '2k'); await page.selectOption('#lab-format', 'webp');
    const webp = await stats(await exportImg());
    if (webp.w < 2048 || webp.type !== 'image/webp') r.error(`Photo Lab: WebP at 2048 px exported ${webp.w}x${webp.h} (${webp.type})`, 'Check imgTarget and exportImage in lab.js.');
    await page.selectOption('#lab-format', 'jpg');

    // B3) ✨ Hi-res (AI): Real-ESRGAN 4x in the worker, under the /admin/* CSP; Stop mid-run; then the same at 1280 px
    if (!cspAt('/admin/*')) r.error('dist/_headers has no Content-Security-Policy for /admin/*', "The Photo Lab's AI hi-res needs 'wasm-unsafe-eval' there (scripts/postbuild.mjs).");
    await labAi(page, 390, true);
    const wideCtx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    try {
      await wideCtx.route(`${base}/**`, async (route) => {
        const resp = await route.fetch(); const p = new URL(route.request().url()).pathname;
        const h = { ...resp.headers() }; const csp = p.startsWith('/tools/clipper/') ? clipCsp : p.startsWith('/admin/') ? cspAt('/admin/*') || siteCsp : siteCsp; if (csp) h['content-security-policy'] = csp;
        await route.fulfill({ response: resp, headers: h });
      });
      await wideCtx.addInitScript((k) => { try { localStorage.setItem('bd316-admin', k); } catch { /* none */ } }, ADMIN_KEY);
      const wp = await wideCtx.newPage();
      wp.on('pageerror', (e) => problems.push(`Photo Lab (1280 px): script error: ${e.message}`));
      wp.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) problems.push(`Photo Lab (1280 px): console error: ${m.text().slice(0, 200)}`); });
      await wp.goto(`${base}/admin/`); await wp.waitForSelector('#panel:not([hidden])', { timeout: 15000 });
      await wp.evaluate(() => window.AdminMenu?.openAll()); // folded cards: open every section for the test
      await labAi(wp, 1280, false);
    } finally { await wideCtx.close(); }
    await page.selectOption('#lab-format', 'jpg'); await page.check('#lab-autodrop'); // as the video test below expects

    // phone layout: no sideways scroll, touch targets of at least 44 px
    const layout = await page.evaluate(() => ({ wide: document.documentElement.scrollWidth - document.documentElement.clientWidth, small: [...document.querySelectorAll('#lab-box button, #lab-box select, #lab-box a.button, #lab-box input:not([type=checkbox]):not(.sr-file), label[for=lab-file]')].filter((e) => e.offsetParent !== null && e.getBoundingClientRect().height < 43.5).map((e) => e.id || e.textContent.slice(0, 20) || e.tagName) }));
    if (layout.wide > 4) r.error(`Photo Lab: the page scrolls sideways on a phone (${layout.wide}px)`, 'Fix the .lab styles in public/admin/admin.css.');
    if (layout.small.length) r.error(`Photo Lab: touch targets under 44 px: ${layout.small.slice(0, 6).join(', ')}`, 'Give them min-block-size: 44px in admin.css.');

    // C) a short video (with a colour cast and sound) through Auto on drop + export: same length out, ±0.3 s
    if (spawnSync('ffmpeg', ['-version']).status !== 0) { r.note('Photo Lab: ffmpeg is not installed here, so the video test was skipped.'); return; }
    const vid = path.join(tmp, 'cast.mp4');
    spawnSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc2=s=320x240:r=25:d=2', '-f', 'lavfi', '-i', 'sine=f=440:d=2', '-vf', 'colorchannelmixer=rr=0.5:gg=0.6:bb=0.85', '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-shortest', vid]);
    await page.setInputFiles('#lab-file', vid);
    await page.waitForFunction(() => /Auto applied|Ready/.test(document.getElementById('lab-phase').textContent) || document.getElementById('lab-msg').textContent, null, { timeout: 120000 }).catch(() => {});
    const vErr = await page.textContent('#lab-msg'); if (vErr) { r.error(`Photo Lab: the video could not be opened: ${vErr}`, 'Check openVideo in lab.js.'); return; }
    const vAuto = await page.evaluate(() => window.__lab.get());
    if (!vAuto.levels) r.error('Photo Lab: Auto on drop did not analyse the video frames', 'Check openVideo/runAuto in lab.js.');
    const t1 = Date.now();
    await page.click('#lab-export');
    await page.waitForFunction(() => /^Done/.test(document.getElementById('lab-phase').textContent) || document.getElementById('lab-msg').textContent, null, { timeout: 300000 }).catch(() => {});
    const vMsg = await page.textContent('#lab-msg');
    if (vMsg && !/close match/.test(vMsg)) { r.error(`Photo Lab: the video export failed: ${vMsg}`, 'Open /admin/, export a video with the console open and fix the cause in lab.js.'); return; }
    await page.waitForFunction(() => { const v = document.getElementById('lab-out-vid'); return v.readyState >= 1 && v.duration > 0; }, null, { timeout: 15000 }).catch(() => {});
    const out = await page.evaluate(() => { const v = document.getElementById('lab-out-vid'); return { dur: v.duration, w: v.videoWidth, h: v.videoHeight, href: document.getElementById('lab-download').getAttribute('href') }; });
    r.note(`Photo Lab: video exported ${out.dur?.toFixed(2)} s at ${out.w}x${out.h} in ${Math.round((Date.now() - t1) / 1000)} s${vMsg ? ` (${vMsg})` : ''}.`);
    if (!(Math.abs(out.dur - 2) <= 0.3)) r.error(`Photo Lab: the exported video is ${out.dur} s long, not 2 s ±0.3`, 'Check -t and the trim in exportVideo (lab.js).');
    if (out.w !== 320 || out.h !== 240) r.error(`Photo Lab: the exported video is ${out.w}x${out.h}, not the source 320x240`, 'Check vidTarget in lab.js.');
    if (!/^blob:/.test(out.href || '')) r.error('Photo Lab: the Download link does not point to the exported video', 'Set #lab-download href in showResult.');
  } catch (e) {
    r.error(`Photo Lab test crashed: ${String(e?.message || e).slice(0, 200)}`, 'Run npm run check:admin and fix the cause.');
  } finally { await ctx.close(); fs.rmSync(tmp, { recursive: true, force: true }); }
}

async function gallery(page, base) {
  const fail = (m, fix = 'Check public/admin/tray.js, media-store.mjs, sw-admin.js and the file inputs in index.html.') => r.error(`Gallery: ${m}`, fix);
  // 1) every file input: only image/*, video/*, audio/* (extension lists such as ".mov" open Android's file explorer)
  const badAccept = await page.evaluate(() => [...document.querySelectorAll('input[type=file]')]
    .filter((i) => !(i.accept || '').split(',').map((s) => s.trim()).every((s) => ['image/*', 'video/*', 'audio/*'].includes(s)))
    .map((i) => `#${i.id} accept="${i.accept}"`));
  if (badAccept.length) fail(`input(s) that open the raw folder browser: ${badAccept.join(', ')}`, 'Use accept="image/*,video/*" (or "audio/*") only.');
  const btns = await page.locator('.gal-btn').count();
  if (btns < 5) fail(`only ${btns} 🖼 Gallery buttons (want one per media editor)`);
  // 2) tray: open from Templates, add 2 photos + (if ffmpeg) a 2 s video through the phone-gallery picker
  const vh = 900;
  const png = (c) => { const b = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64'); return { name: `g${c}.png`, mimeType: 'image/png', buffer: b }; };
  const files = [png(1), png(2)];
  if (spawnSync('ffmpeg', ['-version']).status === 0) {
    const v = path.join(os.tmpdir(), 'bd316-tray.mp4');
    spawnSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc2=s=320x568:r=25:d=2', '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p', v]);
    if (fs.existsSync(v)) files.push({ name: 'clip.mp4', mimeType: 'video/mp4', buffer: fs.readFileSync(v) });
  }
  await page.click('[data-gal-for="tp-files"]');
  const sheet = page.locator('.tray');
  if (!(await sheet.isVisible())) { fail('the tray does not open from the Templates 🖼 Gallery button'); return; }
  await page.waitForTimeout(400);
  const h1 = (await sheet.boundingBox())?.height || 0;
  if (Math.abs(h1 - vh * 0.5) > 4) fail(`half-open tray is ${Math.round(h1)} px, want 50 % of ${vh}`);
  const pickerAccept = await page.getAttribute('#tray-picker', 'accept');
  if (pickerAccept !== 'image/*,video/*') fail(`phone-gallery picker accept is "${pickerAccept}"`);
  const t0 = Date.now();
  await page.setInputFiles('#tray-picker', files);
  await page.waitForFunction((n) => document.querySelectorAll('#tray-grid .tray-tile.on').length === n, files.length, { timeout: 20000 })
    .catch(async () => fail(`picked items did not appear numbered (${await page.textContent('#tray-msg')})`));
  const tiles = await page.evaluate(() => [...document.querySelectorAll('#tray-grid .tray-tile')].map((t) => ({ n: t.querySelector('.tray-num').textContent, dur: t.querySelector('.tray-dur')?.textContent || '', fit: t.querySelector('.tray-fit')?.textContent || '', img: !!t.querySelector('img'), w: t.getBoundingClientRect().width })));
  const ms = Date.now() - t0;
  const nums = tiles.map((t) => t.n).filter(Boolean).sort();
  if (nums.join() !== files.map((_, i) => String(i + 1)).join()) fail(`numbers ${nums.join()} (want 1..${files.length} in tap order)`);
  if (files.length > 2 && !tiles.some((t) => t.dur === '0:02')) fail(`no 0:02 duration badge on the video (${tiles.map((t) => t.dur).join('|')})`);
  if (tiles.filter((t) => t.img).length < files.length) fail('thumbnails missing');
  // AS-2 aspect check: the square test photos crop 44 % in a 9:16 reel, the 320x568 video fits
  if (tiles.filter((t) => t.fit === '✂ 44%').length < 2) fail(`square photos lack the "✂ 44%" crop badge (${tiles.map((t) => t.fit).join('|')})`);
  if (files.length > 2 && !tiles.some((t) => t.fit === '9:16 ✓')) fail(`the 9:16 video lacks the "9:16 ✓" badge (${tiles.map((t) => t.fit).join('|')})`);
  if (tiles.some((t) => t.w < 44)) fail('grid tiles under 44 px');
  const small = await page.evaluate(() => [...document.querySelectorAll('.tray button, .tray select')].filter((b) => b.offsetParent && !b.classList.contains('tray-tile') && b.getBoundingClientRect().height < 44).map((b) => b.className));
  if (small.length) fail(`tray controls under 44 px: ${small.join(', ')}`);
  await page.click('.tray-grab');
  await page.waitForTimeout(400); // height transition
  const h2 = (await sheet.boundingBox())?.height || 0;
  if (Math.abs(h2 - vh * 0.85) > 4) fail(`full tray is ${Math.round(h2)} px, want 85 % of ${vh}`);
  await page.click('#tray-use');
  const got = await page.evaluate(() => [...document.getElementById('tp-files').files].map((f) => f.name));
  if (got.join() !== files.map((f) => f.name).join()) fail(`Use gave Templates [${got.join()}], want [${files.map((f) => f.name).join()}] in tap order`);
  if (await sheet.isVisible()) fail('tray stays open after Use');
  // 3) cached: reopen and the same items are there without the phone picker
  await page.click('[data-gal-for="lab-file"]');
  const cached = await page.locator('#tray-grid .tray-tile').count();
  if (cached < files.length) fail(`only ${cached} item(s) cached after reopening (IndexedDB)`);
  await page.locator('#tray-grid .tray-tile').first().click(); await page.locator('#tray-grid .tray-tile').nth(1).click();
  const single = await page.locator('#tray-grid .tray-tile.on').count();
  if (single !== 1) fail(`the Lab takes one file but ${single} are picked`);
  await page.keyboard.press('Escape');
  if (await sheet.isVisible()) fail('Escape does not close the tray');
  // 3b) 🏦 sound bank: CC0 only, every file present, 4 groups, tap → Use hands an MP3 to the Reel's sound input
  const sfx = JSON.parse(fs.readFileSync(path.join(root, 'public/admin/banks/sfx.json'), 'utf8'));
  const notCc0 = sfx.items.filter((i) => i.license !== 'CC0 1.0'), missing = sfx.items.filter((i) => !fs.existsSync(path.join(root, 'public', i.src)));
  if (sfx.items.length < 24 || notCc0.length || missing.length || sfx.groups.length !== 4) fail(`sound bank: ${sfx.items.length} sounds, ${notCc0.length} not CC0, ${missing.length} missing, ${sfx.groups.length} groups`, 'Re-run NODE_USE_ENV_PROXY=1 node scripts/tools/build-sfx-bank.mjs.');
  await page.click('[data-gal-for="rl-audio"]');
  await page.waitForSelector('[data-bank]', { timeout: 10000 }).catch(() => fail('the sound bank does not open for the Reel sound'));
  const bankTiles = await page.locator('[data-bank]').count();
  const squashed = await page.evaluate(() => [...document.querySelectorAll('[data-bank]')].filter((t) => { const b = t.getBoundingClientRect(); return Math.abs(b.height - b.width) > 2; }).length);
  if (squashed) fail(`${squashed} sound-bank tiles are squashed (not square): the grid rows shrink when the tray is full`);
  await page.locator('[data-bank]').first().click();
  await page.click('#tray-use');
  await page.waitForFunction(() => document.getElementById('rl-audio').files[0]?.size > 1000, null, { timeout: 10000 }).catch(() => fail('Use did not hand the bank sound to the Reel'));
  const snd = await page.evaluate(() => document.getElementById('rl-audio').files[0]?.name);
  if (!/\.mp3$/.test(snd || '')) fail(`Reel sound got "${snd}"`);
  if (bankTiles !== sfx.items.length) fail(`${bankTiles} bank tiles for ${sfx.items.length} sounds`);
  // 4) AI-Hive share target: Share → AI-Hive posts to /admin/share; the service worker stores it and reopens the tray
  const swOk = await page.evaluate(() => Promise.race([navigator.serviceWorker.ready.then(() => true), new Promise((ok) => setTimeout(() => ok(false), 10000))]));
  if (!swOk) { fail('the admin service worker did not activate'); return; }
  const man = await (await fetch(`${base}/admin/admin.webmanifest`)).json().catch(() => null);
  if (man?.share_target?.action !== '/admin/share' || man?.scope !== '/admin/') fail('admin.webmanifest has no /admin/ share_target');
  await page.evaluate(async () => {
    const f = document.createElement('form'); f.method = 'POST'; f.action = '/admin/share'; f.enctype = 'multipart/form-data';
    const i = document.createElement('input'); i.type = 'file'; i.name = 'media';
    const dt = new DataTransfer(); dt.items.add(new File([new Uint8Array([137, 80, 78, 71])], 'shared-from-gallery.png', { type: 'image/png' })); i.files = dt.files;
    f.append(i); document.body.append(f); f.submit();
  });
  await page.waitForURL(/\/admin\/(\?shared=1)?#gallery$/, { timeout: 15000 }).catch(() => fail(`share did not redirect back to the admin page (${page.url()})`));
  // "Remember" must log back in by itself after the share redirect (a manual login here would hide that bug)
  await page.waitForSelector('#panel:not([hidden])', { timeout: 15000 }).catch(() => fail('after Share → AI-Hive the remembered login did not come back'));
  await page.evaluate(() => window.AdminMenu?.openAll()); // folded cards: open every section for the test
  await page.waitForFunction(() => /1 item\(s\) shared/.test(document.getElementById('tray-msg')?.textContent || ''), null, { timeout: 15000 })
    .catch(async () => fail(`the tray did not open with the shared file (${await page.textContent('#tray-msg').catch(() => '')})`));
  const sharedPicked = await page.evaluate(() => [...document.querySelectorAll('#tray-grid .tray-tile.on')].map((t) => t.getAttribute('aria-label')));
  if (!sharedPicked.some((l) => /shared-from-gallery/.test(l))) fail(`the shared file is not picked (${sharedPicked.join(' | ')})`);
  if (new URL(page.url()).search) fail('the ?shared= query stays in the address bar');
  await page.keyboard.press('Escape');
  r.note(`Gallery: no raw-folder inputs, ${btns} editor buttons, ${files.length} picks cached + numbered + handed over in ${ms} ms, 50/85 % snap, ${sfx.items.length} CC0 bank sounds in ${sfx.groups.length} groups, Share → AI-Hive works.`);
}
