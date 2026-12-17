// Music analysis on the PC: FFmpeg decodes to mono float PCM, the DSP itself is shared with the phone
// editor (public/cut/dsp.js) so both sides find the same beats.
import { FFMPEG, runOk } from './util.mjs';
import { SR, analyzePcm } from '../public/cut/dsp.js';
export { SR, FPS_ENV, features, peaks, tempo, trackBeats, downbeats, sections, downsample, smooth } from '../public/cut/dsp.js';

export async function decodePcm(file, { start = 0, duration = 0, sr = SR } = {}) {
  const args = ['-v', 'error'];
  if (start) args.push('-ss', String(start));
  if (duration) args.push('-t', String(duration));
  args.push('-i', file, '-vn', '-ac', '1', '-ar', String(sr), '-f', 'f32le', '-');
  const { stdout } = await runOk(FFMPEG, args, { timeoutMs: 15 * 60e3 });
  return new Float32Array(stdout.buffer, stdout.byteOffset, Math.floor(stdout.length / 4));
}

/** Full analysis of a music file. */
export async function analyzeMusic(file, opts = {}) {
  return analyzePcm(await decodePcm(file, opts), opts);
}
