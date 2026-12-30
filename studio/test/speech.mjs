// Videos with people talking in them (Dip, 30 Dec 2026: "I could not edit videos that have original
// audio spoken in them"). Real talking clips (espeak-ng voice baked into the MP4) are imported from
// the gallery and edited the way a person does: play twice, volume, split, extract the voice, undo,
// auto captions from the speech, fix a caption by typing, add a song over it, export and measure that
// the speech is in the exported file.
// Usage: node scripts/build-web.mjs && node test/speech.mjs [public-dir]
import { spawnSync } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const pub = process.argv[2] && !process.argv[2].startsWith('--') ? path.resolve(process.argv[2]) : path.join(here, '..', 'public');
const { chromium } = createRequire(import.meta.url)('playwright');
const tmp = await mkdtemp(path.join(os.tmpdir(), 'bd316-speech-'));
const run = (cmd, a) => { const r = spawnSync(cmd, a, { encoding: 'utf8' }); if (r.status) throw new Error(`${cmd}: ${r.stderr}`); return r; };
const lines = ['Hello everyone, this is our new song and we made it after work.', 'Thank you for watching, see you at the concert on Friday.'];
const clips = lines.map((txt, i) => {
  const wav = path.join(tmp, `say_${i}.wav`), mp4 = path.join(tmp, `talk_${i}.mp4`);
  run('espeak-ng', ['-s', '150', '-w', wav, txt]);
  run('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', `testsrc2=s=720x1280:r=30`, '-i', wav, '-af', 'apad', '-t', '6', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-shortest', mp4]);
  return mp4;
});
const song = path.join(tmp, 'song.m4a'); run('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', "aevalsrc='0.5*exp(-30*mod(t,0.5))*sin(2*PI*55*t):s=44100:d=14'", '-c:a', 'aac', song]);

const types = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.json': 'application/json', '.wasm': 'application/wasm', '.woff2': 'font/woff2', '.png': 'image/png', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' };
const app = createServer(async (req, res) => {
  const rel = decodeURIComponent(new URL(req.url, 'http://x').pathname).replace(/^\/+/, '') || 'index.html';
  const root = rel.startsWith('brand/') && pub.endsWith('public') ? path.join(here, '..') : pub;
  const f = path.join(root, path.normalize(rel)); if (!f.startsWith(root)) { res.writeHead(403); return res.end(); }
  try { const b = await readFile(f); res.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream' }); res.end(b); } catch { res.writeHead(404); res.end(); }
}).listen(0, '127.0.0.1');
await new Promise((r) => app.on('listening', r));

const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const pg = await browser.newPage({ viewport: { width: 360, height: 780 }, hasTouch: true, acceptDownloads: true });
const errs = []; pg.on('pageerror', (e) => errs.push(e.message));
const E = (fn, arg) => pg.evaluate(fn, arg);
const results = []; let n = 0;
async function check(name, fn) {
  n++; let ok = false, detail = '';
  try { const r = await fn(); if (Array.isArray(r)) [ok, detail] = r; else ok = !!r; } catch (e) { detail = e.message.split('\n')[0].slice(0, 160); }
  results.push({ name, ok }); console.log(`${ok ? 'PASS' : 'FAIL'} S${String(n).padStart(2, '0')} ${name}${detail ? ` (${detail})` : ''}`);
}
const closeSheet = async () => { if (await pg.locator('#sheet:not([hidden])').count()) await pg.click('#sheetClose'); await pg.waitForTimeout(120); };
const tool = async (label) => { const b = pg.locator('#toolbar .tool', { hasText: new RegExp(`^\\S{0,3}\\s*${label}$`, 'u') }).first(); await b.scrollIntoViewIfNeeded(); await b.click(); await pg.waitForTimeout(250); };
const root = async () => { await closeSheet(); await E(() => window.__bd316.select(null)); await pg.waitForTimeout(150); };
const selClip = async (i) => { await closeSheet(); await E((k) => window.__bd316.select('clip', window.__bd316.P.video[k].id), i); await pg.waitForTimeout(200); };
const setRange = (loc, v) => loc.evaluate((el, val) => { el.value = val; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); }, String(v));

try {
  await pg.goto(`http://127.0.0.1:${app.address().port}/`); await pg.waitForSelector('#newProject');
  const ch = pg.waitForEvent('filechooser'); await pg.click('#newProject'); await (await ch).setFiles(clips);
  await pg.waitForFunction(() => window.__bd316?.P?.video?.length >= 2 && !document.querySelector('#editor').hidden, null, { timeout: 120e3 });
  await check('Talking clips import from the gallery with their sound on', async () => { const r = await E(() => window.__bd316.P.video.map((c) => [c.vol, window.__bd316.P.media[c.media].hasAudio])); return [r.length === 2 && r.every(([v, a]) => v === 1 && a !== false), JSON.stringify(r)]; });
  await check('Play, pause, play again: the clip voice is routed on the second play too', async () => {
    const play = async () => { await pg.click('#play'); await pg.waitForTimeout(900); }; await play(); await play(); await play(); await pg.waitForTimeout(300);
    const r = await E(() => window.__bd316.player.clipSoundRouted()); await pg.click('#play'); return [r > 0, `routed ${r}`];
  });
  await check('Clip Volume 50% applies', async () => { await selClip(0); await tool('Volume'); await setRange(pg.locator('#sheetBody input[type=range]').first(), 50); await closeSheet(); const v = await E(() => window.__bd316.P.video[0].vol); return [v === 0.5, `vol ${v}`]; });
  await check('Split a talking clip: both halves keep their sound', async () => { await E(() => window.__bd316.player.seek(2)); await selClip(0); await tool('Split'); const r = await E(() => window.__bd316.P.video.map((c) => c.vol)); return [r.length === 3 && r[0] === 0.5 && r[1] === 0.5, JSON.stringify(r)]; });
  await check('Extract audio: the voice becomes its own track, the clip is muted', async () => { await selClip(2); await tool('Extract audio'); const r = await E(() => ({ v: window.__bd316.P.audio.filter((a) => a.kind === 'voice').length, c: window.__bd316.P.video[2].vol })); return [r.v === 1 && r.c === 0, JSON.stringify(r)]; });
  await check('The voice track can be selected and its volume changed', async () => { await closeSheet(); await E(() => window.__bd316.select('audio', window.__bd316.P.audio.find((a) => a.kind === 'voice').id)); await pg.waitForTimeout(200); await tool('Volume'); await setRange(pg.locator('#sheetBody input[type=range]').first(), 140); await closeSheet(); const v = await E(() => window.__bd316.P.audio.find((a) => a.kind === 'voice').vol); return [Math.abs(v - 1.4) < 0.01, `vol ${v}`]; });
  await check('Undo brings the clip sound back', async () => { await root(); await pg.click('#undo'); await pg.waitForTimeout(150); await pg.click('#undo'); await pg.waitForTimeout(200); const r = await E(() => ({ v: window.__bd316.P.audio.filter((a) => a.kind === 'voice').length, c: window.__bd316.P.video[2].vol })); return [r.v === 0 && r.c > 0, JSON.stringify(r)]; });
  await check('💬 Auto captions (speech) hears the clips and adds caption lines', async () => {
    await E(() => { window.__rms = 0; window.__bd316asr = async (pcm) => { let s = 0; for (const x of pcm) s += x * x; window.__rms = Math.max(window.__rms, Math.sqrt(s / pcm.length)); return { chunks: [['Hello', 0.3], ['everyone', 0.7], ['this', 1.3], ['is', 1.5], ['our', 1.7], ['new', 1.9], ['sang', 2.1], ['thank', 7], ['you', 7.3]].map(([w, s0]) => ({ text: ` ${w}`, timestamp: [s0, s0 + 0.3] })) }; }; });
    await root(); await tool('Text'); await pg.locator('#sheetBody button', { hasText: 'Auto captions (speech)' }).click();
    await pg.waitForFunction(() => window.__bd316.P.text.some((t) => t.speech), null, { timeout: 60e3 });
    const r = await E(() => ({ n: window.__bd316.P.text.filter((t) => t.speech).length, rms: window.__rms, txt: window.__bd316.P.text.filter((t) => t.speech).map((t) => t.text).join(' | ') }));
    return [r.n >= 2 && r.rms > 0.01, `${r.n} lines · speech level ${r.rms.toFixed(3)} · ${r.txt}`];
  });
  await check('Fix a misheard caption word by typing (double-tap the line)', async () => {
    const id = await E(() => window.__bd316.P.text.find((t) => /sang/.test(t.text)).id); await E((i) => { window.__bd316.player.seek(window.__bd316.P.text.find((t) => t.id === i).start + 0.2); window.__bd316.select('text', i); }, id); await pg.waitForTimeout(250);
    await closeSheet(); await tool('Edit'); const box = pg.locator('#sheetBody textarea.textEdit'); await box.click(); await pg.keyboard.press('Control+A'); await pg.keyboard.type('Hello everyone, this is our new song'); await closeSheet();
    const t = await E((i) => window.__bd316.P.text.find((x) => x.id === i).text, id); return [t === 'Hello everyone, this is our new song', t];
  });
  await check('Muted clips: Auto captions explains instead of failing', async () => {
    const r = await E(async () => { const B = window.__bd316, keep = B.P.video.map((c) => c.vol); B.P.video.forEach((c) => { c.vol = 0; }); const out = await B.speechCaptionsFlow(); B.P.video.forEach((c, i) => { c.vol = keep[i]; }); return { out: out ?? null, toast: document.querySelector('.toast')?.textContent || '' }; });
    return [/No spoken sound/.test(r.toast), r.toast.slice(0, 60)];
  });
  await check('Add a song over the talking clips: the voices stay on', async () => {
    await root(); await tool('Audio'); const c2 = pg.waitForEvent('filechooser'); await pg.locator('#sheetBody button', { hasText: 'Add music' }).first().click(); await (await c2).setFiles(song);
    await pg.waitForFunction(() => window.__bd316.P.audio.some((a) => a.kind === 'music'), null, { timeout: 60e3 }); await closeSheet();
    const v = await E(() => window.__bd316.P.video.map((c) => c.vol)); return [v.every((x) => x > 0), JSON.stringify(v)];
  });
  await check('Export: the MP4 carries the speech (voice band loud, not silent)', async () => {
    const dl = pg.waitForEvent('download', { timeout: 300e3 }); await E(() => window.__bd316.doExport({ res: 720, fps: 30, quality: 'medium' }));
    const out = path.join(tmp, 'out.mp4'); await (await dl).saveAs(out);
    const st = spawnSync('ffmpeg', ['-hide_banner', '-i', out, '-af', 'highpass=f=300,lowpass=f=3400,volumedetect', '-f', 'null', '-'], { encoding: 'utf8' }).stderr;
    const mean = +(st.match(/mean_volume:\s*(-?[\d.]+)/)?.[1] ?? -99); return [mean > -40, `voice-band mean ${mean} dB`];
  });
  await check('No page errors', async () => [errs.length === 0, errs.slice(0, 2).join(' | ')]);
} finally {
  await browser.close(); app.close();
  const bad = results.filter((r) => !r.ok).length;
  console.log(`${results.length} speech checks · ${results.length - bad} passed · ${bad} failed`);
  if (!bad) await rm(tmp, { recursive: true, force: true }); else { console.log('files in', tmp); process.exitCode = 1; }
}
