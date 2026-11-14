// Captures the homepage hero at several moments of its background loop (sped up), to check how it looks.
import { chromium } from 'playwright';
import { startServer } from '../checks/serve.mjs';
const [w = '1280', out = 'hero'] = process.argv.slice(2);
const server = await startServer(4415);
const b = await chromium.launch({ args: ['--no-sandbox'] });
const p = await b.newPage({ viewport: { width: +w, height: +w < 600 ? 760 : 800 } });
await p.goto('http://localhost:4415/en/', { waitUntil: 'networkidle' });
await p.waitForSelector('.hero-loop.go', { timeout: 15000 });
const times = [3, 8, 13, 18, 23, 28, 33, 38];
for (const [i, t] of times.entries()) {
  // jump every animation to time t (seconds) so the frames show each photo and its colours
  await p.evaluate((t) => document.getAnimations().forEach((a) => { a.pause(); const d = Number(getComputedStyle(a.effect.target).animationDelay.replace('s', '')) || 0; a.currentTime = Math.max(0, t - 0) * 1000; void d; }), t);
  await p.waitForTimeout(150);
  await p.locator('.hero').screenshot({ path: `${out}-${i}.png` });
}
console.log(await p.evaluate(() => ({ anims: document.getAnimations().length, slides: document.querySelectorAll('.hero-loop .slide').length, over: document.documentElement.scrollWidth - document.documentElement.clientWidth })));
await b.close(); server.close();
