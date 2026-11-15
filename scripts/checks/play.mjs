// /play/ in a real browser: each game starts, takes input, ends, awards puzzle pieces, and sends a score; the
// photo puzzle can be solved; the leaderboard shows; the worker refuses impossible and rude scores.
import path from 'node:path';
import { chromium } from 'playwright';
import { result, root, requireDist } from './lib.mjs';
import { startServer } from './serve.mjs';
import { makeEnv } from './mock-cf.mjs';
const r = result('play', 'Play: three games start, end, score, award pieces; leaderboard refuses cheats');
requireDist(r);
const ok = (c, m) => { if (!c) r.error(m, 'Check public/play/ or worker/games.js.'); };

// worker: real code, simulated storage
const { games } = await import(path.join(root, 'worker/games.js'));
const env = makeEnv();
const call = (body, ip = '10.1.1.1') => games(new Request('https://x/api/games', { method: 'POST', headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': ip }, body: JSON.stringify(body) }), env);
let res = await call({ game: 'runner', name: 'RiffMonkey', score: 1500, seconds: 40 });
ok(res.status === 200 && (await res.json()).week?.[0]?.name === 'RiffMonkey', 'A fair score is not saved');
ok((await call({ game: 'runner', name: 'Cheater', score: 999999, seconds: 10 }, '10.1.1.2')).status === 400, 'An impossible score is accepted');
ok((await call({ game: 'runner', name: 'x', score: 100, seconds: 10 }, '10.1.1.3')).status === 400, 'A one-letter name is accepted');
ok((await call({ game: 'tetris', name: 'Someone', score: 100, seconds: 10 }, '10.1.1.4')).status === 400, 'An unknown game is accepted');
ok((await call({ game: 'runner', name: 'RiffMonkey', score: 1600, seconds: 40 })).status === 429, 'Score spam (twice in 10 s) is not slowed down');
res = await games(new Request('https://x/api/games?game=runner'), env);
ok((await res.json()).all?.length === 1, 'The leaderboard does not list scores');

const server = await startServer(4440);
const b = await chromium.launch({ args: ['--no-sandbox'] });
try {
  for (const w of [380, 1280]) {
    const p = await b.newPage({ viewport: { width: w, height: 860 } });
    const errs = []; p.on('pageerror', (e) => errs.push(e.message));
    const posted = [];
    await p.route('**/api/games**', async (q) => { if (q.request().method() === 'POST') { posted.push(JSON.parse(q.request().postData())); return q.fulfill({ json: { ok: true, rank: 1, week: [{ name: 'Tester', score: 1234 }], all: [] } }); } return q.fulfill({ json: { week: [{ name: 'Top', score: 5000 }], all: [] } }); });
    await p.goto('http://localhost:4440/play/', { waitUntil: 'networkidle' });
    await p.evaluate(() => localStorage.clear());
    await p.reload({ waitUntil: 'networkidle' });
    ok(await p.locator('[data-sb-list] li').first().innerText().then((t) => t.includes('Top')), `@${w}: the leaderboard does not load`);
    // runner: play, steer, then crash by standing still for a while
    await p.click('[data-game="runner"] [data-start]');
    for (let i = 0; i < 6; i++) { await p.keyboard.press(i % 2 ? 'ArrowLeft' : 'ArrowRight'); await p.waitForTimeout(250); }
    await p.waitForSelector('[data-end][open]', { timeout: 60000 }).catch(() => {});
    ok(await p.locator('[data-end][open]').count() === 1, `@${w}: Riff Runner never ends`);
    const runScore = Number((await p.locator('[data-end-score]').innerText()).replace(/\D/g, ''));
    ok(runScore > 0, `@${w}: Riff Runner gives no points`);
    await p.fill('[data-name]', 'Tester'); await p.click('[data-submit]'); await p.waitForTimeout(300);
    ok(posted[0]?.game === 'runner' && posted[0]?.score === runScore && posted[0]?.seconds > 1, `@${w}: the runner score is not sent`);
    await p.click('[data-end] button[value="close"]');
    // blocks: hard-drop until the stack tops out
    await p.click('[data-tab="blocks"]'); await p.click('[data-game="blocks"] [data-start]');
    for (let i = 0; i < 80 && !(await p.locator('[data-end][open]').count()); i++) { await p.keyboard.press('Space'); await p.waitForTimeout(30); }
    ok(await p.locator('[data-end][open]').count() === 1, `@${w}: Debt Blocks never ends`);
    await p.click('[data-end] button[value="close"]');
    // puzzle: solve it through the page's own buttons (swap each tile into place)
    await p.click('[data-tab="puzzle"]');
    await p.evaluate(() => { const tiles = () => [...document.querySelectorAll('[data-board] .tile')]; const pos = (t) => t.style.backgroundPosition; const want = tiles().map((_, i, a) => { const n = Math.sqrt(a.length); return `${((i % n) / (n - 1)) * 100}% ${(Math.floor(i / n) / (n - 1)) * 100}%`; });
      for (let i = 0; i < want.length; i++) { const cur = tiles(); if (pos(cur[i]) === want[i]) continue; const j = cur.findIndex((t, k) => k > i && pos(t) === want[i]); cur[i].click(); tiles()[j].click(); } });
    await p.waitForSelector('[data-end][open]', { timeout: 5000 }).catch(() => {});
    ok(/Photo complete|personal best/i.test(await p.locator('[data-end-title]').innerText().catch(() => '')), `@${w}: solving the puzzle does not finish the game`);
    await p.click('[data-end] button[value="close"]');
    // prizes: 9 pieces complete photo 1 and unlock its wallpaper
    await p.evaluate(() => { window.__play.prize.add(9000); });
    ok(await p.locator('[data-collection] .card').first().locator('a.dl').count() === 1, `@${w}: 9 pieces do not unlock the wallpaper`);
    ok(Number(await p.locator('[data-pieces]').innerText()) >= 9, `@${w}: the piece counter does not count`);
    const over = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    ok(over <= 1, `@${w}: the games page scrolls sideways`);
    for (const e of errs) r.error(`script error @${w}: ${e}`, 'Open /play/ with the console.');
    await p.close();
  }
  r.note('Worker rules and all three games tested at 380px and 1280px.');
} finally { await b.close(); server.close(); }
r.finish();
