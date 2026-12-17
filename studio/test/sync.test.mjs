// Lip-sync engine: a take filmed to playback is found at the right song time; unrelated takes are not.
import test from 'node:test';
import assert from 'node:assert/strict';
import { features, SR } from '../public/cut/dsp.js';
import { align, confident, rise, resample, syncedIn } from '../public/cut/sync.js';

// a "song": random drum hits and sung notes over 60 s (seeded, so the test is stable)
let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
function songPcm(sec = 60) {
  const pcm = new Float32Array(sec * SR); let t = 0;
  while (t < sec - 0.5) { const at = Math.floor(t * SR), f = 80 + rnd() * 600, len = Math.floor((0.05 + rnd() * 0.3) * SR), amp = 0.3 + rnd() * 0.6;
    for (let i = 0; i < len && at + i < pcm.length; i++) pcm[at + i] += amp * Math.exp(-i / (len / 4)) * Math.sin((2 * Math.PI * f * i) / SR); t += 0.12 + rnd() * 0.45; }
  return pcm;
}
const env = (pcm) => rise(features(pcm).flux.map((v, i, a) => v)); // onset strength
const song = songPcm(); const fps = features(song).fps;
const songEnv = env(song);
// the take: the phone's mic heard the song from 12.3 s for 8 s, quieter, with room noise and a hum
function take(from, sec, noise = 0.08) { const a = Math.floor(from * SR), pcm = new Float32Array(sec * SR); for (let i = 0; i < pcm.length; i++) pcm[i] = 0.4 * (song[a + i] || 0) + noise * (rnd() - 0.5) + 0.05 * Math.sin((2 * Math.PI * 50 * i) / SR); return pcm; }

test('a take filmed to playback is found at its song time (within one video frame)', () => {
  for (const at of [0.5, 12.3, 41.7]) {
    const r = align(songEnv, env(take(at, 8)), fps);
    assert.ok(Math.abs(r.offset - at) < 1 / 30 + 1 / fps, `found ${r.offset} s, filmed at ${at} s`);
    assert.ok(confident(r, 'audio'), `confident (${JSON.stringify(r)})`);
  }
});
test('a take that starts before the song (count-in) still syncs', () => {
  const pre = new Float32Array(2 * SR).map(() => 0.05 * (rnd() - 0.5)); const t = take(0, 7); const pcm = new Float32Array(pre.length + t.length); pcm.set(pre); pcm.set(t, pre.length);
  const r = align(songEnv, env(pcm), fps); assert.ok(Math.abs(r.offset + 2) < 0.07, `offset ${r.offset} (expected -2)`);
});
test('a clip with other sound is not synced', () => {
  seed = 99; const other = songPcm(8); const r = align(songEnv, env(other), fps);
  assert.equal(confident(r, 'audio'), false, JSON.stringify(r));
});
test('mouth/motion series at 10 fps align too', () => {
  const vocal = resample(songEnv, fps, 10); const clip = vocal.slice(200, 280).map((v) => v * 0.7 + 0.03 * rnd());
  const r = align(vocal, clip, 10); assert.ok(Math.abs(r.offset - 20) < 0.11, `offset ${r.offset}`); assert.ok(confident(r, 'mouth'));
});
test('synced in-point keeps lips on the words', () => {
  assert.equal(syncedIn({ offset: 12 }, 15, 2, 8), 3);
  assert.equal(syncedIn({ offset: 12 }, 25, 2, 8), null, 'the take does not cover this part of the song');
  assert.equal(syncedIn({ offset: -2 }, 0, 2, 7), 2);
});

test('Director: lip-synced takes show the frame filmed at that song moment, on every frame of every template', async () => {
  const { autoEdit } = await import('../public/cut/autoedit.js'); const { TEMPLATES } = await import('../public/cut/templates.js'); const { frameAt, layout } = await import('../public/cut/timeline.js');
  const dur = 96, bpm = 120, step = 60 / bpm; const beats = []; for (let t = 0.2; t < dur; t += step) beats.push(+t.toFixed(3));
  const sections = [['intro', 0, 0.08], ['verse', 0.08, 0.33], ['chorus', 0.33, 0.58], ['break', 0.58, 0.75], ['chorus', 0.75, 0.92], ['outro', 0.92, 1]].map(([label, a, b]) => ({ label, start: a * dur, end: b * dur, energy: label === 'chorus' ? 0.9 : 0.4 }));
  const song = { id: 'song', kind: 'audio', name: 's.m4a', duration: dur, analysis: { duration: dur, bpm, beats, downbeats: beats.filter((_, i) => i % 4 === 0), kicks: beats, snares: beats.filter((_, i) => i % 2 === 1), sections } };
  // 6 full-song takes filmed to playback (each started the song at a different moment), 3 B-roll
  const takes = Array.from({ length: 6 }, (_, i) => ({ id: `t${i}`, kind: 'video', name: `take_${i}.mp4`, duration: 100, w: 1920, h: 1080, hasAudio: true, sync: { song: 'song', offset: -1.5 - i, method: 'audio', score: 0.8 }, samples: Array.from({ length: 100 }, (_, j) => ({ t: j, motion: 0.02, sharp: 0.6, bright: 0.3, warm: 0.02, green: 0 })) }));
  const broll = Array.from({ length: 3 }, (_, i) => ({ id: `b${i}`, kind: 'video', name: `broll_${i}.mp4`, duration: 12, w: 1920, h: 1080, samples: Array.from({ length: 12 }, (_, j) => ({ t: j, motion: 0.03, sharp: 0.6, bright: 0.3, warm: 0.02, green: 0 })) }));
  let checked = 0, lipClips = 0;
  for (const t of TEMPLATES) {
    const P = autoEdit({ template: t, media: [...takes, ...broll, song], song }); (await import('../public/cut/qa.js')).autoFix(P); const L = layout(P);
    const music = P.audio.find((a) => a.kind === 'music'); assert.ok(music, `${t.id}: music`);
    lipClips += P.video.filter((c) => c.lip).length;
    for (let f = 0; f < L.duration * 30; f += 3) {
      const T = f / 30; const fr = frameAt(P, T, L); const songT = (music.in || 0) + (T - music.start); if (T < music.start) continue;
      for (const ly of fr.layers) { const c = ly.clip; const m = P.media[ly.media]; if (!m?.sync || !c?.lip) continue;
        checked++; assert.ok(Math.abs(ly.srcT - (songT - m.sync.offset)) < 1 / 30 + 1e-3, `${t.id} at ${T.toFixed(2)} s: take frame ${ly.srcT.toFixed(3)} but the song is at ${songT.toFixed(3)} (offset ${m.sync.offset})`); }
    }
  }
  assert.ok(lipClips > 30 && checked > 1000, `lip-synced clips used (${lipClips} clips, ${checked} frames checked)`);
});
