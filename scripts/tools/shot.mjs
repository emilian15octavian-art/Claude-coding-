// Screenshot one element of a built page. Usage: node scripts/tools/shot.mjs <path> <css selector> <width> <out.png> [dark]
import { chromium } from 'playwright';
import { startServer } from '../checks/serve.mjs';
const [u, sel, w, out, scheme] = process.argv.slice(2);
const server = await startServer(4414);
const b = await chromium.launch({ args: ['--no-sandbox'] });
const p = await b.newPage({ viewport: { width: +w, height: 900 }, deviceScaleFactor: 2, colorScheme: scheme === 'dark' ? 'dark' : 'light', reducedMotion: 'reduce' });
await p.goto(`http://localhost:4414${u}`, { waitUntil: 'networkidle' });
await p.locator(sel).first().screenshot({ path: out });
await b.close(); server.close();
