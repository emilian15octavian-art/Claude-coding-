// v6: viral moments, colour AI, text kit, composition framing, ducking ranges, freeze / reverse.
import test from 'node:test';
import assert from 'node:assert/strict';
import { viralMoments } from '../public/cut/viral.js';
import { statsFromPixels, autoEnhance, matchTo } from '../public/cut/colorai.js';
import { balanceLines, TEXT_TEMPLATES, SAFE_BOX } from '../public/cut/textkit.js';
import { keepInFrame, inFrame } from '../public/cut/framing.js';
import { voiceRanges, AFX_PRESETS } from '../public/cut/audiofx.js';
import { newProject, layout, frameAt, freezeAt } from '../public/cut/timeline.js';
import { STYLES, TEXT_ANIMS } from '../public/cut/overlay.js';

// a 120 s song: quiet intro, verse, chorus at 40 s (energy jump), verse, chorus again at 80 s
function song() {
  const fps = 4, D = 120; const energyCurve = Array.from({ length: D * fps }, (_, i) => { const t = i / fps; return (t >= 40 && t < 56) || (t >= 80 && t < 96) ? 0.9 : t < 12 ? 0.15 : 0.45; });
  const sections = [['intro', 0, 12], ['verse', 12, 40], ['chorus', 40, 56], ['verse', 56, 80], ['chorus', 80, 96], ['outro', 96, 120]].map(([label, start, end]) => ({ label, start, end }));
  const downbeats = Array.from({ length: 60 }, (_, i) => i * 2); const onsets = Array.from({ length: 480 }, (_, i) => i * 0.25);
  return { duration: D, energyCurve, sections, downbeats, onsets };
}

test('viral moments: the chorus that hits early wins, windows do not overlap', () => {
  const v = viralMoments(song(), { len: 15, count: 4 });
  assert.ok(v.length >= 3);
  assert.ok(v[0].start >= 36 && v[0].start <= 82, `best starts near a chorus, got ${v[0].start}`);
  assert.ok(v[0].why.some((w) => /chorus/.test(w)), v[0].why.join());
  assert.ok(v[0].score > v.at(-1).score);
  for (let i = 0; i < v.length; i++) for (let j = i + 1; j < v.length; j++) assert.ok(!(v[i].start < v[j].end - 5.25 && v[i].end > v[j].start + 5.25), 'no heavy overlap');
  const intro = viralMoments(song(), { len: 15, count: 20 }).find((x) => x.start === 0); if (intro) assert.ok(intro.score < v[0].score);
  assert.deepEqual(viralMoments(null), []);
});

const px = (fn, n = 400) => { const d = new Uint8ClampedArray(n * 4); for (let i = 0; i < n; i++) { const [r, g, b] = fn(i / n); d.set([r, g, b, 255], i * 4); } return d; };
test('colour AI: auto-enhance brightens a dark, blue clip and warms it; match pulls toward the reference', () => {
  const dark = statsFromPixels(px((u) => [20 + 40 * u, 25 + 40 * u, 60 + 50 * u]));
  const a = autoEnhance(dark);
  assert.ok(a.exposure > 0.3, `exposure up ${a.exposure}`); assert.ok(a.temp > 0, `warmer ${a.temp}`);
  const bright = statsFromPixels(px((u) => [150 + 90 * u, 140 + 90 * u, 120 + 80 * u]));
  const b = autoEnhance(bright); assert.ok(b.exposure < 0, `exposure down ${b.exposure}`);
  const m = matchTo(dark, bright); assert.ok(m.exposure > 0.5 && m.temp > 0);
  for (const v of [...Object.values(a), ...Object.values(m)]) assert.ok(Number.isFinite(v));
  assert.equal(autoEnhance(null), null);
});

test('text kit: balanced line breaks keep every word; templates use real styles + animations', () => {
  const t = 'they said we would never make it out of the basement';
  const out = balanceLines(t, 18); assert.equal(out.replace(/\n/g, ' '), t); const lines = out.split('\n');
  assert.ok(lines.length >= 2 && lines.length <= 3); assert.ok(Math.max(...lines.map((l) => l.length)) - Math.min(...lines.map((l) => l.length)) < 14);
  assert.equal(balanceLines('short line'), 'short line');
  assert.ok(TEXT_TEMPLATES.length >= 20);
  for (const tp of TEXT_TEMPLATES) { assert.ok(STYLES[tp.style], tp.id); assert.ok(TEXT_ANIMS.in.includes(tp.anim.in), `${tp.id} in`); assert.ok(TEXT_ANIMS.out.includes(tp.anim.out), `${tp.id} out`); assert.ok(TEXT_ANIMS.loop.includes(tp.anim.loop), `${tp.id} loop`); }
  const z = SAFE_BOX('9:16'); assert.ok(z.y1 < 0.85);
});

test('composition framing: centre / thirds / close-up move the subject but never out of frame', () => {
  const box = { x: 0.2, y: 0.5, w: 0.12, h: 0.5, face: { x: 0.2, y: 0.32, w: 0.06, h: 0.1 } };
  for (const comp of ['keep', 'center', 'thirds', 'closeup']) {
    const prm = { fit: 'cover', scale: 1, x: 0, y: 0 }; keepInFrame(prm, box, 16 / 9, 9 / 16, comp);
    const target = comp === 'closeup' ? box.face : box;
    assert.notEqual(inFrame(prm, target, 16 / 9, 9 / 16), 'out', `${comp} keeps it in`);
    if (comp === 'closeup') assert.ok(prm.scale > 1.2, `close-up zooms ${prm.scale}`);
  }
  const land = (comp) => { const prm = { fit: 'cover', scale: 1.4, x: 0, y: 0 }; keepInFrame(prm, { x: 0.5, y: 0.5, w: 0.1, h: 0.4 }, 16 / 9, 16 / 9, comp); return prm.x; };
  assert.notEqual(land('thirds'), land('keep'), 'thirds moves the subject off centre when there is room');
});

test('ducking ranges merge voice, clip sound and overlay sound; afx presets are unique', () => {
  const p = newProject({ aspect: '9:16' });
  p.media.v = { id: 'v', kind: 'video', duration: 20, w: 1920, h: 1080 };
  p.video.push({ id: 'c1', media: 'v', in: 0, out: 4, speed: 1, vol: 0 }, { id: 'c2', media: 'v', in: 4, out: 8, speed: 1, vol: 1 });
  p.audio.push({ id: 'a', kind: 'voice', media: 'v', start: 5, in: 0, out: 3 }, { id: 'm', kind: 'music', media: 'v', start: 0, in: 0, out: 20 });
  p.stickers.push({ id: 's', kind: 'video', media: 'v', start: 15, end: 17, vol: 1 });
  const r = voiceRanges(p, layout(p));
  assert.deepEqual(r.map((x) => x.map((v) => +v.toFixed(2))), [[4, 8], [15, 17]]);
  assert.equal(new Set(AFX_PRESETS.map((x) => x[0])).size, AFX_PRESETS.length);
});

test('freeze frame holds one source frame; reverse plays the source backwards', () => {
  const p = newProject({ aspect: '16:9' }); p.media.v = { id: 'v', kind: 'video', duration: 20, w: 1920, h: 1080 };
  p.video.push({ id: 'c1', media: 'v', in: 2, out: 8, speed: 1, ramp: 'none', transition: { name: 'cut', dur: 0 } });
  const id = freezeAt(p, 3); assert.ok(id); assert.equal(p.video.length, 3);
  const L = layout(p); const fi = p.video.findIndex((c) => c.id === id);
  const a = frameAt(p, L.starts[fi] + 0.2, L).layers[0].srcT, b = frameAt(p, L.starts[fi] + 1.2, L).layers[0].srcT;
  assert.equal(a, b); assert.ok(Math.abs(a - 5) < 0.01, `frame at 3 s into the timeline = source 5 s, got ${a}`);
  const q = newProject({ aspect: '16:9' }); q.media.v = p.media.v; q.video.push({ id: 'r', media: 'v', in: 2, out: 8, speed: 1, ramp: 'none', reverse: true });
  const s0 = frameAt(q, 0.1).layers[0].srcT, s1 = frameAt(q, 5).layers[0].srcT; assert.ok(s0 > s1 && s0 > 7.8 && s1 < 3.2, `${s0} > ${s1}`);
});
