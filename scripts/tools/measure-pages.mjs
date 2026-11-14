// Page heights (how much scrolling) and sideways overflow at phone, tablet and desktop widths, from the built dist/.
// Usage: node scripts/tools/measure-pages.mjs [label]   → prints a table and saves reports/measure-<label>.json
import fs from 'node:fs';
import { chromium } from 'playwright';
import { startServer } from '../checks/serve.mjs';
const label = process.argv[2] || 'now';
const pages = ['/en/', '/en/music/', '/en/videos/', '/en/gallery/', '/en/about/'];
const widths = [360, 390, 768, 1280];
const server = await startServer(4410);
const b = await chromium.launch({ args: ['--no-sandbox'] });
const out = {};
for (const w of widths) {
  const p = await b.newPage({ viewport: { width: w, height: 800 }, reducedMotion: 'reduce' });
  for (const u of pages) {
    await p.goto(`http://localhost:4410${u}`, { waitUntil: 'networkidle' }).catch(() => {});
    const m = await p.evaluate(() => ({ h: document.documentElement.scrollHeight, over: document.documentElement.scrollWidth - document.documentElement.clientWidth }));
    (out[u] ??= {})[w] = m;
  }
  await p.close();
}
await b.close(); server.close();
fs.mkdirSync('reports', { recursive: true }); fs.writeFileSync(`reports/measure-${label}.json`, JSON.stringify(out, null, 1));
console.log(`page            ${widths.map((w) => String(w).padStart(7)).join('')}   (height in px; ! = sideways overflow)`);
for (const [u, r] of Object.entries(out)) console.log(u.padEnd(16) + widths.map((w) => `${r[w].h}${r[w].over > 1 ? '!' : ''}`.padStart(7)).join(''));
