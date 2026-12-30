#!/usr/bin/env node
// Builds the phone/PC editor into public/build (git-ignored): bundles public/cut/main.js with its
// npm libraries (Mediabunny, MediaPipe) and copies the open-source assets the app ships with:
// 482 gl-transitions, 12 OFL fonts, MediaPipe wasm + models, and miniPaint (photo editor).
// Run after `npm ci`:  node scripts/build-web.mjs   (the PC server and release script call it).
import { cp, mkdir, readFile, writeFile, rm, readdir, stat } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const argOf = (k) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);
// --out=<dir> builds a staging copy (tests) without touching public/build; --python=<exe> for the model step
const NM = path.join(ROOT, 'node_modules'), OUT = argOf('out') ? path.resolve(argOf('out')) : path.join(ROOT, 'public', 'build');
const need = (p) => { if (!existsSync(path.join(NM, p))) { console.error(`✗ missing node_modules/${p}: run "npm ci" in studio/ first`); process.exit(1); } };
['mediabunny', '@mediapipe/tasks-vision', 'gl-transitions', 'esbuild', 'minipaint/dist', 'dictionary-en/index.dic'].forEach(need);

await rm(OUT, { recursive: true, force: true }); await mkdir(OUT, { recursive: true });

// 1) app bundle
const esbuild = path.join(NM, '.bin', process.platform === 'win32' ? 'esbuild.cmd' : 'esbuild');
const dev = process.argv.includes('--dev');
const r = spawnSync(esbuild, [path.join(ROOT, 'public/cut/main.js'), '--bundle', '--format=esm', ...(dev ? ['--sourcemap'] : ['--minify']), '--target=chrome109,safari16.4', `--outfile=${path.join(OUT, 'cut.js')}`, '--log-level=warning', '--legal-comments=linked', '--tsconfig-raw={}'], { stdio: 'inherit', shell: process.platform === 'win32' });
if (r.status !== 0) process.exit(r.status || 1);

// 1b) lyric detection (Whisper via transformers.js, Apache-2.0; ONNX Runtime Web, MIT): own bundle + wasm runtime
need('@huggingface/transformers'); need('onnxruntime-web/dist/ort-wasm-simd-threaded.asyncify.wasm');
{ const a = spawnSync(esbuild, [path.join(ROOT, 'public/cut/asr-entry.js'), '--bundle', '--format=esm', '--minify', '--platform=browser', '--target=chrome109,safari16.4', `--outfile=${path.join(OUT, 'asr.js')}`, '--log-level=error'], { stdio: 'inherit' }); if (a.status !== 0) process.exit(a.status || 1); }
await mkdir(path.join(OUT, 'ort'), { recursive: true });
for (const f of ['ort-wasm-simd-threaded.asyncify.mjs', 'ort-wasm-simd-threaded.asyncify.wasm']) await cp(path.join(NM, 'onnxruntime-web/dist', f), path.join(OUT, 'ort', f));
await cp(path.join(NM, '@huggingface/transformers/LICENSE'), path.join(OUT, 'asr.LICENSE.txt')); { const pk = JSON.parse(await readFile(path.join(NM, 'onnxruntime-web/package.json'), 'utf8')); await writeFile(path.join(OUT, 'ort', 'NOTICE.txt'), `ONNX Runtime Web ${pk.version}, licence: ${pk.license} (Microsoft, https://github.com/microsoft/onnxruntime)\n`); }

// 2) gl-transitions (MIT): strip to what the GPU needs
const tr = JSON.parse(await readFile(path.join(NM, 'gl-transitions/gl-transitions.json'), 'utf8'))
  .filter((x) => !Object.values(x.paramsTypes || {}).includes('sampler2D'))
  .map((x) => ({ n: x.name, a: x.author, l: x.license, d: (x.description || '').slice(0, 120), tags: x.tags || [], pt: x.paramsTypes || {}, dp: x.defaultParams || {}, g: x.glsl }));
await writeFile(path.join(OUT, 'transitions.json'), JSON.stringify(tr));
await cp(path.join(NM, 'gl-transitions/LICENSE'), path.join(OUT, 'transitions.LICENSE.txt'));
// Rust DSP (rust/studio-dsp, MIT, ours): prebuilt WebAssembly committed in public/cut/wasm; `npm run rust:build` rebuilds it.
await mkdir(path.join(OUT, 'wasm'), { recursive: true }); await cp(path.join(ROOT, 'public/cut/wasm/studio_dsp.wasm'), path.join(OUT, 'wasm', 'studio_dsp.wasm'));

// 3) fonts (OFL)
const FONTS = ['anton/files/anton-latin-400-normal', 'bebas-neue/files/bebas-neue-latin-400-normal', 'oswald/files/oswald-latin-700-normal', 'montserrat/files/montserrat-latin-800-normal', 'russo-one/files/russo-one-latin-400-normal', 'bangers/files/bangers-latin-400-normal', 'permanent-marker/files/permanent-marker-latin-400-normal', 'playfair-display/files/playfair-display-latin-700-italic', 'roboto-mono/files/roboto-mono-latin-700-normal', 'pacifico/files/pacifico-latin-400-normal', 'creepster/files/creepster-latin-400-normal', 'unifrakturcook/files/unifrakturcook-latin-700-normal'];
await mkdir(path.join(OUT, 'fonts'), { recursive: true });
for (const f of FONTS) { need(`@fontsource/${f}.woff2`); await cp(path.join(NM, '@fontsource', `${f}.woff2`), path.join(OUT, 'fonts', path.basename(f) + '.woff2')); }
await cp(path.join(NM, '@fontsource/anton/LICENSE'), path.join(OUT, 'fonts', 'OFL-LICENSE.txt'));

// 4) MediaPipe (Apache-2.0): wasm runtime + two small models (cached under node_modules/.cache)
const MP = path.join(OUT, 'mediapipe'); await mkdir(MP, { recursive: true });
for (const f of ['vision_wasm_internal.js', 'vision_wasm_internal.wasm']) await cp(path.join(NM, '@mediapipe/tasks-vision/wasm', f), path.join(MP, f));
await cp(path.join(NM, '@mediapipe/tasks-vision/LICENSE'), path.join(MP, 'LICENSE'));
for (const f of ['audio_wasm_internal.js', 'audio_wasm_internal.wasm']) await cp(path.join(NM, '@mediapipe/tasks-audio/wasm', f), path.join(MP, f));
const CACHE = path.join(NM, '.cache', 'bd316-models'); await mkdir(CACHE, { recursive: true });
const MODELS = {
  'selfie_segmenter.tflite': 'https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.tflite',
  'blaze_face_short_range.tflite': 'https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/latest/blaze_face_short_range.tflite',
  // people at any distance (stage, wide shots) for the keep-in-frame engine
  'efficientdet_lite0.tflite': 'https://storage.googleapis.com/mediapipe-models/object_detector/efficientdet_lite0/int8/latest/efficientdet_lite0.tflite',
  // v3: mouth opening (jawOpen blendshape) for lip-sync without sound
  'face_landmarker.task': 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task',
  // v3: YAMNet (AudioSet-trained) sound classifier: singing / speech / instruments through the song
  'yamnet.tflite': 'https://storage.googleapis.com/mediapipe-models/audio_classifier/yamnet/float32/1/yamnet.tflite',
};
for (const [name, url] of Object.entries(MODELS)) {
  const c = path.join(CACHE, name);
  if (!existsSync(c)) { const res = await fetch(url); if (!res.ok) { console.error(`✗ model download failed (${res.status}): ${url}`); process.exit(1); } await writeFile(c, Buffer.from(await res.arrayBuffer())); }
  await cp(c, path.join(MP, name));
}

// 4b) v9 on-phone "cut out anything" (salient object): U^2-Net small, Apache-2.0 (github.com/xuebinqin/U-2-Net),
// ONNX export published on the rembg GitHub release; checked by SHA-256 so a changed file never ships
{
  const ONNX = { 'u2netp.onnx': ['https://github.com/danielgatis/rembg/releases/download/v0.0.0/u2netp.onnx', '309c8469258dda742793dce0ebea8e6dd393174f89934733ecc8b14c76f4ddd8'] };
  const MD = path.join(OUT, 'models'); await mkdir(MD, { recursive: true });
  const { createHash } = await import('node:crypto');
  for (const [name, [url, sha]] of Object.entries(ONNX)) {
    const c = path.join(CACHE, name);
    if (!existsSync(c)) { const res = await fetch(url); if (!res.ok) { console.error(`✗ model download failed (${res.status}): ${url}`); process.exit(1); } await writeFile(c, Buffer.from(await res.arrayBuffer())); }
    const got = createHash('sha256').update(await readFile(c)).digest('hex');
    if (got !== sha) { await rm(c); console.error(`✗ ${name}: checksum ${got} is not the pinned ${sha}`); process.exit(1); }
    await cp(c, path.join(MD, name));
  }
  // v9 "Photo to 3D": MiDaS v2.1 small (MIT, github.com/isl-org/MiDaS), quantised once to 17 MB by
  // scripts/quantize-depth.py (repeatable, so both files are pinned). Python is only needed the first time.
  const DEPTH = path.join(CACHE, 'midas_small_q8.onnx'), DEPTH_SHA = '91246373dbaacd52d2cbd7e8dfd27cdd6b67dad601689f31c15a176e3870e2bd';
  const shaOf = async (f) => createHash('sha256').update(await readFile(f)).digest('hex');
  if (!existsSync(DEPTH)) {
    const raw = path.join(CACHE, 'midas_small.onnx');
    if (!existsSync(raw)) { const res = await fetch('https://github.com/isl-org/MiDaS/releases/download/v2_1/model-small.onnx'); if (!res.ok) { console.error(`✗ depth model download failed (${res.status})`); process.exit(1); } await writeFile(raw, Buffer.from(await res.arrayBuffer())); }
    if (await shaOf(raw) !== '2d8c6cb8f415229daf1eb041024208e2608c9f98e17c81cc7c6ecb449c56fd58') { await rm(raw); console.error('✗ midas_small.onnx: checksum mismatch'); process.exit(1); }
    const py = argOf('python') || 'python3';
    const q = spawnSync(py, ['-I', path.join(ROOT, 'scripts', 'quantize-depth.py'), raw, DEPTH], { encoding: 'utf8' });
    if (q.status) { console.error(`✗ could not shrink the depth model (needs: ${py} -m pip install onnxruntime onnx; or pass --python=<exe>):\n${q.stderr.slice(-400)}`); process.exit(1); }
  }
  if (await shaOf(DEPTH) !== DEPTH_SHA) { await rm(DEPTH); console.error('✗ midas_small_q8.onnx: checksum mismatch'); process.exit(1); }
  await cp(DEPTH, path.join(MD, 'midas_small_q8.onnx'));
  await writeFile(path.join(MD, 'NOTICE.txt'), 'u2netp.onnx: U^2-Net (small), Copyright Xuebin Qin et al., Apache License 2.0, https://github.com/xuebinqin/U-2-Net\nmidas_small_q8.onnx: MiDaS v2.1 small, Copyright Intel ISL (Ranftl et al.), MIT License, https://github.com/isl-org/MiDaS (weights quantised to uint8 by scripts/quantize-depth.py)\n');
}

// 4c) v9 AI noise removal: GTCRN (MIT) worklet + WASM from @sapphi-red/web-noise-suppressor (MIT)
{
  const NR = path.join(OUT, 'nr'), D = path.join(ROOT, 'node_modules', '@sapphi-red', 'web-noise-suppressor', 'dist'); await mkdir(NR, { recursive: true });
  await cp(path.join(D, 'gtcrn.wasm'), path.join(NR, 'gtcrn.wasm')); // the worklet loads its WASM asynchronously and outputs silence until then; an OfflineAudioContext
  // renders faster than that, so we add a 'ready' message and denoise.js pauses the render until it arrives
  const W = await readFile(path.join(D, 'gtcrn', 'workletProcessor.js'), 'utf8'), HOOK = 'sampleRate}),this.destroyed&&this.destroy()})()';
  if (W.split(HOOK).length !== 2) { console.error('✗ gtcrn worklet changed upstream: update the ready hook in build-web.mjs'); process.exit(1); }
  await writeFile(path.join(NR, 'gtcrn-worklet.js'), W.replace(HOOK, 'sampleRate}),this.port.postMessage(`ready`),this.destroyed&&this.destroy()})()'));
  await writeFile(path.join(NR, 'NOTICE.txt'), 'GTCRN speech enhancement, Copyright (c) 2024 Rong Xiaobin, MIT License, https://github.com/Xiaobin-Rong/gtcrn\nWASM build and worklet: @sapphi-red/web-noise-suppressor and gtcrn-wasm, Copyright (c) sapphi-red, MIT License\n');
}

// 5) miniPaint (MIT) photo editor, without source maps
const PH = path.join(OUT, 'photo'); await mkdir(path.join(PH, 'dist'), { recursive: true });
for (const f of await readdir(path.join(NM, 'minipaint/dist'))) if (!f.endsWith('.map')) await cp(path.join(NM, 'minipaint/dist', f), path.join(PH, 'dist', f));
await cp(path.join(NM, 'minipaint/images'), path.join(PH, 'images'), { recursive: true });
await cp(path.join(NM, 'minipaint/MIT-LICENSE.txt'), path.join(PH, 'LICENSE.txt'));
let html = await readFile(path.join(NM, 'minipaint/index.html'), 'utf8');
html = html.replace(/<link rel="manifest"[^>]*>/, '').replace('</head>', '<style>body{background:#111}</style></head>');
await writeFile(path.join(PH, 'index.html'), html);

// 6) English Hunspell dictionary (dictionary-en, MIT AND BSD) for the spell-check bot; loaded only when used
const DI = path.join(OUT, 'dict'); await mkdir(DI, { recursive: true });
for (const f of ['index.aff', 'index.dic', 'license']) await cp(path.join(NM, 'dictionary-en', f), path.join(DI, f.replace('index', 'en')));

let kb = 0; const walk = async (d) => { for (const f of await readdir(d)) { const p = path.join(d, f), s = await stat(p); if (s.isDirectory()) await walk(p); else kb += s.size / 1024; } }; await walk(OUT);
console.log(`✓ public/build ready (${Math.round(kb / 1024)} MB): editor bundle, ${tr.length} transitions, ${FONTS.length} fonts, MediaPipe, miniPaint`);

// 9) Dip's DaVinci packs, compressed (2054 LUTs + 1739 sounds, ~57 MB). Purchased packs: kept in the
// git-ignored studio/private/ (or BD316_PACKS_ZIP) and only copied into local builds / the APK.
{
  const src = process.env.BD316_PACKS_ZIP || path.join(ROOT, 'private', 'bd316-packs.zip');
  if (existsSync(src)) { await mkdir(path.join(OUT, 'packs'), { recursive: true }); await cp(src, path.join(OUT, 'packs', 'bd316-packs.zip')); console.log(`✓ DaVinci packs bundled (${((await stat(src)).size / 1e6).toFixed(0)} MB)`); }
  else console.log('· DaVinci packs not bundled (no studio/private/bd316-packs.zip): the app still imports them from Drive');
}
