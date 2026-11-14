// Phone screenshots: the homepage with the side tab, the open Explore drawer, and a Mr. D.O.M. bubble.
import { chromium } from 'playwright';
import { startServer } from '../checks/serve.mjs';
const out = process.argv[2] || 'shot';
const server = await startServer(4417);
const b = await chromium.launch({ args: ['--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 390, height: 780 }, deviceScaleFactor: 2, reducedMotion: 'reduce' });
await p.addInitScript(() => { window.__domNudgeFirst = 300; });
await p.goto('http://localhost:4417/en/', { waitUntil: 'networkidle' });
await p.evaluate(() => scrollTo(0, 900)); await p.waitForTimeout(900);
await p.screenshot({ path: `${out}-page.png` });
await p.click('[data-drawer-tab]'); await p.waitForTimeout(400);
await p.screenshot({ path: `${out}-drawer.png` });
await b.close(); server.close();
