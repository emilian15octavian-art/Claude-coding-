// Like find-overflow, but reports the outermost elements past the right edge whatever their parents are.
import { chromium } from 'playwright';
import { startServer } from '../checks/serve.mjs';
const [u = '/en/', w = '390'] = process.argv.slice(2);
const server = await startServer(4413);
const b = await chromium.launch({ args: ['--no-sandbox'] });
const p = await b.newPage({ viewport: { width: +w, height: 800 }, reducedMotion: 'reduce' });
await p.goto(`http://localhost:4413${u}`, { waitUntil: 'networkidle' }).catch(() => {});
console.log(await p.evaluate(() => {
  const W = document.documentElement.clientWidth, out = [];
  for (const e of document.querySelectorAll('body *')) {
    const r = e.getBoundingClientRect(); if (r.width === 0 || r.right <= W + 1) continue;
    const pr = e.parentElement.getBoundingClientRect(); if (pr.right > W + 1) continue;
    out.push(`${e.tagName.toLowerCase()}.${String(e.className).split(' ')[0]} right=${Math.round(r.right)} parentOverflowX=${getComputedStyle(e.parentElement).overflowX} parent=${e.parentElement.tagName}.${String(e.parentElement.className).split(' ')[0]}`);
  }
  return out.slice(0, 10);
}));
await b.close(); server.close();
