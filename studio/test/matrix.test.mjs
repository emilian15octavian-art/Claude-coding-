// Every template × every format × (song | no song | photos only | 12 clips): the Auto-Director must build
// a clean edit, and the QA army must leave no fixable problem behind. Plus unit tests for the army.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { layout, clipDur, newProject } from '../public/cut/timeline.js';
import { autoEdit } from '../public/cut/autoedit.js';
import { TEMPLATES } from '../public/cut/templates.js';
import { ARMY, audit, autoFix, polish, brandFix, loadSpeller, typos, looksEnglish } from '../public/cut/qa.js';

const ASPECTS = ['9:16', '16:9', '1:1', '4:5'];
function song(dur = 96, bpm = 120) {
  const step = 60 / bpm; const beats = []; for (let t = 0.2; t < dur; t += step) beats.push(+t.toFixed(3));
  const sections = [['intro', 0, 0.08], ['verse', 0.08, 0.33], ['chorus', 0.33, 0.58], ['break', 0.58, 0.75], ['chorus', 0.75, 0.92], ['outro', 0.92, 1]].map(([label, a, b]) => ({ label, start: a * dur, end: b * dur, energy: label === 'chorus' ? 0.9 : 0.4 }));
  return { id: 'song', kind: 'audio', name: 'cornucopium.m4a', duration: dur, analysis: { duration: dur, bpm, beats, downbeats: beats.filter((_, i) => i % 4 === 0), kicks: beats, snares: beats.filter((_, i) => i % 2 === 1), sections } };
}
// 12 clips like Dip's drop: 8 performance takes (some vertical), 4 B-roll, varied exposure + colour casts
const clips = (n = 12) => Array.from({ length: n }, (_, i) => {
  const broll = i >= n - 4, vert = i % 3 === 0, d = 6 + (i % 5) * 7;
  return { id: `m${i}`, kind: 'video', name: `${broll ? 'broll' : 'take'}_${i}.mp4`, duration: d, w: vert ? 1080 : 1920, h: vert ? 1920 : 1080, hasAudio: true,
    samples: Array.from({ length: Math.ceil(d) }, (_, j) => ({ t: j, motion: 0.01 + ((i * 7 + j) % 5) * 0.006, sharp: 0.5 + (j % 3) * 0.2, bright: i === 2 ? 0.06 : i === 5 ? 0.62 : 0.25 + (j % 4) * 0.02, warm: i === 7 ? 0.22 : 0.02, green: 0 })) };
});
const photos = (n = 6) => Array.from({ length: n }, (_, i) => ({ id: `p${i}`, kind: 'image', name: `photo${i}.jpg`, duration: 3, w: 3000, h: 4000, samples: [{ t: 0, motion: 0, sharp: 0.8, bright: 0.3, warm: 0.02, green: 0 }] }));

const SETS = { song: () => [...clips(), song()], short: () => [...clips(5), song(40, 100)], noSong: () => clips(6), photos: () => [...photos(), song(30, 90)] };

function check(t, aspect, setName) {
  const media = SETS[setName](); const s = media.find((m) => m.kind === 'audio') || null;
  const P = autoEdit({ template: t, media, song: s, aspect, name: `${t.id} ${aspect}` });
  const tag = `${t.id} ${aspect} ${setName}`;
  assert.equal(P.aspect, aspect, tag);
  const D = layout(P).duration;
  assert.ok(P.video.length > 0 && D > 3, `${tag}: empty edit (${D})`);
  assert.ok(P.video.every((c) => c.out > c.in && clipDur(c) > 0.05), `${tag}: zero-length clip`);
  assert.ok([...P.text, ...P.stickers].every((x) => x.end > x.start), `${tag}: text ends before it starts`);
  if (s) assert.ok(D <= s.duration + 0.05, `${tag}: video ${D.toFixed(1)} s longer than song ${s.duration}`);
  const r = autoFix(P, {});
  const fixable = r.left.filter((i) => i.fix);
  assert.deepEqual(fixable.map((i) => `${i.bot}: ${i.msg}`), [], `${tag}: fixes did not converge`);
  const D2 = layout(P).duration;
  const z = aspect === '9:16' ? [0.06, 0.86, 0.08, 0.8] : [0.04, 0.96, 0.05, 0.95];
  for (const x of P.text.filter((q) => !/marquee/.test(q.style))) assert.ok(x.x >= z[0] && x.x <= z[1] && x.y >= z[2] && x.y <= z[3], `${tag}: "${x.text}" outside safe zone`);
  for (const x of [...P.text, ...P.stickers]) assert.ok(x.end <= D2 + 0.01, `${tag}: overlay past the end`);
  assert.ok(P.loudness === -14, tag);
  if (s && (aspect !== '16:9' || D2 <= 90)) assert.ok(P.text.some((x) => x.start < 1.5 && !/lyric|marquee/.test(x.style)), `${tag}: no hook`);
  return r;
}

test(`matrix: ${TEMPLATES.length} templates × ${ASPECTS.length} formats × 4 footage sets build clean edits`, () => {
  let n = 0, fixes = 0;
  for (const t of TEMPLATES) for (const a of ASPECTS) for (const set of Object.keys(SETS)) { fixes += check(t, a, set).fixed.length; n++; }
  assert.equal(n, TEMPLATES.length * 16);
  assert.ok(fixes > 0, 'the varied footage should trigger colour fixes');
});

test('QA army: colour bots even out exposure and white balance', () => {
  const media = [...clips(), song()];
  const P = autoEdit({ template: TEMPLATES[0], media, song: media.at(-1), aspect: '16:9' });
  const dark = P.video.find((c) => c.media === 'm2'), cast = P.video.find((c) => c.media === 'm7');
  autoFix(P, {});
  if (dark) assert.ok(dark.adj.exposure > 0.3, 'dark clip lifted');
  if (cast) assert.ok(cast.adj.temp < -0.3, 'orange clip cooled');
  assert.ok(dark || cast, 'test footage used');
});

test('QA army: edit mistakes are fixed', () => {
  const P = newProject({ aspect: '9:16' });
  P.media.v = { id: 'v', kind: 'video', duration: 20, hasAudio: true, samples: [] }; P.media.w = { id: 'w', kind: 'video', duration: 20, samples: [] };
  P.media.s = { id: 's', kind: 'audio', duration: 5 };
  const C = (media, a, b, tr = 'cut') => ({ id: `c${a}${media}`, media, kind: 'video', in: a, out: b, speed: 1, vol: 1, transition: { name: tr, dur: tr === 'cut' ? 0 : 2 } });
  P.video = [C('v', 0, 3, 'fade'), C('v', 9, 9.05), C('v', 0.5, 2), C('w', 4, 6, 'fade')];
  P.audio = [{ id: 'a', kind: 'music', media: 's', start: 0, in: 10, out: 15, vol: 1 }];
  P.text = [{ id: 't1', text: 'wait  for the the drop', style: 'caption', start: 0, end: 0.4, x: 0.5, y: 0.97 }, { id: 't2', text: '   ', style: 'caption', start: 1, end: 2, x: 0.5, y: 0.5 }];
  const r = autoFix(P, {});
  const bots = new Set(r.fixed.map((i) => i.bot));
  for (const b of ['flash', 'transitions', 'grammar', 'empty', 'reading', 'safe', 'fades', 'duck', 'loud', 'logo']) assert.ok(bots.has(b), `${b} fixed`);
  assert.ok(P.video.every((c) => clipDur(c) >= 0.12));
  assert.equal(P.video.at(-1).transition.name, 'cut');
  assert.equal(P.text.find((t) => t.id === 't1').text, 'Wait for the drop', 'spacing, repeated word and capital fixed');
  assert.ok(P.text.find((t) => t.id === 't1').y <= 0.8);
  assert.ok(!P.text.some((t) => t.id === 't2'));
  assert.equal(P.audio[0].fadeOut, 1);
  assert.ok(P.stickers.some((s) => s.kind === 'logo'));
  P.stickers = []; P.noLogo = true; assert.ok(!audit(P).some((i) => i.bot === 'logo'), 'a removed logo stays removed');
});

test('QA army: grammar, brand and caption rules', () => {
  assert.equal(polish('i dont know  the the way ,friend!!!!'), "I don't know the way, friend!!");
  assert.equal(polish('Listen at bleedingdebts316.com,ok?'), 'Listen at bleedingdebts316.com, ok?');
  assert.equal(brandFix('bleeding debts 316 live at bleedingdebts.com, bd316'), 'Bleeding Debts 316 live at bleedingdebts316.com, BD316');
  assert.equal(brandFix('bleedingdebts316.com'), 'bleedingdebts316.com');
  const P = newProject({}); P.caption = 'New song out'; autoFix(P, {});
  assert.ok(P.caption.includes('bleedingdebts316.com') && (P.caption.match(/#/g) || []).length >= 3, P.caption);
  assert.ok(ARMY.length >= 25, `${ARMY.length} bots`);
});

test('QA army: spelling with the bundled Hunspell dictionary, Romanian lyrics left alone', async () => {
  const sp = await loadSpeller({ aff: readFileSync(new URL('../node_modules/dictionary-en/index.aff', import.meta.url), 'utf8'), dic: readFileSync(new URL('../node_modules/dictionary-en/index.dic', import.meta.url), 'utf8') });
  assert.deepEqual(typos('recieve the distortoin, headbang', sp).map((x) => x.suggestion), ['receive', 'distortion']);
  assert.equal(looksEnglish('Doamne, ai milă de noi, sângele curge', sp), false);
  const P = newProject({}); P.text = [{ id: 'a', text: 'Wait for the distortoin', style: 'hook', start: 0, end: 3, x: 0.5, y: 0.4 }, { id: 'b', text: 'Lord recieve my soul tonight', style: 'bd-lyric', start: 3, end: 5, x: 0.5, y: 0.9 }];
  autoFix(P, { speller: sp });
  assert.equal(P.text[0].text, 'Wait for the distortion');
  assert.equal(P.text[1].text, 'Lord recieve my soul tonight', 'lyrics are flagged, never rewritten');
  assert.ok(audit(P, { speller: sp }).some((i) => i.bot === 'typo' && /recieve/.test(i.msg)));
});

test('mastering: quiet and loud mixes land on -14 LUFS with peaks under -1 dBFS', async () => {
  const { master, lufs } = await import('../public/cut/dsp.js');
  const sr = 44100;
  for (const amp of [0.25, 0.9, 2.5]) {
    const n = sr * 6; const l = new Float32Array(n), r = new Float32Array(n);
    for (let i = 0; i < n; i++) { const t = i / sr; const kick = Math.exp(-30 * (t % 0.5)) * Math.sin(2 * Math.PI * 55 * t); const gtr = 0.4 * Math.sin(2 * Math.PI * 110 * t) * Math.sin(2 * Math.PI * 3 * t); l[i] = amp * (kick + gtr); r[i] = amp * (kick * 0.9 + gtr); }
    const res = master([l, r], sr, -14);
    let pk = 0; for (const d of [l, r]) for (const x of d) pk = Math.max(pk, Math.abs(x));
    const L = lufs([l, r], sr);
    assert.ok(pk <= 0.8901, `peak ${pk}`); assert.ok(Math.abs(L - -14) < 1.5, `amp ${amp}: ${L.toFixed(1)} LUFS (gain ${res.gainDb.toFixed(1)} dB, limiter ${res.limitDb.toFixed(1)} dB)`);
  }
});
