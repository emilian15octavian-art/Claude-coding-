// Optional local AI tools (Python): stems, word timing, subject tracking. Each degrades gracefully.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PYTHON, run, runOk, has, clamp, round } from './util.mjs';
import { OLLAMA_URL } from './prompt.mjs';

const PY = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'py');
const pyHas = async (mod) => (await run(PYTHON, ['-c', `import ${mod}`]).catch(() => ({ code: 1 }))).code === 0;

export async function capabilities() {
  const ollama = await fetch(`${OLLAMA_URL}/api/tags`, { signal: AbortSignal.timeout(2000) }).then((r) => r.json()).then((j) => j.models.map((m) => m.name)).catch(() => null);
  return {
    ffmpeg: await has('ffmpeg', ['-version']), python: await has(PYTHON, ['--version']),
    demucs: (await pyHas('audio_separator')) || (await pyHas('demucs')), whisper: await pyHas('faster_whisper'), opencv: await pyHas('cv2'),
    stablets: await pyHas('stable_whisper'), beatthis: await pyHas('beat_this'), rembg: await pyHas('rembg'),
    ytdlp: await has('yt-dlp'), ollama, venc: process.env.STUDIO_VENC || 'libx264',
  };
}

export async function separateStems(song, outDir) {
  const r = await runOk(PYTHON, [path.join(PY, 'stems.py'), song, outDir], { timeoutMs: 60 * 60e3 });
  return JSON.parse(r.stdout.toString());
}

export async function transcribe(audio, { model = 'small', lang } = {}) {
  const args = [path.join(PY, 'transcribe.py'), audio, '--model', model];
  if (lang) args.push('--lang', lang);
  const r = await runOk(PYTHON, args, { timeoutMs: 60 * 60e3 });
  return JSON.parse(r.stdout.toString());
}

export async function alignLyrics(audio, lyricsFile, { model = 'small', lang } = {}) {
  const args = [path.join(PY, 'align.py'), audio, lyricsFile, '--model', model];
  if (lang) args.push('--lang', lang);
  return JSON.parse((await runOk(PYTHON, args, { timeoutMs: 60 * 60e3 })).stdout.toString());
}

export async function beatTrack(song) {
  return JSON.parse((await runOk(PYTHON, [path.join(PY, 'beats.py'), song], { timeoutMs: 30 * 60e3 })).stdout.toString());
}

export async function cutout(image, out) {
  await runOk(PYTHON, [path.join(PY, 'cutout.py'), image, out], { timeoutMs: 10 * 60e3 });
  return out;
}

export async function track(video, step = 0.5) {
  const r = await runOk(PYTHON, [path.join(PY, 'track.py'), video, '--step', String(step)], { timeoutMs: 60 * 60e3 });
  return JSON.parse(r.stdout.toString());
}

/**
 * Apply tracking to clips of one source: static centre per short clip, keyframed pan for long ones.
 * Smoothed (moving median) so the crop never jitters.
 */
export function applyTrack(g, sourceId, pts) {
  if (!pts?.length) return 0;
  const sm = pts.map((p, i) => { const w = pts.slice(Math.max(0, i - 2), i + 3).map((q) => q.x).sort((a, b) => a - b); return { t: p.t, x: w[Math.floor(w.length / 2)] }; });
  let n = 0;
  for (const c of g.clips) {
    if (c.source !== sourceId) continue;
    const inside = sm.filter((p) => p.t >= c.in - 0.25 && p.t <= c.out + 0.25);
    if (!inside.length) continue;
    const xs = inside.map((p) => p.x);
    if (c.out - c.in > 4 && Math.max(...xs) - Math.min(...xs) > 0.15) c.crop = { x: 0.5, y: 0.5, track: inside.map((p) => ({ t: p.t, x: round(clamp(p.x, 0, 1), 3) })) };
    else c.crop = { x: round(clamp(xs.reduce((a, b) => a + b, 0) / xs.length, 0, 1), 3), y: 0.5 };
    n++;
  }
  return n;
}
