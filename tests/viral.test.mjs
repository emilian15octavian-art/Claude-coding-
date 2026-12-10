// The 10-point viral check (public/admin/viral-core.mjs): every music template, on two band songs with different tempos,
// in every short-form format and with 1 or 4 clips, must score 10/10; and each rule must catch the edit it is about.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { TEMPLATES, build, beatShare } from '../public/admin/templates-core.mjs';
import { viralCheck, spans, SHORT_ASPECTS } from '../public/admin/viral-core.mjs';

const hooks = JSON.parse(fs.readFileSync(new URL('../content-lyrics/hooks.json', import.meta.url), 'utf8'));
const CLIPS = [
  { url: 'drive://perfTakeA0000000000', kind: 'raw', syncOffset: 1.284, duration: 240 },
  { url: 'drive://brollRooftop000000000', kind: 'broll', duration: 30 },
  { url: 'local://photos/promo-01.jpg', kind: 'still' },
  { url: 'drive://perfTakeB0000000000', kind: 'raw', syncOffset: 0.42, duration: 240 },
];
const input = (song, clips = CLIPS) => {
  const h = hooks[song], bpm = song === 'killer-maze' ? 161.5 : 99.4;
  return { song, master: { drive: 'driveIdForTests000', duration: 240 }, hook: { at: h.at, dur: h.dur, lines: h.lines, words: h.words || [] }, beats: Array.from({ length: 400 }, (_, i) => +(i * 60 / bpm).toFixed(3)), clips, date: '10 DEC' };
};
const check = (doc, T) => viralCheck(doc, { beatShare, beatLock: T.beatLock });

test('every template scores 10/10 on both songs, every short format, 1 or 4 clips', () => {
  assert.ok(TEMPLATES.length >= 15);
  for (const song of ['killer-maze', 'cornucopium']) for (const T of TEMPLATES) for (const aspect of SHORT_ASPECTS) for (const clips of [CLIPS, CLIPS.slice(1, 2)]) {
    const r = check(build(T.id, { ...input(song, clips), aspect }), T);
    assert.equal(r.score, 10, `${song} ${T.id} ${aspect} ${clips.length} clip(s): ${r.checks.filter((c) => !c.ok).map((c) => `${c.id}: ${c.why}`).join(' | ')}`);
    assert.equal(r.max, 10); assert.ok(r.pass);
  }
});

const T1 = TEMPLATES.find((t) => t.id === 'hook-first-drop');
const base = () => build(T1.id, input('killer-maze'));
const failed = (doc, T = T1) => check(doc, T).checks.filter((c) => !c.ok).map((c) => c.id);

test('16:9 is flagged as not short-form', () => {
  assert.deepEqual(failed(build(T1.id, { ...input('killer-maze'), aspect: '16:9' })), ['format']);
});

test('each rule catches its own fault', () => {
  let d = base(); d.metadata.bd316.sections[0].end = 40; assert.ok(failed(d).includes('length'));
  d = base(); d.metadata.bd316.sections[0].name = 'intro'; assert.ok(failed(d).includes('hook'));
  // no text at all → text-early and readable fail
  d = base(); d.tracks.children = d.tracks.children.filter((t) => !/^T/.test(t.name)); assert.ok(failed(d).includes('text-early')); assert.ok(failed(d).includes('readable'));
  // one long first shot + late text → first-second fails, pacing fails
  d = base(); const v1 = d.tracks.children[0]; const fps = d.metadata.bd316.canvas.fps; const tot = v1.children.reduce((a, c) => a + c.source_range.duration.value, 0);
  v1.children = [v1.children[0]]; v1.children[0].source_range.duration.value = tot;
  for (const t of d.tracks.children.filter((x) => /^T/.test(x.name))) t.children.unshift({ OTIO_SCHEMA: 'Gap.1', source_range: { OTIO_SCHEMA: 'TimeRange.1', start_time: { OTIO_SCHEMA: 'RationalTime.1', rate: fps, value: 0 }, duration: { OTIO_SCHEMA: 'RationalTime.1', rate: fps, value: 2 * fps } } });
  assert.ok(failed(d).includes('first-second')); assert.ok(failed(d).includes('pacing'));
  // off-beat cuts
  d = base(); d.metadata.bd316.beats = d.metadata.bd316.beats.map((b) => b + 0.17); assert.ok(failed(d).includes('beat'));
  // unreadable: 20 words in a short block
  d = base(); const t1 = d.tracks.children.find((t) => /^T1/.test(t.name)); t1.children.find((c) => c.OTIO_SCHEMA === 'Clip.1').metadata.bd316.text = 'one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen'; assert.ok(failed(d).includes('readable'));
  // generic audio instead of the band master
  d = base(); d.tracks.children.find((t) => /^A1/.test(t.name)).children[0].media_reference.target_url = 'stock://pixabay/123'; assert.ok(failed(d).includes('audio'));
  // a last shot of 0.2 s breaks the loop
  d = base(); const c = d.tracks.children[0].children; const lastD = c.at(-1).source_range.duration.value; c.at(-2).source_range.duration.value += lastD - 5; c.at(-1).source_range.duration.value = 5; assert.ok(failed(d).includes('loop'));
});

test('lyric cards: card count and read time', () => {
  const T = TEMPLATES.find((t) => t.id === 'lyric-cards');
  const d = build(T.id, input('cornucopium'));
  const v1 = spans(d, d.tracks.children[0]);
  assert.ok(v1.length >= 2 && v1.length <= 10 && v1.every((x) => x.e - x.s >= 1.5));
  d.tracks.children[0].children = d.tracks.children[0].children.slice(0, 1);
  assert.ok(failed(d, T).includes('length'));
});

test('fast lines are stacked verbatim, never invented', () => {
  const d = build('hook-first-drop', input('cornucopium'));
  const texts = spans(d, d.tracks.children.find((t) => /^T1/.test(t.name))).map((x) => x.text);
  const sheetLines = hooks.cornucopium.lines;
  for (const t of texts) for (const part of t.split('\n')) assert.ok(sheetLines.includes(part), `"${part}" is not a sheet line`);
  assert.ok(texts.some((t) => t.includes('\n')), 'the fast pair should be stacked');
});
