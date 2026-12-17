// On-device editor engine (public/cut): pure modules tested in Node.
import test from 'node:test';
import assert from 'node:assert/strict';
import { layout, frameAt, frameSize, rampFn, RAMPS, newProject, effectsAt } from '../public/cut/timeline.js';
import { autoEdit, cutGrid, songWindow, roleOf, placeLyrics } from '../public/cut/autoedit.js';
import { TEMPLATES, findTemplate, formatToTemplate, SIGNATURE_PHASES } from '../public/cut/templates.js';
import { lufs } from '../public/cut/dsp.js';
import { LOOKS, lutFromFn, parseCube } from '../public/cut/filters.js';
import { docxParagraphs, parseFormat } from '../lib/formats.mjs';
import { recommendTemplate, BOTS } from '../public/cut/assistant.js';

const clip = (id, d, tr = 'cut') => ({ id, media: 'm', kind: 'video', in: 0, out: d, speed: 1, ramp: 'none', transition: tr === 'cut' ? { name: 'cut', dur: 0 } : { name: tr, dur: 0.5 } });

// synthetic song: 120 BPM, intro/verse/chorus/break/outro sections
function song(dur = 96) {
  const beats = []; for (let t = 0.25; t < dur; t += 0.5) beats.push(+t.toFixed(3));
  const sections = [['intro', 0, 8], ['verse', 8, 32], ['chorus', 32, 56], ['break', 56, 72], ['chorus', 72, 88], ['outro', 88, dur]].map(([label, start, end]) => ({ label, start, end, energy: label === 'chorus' ? 0.9 : 0.4 }));
  return { duration: dur, bpm: 120, beats, downbeats: beats.filter((_, i) => i % 4 === 0), kicks: beats, snares: beats.filter((_, i) => i % 2 === 1), sections };
}
const media = (n, broll) => Array.from({ length: n }, (_, i) => ({ id: `m${i}`, kind: 'video', name: i < n - broll ? `perf${i}.mp4` : `broll${i}.mp4`, duration: 12, w: 1920, h: 1080, samples: Array.from({ length: 12 }, (_, j) => ({ t: j, motion: 0.02, sharp: 1, bright: 0.3 })) }));

test('frame sizes are even and follow the aspect', () => {
  assert.deepEqual(frameSize('9:16', 1080), [1080, 1920]);
  assert.deepEqual(frameSize('16:9', 720), [1280, 720]);
  for (const k of Object.keys(RAMPS)) { const f = rampFn(k); assert.ok(Math.abs(f(0)) < 1e-6 && Math.abs(f(1) - 1) < 1e-6, k); }
});

test('layout overlaps transitions and frameAt mixes two layers', () => {
  const p = newProject({}); p.media.m = { id: 'm', kind: 'video', duration: 10 }; p.video = [clip('a', 2, 'Fade'), clip('b', 2)];
  const L = layout(p); assert.deepEqual(L.starts, [0, 1.5]); assert.equal(L.duration, 3.5);
  const f = frameAt(p, 1.7, L); assert.equal(f.layers.length, 2); assert.equal(f.transition.name, 'Fade');
});

test('poster (solarize) effect is a timeline effect', () => {
  const p = newProject({}); p.effects = [{ type: 'poster', start: 1, end: 1.2, amount: 1 }];
  assert.equal(effectsAt(p, 1.1).fx.poster, 1); assert.equal(effectsAt(p, 2).fx.poster, undefined);
});

test('roles: names and photos mark B-roll, manual role wins', () => {
  assert.equal(roleOf({ name: 'night broll.mp4', kind: 'video' }), 'broll');
  assert.equal(roleOf({ name: 'B-Roll 2.mov', kind: 'video' }), 'broll');
  assert.equal(roleOf({ name: 'cover.jpg', kind: 'image' }), 'broll');
  assert.equal(roleOf({ name: 'chorus take.mp4', kind: 'video' }), 'perf');
  assert.equal(roleOf({ name: 'broll.mp4', kind: 'video', role: 'perf' }), 'perf');
});

test('signature template edits in phases: slow verse, fast chorus, B-roll break', () => {
  const an = song(); const t = findTemplate('bd-signature');
  assert.ok(t.phases && t.fullSong);
  const win = songWindow(an, t); assert.deepEqual([win.start, win.end], [0, an.duration]);
  const { cuts } = cutGrid(an, win, t);
  const gaps = (a, b) => { const c = cuts.filter((x) => x >= a && x < b); return c.slice(1).map((x, i) => x - c[i]); };
  const avg = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;
  assert.ok(avg(gaps(8, 32)) > avg(gaps(32, 56)) * 1.6, 'verse holds longer than chorus');
  const p = autoEdit({ template: t, media: media(10, 3), song: { id: 's', name: 'cornucopium.m4a', analysis: an }, lyrics: ['line one', 'line two'] });
  const L = layout(p); const role = (i) => roleOf(p.media[p.video[i].media]);
  const inSec = (a, b) => p.video.map((_, i) => i).filter((i) => L.starts[i] >= a && L.starts[i] < b);
  const share = (ix) => ix.filter((i) => role(i) === 'broll').length / ix.length;
  assert.ok(share(inSec(56, 72)) >= 0.6, `break mostly B-roll (${share(inSec(56, 72))})`);
  assert.ok(share(inSec(32, 56)) <= 0.35, 'chorus mostly performance');
  assert.ok(p.effects.some((e) => e.type === 'poster'), 'solarize hits in the chorus');
  assert.ok(p.effects.filter((e) => e.type === 'poster').every((e) => (e.start >= 32 && e.start < 56) || (e.start >= 72 && e.start < 88)), 'solarize only in choruses');
  assert.ok(p.text.some((x) => x.style === 'bd-title' && x.text.includes('cornucopium')), 'title card');
  assert.ok(p.text.filter((x) => x.style === 'bd-lyric').every((x) => x.y > 0.9), 'yellow lyric line at the bottom');
  assert.equal(p.filter.id, 'bd-night');
});

test('launch reel: 14 s, rotating hooks, song title, scrolling site line', () => {
  const an = song(); const p = autoEdit({ template: findTemplate('bd-signature-short'), media: media(6, 1), song: { id: 's', name: 'insurrexion.mp3', analysis: an } });
  const L = layout(p); assert.ok(Math.abs(L.duration - 14) < 0.6, `length ${L.duration}`);
  const hooks = p.text.filter((x) => x.style === 'bd-hook'); assert.ok(hooks.length >= 3);
  assert.ok(hooks.some((x) => x.text === 'insurrexion'));
  assert.ok(p.text.some((x) => x.style === 'marquee' && x.text.includes('bleedingdebts316.com')));
});

test('placeLyrics replaces old lyric lines and uses the given style', () => {
  const p = newProject({}); p.text = [{ style: 'lyric', text: 'old' }];
  placeLyrics(p, ['a', 'b', ''], [0, 2, 4], 6, 'bd-lyric');
  assert.deepEqual(p.text.map((t) => [t.text, t.style]), [['a', 'bd-lyric'], ['b', 'bd-lyric']]);
});

test('every template builds a timeline without errors', () => {
  const an = song(40);
  for (const t of TEMPLATES) {
    const p = autoEdit({ template: t, media: media(5, 1), song: { id: 's', name: 'x.mp3', analysis: an } });
    assert.ok(p.video.length > 0, t.id); assert.ok(layout(p).duration > 3, t.id);
  }
  assert.ok(SIGNATURE_PHASES.break.role === 'broll');
});

test('director picks the template from footage', () => {
  const P = newProject({}); for (const m of media(8, 2)) P.media[m.id] = m;
  assert.equal(recommendTemplate(P).id, 'bd-vlog');
  P.media.s = { id: 's', kind: 'audio', name: 'song.mp3' }; P.audio.push({ kind: 'music', media: 's' });
  assert.equal(recommendTemplate(P).id, 'bd-signature');
  for (const m of Object.values(P.media)) if (m.kind === 'video') { m.w = 1080; m.h = 1920; m.duration = 8; }
  assert.equal(recommendTemplate(P).id, 'bd-signature-short');
  assert.ok(BOTS.length >= 10);
});

test('LUFS matches BS.1770 for a 1 kHz sine', () => {
  const sr = 48000, n = sr * 3; const x = new Float32Array(n); for (let i = 0; i < n; i++) x[i] = 0.5 * Math.sin((2 * Math.PI * 1000 * i) / sr);
  // a full-scale 1 kHz sine in one channel reads -3.01 LUFS; at 0.5 amplitude: -9.03
  assert.ok(Math.abs(lufs([x], sr) - -9.0) < 0.15, String(lufs([x], sr)));
});

test('looks build 3D LUTs and .cube files parse', () => {
  for (const l of LOOKS) { const d = lutFromFn(l.f, 9); assert.equal(d.data.length, 9 ** 3 * 4, l.id); }
  assert.ok(LOOKS.find((l) => l.id === 'bd-night') && LOOKS.find((l) => l.id === 'bd-teal'));
  const cube = parseCube('LUT_3D_SIZE 2\n0 0 0\n1 0 0\n0 1 0\n1 1 0\n0 0 1\n1 0 1\n0 1 1\n1 1 1\n');
  assert.equal(cube.size, 2); assert.equal(cube.data.length, 32);
});

test('viral format .docx text parses into a template', () => {
  const xml = ['Video Link: https://example.com/v', 'Text hook', '17: "I don\'t know if this will work"', 'Caption: For whoever needs this', 'Music', 'Emotional build', 'Full Script', '19: line two', '21: line three', 'Notes: use old photos first']
    .map((t) => `<w:p><w:r><w:t>${t.replace(/&/g, '&amp;').replace(/"/g, '&quot;')}</w:t></w:r></w:p>`).join('');
  const f = parseFormat(docxParagraphs(xml));
  assert.equal(f.hook, '17: "I don\'t know if this will work"'); assert.equal(f.caption, 'For whoever needs this'); assert.equal(f.music, 'Emotional build');
  assert.deepEqual(f.script, ['19: line two', '21: line three']);
  const t = formatToTemplate({ id: 'x1', title: 'Age stamps', ...f });
  assert.equal(t.script[0].t, f.hook); assert.equal(t.script.length, 3); assert.ok(t.cat.includes('viral'));
});
