// Opens every book on phone and desktop, checks text fits and every link answers. node tools/bookshelf/test.mjs FILE SHOTS_DIR
import { chromium } from 'playwright';
const [f, out] = process.argv.slice(2); let bad = 0; const say = (m) => { bad++; console.log('❌', m); };
const b = await chromium.launch(); const links = new Set();
for (const [w, h] of [[390, 844], [320, 640], [1280, 900]]) {
  const p = await b.newPage({ viewport: { width: w, height: h } }); await p.goto('file://' + f);
  const cut = await p.$$eval('.spine', (s) => s.filter((e) => e.scrollHeight > e.clientHeight + 1 || e.scrollWidth > e.clientWidth + 1).map((e) => e.textContent));
  if (cut.length) say(`${w}: spine cut: ${cut}`);
  if (await p.evaluate(() => document.documentElement.scrollWidth > innerWidth)) say(`${w}: page wider than screen`);
  const n = await p.locator('.spine').count();
  for (let i = 0; i < n; i++) {
    await p.locator('.spine').nth(i).focus(); await p.keyboard.press('Enter');
    links.add(await p.getAttribute('#a', 'href'));
    const over = await p.$eval('.page', (e) => e.scrollHeight > e.clientHeight + 1 || e.scrollWidth > e.clientWidth + 1);
    if (over) say(`${w}: book ${i} text cut`);
    if (i === 1) { await p.waitForTimeout(2100); if (out) await p.screenshot({ path: `${out}/shelf-open-${w}.png` }); await p.locator('#a').click({ trial: true }); }
    if (i % 2) await p.keyboard.press('Escape'); else await p.locator('#x').click({ force: true });
    if (await p.$eval('#d', (d) => d.open)) say(`${w}: book ${i} did not close`);
  }
  if (out) await p.screenshot({ path: `${out}/shelf-${w}.png`, fullPage: true });
  await p.fill('#q', 'doubt'); if (!(await p.locator('.spine:visible').count())) say('search finds nothing');
  await p.fill('#q', 'zzz'); if (!(await p.textContent('#none'))) say('no empty message');
  console.log(w, n, 'books opened'); await p.close();
}
await b.close();
for (const u of links) { const r = await fetch(u.includes('youtube') ? `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(u)}` : u).catch((e) => ({ status: e.message })); if (r.status !== 200) say(`${u} ${r.status}`); }
console.log(links.size, 'links;', bad ? `${bad} problems` : 'all good'); process.exit(bad ? 1 : 0);
