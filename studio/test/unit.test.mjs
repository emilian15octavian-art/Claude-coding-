import test from 'node:test';
import assert from 'node:assert/strict';
import { parseCube, sample, fingerprint, makeCube, textureBytes } from '../lib/cube.mjs';
import { tempo, trackBeats, peaks, smooth } from '../lib/audio.mjs';
import { emptyGraph, applyOps, validate, clipDur, timelineDuration } from '../lib/graph.mjs';
import { ruleOps, sanitizeOps, parsePlacement } from '../lib/prompt.mjs';
import { parseLrc, parseSrt, groupLines, keywords } from '../lib/lyrics.mjs';
import { buildAss, anchorPos } from '../lib/captions.mjs';
import { expandRamps, atempoChain, segmentArgs } from '../lib/render.mjs';
import { fcpxml, edl, otio } from '../lib/export.mjs';
import { aspectSize, isOutput } from '../lib/util.mjs';
import { sfxCategory, rtfFonts, parseFusionSetting } from '../lib/assets.mjs';
import { recommendLut, classify, findHook } from '../lib/director.mjs';
import { assColor } from '../lib/brand.mjs';

const ident = parseCube(makeCube(9, (r, g, b) => [r, g, b], 'id'));
const warm = parseCube(makeCube(9, (r, g, b) => [r + 0.12, g, b - 0.12], 'warm'));

test('cube: parse, identity lookup, errors', () => {
  assert.equal(ident.size, 9);
  sample(ident, 0.3, 0.6, 0.9).forEach((v, i) => assert.ok(Math.abs(v - [0.3, 0.6, 0.9][i]) < 1e-6));
  assert.throws(() => parseCube('LUT_3D_SIZE 2\n0 0 0\n'), /expected 8/);
  assert.throws(() => parseCube('LUT_1D_SIZE 4\n'), /1D/);
  assert.equal(textureBytes(ident).length, 9 ** 3 * 3);
});
test('cube: fingerprint tags a warm LUT warm and identity neutral', () => {
  assert.ok(fingerprint(warm).tags.includes('warm'));
  assert.deepEqual(fingerprint(ident).tags, []);
});
test('audio: tempo + beat tracker find 120 BPM in a click envelope', () => {
  const fps = 43.07, env = new Float32Array(Math.round(fps * 30));
  for (let t = 0; t < 30; t += 0.5) env[Math.round(t * fps)] = 1;
  const sm = smooth(env, 1.5); const { bpm } = tempo(sm, fps);
  assert.ok(Math.abs(bpm - 120) <= 2, `bpm ${bpm}`);
  const beats = trackBeats(sm, fps, bpm);
  const iv = beats.slice(1).map((b, i) => b - beats[i]); const med = iv.sort()[Math.floor(iv.length / 2)];
  assert.ok(Math.abs(med - 0.5) < 0.03);
  assert.ok(peaks(env, fps).length > 50);
});

function graph() {
  const g = emptyGraph('mv');
  g.sources = { v: { kind: 'video', path: '/x/a.mp4', name: 'a.mp4', duration: 60, w: 1920, h: 1080 }, m: { kind: 'audio', path: '/x/s.wav', name: 's.wav', duration: 40 } };
  g.music = { source: 'm', offset: 0, bpm: 120, beats: Array.from({ length: 80 }, (_, i) => i * 0.5), downbeats: Array.from({ length: 20 }, (_, i) => i * 2), sections: [{ start: 0, end: 8, label: 'verse', energy: 0.5 }, { start: 8, end: 16, label: 'chorus', energy: 1 }, { start: 16, end: 20, label: 'solo', energy: 0.9 }] };
  for (let i = 0; i < 10; i++) g.clips.push({ id: `c${i}`, source: 'v', in: i * 2, out: i * 2 + 2, start: i * 2, speed: 1, fx: {} });
  return validate(g);
}
const reg = { luts: [{ id: 'u1', pack: 'Ultra Cyber LUTs', name: 'Cyber 3', file: '/l.cube', fp: { ...fingerprint(warm) } }, { id: 'v1', pack: 'Vintage LUTS (log)', name: 'Vintage-9', file: '/v.cube', fp: { ...fingerprint(ident), tags: ['log-input'] } }], sfx: [{ id: 's1', category: 'riser', peakAt: 1.9, attack: 0.1 }, { id: 's2', category: 'whoosh', peakAt: 0.3, attack: 0.2 }] };

test('prompt: the reference sentence maps to the right ops', () => {
  const ops = ruleOps('Make the chorus hits flash with Ultra Cyber LUT, add heavy kinetic lyrics in the center, speed ramp the guitar solo, and export 9:16 + 16:9', reg);
  assert.deepEqual(ops.map((o) => o.op), ['flash', 'setLut', 'captions', 'speedRamp', 'setOutputs']);
  assert.deepEqual(ops.find((o) => o.op === 'setOutputs').aspects, ['9:16', '16:9']);
  assert.equal(ops.find((o) => o.op === 'speedRamp').target.section, 'solo');
});
test('prompt: text anywhere, any resolution, logo, end card', () => {
  const ops = ruleOps('add hook "No label. No budget." at the top for 3s, then cta "bleedingdebts316.com" at the end in gold, text "PSALM 150" at 25% 40% small, export 4k vertical and 720x720, logo bottom left, no end card', reg);
  const texts = ops.filter((o) => o.op === 'text');
  assert.equal(texts.length, 3);
  assert.deepEqual(texts[2].pos, { x: 0.25, y: 0.4 });
  assert.equal(texts[0].anchor, 'top'); assert.equal(texts[0].duration, 3); assert.equal(texts[1].at, 'end'); assert.equal(texts[1].color, 'gold');
  assert.deepEqual(ops.find((o) => o.op === 'setOutputs').aspects, ['720x720', '2160x3840']);
  assert.equal(ops.find((o) => o.op === 'logo').position, 'bottom-left');
  assert.equal(ops.find((o) => o.op === 'endCard').enabled, false);
  assert.deepEqual(parsePlacement('x 0.3 y 0.7'), { pos: { x: 0.3, y: 0.7 } });
});
test('prompt: untrusted LLM ops are filtered', () => {
  const ops = sanitizeOps([{ op: 'rm -rf' }, { op: 'setOutputs', aspects: ['9:16', 'evil', '99999x1'] }, { op: 'flash', target: 'chorus' }, null]);
  assert.deepEqual(ops, [{ op: 'setOutputs', aspects: ['9:16'] }, { op: 'flash', target: { section: 'chorus' } }]);
});
test('graph: ops apply to the targeted section only; hooks replace each other', () => {
  const { graph: g, log } = applyOps(graph(), ruleOps('flash the chorus with Ultra Cyber LUT', reg), reg);
  const inChorus = g.clips.filter((c) => c.start >= 8 && c.start < 16);
  assert.ok(inChorus.every((c) => c.fx.flash && c.lut === 'u1'));
  assert.ok(g.clips.filter((c) => c.start < 8).every((c) => !c.fx.flash && !c.lut));
  assert.ok(log.length >= 2);
  applyOps(g, [{ op: 'text', kind: 'hook', text: 'A' }], reg); applyOps(g, [{ op: 'text', kind: 'hook', text: 'B' }], reg);
  assert.deepEqual(g.overlays.filter((o) => o.type === 'hook').map((o) => o.text), ['B']);
  assert.throws(() => applyOps(g, [{ op: 'nope' }], reg), /unknown op/);
});
test('render: speed ramps keep the timeline length; atempo chains stay in range', () => {
  const g = graph(); g.clips[3].ramp = { from: 1, to: 0.4, curve: 'ease' };
  const parts = expandRamps(g);
  const sum = parts.filter((c) => c.id.startsWith('c3')).reduce((n, c) => n + clipDur(c), 0);
  assert.ok(Math.abs(sum - 2) < 0.01, `ramped length ${sum}`);
  assert.equal(atempoChain(0.3), 'atempo=0.5,atempo=0.6');
  assert.equal(atempoChain(5), 'atempo=2,atempo=2,atempo=1.25');
});
test('render: segment args contain crop, LUT, flash and exact frame count', () => {
  const g = graph(); g.clips[0].fx = { flash: true, zoomPunch: 0.1 }; g.grade.lut = 'u1'; g.grade.intensity = 0.6;
  const a = segmentArgs(g, g.clips[0], { w: 1080, h: 1920, fps: 30, registry: reg, out: '/tmp/x.mkv', withAudio: false });
  const fc = a[a.indexOf('-filter_complex') + 1];
  assert.match(fc, /crop=1080:1920/); assert.match(fc, /lut3d=file=/); assert.match(fc, /blend=all_expr/); assert.match(fc, /fade=t=in/); assert.match(fc, /zoompan/);
  assert.equal(a[a.indexOf('-frames:v') + 1], '60');
});
test('captions: anchors keep clear of platform UI; ASS is well-formed at any size', () => {
  assert.ok(anchorPos('bottom', { w: 1080, h: 1920 }).y < 0.8);
  for (const [w, h] of [[1080, 1920], [3840, 2160], [720, 720]]) {
    const g = graph(); g.words = parseLrc('[00:01.00]Fire in the city night\n[00:04.00]Grace in the noise\n');
    g.overlays = [{ type: 'hook', text: 'Hook', start: 0, end: 2, anchor: 'top' }, { type: 'text', text: 'Here', start: 1, end: 3, pos: { x: 0.25, y: 0.4 } }];
    const ass = buildAss(g, { w, h }, { words: g.words, total: 20 });
    assert.match(ass, new RegExp(`PlayResX: ${w}`));
    assert.match(ass, new RegExp(`\\\\pos\\(${Math.round(0.25 * w)},${Math.round(0.4 * h)}\\)`));
    assert.ok((ass.match(/^Dialogue:/gm) || []).length > 5);
  }
  assert.equal(assColor('#e5383b'), '&H003B38E5');
});
test('lyrics: LRC (incl. enhanced), SRT, grouping, keywords', () => {
  const w = parseLrc('[00:10.00]<00:10.00> Grace <00:11.00> in <00:11.50> noise\n[00:14.00]Next line\n');
  assert.deepEqual(w.slice(0, 3).map((x) => [x.w, x.start]), [['Grace', 10], ['in', 11], ['noise', 11.5]]);
  const s = parseSrt('1\n00:00:01,000 --> 00:00:03,000\nHello metal world\n');
  assert.equal(s.length, 3); assert.equal(s[0].start, 1);
  assert.ok(groupLines(w).length >= 2);
  assert.deepEqual(keywords('fire fire city night and the grace'), ['fire', 'night', 'grace']);
});
test('exports: FCPXML, EDL and OTIO carry every clip', () => {
  const g = graph();
  const x = fcpxml(g, { registry: reg });
  assert.equal((x.match(/<asset-clip /g) || []).length, 11); // 10 shots + music
  assert.equal((x.match(/<asset /g) || []).length, (x.match(/<\/asset>/g) || []).length);
  assert.match(edl(g), /^001 /m);
  const o = JSON.parse(otio(g)); assert.equal(o.tracks.children[0].children.filter((c) => c.OTIO_SCHEMA === 'Clip.2').length, 10);
});
test('outputs: named and custom sizes', () => {
  assert.deepEqual(aspectSize('9:16'), { w: 1080, h: 1920 });
  assert.deepEqual(aspectSize('2160x3840', 0.5), { w: 1080, h: 1920 });
  assert.ok(isOutput('720x720') && !isOutput('9999x1') && !isOutput('abc'));
});
test('assets: SFX categories, Drive fonts RTF, Fusion titles', () => {
  assert.equal(sfxCategory('FLOW_ZOOM_IN_Deep'), 'riser');
  assert.equal(sfxCategory('FLOW_ZOOM_OUT_Magnetic'), 'whoosh');
  assert.equal(sfxCategory('Cinematic Boom Hit 3'), 'hit');
  assert.deepEqual(rtfFonts('https://fonts.google.com/specimen/Open+Sans \\ https://learn.microsoft.com/en-us/typography/font-list/arial-black'), ['Open Sans', 'Arial Black']);
  assert.equal(parseFusionSetting('Font = Input { Value = "Open Sans", }', 'IMDB Credits 2.setting').preset, 'imdb-credit');
});
test('director: classification, log-aware LUT choice, hook window', () => {
  assert.equal(classify({ videos: [{}], images: [], music: { duration: 200 }, totalVideo: 30 }).mode, 'mv');
  assert.equal(classify({ videos: [{}], images: [], music: null, totalVideo: 1800, speechy: true, mainAspect: 1.77 }).mode, 'long');
  assert.equal(recommendLut(reg, { looksLog: true }).id, 'v1');
  const reg3 = { luts: [...reg.luts, { id: 'n1', pack: 'Cinematic And Allround LUTs', name: 'Clean', fp: fingerprint(ident) }] };
  assert.equal(recommendLut(reg3, { looksLog: false }).id, 'n1'); // a log LUT is never put on Rec709
  const e = Array(60).fill(0.1); for (let i = 30; i < 40; i++) e[i] = 1;
  assert.ok(findHook(e, [], 10) >= 28 && findHook(e, [], 10) <= 31);
});
test('graph: timeline duration', () => assert.equal(timelineDuration(graph()), 20));

test('layers: ids, restyle, picture layers, free logo, lyric block look', () => {
  const g = graph();
  g.sources.p = { kind: 'image', path: '/x/sticker.png', name: 'sticker.png', w: 300, h: 300 };
  applyOps(g, [{ op: 'text', kind: 'hook', text: 'Hook', start: 0, duration: 2 }, { op: 'text', kind: 'caption', text: 'Cap', start: 1, duration: 2 }], reg);
  validate(g);
  assert.deepEqual(g.overlays.map((o) => o.id), ['L1', 'L2']);
  applyOps(g, [{ op: 'style', match: 'hook', color: 'gold', box: 'black', grow: 2, rotate: 12, font: 'bold', opacity: 0.8, anim: 'slide' }], reg);
  const h = g.overlays[0];
  assert.deepEqual([h.color, h.box, h.size, h.rotate, h.font, h.opacity, h.anim], ['gold', 'black', 0.12, 12, 'bold', 0.8, 'slide']);
  applyOps(g, [{ op: 'image', source: 'p', pos: { x: 0.8, y: 0.2 }, width: 0.25, rotate: 15 }, { op: 'image', source: 'v' }], reg);
  assert.equal(g.overlays.filter((o) => o.type === 'image').length, 1); // a video can't be a picture layer
  applyOps(g, [{ op: 'logo', pos: { x: 0.2, y: 0.9 }, grow: 1.5, rotate: -5 }, { op: 'style', match: 'lyrics', pos: { x: 0.5, y: 0.3 }, size: 0.08, color: 'red' }], reg);
  // the phone may send junk: validate keeps only safe values
  g.overlays[1].color = 'url(javascript:x)'; g.overlays[1].rotate = 999; g.brand.logo.width = 9;
  validate(g);
  assert.equal(g.overlays[1].color, undefined); assert.equal(g.overlays[1].rotate, 180); assert.equal(g.brand.logo.width, 0.8);
  assert.deepEqual(g.brand.logo.pos, { x: 0.2, y: 0.9 }); assert.equal(g.captions.fill, 'red');
  g.words = parseLrc('[00:01.00]Grace in the noise\n');
  const ass = buildAss(g, { w: 1080, h: 1920 }, { words: g.words, total: 20 });
  const hookLine = ass.split('\n').find((l) => l.endsWith('}Hook'));
  assert.match(hookLine, /\\fnArial/); assert.match(hookLine, /\\1c&H0066D1FF&/); assert.match(hookLine, /\\frz-12/); assert.match(hookLine, /\\move\(/); assert.match(hookLine, /\\alpha&H33&/);
  assert.match(ass, /\\pos\(540,576\)/); // lyric block dragged to 50% / 30%
  applyOps(g, [{ op: 'removeText', id: 'L1' }], reg);
  assert.ok(!g.overlays.some((o) => o.id === 'L1'));
});
test('prompt: restyle words', () => {
  const ops = ruleOps('make the hook gold and bigger with a black box, rotate the title 10 degrees, make the lyrics smaller in red, logo at 20% 90% smaller', reg);
  assert.deepEqual(ops.find((o) => o.match === 'hook'), { op: 'style', match: 'hook', box: 'black', color: 'gold', grow: 1.3 });
  assert.equal(ops.find((o) => o.match === 'title').rotate, 10);
  assert.deepEqual(ops.find((o) => o.match === 'captions'), { op: 'style', match: 'captions', color: 'red', grow: 0.75 });
  assert.deepEqual(ops.find((o) => o.op === 'logo').pos, { x: 0.2, y: 0.9 });
  assert.ok(!ops.some((o) => o.op === 'captions')); // restyling must not reset the lyric style
});
