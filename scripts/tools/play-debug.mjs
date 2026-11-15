// Prints how a Riff Runner run ends in the test browser (score, seconds, title) to debug the games page.
import { chromium } from 'playwright';
import { startServer } from '../checks/serve.mjs';
const server = await startServer(4441);
const b = await chromium.launch({ args: ['--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 380, height: 860 } });
p.on('pageerror', (e) => console.log('pageerror', e.message));
await p.route('**/api/games**', (q) => q.fulfill({ json: { week: [], all: [] } }));
await p.goto('http://localhost:4441/play/', { waitUntil: 'networkidle' });
const t0 = Date.now();
await p.click('[data-game="runner"] [data-start]');
await p.waitForSelector('[data-end][open]', { timeout: 60000 });
console.log('ended after', (Date.now() - t0) / 1000, 's', await p.locator('[data-end-title]').innerText(), await p.locator('[data-end-score]').innerText(), 'submit disabled:', await p.locator('[data-submit]').isDisabled());
await b.close(); server.close();
