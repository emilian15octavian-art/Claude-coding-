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

// 2) reframe only (no overlays)
let a = B.argsFor({ start: 0, len: 15, P, out: 'c1.mp4' });
noQuotes(a, 'argsFor(no overlays)');
if (flat(a).includes('-filter_complex')) r.error('argsFor: should use -vf when there are no overlays');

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
if (!/\[b0\].*\[b1\].*\[b2\].*\[vout\]/s.test(complex)) r.error('argsFor(overlays): overlay labels do not chain');
// punch present and escaped
if (!complex.includes('zoompan=')) r.error('argsFor(punch): zoompan missing');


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
const hdr = read('public/_headers');
if (!/\/tools\/clipper\/\*/.test(hdr)) r.error('_headers missing the /tools/clipper/* block');

r.note(`Checked base, reframe-only and overlay+punch arg builds. Sample: ${complex.slice(0, 80)}…`);
r.finish();
