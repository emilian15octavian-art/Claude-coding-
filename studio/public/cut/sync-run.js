// Runs in the app: decodes sound and frames, then uses sync.js to find where each take sits in the song,
// and YAMNet (MediaPipe Audio, AudioSet-trained) to map where the song has singing.
import { FilesetResolver, AudioClassifier } from '@mediapipe/tasks-audio';
import { features, SR } from './dsp.js';
import { align, confident, rise, resample } from './sync.js';
import { audioBuffer, getBlob } from './media.js';

const BASE = 'build/mediapipe/';
const mono = async (buf, sr = SR, maxSec = 600) => {
  const len = Math.ceil(Math.min(buf.duration, maxSec) * sr); const oc = new OfflineAudioContext(1, Math.max(1, len), sr);
  const s = oc.createBufferSource(); s.buffer = buf; s.connect(oc.destination); s.start(); return (await oc.startRendering()).getChannelData(0);
};
const pack = (a, d = 3) => Array.from(a, (v) => +v.toFixed(d));

/** Song envelopes for sync, cached on the song's media entry: onsets (~43 fps) and vocal energy (10 fps). */
export async function songEnvelopes(song) {
  if (song.syncEnv?.length) return song;
  const f = features(await mono(await audioBuffer(song.id)));
  song.syncEnv = pack(rise(f.flux)); song.syncFps = f.fps;
  const voc = f.rms.map((r, i) => r * f.vocal[i]); let mx = 0; for (const v of voc) mx = Math.max(mx, v);
  song.vocalEnv = pack(resample(voc.map((v) => (mx ? v / mx : 0)), f.fps, 10));
  return song;
}

/**
 * Sync every video take to the song. Sets m.sync = { song, offset, method, score } when confident,
 * else m.sync = null (with m.syncTried = song id so it is not tried again).
 * Order: the take's own sound, then the mouth (face landmarks), then body movement.
 */
export async function syncTakes(list, song, onStep = () => {}) {
  if (!song) return { synced: 0, tried: 0 };
  await songEnvelopes(song); const sEnv = Float32Array.from(song.syncEnv), sFps = song.syncFps;
  const vids = list.filter((m) => m.kind === 'video' && m.syncTried !== song.id); let synced = 0;
  for (let i = 0; i < vids.length; i++) {
    const m = vids[i]; onStep(`Syncing takes to the song ${i + 1}/${vids.length}`, i / vids.length);
    let res = null;
    try {
      if (m.hasAudio) {
        const f = features(await mono(await audioBuffer(m.id), SR, 120)); const r = align(sEnv, rise(f.flux), f.fps);
        if (confident(r, 'audio')) res = { ...r, method: 'audio' };
      }
      if (!res) {
        const { faceMotionSeries } = await import('./ai.js');
        const s = await faceMotionSeries(await getBlob(m.id), m.duration || 0);
        if (s) {
          const vocal = Float32Array.from(song.vocalEnv);
          if (s.faces > 0.5) { const mouth = s.mouth.map((v) => Math.max(0, v)); const r = align(vocal, mouth, s.fps); if (confident(r, 'mouth')) res = { ...r, method: 'mouth' }; }
          if (!res) { const beat = resample(sEnv, sFps, s.fps); const r = align(beat, rise(s.motion), s.fps); if (confident(r, 'motion')) res = { ...r, method: 'motion' }; }
        }
      }
    } catch (e) { console.warn('sync failed', m.name, e.message); }
    m.syncTried = song.id; m.sync = res ? { song: song.id, offset: res.offset, method: res.method, score: res.score } : null; if (res) synced++;
  }
  onStep('Synced', 1);
  return { synced, tried: vids.length };
}

/** Where an external recording (a separate mic for a talk / live set) sits against a clip's own sound. */
export async function syncAudioToClip(audioId, clipMediaId) {
  const a = features(await mono(await audioBuffer(audioId), SR, 1200)), c = features(await mono(await audioBuffer(clipMediaId), SR, 120));
  const r = align(rise(a.flux), rise(c.flux), a.fps); return confident(r, 'audio') ? r : null; // r.offset = recording time at clip time 0
}

let yam = null;
/**
 * Singing map of a song with YAMNet (521 AudioSet sounds): about one value a second, 0..1 = how sure
 * there is a voice (singing, rap, speech, screams/growls count). Cached on the song as song.voice.
 */
export async function voiceMap(song) {
  if (song.voice?.length) return song.voice;
  if (!yam) yam = await AudioClassifier.createFromOptions(await FilesetResolver.forAudioTasks(BASE), { baseOptions: { modelAssetPath: `${BASE}yamnet.tflite` }, maxResults: 40, scoreThreshold: 0.02 });
  const pcm = await mono(await audioBuffer(song.id), 16000, 900);
  const VOICE = /sing|choir|vocal|rapping|speech|shout|yell|scream|chant|narration|humming|whispering/i;
  const out = [];
  for (const r of yam.classify(pcm, 16000)) {
    const cats = r.classifications?.[0]?.categories || []; let v = 0; for (const c of cats) if (VOICE.test(c.categoryName)) v = Math.max(v, c.score);
    out.push({ t: +((r.timestampMs || 0) / 1000).toFixed(2), v: +v.toFixed(3) });
  }
  song.voice = out; return out;
}
/** Singing share around song time t (seconds), from voiceMap. null when there is no map. */
export function voiceAt(voice, t) { if (!voice?.length) return null; let best = voice[0]; for (const e of voice) if (Math.abs(e.t - t) < Math.abs(best.t - t)) best = e; return best.v; }
