// Admin page, tested for real: a browser opens /admin/ against the REAL worker code (running here on simulated
// Cloudflare storage), logs in, opens every section and uses the newest features. Catches what unit tests cannot:
// a button wired to an element that does not exist, an endpoint the page calls but the worker does not have,
// a script error that silently kills half the page.
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { chromium } from 'playwright';
import { result, root, requireDist } from './lib.mjs';
import { makeEnv, ADMIN_KEY } from './mock-cf.mjs';

const r = result('admin', 'Admin page: logs in, every section opens, no script errors, no missing endpoints');
requireDist(r);

// ---------- 1) static: every element the scripts reach for exists in the page ----------
for (const [js, html] of [['public/admin/admin.js', 'public/admin/index.html'], ['public/tools/clipper/clipper.js', 'public/tools/clipper/index.html']]) {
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

  for (const p of [...new Set(problems)].slice(0, 15)) r.error(p, 'Open /admin/ with the browser console and fix the cause.');
  r.note(`Logged in, opened ${n} sections, used the Claude desk, the AI box and the key box; ${problems.length} problem(s).`);
} finally { await browser.close(); server.close(); globalThis.fetch = realFetch; }
r.finish();
