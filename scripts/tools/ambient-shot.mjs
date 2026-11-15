// Screenshots further down the homepage with the ambient colour of two different hero photos (blue, then red).
import { chromium } from 'playwright';
import { startServer } from '../checks/serve.mjs';
const out = process.argv[2] || 'amb';
const server = await startServer(4418);
const b = await chromium.launch({ args: ['--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 390, height: 780 } });
await p.goto('http://localhost:4418/en/', { waitUntil: 'networkidle' });
await p.evaluate(() => scrollTo(0, 1500)); await p.waitForTimeout(500);
await p.screenshot({ path: `${out}-blue.png` });
await p.evaluate(() => { const a = document.querySelector('[data-ambient]'); a.style.transition = 'none'; a.style.setProperty('--amb1', '#bd3e4b'); a.style.setProperty('--amb2', '#ab7266'); });
await p.waitForTimeout(200); await p.screenshot({ path: `${out}-red.png` });
await b.close(); server.close();
