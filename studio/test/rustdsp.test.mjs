// The Rust DSP module (rust/studio-dsp -> public/cut/wasm/studio_dsp.wasm) must match the JavaScript
// original it replaces, be faster on a long song, and leave a working fallback when WebAssembly fails.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { features as featuresJs, analyzePcm, SR } from '../public/cut/dsp.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const WASM = readFileSync(path.join(ROOT, 'public/cut/wasm/studio_dsp.wasm'));

function song(secs, seed = 7) {
  const n = Math.floor(SR * secs), pcm = new Float32Array(n); let s = seed;
  for (let i = 0; i < n; i++) {
    s = (s * 1103515245 + 12345) >>> 0; const t = i / SR, beat = t % 0.5, half = (t + 0.25) % 0.5;
    pcm[i] = 0.4 * Math.sin(2 * Math.PI * 60 * t) * Math.exp(-beat * 18) // kick
      + 0.15 * ((s / 4294967296) - 0.5) * Math.exp(-half * 30)          // snare noise
      + 0.1 * Math.sin(2 * Math.PI * 440 * t) * (0.5 + 0.5 * Math.sin(t)); // voice-band tone
  }
  return pcm;
}

async function fresh() { // a new module instance per test: the loader caches its first load
  const m = await import(`../public/cut/dspwasm.js?i=${Math.random()}`); return m;
}

test('Rust features match the JavaScript original on a music-like signal', async () => {
  const m = await fresh(); assert.equal(await m.initDspWasm(WASM), true);
  const pcm = song(20), a = featuresJs(pcm), b = m.features(pcm);
  assert.equal(b.engine, 'rust');
  for (const k of ['flux', 'low', 'high', 'rms', 'vocal']) {
    assert.equal(b[k].length, a[k].length, k);
    let md = 0; for (let i = 0; i < a[k].length; i++) md = Math.max(md, Math.abs(a[k][i] - b[k][i]));
    assert.ok(md < 1e-5, `${k} differs by ${md}`);
  }
});

test('song analysis gives the same beats and tempo with the Rust frames', async () => {
  const m = await fresh(); await m.initDspWasm(WASM);
  const pcm = song(30), ref = analyzePcm(pcm), fast = analyzePcm(pcm, { feat: m.features(pcm) });
  assert.equal(fast.bpm, ref.bpm); assert.deepEqual(fast.beats, ref.beats); assert.deepEqual(fast.kicks, ref.kicks);
  assert.ok(Math.abs(ref.bpm - 120) < 2, `bpm ${ref.bpm}`);
});

test('Rust is at least 1.5x faster than JavaScript on a 3-minute song', async () => {
  const m = await fresh(); await m.initDspWasm(WASM);
  const pcm = song(180), best = (f) => { let b = 1e9; for (let k = 0; k < 2; k++) { const t0 = performance.now(); f(); b = Math.min(b, performance.now() - t0); } return b; };
  const tj = best(() => featuresJs(pcm)), tr = best(() => m.features(pcm));
  assert.ok(tj / tr >= 1.5, `JS ${tj.toFixed(0)} ms, Rust ${tr.toFixed(0)} ms`);
});

test('broken WebAssembly falls back to JavaScript with the same output', async () => {
  const m = await fresh(); const bad = new Uint8Array([0, 97, 115, 109, 9, 9, 9, 9]);
  const warn = console.warn; console.warn = () => {};
  try { assert.equal(await m.initDspWasm(bad), false); } finally { console.warn = warn; }
  const pcm = song(3), a = featuresJs(pcm), b = m.features(pcm);
  assert.equal(b.engine, undefined); assert.deepEqual(Array.from(b.flux), Array.from(a.flux));
});

test('no buffer leak: memory stays flat over 50 analyses', async () => {
  const m = await fresh(); await m.initDspWasm(WASM); const pcm = song(10);
  m.features(pcm); const mem = () => m.__memBytes();
  const before = mem(); for (let i = 0; i < 50; i++) m.features(pcm);
  assert.equal(mem(), before);
});

test('the committed .wasm is the build of the Rust source (when cargo is installed)', { skip: spawnSync('cargo', ['--version']).status !== 0 }, () => {
  const dir = path.join(ROOT, 'rust/studio-dsp');
  const r = spawnSync('cargo', ['build', '--release', '--target', 'wasm32-unknown-unknown', '--quiet'], { cwd: dir, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  const built = readFileSync(path.join(dir, 'target/wasm32-unknown-unknown/release/studio_dsp.wasm'));
  assert.ok(built.equals(WASM), 'public/cut/wasm/studio_dsp.wasm is stale: run npm run rust:build');
});
