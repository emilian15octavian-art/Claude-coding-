// Live-site audit: opens the main pages of the deployed site in a real browser at phone and desktop width and
// reports script errors, failed same-site requests, broken internal links on each page and sideways scrolling.
// Usage: node scripts/tools/live-audit.mjs [base-url]
import { chromium } from 'playwright';
const base = (process.argv[2] || 'https://claude-coding.bleedingdebts316.workers.dev').replace(/\/$/, '');
const pages = ['/', '/en/', '/en/music/', '/en/music/killer-maze/', '/en/videos/', '/en/gallery/', '/en/news/', '/en/about/', '/en/press/', '/en/shows/', '/en/shop/', '/en/contact/', '/en/collaborate/', '/en/links/', '/en/newsletter/', '/ro/', '/ar/', '/play/', '/today/', '/tools/clipper/', '/admin/', '/en/privacy/'];
const b = await chromium.launch({ args: ['--no-sandbox'] });
const problems = []; const seenLinks = new Set();
for (const w of [390, 1280]) {
  const ctx = await b.newContext({ viewport: { width: w, height: 850 } });
  const p = await ctx.newPage();
  let cur = '';
  p.on('pageerror', (e) => problems.push(`${cur} @${w}: script error: ${e.message.slice(0, 160)}`));
  p.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|favicon/.test(m.text())) problems.push(`${cur} @${w}: console: ${m.text().slice(0, 160)}`); });
  p.on('response', (r) => { const u = new URL(r.url()); if (u.origin === base && r.status() >= 400 && !u.pathname.startsWith('/api/fans/admin') && !u.pathname.startsWith('/api/wall/admin')) problems.push(`${cur} @${w}: ${r.status()} ${u.pathname}`); });
  for (const path of pages) {
    cur = path;
    const res = await p.goto(base + path, { waitUntil: 'networkidle', timeout: 45000 }).catch((e) => { problems.push(`${path} @${w}: did not load (${e.message.slice(0, 80)})`); return null; });
    if (!res) continue;
    if (res.status() >= 400) problems.push(`${path} @${w}: page answered ${res.status()}`);
    const over = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    if (over > 1) problems.push(`${path} @${w}: scrolls sideways by ${over}px`);
    if (w === 390) for (const href of await p.evaluate(() => [...document.querySelectorAll('a[href^="/"]')].map((a) => a.getAttribute('href').split('#')[0]).filter(Boolean))) seenLinks.add(href);
  }
  await ctx.close();
}
// every internal link found on those pages answers
// (checked with curl: it goes through the machine's proxy settings, which Node's fetch does not)
const { execFileSync } = await import('node:child_process');
const linkProblems = [];
for (const href of seenLinks) { let code = '000'; try { code = execFileSync('curl', ['-sS', '-o', '/dev/null', '-m', '20', '-L', '-w', '%{http_code}', base + href], { encoding: 'utf8' }).trim(); } catch { code = 'ERR'; } if (!/^[23]/.test(code)) linkProblems.push(`${code} ${href}`); }
await b.close();
console.log(`Pages: ${pages.length} x 2 widths · internal links checked: ${seenLinks.size}`);
console.log(problems.length || linkProblems.length ? [...new Set(problems), ...linkProblems.map((l) => 'broken link: ' + l)].join('\n') : '✅ no problems found');
