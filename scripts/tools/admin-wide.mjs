// Finds what makes the admin page wider than a phone screen. Usage: node wide.mjs <repo root>
import http from 'node:http';
import path from 'node:path';
import { chromium } from 'playwright';
const root = process.argv[2];
const { makeEnv, ADMIN_KEY } = await import(path.join(root, 'scripts/checks/mock-cf.mjs'));
const realFetch = globalThis.fetch;
globalThis.fetch = async (u, o) => (/^https?:\/\/127\.0\.0\.1/.test(String(u)) ? realFetch(u, o) : Response.json({}));
const index = await import(path.join(root, 'worker/index.js'));
const env = makeEnv();
const server = http.createServer(async (q, res) => {
  const chunks = []; for await (const c of q) chunks.push(c);
  const headers = new Headers(); for (const [k, v] of Object.entries(q.headers)) if (typeof v === 'string') headers.set(k, v);
  const out = await index.default.fetch(new Request(`http://127.0.0.1:${server.address().port}${q.url}`, { method: q.method, headers, body: ['GET', 'HEAD'].includes(q.method) ? undefined : Buffer.concat(chunks) }), env, { waitUntil() {} });
  res.writeHead(out.status, Object.fromEntries(out.headers)); res.end(Buffer.from(await out.arrayBuffer()));
});
await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
const b = await chromium.launch({ args: ['--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 420, height: 900 } });
await p.goto(`http://127.0.0.1:${server.address().port}/admin/`);
await p.fill('#key', ADMIN_KEY); await p.click('#enter'); await p.waitForSelector('#panel:not([hidden])');
await p.waitForLoadState('networkidle').catch(() => {});
await p.evaluate(() => document.querySelectorAll('#panel details').forEach((d) => { d.open = true; }));
await p.waitForTimeout(1500);
console.log(await p.evaluate(() => {
  const w = document.documentElement.clientWidth;
  const over = [...document.querySelectorAll('body *')].filter((e) => e.offsetParent !== null && e.getBoundingClientRect().width > 0);
  // offenders: elements wider than their parent's content box, or with a right edge past everything their parent allows
  const out = [];
  for (const e of over) {
    const r = e.getBoundingClientRect(), pr = e.parentElement.getBoundingClientRect();
    if (r.right > pr.right + 1 && r.right > w) out.push(`${e.tagName.toLowerCase()}#${e.id}.${String(e.className).split(' ')[0]} w=${Math.round(r.width)} right=${Math.round(r.right)} parentRight=${Math.round(pr.right)} text="${(e.value || e.textContent || '').slice(0, 40)}"`);
  }
  const main = document.querySelector('main') || document.body;
  return { viewport: w, scrollWidth: document.documentElement.scrollWidth, main: Math.round(main.getBoundingClientRect().width), offenders: out.slice(0, 12) };
}));
await b.close(); server.close();
