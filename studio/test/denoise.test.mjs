import test from 'node:test';
import assert from 'node:assert/strict';
import { bestLag, noiseFloor, wavBlob } from '../public/cut/denoise.js';

const buf = (d, sr = 48000) => ({ sampleRate: sr, duration: d.length / sr, length: d.length, getChannelData: () => d });

test('bestLag finds the cleaned signal delay (the model latency) to the sample block', () => {
  const n = 48000 * 3, o = new Float32Array(n); let seed = 3; for (let i = 0; i < n; i++) o[i] = (((seed = (seed * 16807) % 2147483647) / 2147483647) - 0.5) * Math.sin(i / 900);
  const c = new Float32Array(n + 4096); c.set(o, 512); assert.equal(bestLag(buf(o), buf(c)), 512);
  const o44 = new Float32Array(Math.round(n * 44100 / 48000)); for (let i = 0; i < o44.length; i++) o44[i] = o[Math.round(i * 48000 / 44100)] || 0;
  assert.ok(Math.abs(bestLag(buf(o44, 44100), buf(c)) - 512) <= 16, 'works when the source is 44.1 kHz');
});

test('noiseFloor tracks the quiet parts, not the loud ones', () => {
  const sr = 48000, x = new Float32Array(sr * 4); for (let i = 0; i < x.length; i++) x[i] = (i < sr ? 0.5 : 0.01) * Math.sin(i / 7);
  const f = noiseFloor(x, sr); assert.ok(f < -35 && f > -50, `${f}`);
});

test('wavBlob writes a valid mono 16-bit WAV', async () => {
  const d = new Float32Array(480).fill(0.5); const b = wavBlob(buf(d)); const v = new DataView(await b.arrayBuffer());
  assert.equal(b.size, 44 + 960); assert.equal(v.getUint32(24, true), 48000); assert.equal(v.getUint16(22, true), 1); assert.equal(v.getInt16(44, true), 16383);
});
