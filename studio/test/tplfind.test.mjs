import test from 'node:test';
import assert from 'node:assert/strict';
import { TEMPLATES } from '../public/cut/templates.js';
import { LOOKS } from '../public/cut/filters.js';
import { CAMERA_MOVES } from '../public/cut/timeline.js';
import { searchTemplates, songFit, refFromSeries, matchReference, templateFromReference } from '../public/cut/tplfind.js';

test('search by words and plain-language synonyms', () => {
  assert.ok(TEMPLATES.length >= 50);
  const talk = searchTemplates(TEMPLATES, 'talking'); assert.ok(talk.some((t) => t.id === 'cl-talk'), talk.map((t) => t.id).join());
  const fast = searchTemplates(TEMPLATES, 'fast'); assert.ok(fast.length && fast.every((t) => (t.beats || 4) <= 2 || /fast/i.test(`${t.name} ${t.desc}`)));
  const long = searchTemplates(TEMPLATES, 'long cinematic'); assert.ok(long.length && long.every((t) => t.cat.includes('long') || /long/i.test(`${t.name} ${t.desc}`)));
  assert.equal(searchTemplates(TEMPLATES, 'zzqx nothing').length, 0);
  assert.equal(searchTemplates(TEMPLATES, '').length, TEMPLATES.length);
  assert.ok(searchTemplates(TEMPLATES, 'LYRIC').length > 0, 'case-insensitive');
});

test('song fit prefers short shots for an energetic fast song and long shots for a slow one', () => {
  const fast = { bpm: 170, energy: 0.8, duration: 180 }, slow = { bpm: 70, energy: 0.3, duration: 200 };
  const quick = { beats: 2, cat: ['beat'] }, calm = { beats: 8, cat: ['vlog'] };
  assert.ok(songFit(quick, fast) > songFit(calm, fast)); assert.ok(songFit(calm, slow) > songFit(quick, slow));
});

test('reference video: cuts found from picture changes, templates ranked by pace, new template is valid', () => {
  const fps = 10, diffs = new Float32Array(300).fill(0.02); for (let i = 15; i < 300; i += 15) diffs[i] = 0.8; // a cut every 1.5 s
  const ref = refFromSeries(diffs, fps, { bright: 0.25, sat: 0.3, warm: -0.1, aspect: '9:16' });
  assert.equal(ref.cuts, 19); assert.ok(Math.abs(ref.avgShot - 1.5) < 0.05, `${ref.avgShot}`);
  const ranked = matchReference(TEMPLATES, ref, 120); const shot = (t) => (60 / 120) * (t.beats || 4);
  assert.ok(Math.abs(Math.log(shot(ranked[0]) / 1.5)) <= Math.abs(Math.log(shot(ranked.at(-1)) / 1.5)));
  const t = templateFromReference(ref, 120);
  assert.equal(t.beats, 4); assert.ok(LOOKS.some((l) => l.id === t.filter), t.filter); assert.ok(t.zoom.every((z) => CAMERA_MOVES.includes(z)));
  for (const r of [{ sat: 0.05 }, { bright: 0.2, warm: 0.1 }, { bright: 0.6, warm: 0.1 }, { bright: 0.6, sat: 0.7 }, { bright: 0.6, sat: 0.3 }]) assert.ok(LOOKS.some((l) => l.id === templateFromReference({ ...ref, ...r }).filter));
});
