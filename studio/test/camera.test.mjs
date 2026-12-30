import test from 'node:test';
import assert from 'node:assert/strict';
import { motion, CAMERA_MOVES } from '../public/cut/timeline.js';

test('camera-move bank: 25 named moves, every frame finite and never shows the frame edge', () => {
  assert.ok(CAMERA_MOVES.length >= 25);
  for (const k of CAMERA_MOVES) for (const dur of [0.8, 3, 12]) for (let i = 0; i <= 60; i++) {
    const v = i / 60, m = motion(k, v, dur, 3);
    for (const x of [m.s, m.x, m.y, m.r ?? 0]) assert.ok(Number.isFinite(x), `${k} not finite at ${v}`);
    assert.ok(m.s >= 1 - 1e-9, `${k} scale ${m.s} < 1 at ${v}`);
    // a frame rotated by r needs extra scale to hide the corners: cos r + sin r (16:9 worst case ~ x1.78)
    const rad = Math.abs((m.r || 0) * Math.PI / 180), need = Math.cos(rad) + 1.78 * Math.sin(rad);
    const room = (m.s / need - 1) / 2;
    assert.ok(Math.abs(m.x) <= room + 0.005 && Math.abs(m.y) <= room + 0.005, `${k} edge visible at v=${v.toFixed(2)} dur ${dur}: s ${m.s.toFixed(3)} x ${m.x.toFixed(3)} y ${m.y.toFixed(3)} r ${(m.r || 0).toFixed(2)}`);
  }
});

test('moves differ: each named move actually moves the picture', () => {
  for (const k of CAMERA_MOVES.filter((x) => x !== 'none')) {
    const ms = Array.from({ length: 21 }, (_, i) => motion(k, i / 20, 3, 1)), rng = (f) => Math.max(...ms.map(f)) - Math.min(...ms.map(f));
    assert.ok(rng((m) => m.s) + rng((m) => m.x) + rng((m) => m.y) + rng((m) => m.r || 0) / 10 > 0.01, `${k} is static`);
  }
});
