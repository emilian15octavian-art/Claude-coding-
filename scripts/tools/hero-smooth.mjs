// Measures how smooth the hero loop is in a real browser: frame times over a few seconds while it runs (normal speed),
// plus a short sped-up video of one full cycle for a visual check.
import { chromium } from 'playwright';
import { startServer } from '../checks/serve.mjs';
const [out = 'hero-cycle'] = process.argv.slice(2);
const server = await startServer(4416);
const b = await chromium.launch({ args: ['--no-sandbox'] });
const ctx = await b.newContext({ viewport: { width: 1280, height: 720 }, ...(process.env.NOVIDEO ? {} : { recordVideo: { dir: out, size: { width: 640, height: 360 } } }) });
const p = await ctx.newPage();
await p.goto('http://localhost:4416/en/', { waitUntil: 'networkidle' });
await p.waitForSelector('.hero-loop.go', { timeout: 15000 });
const stats = await p.evaluate(() => new Promise((ok) => { const t = []; let last = performance.now(); const end = last + 4000;
  const f = (now) => { t.push(now - last); last = now; if (now < end) requestAnimationFrame(f); else { t.sort((a, b) => a - b); ok({ frames: t.length, median: t[Math.floor(t.length / 2)].toFixed(1), p95: t[Math.floor(t.length * 0.95)].toFixed(1), worst: t[t.length - 1].toFixed(1) }); } };
  requestAnimationFrame(f); }));
console.log('frame times (ms) over 4 s:', stats);
// speed the loop up 6x and record one full cycle (60 s -> 10 s)
await p.evaluate(() => document.getAnimations().forEach((a) => { a.playbackRate = 6; }));
await p.waitForTimeout(10500);
await ctx.close(); await b.close(); server.close();
