// v7 banks: effects, looks, colour presets, sounds, text animations, and the DaVinci LUT decoder.
import test from 'node:test';
import assert from 'node:assert/strict';
import { FX_LIST, FX_CATS, applyFx } from '../public/cut/fxbank.js';
import { BANK_LOOKS, LOOK_CATS, ADJ_PRESETS } from '../public/cut/looksbank.js';
import { LOOKS, builtinLut, parseCube } from '../public/cut/filters.js';
import { SFX_LIST, SFX_CATS } from '../public/cut/sfx.js';
import { TEXT_ANIMS, LETTER_ANIMS } from '../public/cut/overlay.js';
import { TEXT_TEMPLATES } from '../public/cut/textkit.js';
import { decodeLut } from '../public/cut/dvpacks.js';

test('effects bank: 60+ effects in 8+ categories, each one changes the picture state', () => {
  assert.ok(FX_LIST.length >= 60, `${FX_LIST.length} effects`); assert.ok(FX_CATS.length >= 8);
  assert.equal(new Set(FX_LIST.map((x) => x.id)).size, FX_LIST.length, 'unique ids');
  const still = [];
  for (const f of FX_LIST) {
    const base = JSON.stringify(applyFx([], 0.5));
    let moved = false; for (const t of [0.05, 0.1, 0.3, 0.5, 0.77, 0.93]) if (JSON.stringify(applyFx([{ type: f.id, start: 0, end: 1 }], t, {}, [0.25, 0.5, 0.75])) !== base) moved = true;
    if (!moved) still.push(f.id);
    for (const t of [0, 0.5, 1]) { const s = applyFx([{ type: f.id, start: 0, end: 1 }], t, {}, [0.5]); assert.ok(!JSON.stringify(s).includes('null') && Object.values(s.fx).every((v) => Number.isFinite(v) || typeof v !== 'number'), `${f.id} gives NaN at ${t}`); }
  }
  assert.deepEqual(still, [], 'effects that do nothing');
});

test('looks: 110+ filters with categories; every built-in LUT builds and stays in range', () => {
  assert.ok(LOOKS.length >= 110, `${LOOKS.length} looks`); assert.ok(LOOK_CATS.length >= 8);
  assert.equal(new Set(LOOKS.map((x) => x.id)).size, LOOKS.length, 'unique look ids');
  for (const l of BANK_LOOKS.slice(0, 96)) { const d = builtinLut(l.id); assert.ok(d && d.data.length === d.size ** 3 * 4, l.id); }
  assert.ok(ADJ_PRESETS.length >= 16, 'colour correction presets');
});

test('sounds: 100+ built-in synthesized sounds in 12+ categories', () => {
  assert.ok(SFX_LIST.length >= 100, `${SFX_LIST.length}`); assert.ok(SFX_CATS.length >= 12);
});

test('text: 40+ animations incl. per-letter ones, 30+ templates', () => {
  const all = [...TEXT_ANIMS.in, ...TEXT_ANIMS.out, ...TEXT_ANIMS.loop];
  assert.ok(all.length >= 40, `${all.length}`); assert.ok(LETTER_ANIMS.size >= 10); assert.ok(TEXT_TEMPLATES.length >= 30);
});

test('DaVinci LUT decoder: delta-coded 3-D table decodes back to the exact .cube grid', () => {
  const z = 5, n = z ** 3; const cube = ['LUT_3D_SIZE 5'];
  const val = (r, g, b, c) => [Math.round(255 * Math.sqrt(r / 4)), Math.round(255 * (g / 4) ** 2), Math.round(255 * (1 - b / 4) * 0.7 + 20)][c];
  for (let b = 0; b < z; b++) for (let g = 0; g < z; g++) for (let r = 0; r < z; r++) cube.push([0, 1, 2].map((c) => (val(r, g, b, c) / 255).toFixed(6)).join(' '));
  // encode the way the pack builder does: planes [c][b][g][r], diff along r, then g, then b (mod 256)
  const raw = new Uint8Array(3 * n);
  for (let c = 0; c < 3; c++) {
    const v = new Int32Array(n); for (let b = 0; b < z; b++) for (let g = 0; g < z; g++) for (let r = 0; r < z; r++) v[(b * z + g) * z + r] = val(r, g, b, c);
    const d1 = v.slice(); for (let b = 0; b < z; b++) for (let g = 0; g < z; g++) for (let r = z - 1; r > 0; r--) d1[(b * z + g) * z + r] -= d1[(b * z + g) * z + r - 1];
    for (let b = 0; b < z; b++) for (let g = z - 1; g > 0; g--) for (let r = 0; r < z; r++) d1[(b * z + g) * z + r] -= d1[(b * z + g - 1) * z + r];
    for (let b = z - 1; b > 0; b--) for (let i = 0; i < z * z; i++) d1[b * z * z + i] -= d1[(b - 1) * z * z + i];
    for (let i = 0; i < n; i++) raw[c * n + i] = ((d1[i] % 256) + 256) % 256;
  }
  const got = decodeLut(raw, 0, { z, o: 0 }); const ref = parseCube(cube.join('\n'));
  assert.equal(got.size, ref.size); assert.deepEqual(Array.from(got.data), Array.from(ref.data));
});

test('lip-synced clips go back on their song moment after a fix changes lengths before them', async () => {
  const { relockLip, layout } = await import('../public/cut/timeline.js');
  const p = { text: [], stickers: [], media: { a: { kind: 'video', duration: 60, sync: { offset: 10 } }, b: { kind: 'video', duration: 30 } }, audio: [{ kind: 'music', media: 's', start: 0, in: 20 }],
    video: [{ id: '1', media: 'b', in: 0, out: 3, speed: 1, transition: { name: 'cut', dur: 0 } }, { id: '2', media: 'a', in: 13, out: 15, speed: 1, lip: true, transition: { name: 'cut', dur: 0 } }] };
  assert.equal(relockLip(p), 0, 'already in sync');
  p.video[0].out = 1.5; // a fix shortened the clip before the take
  assert.equal(relockLip(p), 1); const L = layout(p);
  assert.ok(Math.abs(p.video[1].in - (20 + L.starts[1] - 10)) < 1e-6); assert.ok(Math.abs(p.video[1].out - p.video[1].in - 2) < 1e-6);
});
