// Desktop hand-off (v9): .otio, .edl and .fcpxml keep every audio track, use whole frames, and open in
// OpenTimelineIO's own readers (otio_json, cmx_3600, fcpx_xml) when python3 has opentimelineio installed.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { toOTIO, toEDL, toFCPXML } from '../public/cut/interop.js';
import { layout, newProject } from '../public/cut/timeline.js';

function project() {
  const P = newProject({ name: 'Handoff & test', aspect: '9:16' }); P.fps = 30;
  P.media = {
    a: { id: 'a', kind: 'video', name: 'interview.mp4', duration: 20, hasAudio: true, w: 1920, h: 1080 },
    b: { id: 'b', kind: 'video', name: 'broll 1.mp4', duration: 12, hasAudio: true, w: 1920, h: 1080 },
    c: { id: 'c', kind: 'image', name: 'cover.jpg', duration: 3 },
    s: { id: 's', kind: 'audio', name: 'song.mp3', duration: 180 },
    v: { id: 'v', kind: 'audio', name: 'voice.wav', duration: 20 },
    x: { id: 'x', kind: 'audio', name: 'whoosh.ogg', duration: 1 },
  };
  const clip = (id, media, inn, out, extra = {}) => ({ id, media, kind: P.media[media].kind, in: inn, out, speed: 1, ramp: 'none', vol: 1, fit: 'cover', scale: 1, x: 0, y: 0, rot: 0, zoom: 'none', filter: { id: 'none', amt: 1 }, ...extra });
  P.video = [clip('c1', 'a', 1.013, 7.29), clip('c2', 'b', 2.2, 5.5, { vol: 0, speed: 2 }), clip('c3', 'c', 0, 3), clip('c4', 'a', 9.5, 13.04, { cleanVoice: 'v1' })];
  P.audio = [
    { id: 'm1', kind: 'music', media: 's', start: 0, in: 12.3, out: 40, vol: 0.6 },
    { id: 'v1', kind: 'voice', media: 'v', start: 8.42, in: 9.5, out: 13.04, vol: 1 },
    { id: 'x1', kind: 'sfx', media: 'x', start: 6.27, in: 0, out: 1, vol: 0.8 },
    { id: 'x2', kind: 'sfx', media: 'x', start: 6.6, in: 0, out: 1, vol: 0.8 },
  ];
  P.text = [{ id: 't1', text: 'Hello <world>', style: 'caption', start: 0.5, end: 2.5, x: 0.5, y: 0.8 }];
  return P;
}
const py = (() => { for (const exe of ['python3', 'python']) { try { execFileSync(exe, ['-I', '-c', 'import opentimelineio'], { stdio: 'ignore' }); return exe; } catch { /* next candidate */ } } return null; })();

test('otio keeps the voice, the clips own sound, music and both overlapping sounds, all in whole frames', () => {
  const P = project(), o = toOTIO(P), names = o.tracks.children.map((t) => t.name);
  for (const n of ['Video', 'Original audio', 'Voice', 'Music', 'SFX 1', 'SFX 2']) assert.ok(names.includes(n), `${n} track in ${names}`);
  const json = JSON.stringify(o); for (const m of json.matchAll(/"value":(-?[\d.]+)/g)) assert.ok(Number.isInteger(+m[1]), `frame value ${m[1]} is whole`);
  const orig = o.tracks.children.find((t) => t.name === 'Original audio').children.filter((c) => c.OTIO_SCHEMA === 'Clip.1');
  assert.equal(orig.length, 1, 'only the first take carries its own sound: the B-roll is muted and the last take uses the cleaned voice');
});

test('edl carries sound: B events for picture with its own audio, A2 for the music', () => {
  const e = toEDL(project());
  assert.match(e, /^001 {2}AX001 {4}B {5}C /m, 'first take: picture + its sound');
  assert.match(e, /^\d{3} {2}AX002 {4}V {5}C /m, 'muted B-roll: picture only');
  assert.ok((e.match(/ A2 {4}C /g) || []).length >= 1, 'music on A2 (CMX3600 has two sound channels; voice and SFX travel in the .otio and .fcpxml)');
  const lines = e.split('\n');
  lines.forEach((ln, i) => {
    if (!/^\d{3} /.test(ln) || / D /.test(ln) || /^M2 /.test(lines[i + 1] || '')) return; // dissolves and speed changes (M2) have their own maths
    const tc = ln.match(/(\d\d:\d\d:\d\d:\d\d)/g).map((x) => x.split(':').reduce((a, v, k) => a + +v * [108000, 1800, 30, 1][k], 0));
    assert.equal(tc[1] - tc[0], tc[3] - tc[2], `source and record lengths match: ${ln}`);
  });
});

test('fcpxml is well formed, escapes names, uses frame times and puts audio on lanes below the picture', () => {
  const P = project(), x = toFCPXML(P);
  assert.match(x, /^<\?xml version="1.0" encoding="UTF-8"\?>\n<!DOCTYPE fcpxml>\n<fcpxml version="1.10">/);
  assert.match(x, /Handoff &amp; test/); assert.match(x, /Hello &lt;world&gt;/); assert.match(x, /file:\.\/broll%201\.mp4/);
  for (const m of x.matchAll(/="(-?\d+)\/30s"/g)) assert.ok(Number.isInteger(+m[1]));
  assert.ok(/lane="-1"/.test(x) && /lane="-2"/.test(x), 'overlapping audio on two lanes');
  assert.match(x, /<timeMap>/, 'the 2x clip keeps its speed');
  const seq = +x.match(/<sequence [^>]*duration="(\d+)\/30s"/)[1]; assert.equal(seq, Math.round(layout(P).duration * 30));
  const open = (x.match(/<asset-clip /g) || []).length, close = (x.match(/<\/asset-clip>/g) || []).length; assert.equal(open, close, 'every asset-clip is closed');
});

test('OpenTimelineIO reads all three files back with the same length', { skip: !py && 'python3 has no opentimelineio' }, () => {
  const P = project(), dir = mkdtempSync(join(tmpdir(), 'handoff-'));
  writeFileSync(join(dir, 'a.otio'), JSON.stringify(toOTIO(P))); writeFileSync(join(dir, 'a.edl'), toEDL(P)); writeFileSync(join(dir, 'a.fcpxml'), toFCPXML(P));
  const code = 'import sys, opentimelineio as o\nfor f in sys.argv[1:]:\n  t = o.adapters.read_from_file(f, rate=30) if f.endswith(".edl") else o.adapters.read_from_file(f)\n  t = t if hasattr(t, \"duration\") else [x for x in t if isinstance(x, o.schema.Timeline)][0]\n  print(f.rsplit(".",1)[1], round(t.duration().to_seconds(), 3), len(t.audio_tracks()))';
  const out = execFileSync(py, ['-I', '-c', code, join(dir, 'a.otio'), join(dir, 'a.edl'), join(dir, 'a.fcpxml')], { encoding: 'utf8' });
  const D = layout(P).duration;
  for (const ln of out.trim().split('\n')) { const [ext, dur, nA] = ln.split(' '); assert.ok(Math.abs(+dur - D) < 0.07, `${ext} length ${dur} vs ${D}`); assert.ok(+nA >= 1, `${ext} has ${nA} audio tracks`); }
});
