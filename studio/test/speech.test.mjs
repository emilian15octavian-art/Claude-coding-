import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { speechStats } from '../public/cut/speech.js';
import { ARMY as QA } from '../public/cut/qa.js';

const SR = 22050;
const have = (c) => spawnSync(c, [c === 'ffmpeg' ? '-version' : '--version']).status === 0;
const pcm = (args) => { const b = spawnSync('ffmpeg', ['-v', 'error', ...args, '-ac', '1', '-ar', String(SR), '-f', 'f32le', '-'], { maxBuffer: 1e9 }).stdout; return new Float32Array(b.buffer, b.byteOffset, b.length / 4); };
const synth = (expr, d) => pcm(['-f', 'lavfi', '-i', `aevalsrc='${expr}':s=${SR}:d=${d}`]);

test('silence and very short audio are not speech', () => {
  assert.equal(speechStats(new Float32Array(SR * 5), SR).speech, false);
  assert.equal(speechStats(new Float32Array(100), SR).speech, false);
});

test('music, a bass-heavy beat and noise are not speech', { skip: !have('ffmpeg') }, () => {
  assert.equal(speechStats(synth('0.5*exp(-30*mod(t,0.5))*sin(2*PI*55*t)+0.1*sin(2*PI*220*t)', 8), SR).speech, false);
  assert.equal(speechStats(synth('0.4*tanh(6*(sin(2*PI*82*t)+sin(2*PI*123*t)))*0.6+0.7*exp(-25*mod(t,0.375))*sin(2*PI*50*t)', 8), SR).speech, false);
  assert.equal(speechStats(pcm(['-f', 'lavfi', '-i', 'anoisesrc=d=6:c=pink:a=0.3']), SR).speech, false);
});

test('a talking voice is speech', { skip: !have('ffmpeg') || spawnSync('espeak-ng', ['--version']).status !== 0 }, () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'bd316-vad-')), wav = path.join(dir, 't.wav');
  try {
    spawnSync('espeak-ng', ['-s', '150', '-w', wav, 'Hello everyone, this is our new song and we made it after work. Thank you for watching, see you on Friday.']);
    const st = speechStats(pcm(['-i', wav]), SR); assert.equal(st.speech, true, JSON.stringify(st));
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('QA "Clip sound" lowers plain clip sound under a song, but never talking clips or volumes set by hand', () => {
  const bot = QA.find((b) => b.id === 'duck'); assert.ok(bot);
  const P = {
    media: { s: { kind: 'audio' }, a: { kind: 'video', hasAudio: true }, t: { kind: 'video', hasAudio: true, speech: true }, u: { kind: 'video', hasAudio: true } },
    audio: [{ kind: 'music', media: 's', start: 0 }],
    video: [{ kind: 'video', media: 'a', vol: 1 }, { kind: 'video', media: 't', vol: 1 }, { kind: 'video', media: 'u', vol: 1, userVol: true }],
  };
  for (const f of bot.check(P)) f.fix?.();
  assert.deepEqual(P.video.map((c) => c.vol), [0.15, 1, 1]);
  assert.equal(P.duck?.on, true);
});
