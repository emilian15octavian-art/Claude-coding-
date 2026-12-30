import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { DEPTH_MOVES, DEPTH_N, normalizeDepth, parallaxCamera } from '../public/cut/depth.js';
import { toInput } from '../public/cut/objcut.js';

const require = createRequire(import.meta.url);
const model = new URL('../node_modules/.cache/bd316-models/midas_small_q8.onnx', import.meta.url).pathname;

// the shader's mapping, in JS: where does output pixel (u, v) sample the photo for depth d?
const sampleAt = (c, u, v, d) => { const bx = (u - 0.5) / c.zoom + 0.5, by = (v - 0.5) / c.zoom + 0.5; return [bx - c.ox * (d - c.focus) - (bx - 0.5) * c.push * d, by - c.oy * (d - c.focus) - (by - 0.5) * c.push * d]; };

test('every 3D move keeps the photo edge out of frame and is smooth', () => {
  for (const m of DEPTH_MOVES) {
    let prev = null;
    for (let i = 0; i <= 60; i++) {
      const c = parallaxCamera(m, i / 60); assert.ok(c.zoom >= 1, `${m} zoom`);
      for (const u of [0, 1]) for (const v of [0, 1]) for (const d of [0, 0.5, 1]) { const [x, y] = sampleAt(c, u, v, d); assert.ok(x >= 0 && x <= 1 && y >= 0 && y <= 1, `${m} k=${i / 60} corner ${u},${v} d=${d} -> ${x.toFixed(3)},${y.toFixed(3)}`); }
      if (prev) for (const k of ['zoom', 'ox', 'oy', 'push']) assert.ok(Math.abs(c[k] - prev[k]) < 0.02, `${m} jumps in ${k}`);
      prev = c;
    }
    const cs = Array.from({ length: 21 }, (_, i) => parallaxCamera(m, i / 20)); assert.ok(['zoom', 'ox', 'oy', 'push'].some((k) => Math.max(...cs.map((c) => c[k])) - Math.min(...cs.map((c) => c[k])) > 0.01), `${m} does not move`);
  }
});

test('normalizeDepth: 0..1, outliers ignored, near stays near', () => {
  const n = 16, raw = new Float32Array(n * n); for (let i = 0; i < raw.length; i++) raw[i] = (i % n) * 10; raw[5] = 1e6;
  const d = normalizeDepth(raw, n); assert.ok(d.every((v) => v >= 0 && v <= 1)); assert.ok(d[8 * n + 14] > d[8 * n + 1] + 0.5);
});

test('MiDaS (quantised) sees a near object as nearer than the wall behind it', { skip: !existsSync(model) && 'model not built yet' }, async () => {
  const ort = require('onnxruntime-node'); const s = await ort.InferenceSession.create(model);
  // a floor that gets closer toward the bottom + a big box standing near the camera on the right
  const W = 320, H = 320, rgba = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = (y * W + x) * 4, floor = y > 140, box = x > 190 && x < 300 && y > 150 && y < 310; const g = box ? 70 : floor ? 120 + (y - 140) * 0.6 : 200; rgba[i] = box ? 160 : g; rgba[i + 1] = box ? 60 : g; rgba[i + 2] = box ? 40 : g + 10; rgba[i + 3] = 255; if (floor && !box && (x + y) % 24 < 2) rgba[i] = rgba[i + 1] = rgba[i + 2] = 60; }
  const r = await s.run({ [s.inputNames[0]]: new ort.Tensor('float32', toInput(rgba, W, H, DEPTH_N), [1, 3, DEPTH_N, DEPTH_N]) });
  const d = normalizeDepth(r[s.outputNames[0]].data); const at = (x, y) => d[Math.round(y * DEPTH_N) * DEPTH_N + Math.round(x * DEPTH_N)];
  assert.equal(d.length, DEPTH_N * DEPTH_N);
  assert.ok(at(0.5, 0.95) > at(0.5, 0.2), `floor near ${at(0.5, 0.95).toFixed(2)} vs wall ${at(0.5, 0.2).toFixed(2)}`);
});
