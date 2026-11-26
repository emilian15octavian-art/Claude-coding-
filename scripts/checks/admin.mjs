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
for (const [js, html] of [['public/admin/admin.js', 'public/admin/index.html'], ['public/admin/reel.js', 'public/admin/index.html'], ['public/tools/clipper/clipper.js', 'public/tools/clipper/index.html']]) {
  const code = fs.readFileSync(path.join(root, js), 'utf8'), page = fs.readFileSync(path.join(root, html), 'utf8');
  const ids = new Set([...page.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]));
  const used = new Set([...code.matchAll(/(?:\$|getElementById)\('([A-Za-z0-9_-]+)'\)/g)].map((m) => m[1]));
  // ids built at runtime (e.g. 'st' + i) and elements the script creates itself are not in the static HTML
  const made = new Set([...code.matchAll(/\.id\s*=\s*'([^']+)'/g)].map((m) => m[1]));
  for (const id of used) if (!ids.has(id) && !made.has(id)) r.error(`${js} uses #${id}, which is not in ${html}`, 'Add the element to the HTML or remove the code: one missing element stops the whole script.');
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

  // open every collapsible section (each one loads its data when opened)
  const n = await page.locator('#panel details').count();
  await page.evaluate(() => document.querySelectorAll('#panel details').forEach((d) => { d.open = true; }));
  await settle();

  // 🤖 Claude desk: a job appears, and is still there after a reload (it must load at login)
  await page.fill('#cd-text', 'Test job for Claude from the admin check'); await page.click('#cd-add');
  await page.waitForFunction(() => document.getElementById('cd-list').textContent.includes('Test job for Claude'), null, { timeout: 10000 }).catch(() => r.error('A job written on the Claude desk does not appear in the list', 'Check loadDesk in admin.js and /api/fans/admin/claude-desk.'));
  await page.waitForFunction(() => /Live version: \w+/.test(document.getElementById('live-ver').textContent), null, { timeout: 10000 }).catch(() => r.error('The admin page does not show which version is live', 'postbuild must write dist/version.json and admin.js must read it.'));
  // 🧠 AI switchboard: status lists the providers; asking gives an answer and names the provider
  await page.waitForFunction(() => /Cloudflare Workers AI/.test(document.getElementById('ai-list').textContent), null, { timeout: 10000 }).catch(() => r.error('The AI switchboard status does not load', 'Check aiShow in admin.js and /api/fans/admin/ai-status.'));
  await page.fill('#ai-q', 'Write one hook'); await page.click('#ai-go');
  await page.waitForFunction(() => document.getElementById('ai-a').textContent.includes('Banana') && /Answered by: cf/.test(document.getElementById('ai-by').textContent), null, { timeout: 15000 }).catch(() => r.error('Asking the AI from the admin page gives no answer', 'Check /api/fans/admin/ai-ask and the #ai-go handler.'));
  // 🔑 key box: an empty key is refused with a message (and nothing crashes)
  await page.selectOption('#key-plat', 'groq'); await page.fill('#key-val', ''); await page.click('#key-save');
  await page.waitForFunction(() => document.getElementById('key-msg').textContent.startsWith('❌'), null, { timeout: 10000 }).catch(() => r.error('Saving an empty key shows no error', 'Check the key box handler.'));
  await settle();

  await page.reload(); await page.waitForSelector('#panel:not([hidden])', { timeout: 15000 }).catch(() => r.error('“Remember” does not log in again after a reload', 'Check the localStorage login in admin.js.'));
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
      const h = { ...resp.headers() }; const csp = p.startsWith('/tools/clipper/') ? clipCsp : siteCsp; if (csp) h['content-security-policy'] = csp;
      await route.fulfill({ response: resp, headers: h });
    });
    await ctx.addInitScript((k) => { try { localStorage.setItem('bd316-admin', k); } catch { /* none */ } }, ADMIN_KEY);
    const page = await ctx.newPage();
    page.on('pageerror', (e) => problems.push(`Hook Reel: script error: ${e.message}`));
    page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) problems.push(`Hook Reel: console error: ${m.text().slice(0, 200)}`); });
    await page.goto(`${base}/admin/`);
    await page.waitForSelector('#panel:not([hidden])', { timeout: 15000 });
    await page.waitForFunction(() => document.querySelectorAll('#rl-song option').length >= 5 && document.querySelectorAll('#rl-look option').length >= 6, null, { timeout: 10000 })
      .catch(() => r.error('Hook Reel studio: the band song hooks or the colour grades did not load', 'Check /tools/clipper/hooks.json, /tools/clipper/looks.js and reel.js.'));
    await page.setInputFiles('#rl-files', [vid, img]);
    if ((await page.locator('#rl-list li').count()) !== 2) r.error('Hook Reel studio: adding a video and a photo does not list 2 clips', 'Check addFiles in public/admin/reel.js.');
    await page.click('#rl-list li:nth-child(2) button[aria-label^="Move clip 2 up"]'); // photo first
    const layout = await page.evaluate(() => ({ wide: document.documentElement.scrollWidth - document.documentElement.clientWidth, small: [...document.querySelectorAll('#rl-box button, #rl-box select, #rl-box input:not([type=checkbox]):not([type=range])')].filter((e) => e.offsetParent !== null && e.getBoundingClientRect().height < 43.5).map((e) => e.id || e.getAttribute('aria-label') || e.tagName) }));
    if (layout.wide > 4) r.error(`Hook Reel studio: the page scrolls sideways on a phone with clips listed (${layout.wide}px)`, 'Fix .rl-item in public/admin/admin.css.');
    if (layout.small.length) r.error(`Hook Reel studio: touch targets under 44 px: ${layout.small.slice(0, 6).join(', ')}`, 'Give them min-block-size: 44px in admin.css.');
    if (!/photo/.test(await page.textContent('#rl-list li:first-child .rl-name'))) r.error('Hook Reel studio: ▲ does not move a clip up', 'Check move() in reel.js.');
    await page.setInputFiles('#rl-audio', snd);
    await page.selectOption('#rl-song', 'killer-maze'); await page.check('#rl-loop');
    const lyr = await page.inputValue('#rl-lyrics'), look = await page.inputValue('#rl-look'), len = +(await page.inputValue('#rl-len')), start = +(await page.inputValue('#rl-start'));
    if (!/Cutting winds approaching/.test(lyr) || look !== 'killer-maze' || Math.abs(len - 9.2) > 0.01 || Math.abs(start - 55.9) > 0.01) r.error(`Hook Reel studio: picking Killer Maze (short loop) gave start ${start}, length ${len}, look ${look}, lyrics "${lyr.slice(0, 40)}"`, 'applySong in reel.js must use loopAt/loopDur, the lines and the song look.');
    await page.fill('#rl-hook', 'Wait for the chorus');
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
    r.note(`Hook Reel studio: rendered ${out.dur?.toFixed(2)} s at ${out.w}x${out.h} in ${Math.round((Date.now() - t0) / 1000)} s, ${out.yellow} lyric-yellow pixels at 2 s.`);
    if (!(out.dur > 0)) r.error('Hook Reel studio: the finished reel has no duration', 'Check the ffmpeg arguments in reel.js.');
    else if (Math.abs(out.dur - 9.2) > 0.3) r.error(`Hook Reel studio: the reel is ${out.dur.toFixed(2)} s long, not the 9.2 s short loop`, 'Check -t and the clip timing in reel.js.');
    if (out.w !== 720 || out.h !== 1280) r.error(`Hook Reel studio: the reel is ${out.w}x${out.h}, not 720x1280 (9:16, fast)`, 'Check FORMATS in reel.js.');
    if (!(out.yellow > 300)) r.error('Hook Reel studio: no yellow lyric line on screen at 2 s', 'Check the lyric overlays in reel.js.');
    if (!/^blob:/.test(out.href || '')) r.error('Hook Reel studio: the Download link does not point to the finished reel', 'Set #rl-download href in reel.js.');
  } catch (e) {
    r.error(`Hook Reel studio test crashed: ${String(e?.message || e).slice(0, 200)}`, 'Run npm run check:admin and fix the cause.');
  } finally { await ctx.close(); fs.rmSync(tmp, { recursive: true, force: true }); }
}
