// Pictures for the games page, taken from the real games (public/play/img/g-<game>.webp) and the stills of the songs'
// own videos (s-<song>.webp). Run after a game changes its look: node scripts/tools/make-game-pictures.mjs (needs dist/).
import { chromium } from 'playwright';
import sharp from 'sharp';
import { startServer } from '../checks/serve.mjs';
const out = 'public/play/img';
const server = await startServer(4478), b = await chromium.launch({ args: ['--no-sandbox'] });
const PLAN = { platform: ['ArrowRight', 5200], runner: ['ArrowUp', 6500], blocks: ['Space', 2600], rhythm: ['KeyF', 5200], squad: ['ArrowLeft', 1300], sling: ['Space', 1700], brawl: ['ArrowRight', 3400], pet: [null, 1200] };
await Promise.all(Object.entries(PLAN).map(async ([g, [key, ms]]) => {
  const p = await b.newPage({ viewport: { width: 900, height: 900 } });
  await p.route('**/api/**', (r) => r.fulfill({ json: {} }));
  await p.goto(`http://localhost:4478/play/#${g}`); await p.waitForTimeout(400);
  await p.evaluate((x) => document.querySelector(`[data-game="${x}"] [data-start]`)?.click(), g);
  const t0 = Date.now(), hold = g === 'platform' || g === 'brawl';
  if (hold) await p.keyboard.down(key);
  while (Date.now() - t0 < ms) { if (g === 'platform') { await p.keyboard.press('Space', { delay: 160 }); } else if (g === 'brawl') await p.keyboard.press('Space'); else if (key) await p.keyboard.press(g === 'blocks' && Math.random() < 0.6 ? ['ArrowLeft', 'ArrowRight', 'ArrowUp'][Math.floor(Math.random() * 3)] : key); await p.waitForTimeout(g === 'squad' ? 260 : 150); }
  const png = await p.evaluate((x) => document.querySelector(`[data-game="${x}"] [data-canvas]`).toDataURL('image/png'), g);
  await sharp(Buffer.from(png.split(',')[1], 'base64')).resize(320, 240, { fit: 'cover', position: { blocks: 'south', runner: 'south', squad: 'north', brawl: 'southeast', sling: 'southeast' }[g] ?? 'centre' }).webp({ quality: 78 }).toFile(`${out}/g-${g}.webp`);
}));
await sharp(`${out}/p1.jpg`).resize(320, 240).webp({ quality: 70 }).toFile(`${out}/g-library.webp`);
for (const s of ['killer-maze', 'cornucopium', 'gray-gatz-be', 'insurrexion-mania']) await sharp(`src/assets/images/film/${s}.jpg`).resize(480, 270, { fit: 'cover', position: 'top' }).webp({ quality: 72 }).toFile(`${out}/s-${s}.webp`);
await b.close(); server.close?.(); process.exit(0);
