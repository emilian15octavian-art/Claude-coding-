// Height of each top-level block of a page at a given width (where the scrolling goes). Usage: node … <path> <width>
import { chromium } from 'playwright';
import { startServer } from '../checks/serve.mjs';
const [u = '/en/', w = '390'] = process.argv.slice(2);
const server = await startServer(4411);
const b = await chromium.launch({ args: ['--no-sandbox'] });
const p = await b.newPage({ viewport: { width: +w, height: 800 }, reducedMotion: 'reduce' });
await p.goto(`http://localhost:4411${u}`, { waitUntil: 'networkidle' }).catch(() => {});
const rows = await p.evaluate(() => [...document.querySelectorAll('body > *, main > *')].filter((e) => e.offsetHeight > 30 && e.tagName !== 'MAIN').map((e) => [Math.round(e.offsetHeight), `${e.tagName.toLowerCase()}${e.id ? '#' + e.id : ''}.${String(e.className).split(' ').slice(0, 2).join('.')} ${(e.querySelector('h1,h2')?.textContent || '').trim().slice(0, 40)}`]));
for (const [h, n] of rows) console.log(String(h).padStart(6), n);
await p.screenshot({ path: process.argv[4] || '/dev/null', fullPage: true }).catch(() => {});
await b.close(); server.close();
