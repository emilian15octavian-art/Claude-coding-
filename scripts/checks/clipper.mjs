// Simulation: the Clipper's ffmpeg argument builder must produce shell-free, correctly escaped filters.
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { result } from './lib.mjs';

const r = result('clipper', 'Clipper: ffmpeg arguments are safe and well-formed');
await import(pathToFileURL(path.join(process.cwd(), 'public/tools/clipper/build.js')).href);
const B = globalThis.ClipBuild;
const P = { w: 1080, h: 1920 };

const flat = (a) => a.join('\u0001');
const noQuotes = (a, label) => { if (/'/.test(flat(a))) r.error(`${label}: args contain a single quote (breaks no-shell ffmpeg)`); };
const commasEscaped = (complex, label) => {
  // every between(...) and min(...) must use escaped commas \,
  for (const m of complex.matchAll(/(between|min)\(([^)]*)\)/g)) {
    if (/[^\\],/.test(m[2])) r.error(`${label}: unescaped comma in ${m[1]}(${m[2]})`);
  }
};

// 1) base-only fallback
const base = B.baseArgs({ start: 3, len: 20, P, out: 'c0.mp4' });
noQuotes(base, 'baseArgs');
if (!base.includes('-vf') || !flat(base).includes('scale=1080:1920')) r.error('baseArgs: missing reframe');
if (base[base.length - 1] !== 'c0.mp4') r.error('baseArgs: output not last');

// 2) reframe only (no overlays): still one filter graph ending in [vout]
let a = B.argsFor({ start: 0, len: 15, P, out: 'c1.mp4' });
noQuotes(a, 'argsFor(no overlays)');
if (!a[a.indexOf('-filter_complex') + 1]?.endsWith('[vout]')) r.error('argsFor(no overlays): graph must end in [vout]');

// 2b) lo-fi camcorder look: inserted after the base picture, before overlays, shell-free, and accepted by real ffmpeg
{
  const lf = B.argsFor({ start: 0, len: 2, P: { w: 270, h: 480 }, look: 'lofi', fit: 'blur', out: 'lofi.mp4' });
  noQuotes(lf, 'argsFor(lofi)');
  const g = lf[lf.indexOf('-filter_complex') + 1];
  if (!/\[b0\]eq=.*rgbashift.*noise.*drawgrid.*vignette[^;]*\[bl\]/.test(g)) r.error('argsFor(lofi): the lo-fi look is not applied to the base picture');
  if (B.argsFor({ start: 0, len: 2, P, out: 'x.mp4' })[3 + 2]?.includes?.('rgbashift')) r.error('argsFor(clean): the lo-fi look leaks into clean clips');
  const { spawnSync } = await import('node:child_process');
  const os = await import('node:os'), fs = await import('node:fs');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'clip-lofi-'));
  const src = path.join(dir, 'in.mp4'), out = path.join(dir, 'out.mp4');
  let ff = spawnSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', 'testsrc=size=320x240:rate=30:duration=2', '-f', 'lavfi', '-i', 'sine=d=2', '-shortest', '-pix_fmt', 'yuv420p', src], { encoding: 'utf8' });
  if (!ff.error && ff.status === 0) ff = spawnSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...B.argsFor({ start: 0, len: 2, P: { w: 270, h: 480 }, look: 'lofi', fit: 'blur', src, out })], { encoding: 'utf8' });
  fs.rmSync(dir, { recursive: true, force: true });
  if (ff.error) r.note('ffmpeg not installed: the lo-fi filter graph was not run');
  else if (ff.status !== 0) r.error(`argsFor(lofi): ffmpeg rejects the lo-fi graph (${String(ff.stderr).trim().split('\n').pop()})`);
}

// 2c) clip count, repeated choruses and lyrics (the band: "asked for 10, got 6, and 2 were the same")
{
  const seg = (f, n) => Array.from({ length: n }, (_, i) => f(i));
  const chorus = seg((i) => 0.8 + 0.2 * Math.sin(i / 3), 80), verse = seg((i) => 0.3 + 0.1 * Math.sin(i / 7) + ((i * 37) % 11) / 40, 80);
  const env = new Float32Array([...verse, ...chorus, ...verse.map((v) => v * 1.1), ...chorus, ...verse.map((v) => v * 0.9), ...chorus, ...seg((i) => 0.5 + ((i * 13) % 7) / 20, 80)]);
  const dur = env.length * 0.25;
  const ten = B.scoreMoments(env, 0.25, dur, 15, 10);
  if (ten.length !== 10) r.error(`scoreMoments: asked for 10 clips, got ${ten.length}`);
  if (new Set(ten.map((m) => m.start)).size !== ten.length) r.error('scoreMoments: two clips start at the same time');
  const six = B.scoreMoments(env, 0.25, dur, 15, 6).filter((m) => !m.repeat);
  const chorusStarts = six.filter((m) => [20, 60, 100].some((c) => Math.abs(m.start - c) < 1.5)).length;
  if (chorusStarts > 1) r.error(`scoreMoments: the same chorus was picked ${chorusStarts} times (repeats are not detected)`);
  const heard = [{ text: 'got', start: 0, end: 0.3 }, { text: 'you', start: 0.3, end: 0.5 }, { text: 'in', start: 0.5, end: 0.6 }, { text: 'my', start: 0.6, end: 0.8 }, { text: 'sight', start: 0.8, end: 1.2 }, { text: 'your', start: 1.5, end: 1.7 }, { text: 'a', start: 1.7, end: 1.8 }, { text: 'blind', start: 1.8, end: 2 }, { text: 'man', start: 2, end: 2.4 }];
  const phr = B.phrases(B.alignLyrics(heard, "Got you in my sight\nYou're a blind man"), { maxWords: 5, maxChars: 30 }).map((p) => p.words.map((w) => w.text).join(' '));
  if (phr.join(' | ') !== "Got you in my sight | You're a blind man") r.error(`alignLyrics/phrases: lyric captions are wrong (${phr.join(' | ')})`);
  if (B.alignLyrics(heard, '').length !== heard.length) r.error('alignLyrics: without lyrics the heard words must stay');
}

// 3) overlays + punch (hook + 3 captions)
const ov = [
  { from: 0, to: 20, x: '(main_w-overlay_w)/2', y: 'main_h*0.10' },
  { from: 0.5, to: 3.2, x: '(main_w-overlay_w)/2', y: 'main_h*0.62' },
  { from: 3.2, to: 6.0, x: '(main_w-overlay_w)/2', y: 'main_h*0.62' },
  { from: 6.0, to: 9.4, x: '(main_w-overlay_w)/2', y: 'main_h*0.62' },
];
a = B.argsFor({ start: 10, len: 20, P, overlays: ov, overlayFiles: ['o0.png', 'o1.png', 'o2.png', 'o3.png'], punch: true, out: 'c2.mp4' });
noQuotes(a, 'argsFor(overlays)');
const fcIdx = a.indexOf('-filter_complex');
if (fcIdx < 0) r.error('argsFor(overlays): missing -filter_complex');
const complex = a[fcIdx + 1];
commasEscaped(complex, 'filter_complex');
// input count: 1 video + 4 pngs = 5 "-i"
if (a.filter((x) => x === '-i').length !== 5) r.error('argsFor(overlays): wrong number of inputs');
// chain must end at [vout] and map it
if (!complex.endsWith('[vout]') || !a.includes('[vout]')) r.error('argsFor(overlays): output label not wired');
// every overlay stage present
if ((complex.match(/overlay=/g) || []).length !== 4) r.error('argsFor(overlays): overlay count wrong');
// labels must chain b0->b1->b2->vout with no gaps
if (!/\[b0\].*\[b1\].*\[b2\].*\[b3\].*\[b4\].*\[vout\]/s.test(complex)) r.error('argsFor(overlays): overlay labels do not chain');
// punch present and escaped
if (!complex.includes('zoompan=')) r.error('argsFor(punch): zoompan missing');


// 4) framing: crop focus, blurred background, progress bar
a = B.argsFor({ start: 0, len: 12, P, fx: 0.88, bar: true, out: 'c3.mp4' });
noQuotes(a, 'argsFor(focus+bar)');
let g = a[a.indexOf('-filter_complex') + 1];
if (!g.includes('(iw-1080)*0.880')) r.error('argsFor(focus): crop focus not applied');
if (!/color=c=0xe5383b:s=1080x\d+:d=12\.00\[pb\]/.test(g) || !g.includes('overlay=x=-w+w*t/12.00')) r.error('argsFor(bar): progress bar missing');
if (B.reframe(P, 7).includes('*7')) r.error('reframe: focus must be clamped to 0..1');
a = B.argsFor({ start: 0, len: 12, P, fit: 'blur', punch: true, out: 'c4.mp4' });
noQuotes(a, 'argsFor(blur)');
g = a[a.indexOf('-filter_complex') + 1];
commasEscaped(g, 'blur graph');
if (!g.includes('split=2') || !g.includes('boxblur') || !g.includes('force_original_aspect_ratio=decrease')) r.error('argsFor(blur): blurred-background graph incomplete');
for (const lbl of ['s1', 's2', 'bg', 'fg', 'b0']) if ((g.match(new RegExp(`\\[${lbl}\\]`, 'g')) || []).length !== 2) r.error(`argsFor(blur): label [${lbl}] must be produced once and used once`);

// 5) moment scoring: a quiet track with two loud bursts -> both bursts found, best first, starting on the hit
{
  const hop = 0.25, dur = 120, env = new Float32Array(dur / hop).fill(0.05);
  for (let t = 40; t < 55; t += hop) env[t / hop] = 0.9;        // big drop at 0:40
  for (let t = 90; t < 100; t += hop) env[t / hop] = 0.6;       // smaller one at 1:30
  const m = B.scoreMoments(env, hop, dur, 15, 5);
  if (!m.length) r.error('scoreMoments: found nothing');
  else {
    if (Math.abs(m[0].start - 40) > 1) r.error(`scoreMoments: best clip should start on the drop at 40s, got ${m[0].start}`);
    if (!m.some((x) => Math.abs(x.start - 90) <= 1.5)) r.error('scoreMoments: second burst at 90s not found');
    if (m.some((x, i) => i && x.score > m[i - 1].score + 1e-9)) r.error('scoreMoments: not sorted best first');
    if (m.some((x) => x.start < 0 || x.start + x.len > dur + 0.01)) r.error('scoreMoments: a clip runs outside the video');
    for (let i = 0; i < m.length; i++) for (let j = i + 1; j < m.length; j++) { const o = Math.min(m[i].start + m[i].len, m[j].start + m[j].len) - Math.max(m[i].start, m[j].start); if (o > 0.25 * 15) r.error('scoreMoments: clips overlap too much'); }
  }
  const au = B.scoreMoments(env, hop, dur, 15, 3, { auto: true });
  if (!au.length || au.some((x) => x.len < 5 || x.len > 15 * 1.5 + 1)) r.error('scoreMoments(auto): length out of range');
  if (B.scoreMoments(new Float32Array(0), hop, 0, 15, 3).length) r.error('scoreMoments: empty input must give no clips');
  if (B.scoreMoments(new Float32Array(8).fill(0.3), hop, 2, 15, 3).some((x) => x.start + x.len > 2.01)) r.error('scoreMoments: short video overflows');
}

// 6) caption timing
{
  const words = [['We', 0, 0.3], ['wrote', 0.3, 0.7], ['this', 0.7, 1.0], ['after', 1.0, 1.4], ['work.', 1.4, 1.9], ['Listen', 3.0, 3.5]].map(([text, start, end]) => ({ text, start, end }));
  const ph = B.phrases(words, { maxWords: 3, maxChars: 18 });
  if (ph.length !== 3 || ph[0].words.length !== 3 || ph[2].words[0].text !== 'Listen') r.error(`phrases: wrong grouping (${ph.map((p) => p.words.map((w) => w.text).join(' ')).join(' | ')})`);
  const st = B.karaokeSteps(ph, 20);
  if (st.length !== 6) r.error('karaokeSteps: one step per word expected');
  if (st.some((s, i) => i && s.from < st[i - 1].to - 1e-6)) r.error('karaokeSteps: steps overlap in time');
  if (B.karaokeSteps(ph, 1.2).some((s) => s.to > 1.2 + 1e-9)) r.error('karaokeSteps: must be clipped to the clip length');
  const many = B.phrases(Array.from({ length: 200 }, (_, i) => ({ text: 'w' + i, start: i * 0.1, end: i * 0.1 + 0.1 })));
  const ms = B.karaokeSteps(many, 20, 90);
  if (ms.length > 90 || ms.some((s) => s.active !== -1)) r.error('karaokeSteps: must fall back to whole phrases when there are too many words');
  const sp = B.spreadWords([{ text: 'Two guys no label', start: 2, end: 4 }]);
  if (sp.length !== 4 || Math.abs(sp[0].start - 2) > 1e-6 || Math.abs(sp[3].end - 4) > 0.01 || sp.some((w, i) => i && w.start < sp[i - 1].end - 1e-6)) r.error('spreadWords: bad word timing');
}

// 7) timing: the cut length must limit the VIDEO input (before "-i in") and the output, and zoom must not re-time frames
for (const [label, arr] of [['argsFor', B.argsFor({ start: 5, len: 12, P, overlays: ov, overlayFiles: ['o0.png', 'o1.png', 'o2.png', 'o3.png'], punch: true, out: 'x.mp4' })], ['baseArgs', B.baseArgs({ start: 5, len: 12, P, out: 'x.mp4' })]]) {
  const iIn = arr.indexOf('in') - 1, t1 = arr.indexOf('-t');
  if (!(t1 >= 0 && t1 < iIn && arr[t1 + 1] === '12')) r.error(`${label}: "-t" must come before "-i in" (otherwise it applies to the next input and clips run to the end of the video)`);
  if (arr[arr.length - 3] !== '-t' || arr[arr.length - 2] !== '12') r.error(`${label}: output must also be limited with -t`);
}
if (!/fps=30,zoompan=.*:fps=30/.test(complex)) r.error('zoom must pin the frame rate (zoompan defaults to 25 fps and slows the picture against the sound)');

// ---- loading-layer guards (prevent "FFmpegWASM is not defined" style breakage) ----
import fs from 'node:fs';
const read = (rel) => fs.readFileSync(path.join(process.cwd(), rel), 'utf8');
const exists = (rel) => fs.existsSync(path.join(process.cwd(), rel));
for (const v of ['public/tools/clipper/vendor/ffmpeg.js', 'public/tools/clipper/vendor/814.ffmpeg.js', 'public/tools/clipper/vendor/util.js', 'public/tools/clipper/build.js', 'public/tools/clipper/clipper.js']) {
  if (!exists(v)) r.error(`Clipper file missing: ${v}`);
}
const html = read('public/tools/clipper/index.html');
if (!/src="vendor\/ffmpeg\.js"/.test(html) || !/src="vendor\/util\.js"/.test(html)) r.error('Clipper HTML must load the ffmpeg loaders from same-origin vendor/ (not a CDN that can be blocked)');
if (/cdn\.jsdelivr\.net\/npm\/@ffmpeg\/ffmpeg/.test(html)) r.error('Clipper HTML still loads ffmpeg.js from a CDN <script> (this failed on mobile — use vendor/)');
const cjs = read('public/tools/clipper/clipper.js');
if (/load\(\{[^}]*classWorkerURL/.test(cjs)) r.error('clipper.js must NOT pass classWorkerURL to load() — it forces a module worker where importScripts fails (the core cannot load)');
if (!/typeof FFmpegWASM === 'undefined'/.test(cjs)) r.error('clipper.js must guard against the engine failing to load');
if (!/navigator\.canShare/.test(cjs)) r.error('clipper.js should offer Share-to-app where supported');
if (!/ensureDuration/.test(cjs)) r.error('clipper.js must handle formats the browser cannot preview');
for (const v of ['public/tools/clipper/vendor/ffmpeg-core.js', 'public/tools/clipper/vendor/ffmpeg-core.wasm.gz']) {
  if (!exists(v)) r.error(`Clipper engine not self-hosted: ${v} missing (the core must ship with the site, not a CDN)`);
}
if (/@ffmpeg\/core.*dist\/umd/.test(cjs)) r.error('clipper.js still references the core from a CDN — it must load vendor/ffmpeg-core.* (self-hosted)');
if (!/vendor\/ffmpeg-core\.wasm\.gz/.test(cjs)) r.error('clipper.js must load the self-hosted gzipped core');
// Fast engine (browser's own encoder via Mediabunny): self-hosted, loaded by the page, with the ffmpeg fallback kept
for (const v of ['public/tools/clipper/fast.js', 'public/tools/clipper/vendor/mediabunny.min.mjs']) if (!exists(v)) r.error(`Clipper fast engine file missing: ${v}`);
if (!/src="fast\.js"/.test(html)) r.error('Clipper HTML must load fast.js before clipper.js');
if (!/fastHandle/.test(cjs) || !/Switching to the compatibility engine/.test(cjs)) r.error('clipper.js must try the fast engine and fall back to ffmpeg when it fails');
if (/bitrate:\s*\d+\s*}\s*,?\s*\/\/[^\n]*\n?\s*$/m.test(read('public/tools/clipper/fast.js')) || /audio:\s*{\s*codec:\s*'aac',\s*bitrate/.test(read('public/tools/clipper/fast.js'))) r.error('fast.js must not force an audio bitrate: it forces a re-encode, and many browsers cannot encode AAC');
const hdr = read('public/_headers');
if (!/\/tools\/clipper\/\*/.test(hdr)) r.error('_headers missing the /tools/clipper/* block');
// Cloudflare ADDS a block's headers to the site-wide ones. Two Content-Security-Policy headers are both enforced by
// the browser, so the strict site-wide policy would block the video engine (blob: scripts, WebAssembly) on the live
// site only. The Clipper block must first detach the inherited policy with "! Content-Security-Policy".
{
  const block = hdr.split(/\n(?=\/)/).find((b) => b.startsWith('/tools/clipper/*')) || '';
  const lines = block.split('\n').map((l) => l.trim());
  const detach = lines.indexOf('! Content-Security-Policy'), set = lines.findIndex((l) => l.startsWith('Content-Security-Policy:'));
  if (detach < 0 || set < 0 || detach > set) r.error('_headers: the /tools/clipper/* block must detach the site-wide policy ("! Content-Security-Policy") before setting its own', 'Without it the live site sends two policies and the video engine cannot load.');
  const csp = lines[set] || '';
  for (const need of ["script-src 'self' blob: 'wasm-unsafe-eval'", "worker-src 'self' blob:", 'connect-src']) if (!csp.includes(need)) r.error(`_headers: the Clipper policy is missing "${need}"`, 'The video engine needs blob: scripts, WebAssembly and workers.');
}

if (!/admin\/clip-copy/.test(read('worker/fans.js'))) r.error('Worker is missing the clip-copy endpoint the Clipper calls');
if (!/admin\/studio'/.test(cjs) || !/studio-media/.test(cjs)) r.error('clipper.js must be able to schedule a clip into the Studio queue');
r.note(`Checked base, reframe, focus, blur, bar, overlay+punch arg builds, moment scoring and caption timing. Sample: ${complex.slice(0, 80)}…`);
r.finish();
