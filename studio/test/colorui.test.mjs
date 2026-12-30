import test from 'node:test';
import assert from 'node:assert/strict';
import { wheelToRgb, rgbToWheel, scopeImage, scopeStats } from '../public/cut/colorui.js';
import { curveFn, curveTable } from '../public/cut/gl.js';
import { mergeWheels } from '../public/cut/timeline.js';

test('colour wheel: the dot only tints (channels balance), the master only brightens, and it round-trips', () => {
  const t = wheelToRgb(0.8, -0.3); assert.ok(Math.abs(t.reduce((a, b) => a + b, 0)) < 1e-3, 'tint sums to zero');
  assert.ok(t[0] > 0 && t[2] < t[0], 'pushing right adds red');
  const m = wheelToRgb(0, 0, 0.5); assert.ok(m.every((v) => Math.abs(v - m[0]) < 1e-9) && m[0] > 0, 'master is grey');
  for (const [x, y, mm] of [[0.3, 0.4, -0.2], [-0.9, 0.1, 0.4], [0, -1, 0]]) { const r = rgbToWheel(wheelToRgb(x, y, mm)); assert.ok(Math.abs(r.x - x) < 1e-3 && Math.abs(r.y - y) < 1e-3 && Math.abs(r.master - mm) < 1e-3, JSON.stringify(r)); }
});

test('curves: identity by default, monotone (no wiggles past the points), clamped, 17 knots per channel', () => {
  const id = curveFn([]); for (let x = 0; x <= 1; x += 0.1) assert.ok(Math.abs(id(x) - x) < 1e-6);
  const s = curveFn([[0.25, 0.15], [0.75, 0.85]]); let prev = -1; for (let x = 0; x <= 1.0001; x += 0.01) { const y = s(x); assert.ok(y >= prev - 1e-9 && y >= 0 && y <= 1); prev = y; }
  assert.ok(s(0.25) < 0.16 && s(0.75) > 0.84, 'passes through the points');
  const lift = curveFn([[0, 0.1]]); assert.ok(Math.abs(lift(0) - 0.1) < 1e-6, 'black point can be lifted');
  const tb = curveTable({ r: [[0.5, 0.7]] }); assert.equal(tb.length, 68); assert.ok(tb[8 * 4 + 1] > 0.69 && Math.abs(tb[8 * 4 + 0] - 0.5) < 1e-6, 'red raised at the middle, master untouched');
});

test('clip wheels add on top of the whole-video wheels', () => {
  assert.equal(mergeWheels(null, null), null);
  assert.deepEqual(mergeWheels({ lift: [0.1, 0, 0] }, { lift: [0.05, 0, -0.1], gain: [0, 0.2, 0] }), { lift: [0.15000000000000002, 0, -0.1], gamma: [0, 0, 0], gain: [0, 0.2, 0] });
});

function frame(w, h, f) { const px = new Uint8ClampedArray(w * h * 4); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const [r, g, b] = f(x / (w - 1), y / (h - 1)); const i = (y * w + x) * 4; px[i] = r; px[i + 1] = g; px[i + 2] = b; px[i + 3] = 255; } return px; }

test('scopes read a real picture: a left-to-right ramp is a diagonal on the waveform; pure red sits on the red vector', () => {
  const ramp = frame(64, 36, (x) => [x * 255, x * 255, x * 255]);
  const wv = scopeImage(ramp, 64, 36, 'wave'); assert.equal(wv.data.length, wv.w * wv.h * 4);
  const lit = (img, x, y) => img.data[(y * img.w + x) * 4 + 1];
  const rows = (x) => { const r = []; for (let y = 0; y < wv.h; y++) if (lit(wv, x, y) > 80) r.push(y); return r; };
  assert.ok(rows(2).every((y) => y > wv.h - 5) && rows(2).length, `dark on the left at the bottom (${rows(2)})`);
  assert.ok(rows(wv.w - 3).every((y) => y < 4) && rows(wv.w - 3).length, `bright on the right at the top (${rows(wv.w - 3)})`);
  assert.ok(Math.abs(rows(128)[0] - wv.h / 2) < 4, 'mid-grey in the middle');
  const red = frame(32, 18, () => [230, 20, 20]); const vs = scopeImage(red, 32, 18, 'vector'); let best = [0, 0, 0];
  for (let y = 0; y < vs.h; y++) for (let x = 0; x < vs.w; x++) { const v = vs.data[(y * vs.w + x) * 4]; if (v > best[0] && Math.hypot(x - vs.w / 2, y - vs.h / 2) > 8) best = [v, x, y]; }
  assert.ok(best[1] < vs.w / 2 + 8 && best[2] < vs.h / 2, `red plots up-left of centre like on a Resolve vectorscope (${best})`);
  const st = scopeStats(ramp, 64, 36); assert.ok(st.black < 0.01 && st.white > 0.99 && Math.abs(st.mean - 0.5) < 0.02);
  const hist = scopeImage(ramp, 64, 36, 'hist'); assert.equal(hist.w, 256);
});
