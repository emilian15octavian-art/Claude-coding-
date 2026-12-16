// Viral Template Reverse-Engineer: reference MP4 (or a link, via yt-dlp on the PC) ->
// cut timestamps, BPM, cuts-on-beat ratio, beats-per-shot rhythm, motion curve, colour palette.
import path from 'node:path';
import { mkdir } from 'node:fs/promises';
import { probe, sceneCuts, colorStats } from './probe.mjs';
import { analyzeMusic } from './audio.mjs';
import { FFMPEG, runOk, run, has, round } from './util.mjs';

/** Download a public reference link with yt-dlp (PC only; respects the platform's own access rules). */
export async function fetchReference(url, dir) {
  if (!/^https?:\/\//.test(url)) throw new Error('not a URL');
  if (!(await has('yt-dlp'))) throw new Error('yt-dlp is not installed on this PC (pip install yt-dlp), or drop the MP4 instead');
  await mkdir(dir, { recursive: true });
  const out = path.join(dir, 'ref-%(id)s.%(ext)s');
  const r = await runOk('yt-dlp', ['--no-playlist', '-f', 'mp4/bestvideo[height<=1080]+bestaudio/best', '--merge-output-format', 'mp4', '--print', 'after_move:filepath', '-o', out, url], { timeoutMs: 10 * 60e3 });
  return r.stdout.toString().trim().split('\n').pop();
}

async function avgColors(file, times) {
  const cols = [];
  for (const t of times.slice(0, 24)) {
    const r = await run(FFMPEG, ['-v', 'error', '-ss', String(t), '-i', file, '-frames:v', '1', '-vf', 'scale=1:1:flags=area', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-']);
    if (r.stdout.length >= 3) cols.push([...r.stdout.subarray(0, 3)].map((v) => v / 255));
  }
  return cols;
}

/** Motion energy per 0.25 s (mean frame difference). Rises/falls mark speed ramps and whip moves. */
async function motionCurve(file) {
  const r = await run(FFMPEG, ['-hide_banner', '-nostats', '-i', file, '-an', '-vf', 'fps=4,scale=160:-2,signalstats,metadata=print:key=lavfi.signalstats.YDIF:file=-', '-f', 'null', '-'], { timeoutMs: 10 * 60e3 });
  const v = [...(r.stdout.toString() + r.stderr).matchAll(/YDIF=([\d.]+)/g)].map((m) => +m[1]);
  const mx = Math.max(1e-6, ...v);
  return v.map((x) => round(x / mx, 3));
}

export function rampsFromMotion(curve, perSec = 4) {
  const out = [];
  for (let i = 2; i < curve.length - 2; i++) {
    const before = (curve[i - 2] + curve[i - 1]) / 2, after = (curve[i + 1] + curve[i + 2]) / 2;
    if (before > 0.45 && after < before * 0.45) out.push({ t: round(i / perSec), kind: 'slow-down' });
    if (after > 0.45 && before < after * 0.45) out.push({ t: round(i / perSec), kind: 'speed-up' });
  }
  return out.filter((r, i, a) => !i || r.t - a[i - 1].t > 1);
}

export async function reverseEngineer(file) {
  const p = await probe(file);
  const cuts = await sceneCuts(file, 0.3);
  const music = p.hasAudio ? await analyzeMusic(file) : null;
  const shots = [0, ...cuts, p.duration].map((t, i, a) => (i ? t - a[i - 1] : null)).filter((x) => x && x > 0.05);
  const beat = music?.bpm ? 60 / music.bpm : 0;
  const onBeat = beat ? cuts.filter((c) => music.beats.some((b) => Math.abs(b - c) < 0.07)).length / Math.max(1, cuts.length) : 0;
  const beatsPerShot = beat ? round(shots.reduce((a, b) => a + b, 0) / shots.length / beat, 2) : null;
  const mids = [0, ...cuts].map((t, i, a) => (i + 1 < a.length ? (t + a[i + 1]) / 2 : t + 0.3));
  const cols = await avgColors(file, mids);
  const cs = await colorStats(file, { duration: p.duration });
  const warmth = cols.reduce((s, [r, , b]) => s + (r - b), 0) / Math.max(1, cols.length);
  const chroma = cols.reduce((s, c) => s + Math.max(...c) - Math.min(...c), 0) / Math.max(1, cols.length);
  const motion = await motionCurve(file);
  return {
    source: path.basename(file), duration: p.duration, aspect: `${p.w}:${p.h}`, vertical: p.h > p.w,
    bpm: music?.bpm || null, cuts, shotCount: shots.length, avgShot: round(shots.reduce((a, b) => a + b, 0) / Math.max(1, shots.length)),
    cutsOnBeat: round(onBeat, 2), beatsPerShot, hookCutAt: cuts[0] ?? null,
    palette: { warmth: round(warmth), saturation: round(Math.min(2, chroma / 0.2)), contrast: round(Math.min(2, cs.range / 0.7)), colors: cols.slice(0, 8).map((c) => '#' + c.map((v) => Math.round(v * 255).toString(16).padStart(2, '0')).join('')) },
    motion, ramps: rampsFromMotion(motion),
    sections: music?.sections || [],
  };
}

/** Turn an analysis into director options (rhythm + look) for a 1-click re-use. */
export function templateOptions(t) {
  const bps = Math.max(1, Math.round(t.beatsPerShot || 2));
  return { template: { palette: t.palette, beatsPerShot: { drop: Math.max(1, bps - 1), chorus: bps, solo: bps, verse: bps * 2, intro: bps * 2, break: bps * 2, outro: bps * 2 }, name: t.source }, targetLen: Math.round(t.duration), outputs: [t.vertical ? '9:16' : '16:9'] };
}
