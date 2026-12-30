import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { toInput, maskToAlpha } from '../public/cut/objcut.js';

const require = createRequire(import.meta.url);
const model = ['node_modules/.cache/bd316-models/u2netp.onnx', 'public/build/models/u2netp.onnx'].find((f) => existsSync(new URL(`../${f}`, import.meta.url)));

test('maskToAlpha: normalises, up-samples and softens the edge', () => {
  const m = new Float32Array(320 * 320); for (let y = 0; y < 320; y++) for (let x = 0; x < 320; x++) m[y * 320 + x] = 0.1 + 0.8 * Math.min(1, Math.max(0, (x - 150) / 20));
  const a = maskToAlpha(m, 640, 32);
  assert.equal(a[16 * 640 + 5], 0); assert.equal(a[16 * 640 + 630], 255);
  const row = Array.from(a.subarray(16 * 640, 17 * 640)); assert.ok(row.some((v) => v > 20 && v < 235), 'soft edge'); assert.ok(row.every((v, i) => i === 0 || v >= row[i - 1]), 'monotonic edge');
});

test('u2netp cuts a red guitar-like shape off a white wall (real model)', { skip: !model && 'model not downloaded yet (run node scripts/build-web.mjs)' }, async () => {
  const ort = require('onnxruntime-node'); const s = await ort.InferenceSession.create(new URL(`../${model}`, import.meta.url).pathname);
  const W = 400, H = 300, rgba = new Uint8ClampedArray(W * H * 4);
  const inside = (x, y) => ((x - 200) / 70) ** 2 + ((y - 170) / 90) ** 2 < 1 || (x > 190 && x < 210 && y < 170 && y > 20);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = (y * W + x) * 4, o = inside(x, y); rgba[i] = o ? 200 : 240; rgba[i + 1] = o ? 30 : 238; rgba[i + 2] = o ? 30 : 232; rgba[i + 3] = 255; }
  const r = await s.run({ [s.inputNames[0]]: new ort.Tensor('float32', toInput(rgba, W, H), [1, 3, 320, 320]) });
  const a = maskToAlpha(r[s.outputNames[0]].data, W, H);
  let inA = 0, inN = 0, outA = 0, outN = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const d = ((x - 200) / 70) ** 2 + ((y - 170) / 90) ** 2; if (d < 0.6) { inA += a[y * W + x]; inN++; } else if (d > 1.6 && !(x > 180 && x < 220)) { outA += a[y * W + x]; outN++; } }
  assert.ok(inA / inN > 200, `object kept ${inA / inN}`); assert.ok(outA / outN < 30, `wall removed ${outA / outN}`);
});
