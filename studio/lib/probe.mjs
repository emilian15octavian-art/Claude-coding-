// Media inspection with ffprobe/ffmpeg: format, scene cuts, silences, exposure/colour stats.
import { FFMPEG, FFPROBE, runOk, run, round } from './util.mjs';

const IMAGE_EXT = /\.(jpe?g|png|webp|heic|bmp|tiff?)$/i;
const AUDIO_EXT = /\.(wav|mp3|flac|m4a|aac|ogg|opus|aiff?)$/i;

export async function probe(file) {
  const { stdout } = await runOk(FFPROBE, ['-v', 'error', '-show_streams', '-show_format', '-of', 'json', file]);
  const j = JSON.parse(stdout.toString());
  const v = j.streams.find((s) => s.codec_type === 'video' && !s.disposition?.attached_pic);
  const a = j.streams.find((s) => s.codec_type === 'audio');
  const duration = +(j.format.duration || v?.duration || a?.duration || 0);
  let w = v?.width || 0, h = v?.height || 0;
  const rot = Math.abs(+(v?.side_data_list?.find((d) => d.rotation !== undefined)?.rotation || v?.tags?.rotate || 0));
  if (rot === 90 || rot === 270) [w, h] = [h, w];
  const kind = IMAGE_EXT.test(file) || (v && (v.codec_name === 'mjpeg' || v.codec_name === 'png') && duration < 0.1)
    ? 'image' : v ? 'video' : a || AUDIO_EXT.test(file) ? 'audio' : 'unknown';
  const [n, d] = String(v?.avg_frame_rate || '0/1').split('/').map(Number);
  return {
    kind, duration: round(kind === 'image' ? 0 : duration), w, h,
    fps: d ? round(n / d, 3) : 0, hasAudio: !!a, vcodec: v?.codec_name, acodec: a?.codec_name,
    pixFmt: v?.pix_fmt, colorTransfer: v?.color_transfer, bitDepth: /10|12/.test(v?.pix_fmt || '') ? 10 : 8,
  };
}

/** Hard-cut timestamps via FFmpeg scene score (on a 160 px proxy: fast on 60 min files). */
export async function sceneCuts(file, threshold = 0.3, { start = 0, duration = 0 } = {}) {
  const args = ['-hide_banner', '-nostats'];
  if (start) args.push('-ss', String(start));
  if (duration) args.push('-t', String(duration));
  args.push('-i', file, '-an', '-vf', `scale=160:-2,select='gt(scene,${threshold})',showinfo`, '-f', 'null', '-');
  const r = await run(FFMPEG, args, { timeoutMs: 30 * 60e3 });
  const cuts = [];
  for (const m of r.stderr.matchAll(/pts_time:([\d.]+)/g)) cuts.push(round(+m[1] + start));
  return cuts;
}

/** Silent spans (dead air) via silencedetect. */
export async function silences(file, { noiseDb = -35, minDur = 0.6 } = {}) {
  const r = await run(FFMPEG, ['-hide_banner', '-nostats', '-i', file, '-vn', '-af', `silencedetect=noise=${noiseDb}dB:d=${minDur}`, '-f', 'null', '-'], { timeoutMs: 30 * 60e3 });
  const out = []; let s = null;
  for (const line of r.stderr.split('\n')) {
    const a = line.match(/silence_start: ([\d.]+)/); if (a) s = +a[1];
    const b = line.match(/silence_end: ([\d.]+)/); if (b && s !== null) { out.push({ start: round(s), end: round(+b[1]) }); s = null; }
  }
  return out;
}

/** Exposure / colour stats sampled ~1 fps: YAVG, saturation, U/V cast, luma range (log detection). */
export async function colorStats(file, { duration = 0 } = {}) {
  const fps = duration > 120 ? 0.1 : 1;
  const r = await run(FFMPEG, ['-hide_banner', '-nostats', '-i', file, '-an', '-vf',
    `fps=${fps},scale=320:-2,signalstats,metadata=print:file=-`, '-f', 'null', '-'], { timeoutMs: 20 * 60e3 });
  const txt = r.stdout.toString() + r.stderr;
  const grab = (k) => [...txt.matchAll(new RegExp(`lavfi\\.signalstats\\.${k}=([\\d.]+)`, 'g'))].map((m) => +m[1]);
  const avg = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);
  const yavg = avg(grab('YAVG')), ylow = avg(grab('YLOW')), yhigh = avg(grab('YHIGH'));
  const sat = avg(grab('SATAVG')), u = avg(grab('UAVG')), v = avg(grab('VAVG'));
  const bitMax = Math.max(255, yhigh > 300 ? 1023 : 255);
  const range = (yhigh - ylow) / bitMax, mid = yavg / bitMax;
  return {
    samples: grab('YAVG').length, yavg: round(mid), range: round(range), saturation: round(sat / (bitMax / 2)),
    castU: round((u - bitMax / 2) / bitMax), castV: round((v - bitMax / 2) / bitMax),
    looksLog: range < 0.55 && sat / (bitMax / 2) < 0.18,
  };
}

/** Per-second loudness-ish curve of the clip's own audio (hook finder for long footage). */
export async function audioEnergy(file) {
  const { decodePcm, SR } = await import('./audio.mjs');
  const pcm = await decodePcm(file, { sr: 8000 });
  const out = [];
  for (let i = 0; i < pcm.length; i += 8000) {
    let s = 0; const e = Math.min(pcm.length, i + 8000);
    for (let k = i; k < e; k++) s += pcm[k] * pcm[k];
    out.push(Math.sqrt(s / Math.max(1, e - i)));
  }
  const mx = Math.max(1e-9, ...out);
  void SR;
  return out.map((v) => round(v / mx, 3));
}
