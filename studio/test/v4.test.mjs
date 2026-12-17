// v4: DaVinci title motion, pack import, Look Arc, SFX Director, Template Lab, keyframes, logo choice,
// long-format chapters. Pure modules in Node. The real Drive pack is used when BD316_PACK points to a
// folder holding "Plugin Titles/Plugin Titles.zip" (CI runs the synthetic cases only).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { zipSync, strToU8 } from 'fflate';
import { analyseFusion, recipeToTitle } from '../public/cut/fusion.js';
import { importPacks, packOf } from '../public/cut/packs.js';
import { applyLookArc, moodOf, isLogLut } from '../public/cut/lookarc.js';
import { placeSfxArc } from '../public/cut/sfxdirector.js';
import { sfxCategory, pickSfxBank } from '../public/cut/sfxroles.js';
import { generateTemplate, mutate, surprise } from '../public/cut/generator.js';
import { keyed } from '../public/cut/overlay.js';
import { autoEdit, logoSpot, chapterList } from '../public/cut/autoedit.js';
import { findTemplate } from '../public/cut/templates.js';
import { PRO_TITLES } from '../public/cut/protitles.js';
import { layout } from '../public/cut/timeline.js';
import { ARMY } from '../public/cut/qa.js';

function song(dur = 96) {
  const beats = []; for (let t = 0.25; t < dur; t += 0.5) beats.push(+t.toFixed(3));
  const plan = [['intro', 0, 8], ['verse', 8, 32], ['chorus', 32, 56], ['break', 56, 72], ['chorus', 72, 88], ['outro', 88, dur]];
  const sections = plan.filter(([, s]) => s < dur).map(([label, start, end]) => ({ label, start, end: Math.min(end, dur), energy: label === 'chorus' ? 0.9 : 0.4 }));
  return { duration: dur, bpm: 120, beats, downbeats: beats.filter((_, i) => i % 4 === 0), kicks: beats, snares: beats.filter((_, i) => i % 2 === 1), sections };
}
// a 6-minute song: the 96 s structure repeated (verse/chorus x4, breaks between)
function longSong(dur = 360) {
  const an = song(dur); const sections = []; let t = 0; const unit = [['intro', 12], ['verse', 32], ['chorus', 28], ['break', 16], ['verse', 32], ['chorus', 28], ['solo', 24], ['chorus', 28], ['break', 20], ['verse', 32], ['chorus', 28], ['drop', 20], ['chorus', 28], ['outro', 32]];
  for (const [label, d] of unit) { if (t >= dur) break; sections.push({ label, start: t, end: Math.min(dur, t + d), energy: ['chorus', 'drop', 'solo'].includes(label) ? 0.9 : 0.4 }); t += d; }
  sections.at(-1).end = dur; return { ...an, sections };
}
const media = (n, dur = 40) => Array.from({ length: n }, (_, i) => ({ id: `m${i}`, kind: i % 5 === 4 ? 'image' : 'video', name: i % 3 === 2 ? `broll${i}.mp4` : `take${i}.mp4`, duration: dur, w: 1920, h: 1080, samples: Array.from({ length: dur }, (_, j) => ({ t: j, motion: 0.02 + (j % 7) * 0.01, sharp: 1, bright: 0.3 })) }));

// ---- Fusion titles ----
const SETTING = (body) => `{\n\tTools = ordered() {\n\t\tTemplate = MacroOperator {\n\t\t\tTools = ordered() {\n${body}\n\t\t\t},\n\t\t},\n\t},\n}`;
const spline = (name, frames) => `\t\t\t\t${name} = BezierSpline {\n\t\t\t\t\tKeyFrames = {\n${frames.map(([f, v]) => `\t\t\t\t\t\t[${f}] = { ${v} },`).join('\n')}\n\t\t\t\t\t}\n\t\t\t\t}\n`;
const polyPath = (x0, y0, x1, y1) => `\t\t\t\tPath1 = PolyPath {\n\t\t\t\t\tInputs = {\n\t\t\t\t\t\tPolyLine = Input {\n\t\t\t\t\t\t\tValue = PolyLine {\n\t\t\t\t\t\t\t\tPoints = {\n\t\t\t\t\t\t\t\t\t{ Linear = true, X = ${x0}, Y = ${y0} },\n\t\t\t\t\t\t\t\t\t{ Linear = true, X = ${x1}, Y = ${y1} }\n\t\t\t\t\t\t\t\t}\n\t\t\t\t\t\t\t},\n\t\t\t\t\t\t},\n\t\t\t\t\t},\n\t\t\t\t},\n`;
const textPlus = (font, a, b) => `\t\t\t\tText1 = TextPlus {\n\t\t\t\t\tInputs = {\n\t\t\t\t\t\tFont = Input { Value = "${font}", },\n\t\t\t\t\t\tStyledText = Input { Value = "${a}", },\n\t\t\t\t\t},\n\t\t\t\t},\n\t\t\t\tText2 = TextPlus {\n\t\t\t\t\tInputs = {\n\t\t\t\t\t\tStyledText = Input { Value = "${b}", },\n\t\t\t\t\t},\n\t\t\t\t},\n`;

test('fusion: a left-to-right slide with a growing background bar becomes a wipe bar title', () => {
  const t = SETTING(textPlus('Open Sans', 'BIG', 'small') + polyPath(-0.3, 0, 0.2, 0) + spline('Path1Displacement', [[0, 0], [24, 1], [130, 1], [150, 0]]) + spline('Background1Width', [[0, 0], [20, 1]]) + '\t\t\t\tBackground1 = Background {\n\t\t\t\t},\n');
  const r = analyseFusion(t, 'X/Title 9.setting');
  assert.equal(r.name, 'Title 9'); assert.deepEqual(r.lines, ['BIG', 'small']); assert.deepEqual(r.fonts, ['Open Sans']);
  assert.ok(r.motion.move && r.motion.move.dx > 0.4, 'moves right'); assert.ok(r.motion.bar, 'bar animates');
  assert.ok(Math.abs(r.inSec - 0.8) < 0.01, `intro is 24 frames: ${r.inSec}`);
  const tt = recipeToTitle(r); assert.equal(tt.anim.in, 'wipe'); assert.equal(tt.pro.bar, 'wipe'); assert.equal(tt.sub, 'small');
});

test('fusion: 45 flickering Level keys read as a glitch; a falling path as a drop; spacing as spread', () => {
  const lv = Array.from({ length: 45 }, (_, i) => [i, i % 2]);
  assert.equal(recipeToTitle(analyseFusion(SETTING(textPlus('Arial Black', 'A', '') + spline('MergeLevel', lv)), 'g.setting')).anim.in, 'glitch');
  assert.equal(recipeToTitle(analyseFusion(SETTING(textPlus('Open Sans', 'A', '') + polyPath(0, 1, 0, -0.9)), 'd.setting')).anim.in, 'slide-down');
  assert.equal(recipeToTitle(analyseFusion(SETTING(textPlus('Open Sans', 'A', '') + spline('Text1CharacterSpacing', [[0, 3], [30, 1]])), 's.setting')).anim.in, 'spread');
  assert.equal(recipeToTitle(analyseFusion(SETTING(textPlus('Arial Black', 'A', '')), 'f.setting')).custom.font, 'Anton');
});

test('pro titles: 20 presets, every motion renderable, ids unique', () => {
  assert.equal(PRO_TITLES.length, 20); assert.equal(new Set(PRO_TITLES.map((p) => p.id)).size, 20);
  const anims = new Set(PRO_TITLES.map((p) => p.anim.in));
  for (const a of ['wipe', 'type', 'spread', 'flip', 'rotate', 'slide-down', 'slide-up', 'slide-left', 'slide-right', 'glitch', 'pop', 'fade', 'circle']) assert.ok(anims.has(a), `preset with ${a}`);
});

const realPack = process.env.BD316_PACK && path.join(process.env.BD316_PACK, 'Plugin Titles', 'Plugin Titles.zip');
test('real Drive pack: all 47 DaVinci titles analysed into varied motions', { skip: !(realPack && fs.existsSync(realPack)) && 'BD316_PACK not set' }, async () => {
  const r = await importPacks([new File([fs.readFileSync(realPack)], 'Plugin Titles.zip')]);
  assert.equal(r.titles.length, 47);
  const kinds = new Set(r.titles.map((x) => `${recipeToTitle(x).anim.in}/${recipeToTitle(x).pro.bar}`));
  assert.ok(kinds.size >= 15, `${kinds.size} distinct motions`);
});

// ---- packs ----
test('packs: a zip with a nested .drfx, LUTs and sounds is unpacked and sorted', async () => {
  const cube = `TITLE "T"\nLUT_3D_SIZE 2\n${'0 0 0\n1 0 0\n0 1 0\n1 1 0\n0 0 1\n1 0 1\n0 1 1\n1 1 1\n'}`;
  const drfx = zipSync({ 'Edit/Titles/Pack/Title 1.setting': strToU8(SETTING(textPlus('Open Sans', 'HELLO', '')) ) });
  const zip = zipSync({ 'Pack/Ultra Cyber LUTs/Neon 1.cube': strToU8(cube), 'Pack/Plugin Titles/Titles.drfx': drfx, 'Pack/Robotic/Robotic Whoosh.wav': new Uint8Array(44), '__MACOSX/._junk': new Uint8Array(3), 'Pack/readme.rtf': strToU8('x') });
  const r = await importPacks([new File([zip], 'All.zip')]);
  assert.equal(r.luts.length, 1); assert.equal(r.luts[0].pack, 'Ultra Cyber LUTs');
  assert.equal(r.titles.length, 1); assert.deepEqual(r.titles[0].lines, ['HELLO']);
  assert.equal(r.sounds.length, 1); assert.equal(r.sounds[0].category, 'whoosh'); assert.equal(r.skipped, 1);
  assert.equal(packOf('A/All LUT Packs in one Download/Retro Tone LUTs/x.cube', 'f'), 'Retro Tone LUTs');
});

test('sfx categories: real Drive names land in the right job', () => {
  const cases = { 'Reverse Impacts Fly by': 'reverse', 'Robotic Whoosh': 'whoosh', 'Robotic Small Impact': 'hit', 'Robotic Small Glitch': 'glitch', 'FLOW_ZOOM_IN_Deep': 'riser', 'Digital Cam Shot': 'shutter', 'Deep Drone Drones (Ambiences)': 'drone', 'Sub Bass Drop': 'bass-drop' };
  for (const [n, c] of Object.entries(cases)) assert.equal(sfxCategory(n), c, n);
  const bank = pickSfxBank([{ id: 'a', category: 'riser' }, { id: 'b', category: 'hit' }]);
  assert.equal(bank.riser.id, 'a'); assert.equal(bank.impact.id, 'b'); assert.ok(bank.whoosh.builtin);
});

// ---- Look Arc ----
test('look arc: moods by section, packs first, log packs only on log footage, drops flash', () => {
  const luts = [{ id: 'cy', name: 'Neon Style 77', pack: 'Ultra Cyber LUTs' }, { id: 'imdb', name: 'Midnight Blue', pack: 'IMDB Movie LUTs' }, { id: 'th', name: 'Infrared Pop', pack: 'Thermal Style LUTs' }, { id: 'vl', name: 'Vintage-9', pack: 'Vintage LUTS (log)' }, { id: 'urb', name: 'Dubai Vibes 9', pack: 'Urban Moody LUTS' }];
  assert.equal(moodOf(luts[0]), 'hype'); assert.equal(moodOf(luts[2]), 'flash'); assert.equal(moodOf(luts[1]), 'moody'); assert.ok(isLogLut(luts[3]));
  const an = song(96);
  const p = autoEdit({ template: findTemplate('bd-velocity'), media: media(8), song: { id: 's', name: 'x.mp3', analysis: an }, targetLen: 96, aspect: '16:9' });
  p.video[0].filter = { id: 'bw', amt: 1, locked: true };
  const r = applyLookArc(p, { an, win: { start: 0 }, luts, arc: 'signature' });
  const L = layout(p); const at = (label) => p.video.filter((c, i) => an.sections.find((s) => L.starts[i] >= s.start && L.starts[i] < s.end)?.label === label);
  assert.equal(p.video[0].filter.id, 'bw', 'hand-graded clip kept');
  assert.ok(at('chorus').some((c) => c.filter.id === 'cy'), 'chorus uses the Ultra Cyber pack');
  assert.ok(at('verse').every((c) => c.filter.id !== 'vl'), 'log LUT never on normal footage');
  assert.ok(r.flashes >= 1 && p.video.some((c) => c.filter.id === 'th'), 'thermal flash on a drop');
  assert.ok(r.sections.length >= 4);
});

// ---- SFX Director ----
test('sfx director: risers END on the chorus, impacts ON it, density capped on 6 minutes', () => {
  const an = longSong(360);
  const p = autoEdit({ template: findTemplate('lf-music-video'), media: media(12, 60), song: { id: 's', name: 'Cornucopium.mp3', analysis: an }, aspect: '16:9' });
  const len = layout(p).duration; assert.ok(len > 355, `full 6 min: ${len}`);
  const sfx = p.audio.filter((a) => a.role);
  const risers = sfx.filter((a) => a.role === 'riser'); const impacts = sfx.filter((a) => a.role === 'impact');
  const choruses = an.sections.filter((s) => ['chorus', 'drop', 'solo'].includes(s.label) && s.start > 0.5).map((s) => s.start);
  assert.ok(impacts.length >= 5, `${impacts.length} impacts`);
  for (const i of impacts) assert.ok(choruses.some((c) => Math.abs(c - i.start) < 0.01), `impact at ${i.start} on a section start`);
  for (const r of risers) assert.ok(choruses.some((c) => Math.abs(r.start + 3 - c) < 0.01), `riser at ${r.start} ends on a chorus (built-in riser is 3 s)`);
  assert.ok(sfx.length <= p.sfxSummary.cap, `${sfx.length} <= cap ${p.sfxSummary.cap}`);
  assert.ok(sfx.length / (len / 60) <= 8, `subtle: ${(sfx.length / (len / 60)).toFixed(1)} sounds per minute`);
});

test('sfx director: pack sounds (media) are used when the bank has them', () => {
  const an = song(96); const whoosh = { id: 'w1', kind: 'audio', duration: 0.8, isSfx: true };
  const p = autoEdit({ template: findTemplate('arc-cyber-drop'), targetLen: 40, media: media(6), song: { id: 's', name: 'x.mp3', analysis: an }, sfxBank: { ...pickSfxBank([]), whoosh: { media: whoosh }, riser: { media: { id: 'r1', duration: 2 } } } });
  const used = p.audio.filter((a) => a.role);
  assert.ok(used.some((a) => a.media === 'r1'), 'pack riser used'); assert.ok(p.media.r1, 'pack sound registered in the project');
});

// ---- long format, chapters, pro title, logo ----
test('long format: 6-min live set gets chapter cards, a YouTube chapter list and a Pro title', () => {
  const an = longSong(360);
  const p = autoEdit({ template: findTemplate('lf-live-set'), media: media(12, 60), song: { id: 's', name: 'Live at Cluj.mp3', analysis: an }, aspect: '16:9' });
  assert.ok(p.chapters.length >= 6, `${p.chapters.length} chapters`); assert.equal(p.chapters[0].label, '0:00 Intro');
  assert.ok(p.chapters.every((c, i) => !i || c.t - p.chapters[i - 1].t >= 20), 'chapters >= 20 s apart');
  assert.equal(p.text.filter((t) => t.chapter).length, p.chapters.length - 1);
  const pro = p.text.find((t) => t.style === 'pro' && !t.chapter); assert.equal(pro.text, 'Live at Cluj'); assert.equal(pro.sub, 'BLEEDING DEBTS 316');
  assert.ok(p.video.length > 60 && p.video.length < 400, `${p.video.length} cuts`);
  assert.ok(new Set(p.video.map((c) => c.media)).size === 12, 'all 12 files used');
  assert.ok(p.lookArcSummary.sections.length >= 5);
  const cl = chapterList(an, { start: 0 }, 360); assert.match(cl[1].label, /^\d:\d\d /);
});

test('logo: off by choice stays off; corners and size follow the settings', () => {
  const an = song(40); const base = { template: findTemplate('bd-hype'), media: media(4), song: { id: 's', name: 'x.mp3', analysis: an } };
  const off = autoEdit({ ...base, brandLogo: false }); assert.equal(off.stickers.filter((s) => s.kind === 'logo').length, 0); assert.equal(off.noLogo, true);
  const tl = autoEdit({ ...base, logoCorner: 'tl', logoScale: 0.3 }); const lg = tl.stickers.find((s) => s.kind === 'logo');
  assert.ok(lg.x < 0.5 && lg.y < 0.5); assert.equal(lg.scale, 0.3);
  assert.deepEqual(logoSpot('16:9'), { x: 0.88, y: 0.9 }); const bl = logoSpot('9:16', 'bl'); assert.ok(bl.x < 0.5 && bl.y > 0.5);
});

// ---- Template Lab ----
test('template lab: seeded, varied, edits real footage; "more like this" changes 1-2 ingredients', () => {
  assert.deepEqual(generateTemplate(7), generateTemplate(7));
  const six = surprise(1234, 6); assert.equal(new Set(six.map((t) => t.desc)).size, 6, 'six different ideas');
  assert.ok(new Set(six.map((t) => t.recipe.pace)).size >= 2);
  const v = mutate(six[0], 1); assert.ok(v.changed.length >= 1 && v.changed.length <= 2); assert.notEqual(v.id, six[0].id);
  const an = song(60);
  for (const t of [...six, v, ...surprise(99, 2, { long: true })]) {
    const p = autoEdit({ template: t, media: media(6), song: { id: 's', name: 'x.mp3', analysis: an }, sfxBank: pickSfxBank([]) });
    assert.ok(p.video.length >= 3, `${t.name}: ${p.video.length} cuts`); assert.ok(p.text.some((x) => x.style === 'pro'), `${t.name}: pro title`);
  }
});

// ---- keyframes ----
test('keyframes: eased between keys, held before the first and after the last', () => {
  const it = { start: 10, end: 14, x: 0.5, y: 0.5, scale: 1, kf: [{ t: 0, x: 0.1, y: 0.2, scale: 1 }, { t: 2, x: 0.9, y: 0.2, scale: 2 }] };
  assert.equal(keyed(it, 9).x, 0.1); assert.equal(keyed(it, 11).x, 0.5); assert.ok(Math.abs(keyed(it, 11).scale - 1.5) < 1e-9);
  assert.equal(keyed(it, 13).x, 0.9); assert.ok(keyed(it, 10.5).x < 0.3, 'eased (slow start)');
  assert.equal(keyed({ x: 0.3 }, 5).x, 0.3);
});

test('QA Look match leaves a Look Arc and hand-picked looks alone, still unifies stray looks', () => {
  const look = ARMY.find((b) => b.id === 'looks');
  const arcP = { video: ['a', 'b', 'c', 'd'].map((id) => ({ filter: { id, amt: 0.85, arc: true } })) };
  assert.deepEqual(look.check(arcP), [], 'look arc is planned');
  const hand = { video: ['a', 'b', 'c'].map((id) => ({ filter: { id, amt: 1, locked: true } })) };
  assert.deepEqual(look.check(hand), [], 'hand picks are kept');
  const stray = { video: ['a', 'b', 'c', 'd'].map((id, i) => ({ filter: { id, amt: 1, arc: i === 0 } })) };
  const r = look.check(stray); assert.equal(r.length, 1); r[0].fix();
  assert.equal(stray.video[0].filter.id, 'a'); assert.ok(stray.video.slice(1).every((c) => c.filter.id === 'inherit'));
});
