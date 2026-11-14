// Lists elements that stick out past the right edge of the screen (cause of sideways page scrolling).
import { chromium } from 'playwright';
import { startServer } from '../checks/serve.mjs';
const [u = '/en/', w = '390'] = process.argv.slice(2);
const server = await startServer(4412);
const b = await chromium.launch({ args: ['--no-sandbox'] });
const p = await b.newPage({ viewport: { width: +w, height: 800 }, reducedMotion: process.env.MOTION === 'full' ? 'no-preference' : 'reduce' });
await p.goto(`http://localhost:4412${u}`, { waitUntil: 'networkidle' }).catch(() => {});
console.log(await p.evaluate(() => {
  const W = document.documentElement.clientWidth, out = [];
  for (const e of document.querySelectorAll('body *')) {
    const r = e.getBoundingClientRect(); if (r.width === 0 || r.right <= W + 1) continue;
    // skip things inside a container that scrolls sideways on purpose
    let a = e.parentElement, inside = false; while (a && a !== document.body) { const o = getComputedStyle(a).overflowX; if (o === 'auto' || o === 'scroll' || o === 'hidden' || o === 'clip') { inside = true; break; } a = a.parentElement; }
    if (!inside) out.push(`${e.tagName.toLowerCase()}.${String(e.className).split(' ')[0]} right=${Math.round(r.right)} w=${Math.round(r.width)}`);
  }
  return { W, sw: document.documentElement.scrollWidth, out: out.slice(0, 10) };
}));
await b.close(); server.close();
