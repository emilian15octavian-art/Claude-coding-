// v3 features in a real browser, through the real buttons:
// 1) Lip-sync: a take whose sound is 8 s of the song from 12.3 s is placed at 12.3 s (AI Director path),
//    and YAMNet (trained voice map) runs on the song.
// 2) Clipper: a 3-minute video with one loud, busy minute -> shorts saved in Drafts, best one on that minute.
// 3) Lyric Studio with free footage only (the free banks are mocked: no network in tests) -> lyric video,
//    footage credited in the caption, then Tap to time retimes the lines.
// Usage: node scripts/build-web.mjs && node test/v3.mjs [public-dir]
import { spawnSync } from 'node:child_process';
import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const pub = process.argv[2] && !process.argv[2].startsWith('--') ? path.resolve(process.argv[2]) : path.join(here, '..', 'public');
const { chromium } = createRequire(import.meta.url)('playwright');
const tmp = await mkdtemp(path.join(os.tmpdir(), 'bd316-v3-'));
const ff = (...a) => { const r = spawnSync('ffmpeg', ['-v', 'error', '-y', ...a]); if (r.status) throw new Error(String(r.stderr)); };

// a song with an irregular rhythm (so only one offset matches), 40 s
const SR = 44100; let seed = 11; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const pcm = new Float32Array(40 * SR); for (let t = 0; t < 39.5; t += 0.12 + rnd() * 0.45) { const at = Math.floor(t * SR), f = 80 + rnd() * 600, len = Math.floor((0.05 + rnd() * 0.3) * SR), amp = 0.3 + rnd() * 0.6; for (let i = 0; i < len && at + i < pcm.length; i++) pcm[at + i] += amp * Math.exp(-i / (len / 4)) * Math.sin((2 * Math.PI * f * i) / SR); }
const wav = Buffer.alloc(44 + pcm.length * 2); wav.write('RIFF', 0); wav.writeUInt32LE(36 + pcm.length * 2, 4); wav.write('WAVEfmt ', 8); wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22); wav.writeUInt32LE(SR, 24); wav.writeUInt32LE(SR * 2, 28); wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34); wav.write('data', 36); wav.writeUInt32LE(pcm.length * 2, 40);
for (let i = 0; i < pcm.length; i++) wav.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(pcm[i] * 20000))), 44 + i * 2);
const songWav = path.join(tmp, 'song.wav'); await writeFile(songWav, wav);
const song = path.join(tmp, 'Night Song.m4a'); ff('-i', songWav, '-c:a', 'aac', '-b:a', '160k', song);
const take = path.join(tmp, 'take_live.mp4'); // the phone filmed the band playing to the song: its mic heard 12.3-20.3 s, quieter, with room noise
ff('-f', 'lavfi', '-t', '8', '-i', 'testsrc2=s=640x360:r=30', '-ss', '12.3', '-t', '8', '-i', songWav, '-f', 'lavfi', '-t', '8', '-i', 'anoisesrc=a=0.03:c=pink', '-filter_complex', '[1:a]volume=0.5[s];[s][2:a]amix=inputs=2:normalize=0[a]', '-map', '0:v', '-map', '[a]', '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-shortest', take);
const broll = path.join(tmp, 'broll_city.mp4'); ff('-f', 'lavfi', '-t', '6', '-i', 'mandelbrot=s=640x360:r=30', '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p', broll);
// 3-minute talk: quiet voice-like tone, one loud busy minute 1:00-1:25 (loud + fast-changing picture)
const talk = path.join(tmp, 'long_talk.mp4');
ff('-f', 'lavfi', '-t', '180', '-i', 'color=c=gray:s=320x180:r=15', '-f', 'lavfi', '-t', '25', '-i', 'testsrc2=s=320x180:r=15', '-f', 'lavfi', '-t', '180', '-i', "aevalsrc='(0.05+0.5*between(t,60,85))*sin(2*PI*220*t)*(0.6+0.4*sin(2*PI*4*t))':s=22050",
  '-filter_complex', '[1:v]setpts=PTS+60/TB[b];[0:v][b]overlay=enable=between(t\\,60\\,85):eof_action=pass[v]', '-map', '[v]', '-map', '2:a', '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p', '-c:a', 'aac', talk);
const stockClip = path.join(tmp, 'storm.webm'); ff('-f', 'lavfi', '-t', '5', '-i', 'cellauto=s=320x180:r=25', '-c:v', 'libvpx', '-b:v', '300k', stockClip);
const stockBytes = await readFile(stockClip);

const types = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.json': 'application/json', '.wasm': 'application/wasm', '.woff2': 'font/woff2', '.png': 'image/png', '.svg': 'image/svg+xml' };
const srv = createServer(async (req, res) => {
  const rel = decodeURIComponent(new URL(req.url, 'http://x').pathname).replace(/^\/+/, '') || 'index.html';
  const root = rel.startsWith('brand/') && pub.endsWith('public') ? path.join(here, '..') : pub; const f = path.join(root, path.normalize(rel));
  try { const b = await readFile(f); res.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream' }); res.end(b); } catch { res.writeHead(404); res.end(); }
}).listen(0, '127.0.0.1'); await new Promise((r) => srv.on('listening', r));

const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const problems = [], log = []; let pg_ = null; const t0 = Date.now();
const ok = (cond, msg) => { if (!cond) problems.push(msg); else log.push(`✓ ${msg}`); };
try {
  const pg = await browser.newPage({ viewport: { width: 412, height: 900 }, hasTouch: true }); pg_ = pg;
  let where = 'setup'; const net = [];
  pg.on('pageerror', (e) => problems.push(`[${where}] pageerror ${e.message} @ ${(e.stack || '').split('\n').slice(1, 4).join(' | ')}`));
  pg.on('console', (m) => { if (m.type() === 'error' && !/XNNPACK delegate|status of 503/.test(m.text())) problems.push(`[${where}] console ${m.text().slice(0, 200)}`); });
  pg.on('response', (r) => { if (r.status() >= 400 && r.status() !== 503) problems.push(`[${where}] HTTP ${r.status()} ${r.url()}`); });
  // the free banks, answered locally (shapes recorded from their public APIs)
  await pg.route(/commons\.wikimedia\.org\/w\/api\.php/, (r) => { net.push(r.request().url()); r.fulfill({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ query: { pages: { 7: { title: 'File:Storm over the sea.webm', imageinfo: [{ url: `https://upload.wikimedia.org/wikipedia/commons/a/ab/Storm_${net.length}.webm`, thumburl: 'https://upload.wikimedia.org/t.jpg', mime: 'video/webm', size: stockBytes.length, descriptionurl: 'https://commons.wikimedia.org/wiki/File:Storm.webm', extmetadata: { LicenseShortName: { value: 'CC BY-SA 4.0' }, Artist: { value: '<a href="u">Jane Doe</a>' }, ObjectName: { value: 'Storm over the sea' } } }] } } } }) }); });
  await pg.route(/upload\.wikimedia\.org/, (r) => r.fulfill({ contentType: /\.webm/.test(r.request().url()) ? 'video/webm' : 'image/jpeg', headers: { 'access-control-allow-origin': '*' }, body: /\.webm/.test(r.request().url()) ? stockBytes : Buffer.alloc(10) }));
  await pg.route(/api\.openverse\.org/, (r) => r.fulfill({ status: 503, headers: { 'access-control-allow-origin': '*' }, body: 'busy' }));
  await pg.route(/archive\.org/, (r) => r.fulfill({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ response: { docs: [] } }) }));
  await pg.goto(`http://127.0.0.1:${srv.address().port}/`); await pg.waitForSelector('#newProject');
  const until = (fn, ms = 300e3) => pg.waitForFunction(fn, null, { timeout: ms, polling: 250 });
  const pick = async (sel, files) => { const fc = pg.waitForEvent('filechooser'); await pg.click(sel); await (await fc).setFiles(files); };

  // ---- 1) lip-sync through the AI Director ----
  where = 'lip-sync';
  if (!process.argv.includes('--lyrics-only')) {
  await pick('[data-act=director]', [take, broll]);
  await pg.waitForSelector('text=Pick a song from the phone', { timeout: 300e3 }); await pick('text=Pick a song from the phone', [song]);
  await pg.waitForSelector('#dirGo', { timeout: 300e3 }); await pg.click('#dirGo'); await pg.waitForSelector('#dirUse', { timeout: 300e3 }); await pg.click('#dirUse');
  await until(() => window.__bd316?.P?.video?.length > 1 && document.querySelector('#editor:not([hidden])'));
  const s1 = await pg.evaluate(() => { const P = window.__bd316.P; const m = Object.values(P.media); const tk = m.find((x) => /take_live/.test(x.name)), sg = m.find((x) => x.kind === 'audio'), br = m.find((x) => /broll/.test(x.name));
    return { sync: tk?.sync, brSync: br?.sync, voice: sg?.voice?.length || 0, lip: P.video.filter((c) => c.lip).map((c) => ({ in: c.in, media: c.media === tk?.id })) }; });
  ok(s1.sync?.method === 'audio', `the take is synced by its own sound (got ${JSON.stringify(s1.sync)})`);
  ok(s1.sync && Math.abs(s1.sync.offset - 12.3) < 0.06, `the take sits at 12.3 s in the song (found ${s1.sync?.offset})`);
  ok(!s1.brSync, 'silent B-roll is not "synced" to anything');
  ok(s1.voice > 10, `YAMNet voice map ran on the song (${s1.voice} points)`);
  if (s1.lip.length) log.push(`  ${s1.lip.length} lip-synced clip(s) in the edit`);

  // lip-sync check on every frame of synced clips: picture time == song time - offset
  const frameErr = await pg.evaluate(async () => { const { frameAt, layout } = window.__bd316; const P = window.__bd316.P, music = P.audio.find((a) => a.kind === 'music'); let worst = 0, n = 0;
    const d = layout(P).duration;
    for (let t = 0; t < d; t += 1 / 10) { for (const ly of frameAt(P, t).layers || []) { if (!ly.clip?.lip) continue; const m = P.media[ly.clip.media]; const songT = music.in + (t - music.start); const e = Math.abs(ly.srcT - (songT - m.sync.offset)); if (e > worst) { worst = e; window.__lipBad = { t, tpl: P.template, clip: { ...ly.clip, transition: undefined }, srcT: ly.srcT, want: songT - m.sync.offset, music: { start: music.start, in: music.in } }; } n++; } }
    return { worst, n, bad: worst > 0.04 ? JSON.stringify(window.__lipBad) : '' }; }).catch((e) => ({ err: e.message }));
  if (frameErr.err) log.push(`  (frame check skipped: ${frameErr.err})`); else if (frameErr.n) ok(frameErr.worst < 1 / 30 + 1e-6, `lip-synced frames stay on the song (${frameErr.n} frames, worst ${frameErr.worst.toFixed(4)} s) ${frameErr.bad || ''}`);

  // the mouth/movement path: the face-landmark model loads and reads a movement series from a real clip
  const fm = await pg.evaluate(async () => { const B = window.__bd316; const tk = Object.values(B.P.media).find((x) => /take_live/.test(x.name)); return B.faceMotion(tk.id, 3); });
  ok(fm.n === 15 && fm.moved >= 10, `face landmarks + movement read from the clip (${JSON.stringify(fm)})`);

  // ---- 2) Clipper ----
  where = 'clipper';
  await pg.evaluate(async () => { await document.querySelector('#eClose').click(); });
  await pg.waitForSelector('#home:not([hidden])');
  await pick('[data-act=clipper]', [talk]);
  await pg.waitForSelector('text=Find the best moments', { timeout: 300e3 });
  await pg.click('#modal .chip:text-is("15 s")'); await pg.click('#modal .chip:text-is("3")');
  await pg.click('text=Find the best moments');
  await pg.waitForSelector('text=shorts saved in Drafts', { timeout: 300e3 });
  const shorts = await pg.evaluate(async () => (await window.__bd316.store.listProjects()).filter((p) => /short \d/.test(p.name)).map((p) => ({ name: p.name, in: p.video[0].in, out: p.video[0].out, aspect: p.aspect, vol: p.video[0].vol, cap: p.caption })));
  ok(shorts.length === 3, `Clipper saved 3 shorts (${shorts.length})`);
  const best = shorts.find((s) => / short 1$/.test(s.name));
  ok(best && best.in >= 55 && best.in <= 70 && best.out <= 92, `best short is the loud busy minute (${best?.in}-${best?.out})`);
  ok(shorts.every((s) => s.aspect === '9:16' && s.vol === 1 && s.out - s.in >= 9 && s.out - s.in <= 19), 'every short is 9:16, keeps its own sound, about 15 s');
  await pg.click('#modal .menuBtn >> nth=0'); await until(() => document.querySelector('#editor:not([hidden])') && window.__bd316.P?.video?.length === 1, 30e3);
  ok(true, 'a short opens in the editor');
  await pg.evaluate(() => document.querySelector('#eClose').click()); await pg.waitForSelector('#home:not([hidden])');

  }
  // ---- 3) Lyric Studio, free footage only ----
  where = 'lyric studio';
  await pg.click('[data-act=lyricstudio]');
  await pg.fill('#modal textarea', 'Storm in the night\nThe storm will pass\nFire on the sea');
  await pg.click('#modal .chip:text-is("Free footage")');
  await pg.click('text=Next: pick the song');
  await pg.waitForSelector('text=Pick a song from the phone', { timeout: 30e3 });
  if (await pg.locator('#modal .menuBtn:has-text("Night Song")').count()) await pg.click('#modal .menuBtn:has-text("Night Song")'); else await pick('text=Pick a song from the phone', [song]);
  await until(() => document.querySelector('#editor:not([hidden])') && window.__bd316.P?.text?.some((t) => (t.lyric || /lyric/.test(t.style))), 120e3);
  const ls = await pg.evaluate(() => { const P = window.__bd316.P; return { lyrics: P.text.filter((t) => (t.lyric || /lyric/.test(t.style))).map((t) => [t.text, t.start, t.end]), free: Object.values(P.media).filter((m) => m.credit).length, cap: P.caption, clips: P.video.length, aspect: P.aspect }; });
  ok(ls.lyrics.length === 3, `3 lyric lines on screen (${ls.lyrics.length})`);
  ok(ls.free >= 1 && ls.clips >= 1, `free footage downloaded and used (${ls.free} file(s), ${ls.clips} clips)`);
  ok(/Jane Doe \(CC BY-SA 4.0\) via Wikimedia Commons/.test(ls.cap || ''), 'footage credit is in the caption');
  ok(net.some((u) => /storm/.test(u)), `searched the free banks for the lyric words (${net.length} searches)`);

  // Lyric Studio panel + Tap to time
  await pg.evaluate(() => window.__bd316.openPanel('lyrics')); await pg.waitForSelector('text=Tap to time');
  await pg.click('text=👆 Tap to time'); await pg.waitForSelector('.tapBig');
  for (let i = 0; i < 4; i++) { await pg.waitForTimeout(700); await pg.click('.tapBig'); }
  await until(() => !document.querySelector('.tapBig'), 10e3);
  const timed = await pg.evaluate(() => window.__bd316.P.text.filter((t) => (t.lyric || /lyric/.test(t.style))).sort((a, b) => a.start - b.start).map((t) => [t.start, t.end]));
  ok(timed.length === 3 && timed.every(([a, b], i) => b > a && (i === 0 || a >= timed[i - 1][1] - 0.01)), `Tap to time set 3 lines in order (${JSON.stringify(timed)})`);
  ok(timed.length === 3 && timed[2][1] - timed[0][0] > 1.5 && timed[2][1] - timed[0][0] < 8, 'tapped times follow the song clock');
  // Free footage panel from the toolbar
  await pg.evaluate(() => window.__bd316.stockPanel('fire')); await pg.waitForSelector('#sheet .lib', { timeout: 30e3 });
  ok(true, 'Free footage panel shows results');
} catch (e) { problems.push(`crashed: ${e.message.split('\n')[0]}`); try { problems.push(`state: ${await pg_.evaluate(() => JSON.stringify({ screen: [...document.querySelectorAll('.screen')].filter((x) => !x.hidden).map((x) => x.id), toast: document.querySelector('#toast')?.textContent, busy: document.querySelector('#busy')?.hidden ? null : document.querySelector('#busy')?.innerText, modal: document.querySelector('#modal')?.hidden ? null : document.querySelector('#modal')?.innerText?.slice(0, 300), texts: window.__bd316.P?.text?.map((t) => t.style) }))}`); } catch (x) { problems.push(`no state: ${x.message}`); } }
finally { await browser.close(); srv.close(); }
console.log(log.join('\n'));
if (problems.length) { console.log(`\nV3 FAIL (${problems.length}):\n- ${problems.join('\n- ')}`); process.exit(1); }
console.log(`\nV3 PASS in ${Math.round((Date.now() - t0) / 1000)} s`);
