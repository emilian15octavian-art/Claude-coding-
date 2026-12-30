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

// ---------- keep-in-frame ----------
import { frameAt } from '../public/cut/timeline.js';
import { subjectAt, inFrame, keepInFrame } from '../public/cut/framing.js';
const tracked = () => {
  // subject placements a camera really produces: far left singer, far right guitarist, a duo, a
  // tight face close-up, a walking subject crossing the frame, a vertical phone clip, a photo
  const spots = [
    { x: 0.12, y: 0.55, w: 0.18, h: 0.7 }, { x: 0.88, y: 0.5, w: 0.2, h: 0.75 }, { x: 0.5, y: 0.55, w: 0.8, h: 0.8 },
    { x: 0.62, y: 0.3, w: 0.5, h: 0.6, face: { x: 0.62, y: 0.28, w: 0.4, h: 0.5 } }, 'walk', { x: 0.5, y: 0.2, w: 0.3, h: 0.35 },
  ];
  const ms = spots.map((sp, i) => ({ id: `t${i}`, kind: 'video', name: `take_${i}.mp4`, duration: 20, w: i === 5 ? 1080 : 1920, h: i === 5 ? 1920 : 1080, hasAudio: true,
    samples: Array.from({ length: 20 }, (_, j) => ({ t: j, motion: 0.02, sharp: 0.6, bright: 0.3, warm: 0, green: 0 })),
    track: Array.from({ length: 41 }, (_, j) => { const t = j * 0.5; const b = sp === 'walk' ? { x: 0.08 + (0.84 * t) / 20, y: 0.55, w: 0.16, h: 0.6 } : sp; return { t, ...b, face: b.face || { x: b.x, y: b.y - b.h * 0.38, w: b.w * 0.45, h: b.h * 0.24 } }; }) }));
  ms.push({ id: 'ph', kind: 'image', name: 'photo.jpg', duration: 3, w: 3000, h: 4000, samples: [{ t: 0, motion: 0, sharp: 0.8, bright: 0.3 }], track: [{ t: 0, x: 0.8, y: 0.25, w: 0.3, h: 0.3, face: { x: 0.8, y: 0.22, w: 0.2, h: 0.2 } }] });
  return ms;
};
function framesOut(P) {
  const L = layout(P); const [aw, ah] = P.aspect.split(':').map(Number); let n = 0, out = 0;
  for (let f = 0; f < L.duration * 30; f++) for (const ly of frameAt(P, f / 30, L).layers) {
    const m = P.media[ly.media]; const b = subjectAt(m.track, m.kind === 'image' ? 0 : ly.srcT); if (!b) continue; n++;
    if (inFrame(ly.params, b, m.w / m.h, aw / ah) === 'out') out++;
  }
  return { n, out };
}

test('keep-in-frame: every template x every format x every frame keeps the subject in frame', () => {
  let total = 0;
  for (const t of TEMPLATES) for (const a of ASPECTS) {
    const media = [...tracked(), song(40)]; const P = autoEdit({ template: t, media, song: media.at(-1), aspect: a, targetLen: 16 });
    const r = framesOut(P); total += r.n; assert.equal(r.out, 0, `${t.id} ${a}: ${r.out}/${r.n} frames lost the subject`);
  }
  assert.ok(total > 20000, `${total} subject frames checked`);
});

test('keep-in-frame: user moves, extreme zoom, rotation-free shake, contain fit, opt-out', () => {
  const media = [...tracked(), song(40)];
  for (const a of ASPECTS) {
    const P = autoEdit({ template: TEMPLATES.find((x) => x.id === 'bd-metal-strobe'), media, song: media.at(-1), aspect: a, targetLen: 12 });
    P.video.forEach((c, i) => { c.x = i % 2 ? 0.6 : -0.6; c.y = i % 3 ? 0.4 : -0.4; c.scale = 1 + (i % 4); c.fit = i % 5 === 4 ? 'contain' : 'cover'; });
    assert.equal(framesOut(P).out, 0, `${a}: user moves`);
    P.video[0].track = false; P.video[0].x = 3; P.video[0].scale = 1;
    const fr = frameAt(P, 0.1); assert.ok(!fr.layers[0].frame, 'a clip with tracking off is left exactly where the user put it');
  }
  // no black edges: with cover fit the picture still covers the frame after the correction
  const prm = { fit: 'cover', scale: 1, x: 0, y: 0, rot: 0 }; keepInFrame(prm, { x: 0.02, y: 0.5, w: 0.1, h: 0.5 }, 16 / 9, 9 / 16);
  const Wx = (16 / 9) / (9 / 16); assert.ok(prm.x <= (Wx - 1) / 2 + 1e-9 && prm.x > 0.9, `shifted to the picture edge (${prm.x})`);
  // a face bigger than the zoom allows: zoom is pulled back, never below "fills the frame"
  const z = { fit: 'cover', scale: 2.5, x: 0, y: 0, rot: 0 }; keepInFrame(z, { x: 0.5, y: 0.5, w: 0.5, h: 0.7, face: { x: 0.5, y: 0.35, w: 0.3, h: 0.35 } }, 16 / 9, 16 / 9);
  assert.ok(z.scale < 2.5 && z.scale >= 1, `zoom pulled back to ${z.scale}`);
});

test('desktop handoff: .otio and .edl describe the same cut as the phone timeline', async () => {
  const { toOTIO, toEDL } = await import('../public/cut/interop.js');
  const media = [...clips(), song()]; const P = autoEdit({ template: TEMPLATES[0], media, song: media.at(-1), aspect: '9:16', targetLen: 20 });
  const o = toOTIO(P); const v = o.tracks.children[0];
  const rate = o.global_start_time.rate; const len = v.children.reduce((a, c) => a + (c.OTIO_SCHEMA === 'Clip.1' ? c.source_range.duration.value / rate : 0), 0);
  assert.ok(Math.abs(len - layout(P).duration) < 0.15, `otio video length ${len} vs ${layout(P).duration}`);
  assert.equal(v.children.filter((c) => c.OTIO_SCHEMA === 'Clip.1').length, P.video.length);
  assert.ok(o.tracks.children.some((t) => t.name === 'Music' && t.children.some((c) => c.media_reference?.target_url === 'cornucopium.m4a')), 'music track');
  JSON.parse(JSON.stringify(o));
  const e = toEDL(P); assert.equal(new Set(e.match(/^\d{3}(?=  \S+ +[VB] )/gm)).size, P.video.length); assert.match(e, /FROM CLIP NAME: (take|broll)_\d+\.mp4/);
});

test('tracking never carries a position across a cut inside a clip', async () => {
  const { subjectAt } = await import('../public/cut/framing.js');
  const tr = [{ t: 0.5, x: 0.2, y: 0.5, w: 0.2, h: 0.4, s0: 0, s1: 2 }, { t: 1.5, x: 0.2, y: 0.5, w: 0.2, h: 0.4, s0: 0, s1: 2 }, { t: 4.5, x: 0.8, y: 0.5, w: 0.2, h: 0.4, s0: 4, s1: 6 }];
  assert.equal(subjectAt(tr, 1).x, 0.2);
  assert.equal(subjectAt(tr, 3), null, 'shot 2..4 has no subject: framing left alone, not guessed from the shots around it');
  assert.equal(subjectAt(tr, 4.1).x, 0.8, 'a new shot uses only its own detections');
  assert.equal(subjectAt(tr.map(({ s0, s1, ...e }) => e), 3).x > 0.2, true, 'old tracks without shots still interpolate');
});

test('every clip appears before any clip repeats (12 videos + 1 song, every template)', () => {
  const vis = clips(12).map((m, i) => ({ ...m, samples: (m.samples || []).map((x) => ({ ...x, motion: i < 3 ? 0.9 : 0.05 })) })); // 3 clips with far more motion
  for (const t of TEMPLATES) {
    const P = autoEdit({ template: t, media: [...vis, song()], song: song() });
    // per role (performance / B-roll): no file of that role repeats while another file of the same role is still unused
    for (const role of ['take', 'broll']) {
      const files = vis.filter((m) => m.name.startsWith(role)).map((m) => m.id); const seen = new Set();
      for (const c of P.video.filter((x) => files.includes(x.media))) { if (seen.has(c.media)) assert.equal(seen.size, files.length, `${t.id}: a ${role} clip repeats while ${files.length - seen.size} ${role} file(s) are unused`); else seen.add(c.media); }
    }
    P.video.forEach((c, i) => { if (i) assert.notEqual(c.media, P.video[i - 1].media, `${t.id}: the same file twice in a row at cut ${i}`); });
  }
});
