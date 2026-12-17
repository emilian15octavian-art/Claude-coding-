// Renderer: Edit Graph -> FFmpeg. Each clip renders to a cached, normalised segment (bounded memory on
// 60-minute inputs, instant re-renders after small edits), then one finishing pass adds the look,
// captions/titles (libass), SFX, ducking and -14 LUFS loudness.
import { mkdir, writeFile, stat, readFile, readdir, rm, utimes } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import os from 'node:os';
import path from 'node:path';
import { FFMPEG, run, runOk, aspectSize, filterPath, round, clamp } from './util.mjs';
import { clipDur, timelineDuration } from './graph.mjs';
import { buildAss, timelineWords, anchorPos } from './captions.mjs';
import { loadBrand, resolveBrand } from './brand.mjs';

const VENC = process.env.STUDIO_VENC || 'libx264'; // h264_nvenc | h264_qsv | h264_amf | h264_videotoolbox
const venc = (quality) => VENC === 'libx264'
  // segments are intermediates: previews favour speed, final segments keep headroom (crf 16) for the finishing encode
  ? ['-c:v', 'libx264', '-preset', quality === 'preview' || quality === 'seg-preview' ? 'ultrafast' : quality === 'final' ? 'medium' : 'veryfast', '-crf', quality === 'preview' ? '28' : quality === 'seg-preview' ? '24' : quality === 'final' ? '18' : '16']
  : ['-c:v', VENC, '-b:v', quality === 'preview' ? '3M' : '16M'];

const hash = (o) => createHash('sha1').update(JSON.stringify(o)).digest('hex').slice(0, 16);

export function atempoChain(speed) {
  const f = []; let s = speed;
  while (s > 2) { f.push('atempo=2'); s /= 2; }
  while (s < 0.5) { f.push('atempo=0.5'); s /= 0.5; }
  f.push(`atempo=${round(s, 5)}`);
  return f.join(',');
}

/** Expand speed-ramped clips into constant-speed parts (eased), keeping the clip's timeline length. */
export function expandRamps(g, K = 6) {
  const out = [];
  for (const c of g.clips) {
    if (!c.ramp || g.sources[c.source].kind !== 'video') { out.push(c); continue; }
    const T = clipDur(c), ease = (x) => (c.ramp.curve === 'linear' ? x : x * x * (3 - 2 * x));
    const srcMax = (g.sources[c.source].duration || c.out) - c.in;
    let speeds = Array.from({ length: K }, (_, i) => c.ramp.from + (c.ramp.to - c.ramp.from) * ease((i + 0.5) / K));
    const need = speeds.reduce((a, s) => a + (T / K) * s, 0);
    if (need > srcMax) speeds = speeds.map((s) => (s * srcMax) / need); // not enough footage: scale down
    let i0 = c.in;
    speeds.forEach((s, i) => {
      const len = (T / K) * s;
      out.push({ ...c, id: `${c.id}~${i}`, ramp: undefined, start: round(c.start + (T / K) * i, 4), in: round(i0, 4), out: round(i0 + len, 4), speed: round(s, 4), fx: i === 0 ? c.fx : { ...c.fx, flash: false, zoomPunch: 0 } });
      i0 += len;
    });
  }
  return out;
}

function colorChain(g, c, registry) {
  const f = [];
  const b = g.grade.balance;
  const temp = clamp(+g.grade.temperature || 0, -1, 1);
  const rs = (b?.rs || 0), bs = (b?.bs || 0);
  if (rs || bs || temp) f.push(`colorbalance=rs=${round(rs)}:bs=${round(bs)}:rm=${round(temp * 0.08)}:bm=${round(-temp * 0.08)}`);
  const br = round((b?.brightness || 0) + (+g.grade.exposure || 0) * 0.15), ct = round((b?.contrast || 1) * (+g.grade.contrast || 1)), sat = round(+g.grade.saturation || 1);
  if (br || ct !== 1 || sat !== 1) f.push(`eq=brightness=${br}:contrast=${ct}:saturation=${sat}`);
  const lutId = c.lut || g.grade.lut;
  const lut = lutId && registry?.luts?.find((l) => l.id === lutId);
  return { pre: f, lut, intensity: c.lut ? clamp(+(c.lutAmt ?? 1), 0, 1) : clamp(+g.grade.intensity, 0, 1) };
}

/** Build the FFmpeg args for one segment. Exported for tests. */
export function segmentArgs(g, c, { w, h, fps, registry, out, withAudio, quality = 'final' }) {
  const src = g.sources[c.source];
  const T = clipDur(c), frames = Math.max(1, Math.round(T * fps));
  const args = ['-v', 'error', '-y'];
  const image = src.kind === 'image';
  if (image) args.push('-loop', '1', '-framerate', String(fps), '-t', String(round(T + 0.5)), '-i', src.path);
  else args.push('-ss', String(c.in), '-t', String(round((c.out - c.in) + 0.25, 4)), '-i', src.path);
  const audioIn = withAudio && !image && src.hasAudio;
  if (withAudio && !audioIn) args.push('-f', 'lavfi', '-t', String(round(T + 0.2)), '-i', 'anullsrc=r=48000:cl=stereo');
  const fx = c.fx || {};
  const margin = fx.shake ? 1.08 : 1;
  const cx = clamp(c.crop?.x ?? 0.5, 0, 1), cy = clamp(c.crop?.y ?? 0.5, 0, 1);
  const v = [];
  v.push(image ? 'setpts=PTS-STARTPTS' : `setpts=(PTS-STARTPTS)/${c.speed}`);
  v.push(`fps=${fps}`);
  v.push(`scale=${Math.round(w * margin / 2) * 2}:${Math.round(h * margin / 2) * 2}:force_original_aspect_ratio=increase:flags=bicubic`);
  const sx = fx.shake ? `+(iw-ow)*0.5*${fx.shake}*sin(t*47)*exp(-mod(t\\,0.5)*5)` : '';
  const sy = fx.shake ? `+(ih-oh)*0.5*${fx.shake}*cos(t*39)*exp(-mod(t\\,0.5)*5)` : '';
  const xExpr = c.crop?.track?.length ? trackExpr(c.crop.track, c.in, c.speed) : String(cx);
  // crop window centred on the subject (x,y = subject centre as a fraction of the frame)
  v.push(`crop=${w}:${h}:'clip(iw*(${xExpr})-ow/2${sx},0,iw-ow)':'clip(ih*${cy}-oh/2${sy},0,ih-oh)'`);
  const z = [];
  if (fx.zoomPunch) z.push(`${fx.zoomPunch}*exp(-in/${round(fps * 0.09)})`);
  if (fx.pushIn) z.push(`${fx.pushIn}*in/${frames}`);
  if (fx.kenBurns === 'in') z.push(`0.15*in/${frames}`);
  if (fx.kenBurns === 'out') z.push(`0.15*(1-in/${frames})`);
  if (z.length) v.push(`zoompan=z='1+${z.join('+')}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=1:s=${w}x${h}:fps=${fps}`);
  const col = colorChain(g, c, registry);
  v.push(...col.pre);
  let fc;
  const tail = [];
  if (fx.flash) tail.push(`fade=t=in:st=0:d=${round(Math.min(0.15, T / 3))}:color=white`);
  tail.push('tpad=stop_mode=clone:stop_duration=2', 'format=yuv420p', 'setsar=1');
  if (col.lut && col.intensity > 0.01) {
    const lf = `lut3d=file='${filterPath(col.lut.file)}':interp=tetrahedral`;
    fc = col.intensity >= 0.99
      ? `[0:v]${[...v, lf, ...tail].join(',')}[v]`
      : `[0:v]${v.join(',')},split[o][l0];[l0]${lf}[l];[l][o]blend=all_expr='A*${round(col.intensity)}+B*${round(1 - col.intensity)}',${tail.join(',')}[v]`;
  } else fc = `[0:v]${[...v, ...tail].join(',')}[v]`;
  if (withAudio) {
    const a = audioIn ? `[0:a]${atempoChain(c.speed)},asetpts=PTS-STARTPTS,` : '[1:a]';
    fc += `;${a}aresample=48000,aformat=channel_layouts=stereo,afade=t=in:d=0.012,apad,atrim=0:${round(T, 4)},afade=t=out:st=${round(Math.max(0, T - 0.015), 4)}:d=0.015[a]`;
  }
  args.push('-filter_complex', fc, '-map', '[v]');
  if (withAudio) args.push('-map', '[a]', '-c:a', 'pcm_s16le');
  args.push('-frames:v', String(frames), '-r', String(fps), ...venc(quality === 'preview' ? 'seg-preview' : 'segment'), '-g', String(fps), '-pix_fmt', 'yuv420p', out);
  return args;
}

/** Piecewise-linear crop-centre expression from tracking points [{t (source s), x (0..1)}]. */
function trackExpr(track, inPt, speed) {
  const pts = track.slice(0, 12);
  let e = String(pts[pts.length - 1].x);
  for (let i = pts.length - 2; i >= 0; i--) {
    const a = pts[i], b = pts[i + 1];
    const ta = round((a.t - inPt) / speed, 3), tb = round((b.t - inPt) / speed, 3);
    e = `if(lt(t\\,${tb})\\,${a.x}+(${b.x - a.x})*clip((t-${ta})/${Math.max(0.01, tb - ta)}\\,0\\,1)\\,${e})`;
  }
  return e;
}

async function exists(f) { try { return (await stat(f)).size > 0; } catch { return false; } }

/** Drop cached segments not used for `days` (the cache would otherwise grow forever on the PC). */
async function pruneCache(dir, days) {
  const cut = Date.now() - days * 864e5;
  for (const f of await readdir(dir).catch(() => [])) {
    const st = await stat(path.join(dir, f)).catch(() => null);
    if (st && st.atimeMs < cut && st.mtimeMs < cut) await rm(path.join(dir, f), { force: true }).catch(() => {});
  }
}
async function pool(items, n, fn) {
  let i = 0; const res = [];
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => { while (i < items.length) { const k = i++; res[k] = await fn(items[k], k); } }));
  return res;
}

/**
 * Render one output aspect. quality: 'preview' (0.5x, fast) | 'final'.
 * Returns {file, duration, ass}.
 */
export async function renderAspect(g, aspect, { dataDir, outDir, registry, quality = 'final', onProgress, name = 'edit', brand }) {
  const B = resolveBrand(brand || (await loadBrand(dataDir)), g.brand);
  const scale = quality === 'preview' ? 0.5 : 1;
  const { w, h } = aspectSize(aspect, scale);
  const fps = g.fps || 30;
  const withAudio = !!g.audio.sourceAudio;
  const segDir = path.join(dataDir, 'cache', 'seg');
  await mkdir(segDir, { recursive: true }); await mkdir(outDir, { recursive: true });
  await pruneCache(segDir, 14);
  const clips = expandRamps(g);
  // Close tiny gaps so the concat timeline equals the graph timeline
  const ordered = [...clips].sort((a, b) => a.start - b.start);
  const total = timelineDuration({ clips: ordered });
  const jobs = ordered.map((c) => {
    const lutId = c.lut || g.grade.lut;
    const key = hash({ v: 4, src: g.sources[c.source].path, c: { ...c, id: 0, start: 0, section: 0, role: 0 }, w, h, fps, withAudio, grade: { ...g.grade, why: 0 }, lut: lutId && registry?.luts?.find((l) => l.id === lutId)?.file, q: quality });
    return { c, file: path.join(segDir, `${key}.mkv`) };
  });
  let done = 0;
  const conc = Math.max(1, Math.min(4, Math.floor(os.cpus().length / 3)));
  await pool(jobs, conc, async ({ c, file }) => {
    if (!(await exists(file))) await runOk(FFMPEG, segmentArgs(g, c, { w, h, fps, registry, out: file, withAudio, quality }), { timeoutMs: 20 * 60e3 });
    else await utimes(file, new Date(), new Date()).catch(() => {}); // keep hot segments out of the prune
    onProgress?.((++done / jobs.length) * 0.7);
  });
  const list = path.join(outDir, `${name}_${aspect.replace(':', 'x')}.txt`);
  await writeFile(list, jobs.map((j) => `file '${j.file.replace(/'/g, "'\\''")}'`).join('\n'));
  const joined = path.join(outDir, `${name}_${aspect.replace(':', 'x')}_joined.mkv`);
  await runOk(FFMPEG, ['-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', list, '-c', 'copy', joined]);

  // ---------- finishing pass ----------
  const ass = path.join(outDir, `${name}_${aspect.replace(':', 'x')}.ass`);
  const words = timelineWords(g);
  const assText = buildAss(g, { w, h }, { words, brand: B, total });
  await writeFile(ass, assText);
  const hasEvents = /\nDialogue:/.test(assText);
  const args = ['-v', 'error', '-y', '-progress', 'pipe:2', '-i', joined];
  let idx = 1; const aParts = []; const fcs = [];
  let musicIdx = -1;
  if (g.music && g.sources[g.music.source]) {
    args.push('-ss', String(g.music.offset || 0), '-t', String(round(total + 0.5)), '-i', g.sources[g.music.source].path);
    musicIdx = idx++;
  }
  const sfxIdx = [];
  for (const s of g.sfx || []) {
    const a = registry?.sfx?.find((x) => x.id === s.asset);
    if (!a || s.start >= total) continue;
    args.push('-i', a.file); sfxIdx.push({ i: idx++, s });
  }
  const vocalsStem = g.music?.stems?.vocals;
  let vocIdx = -1;
  if (vocalsStem && sfxIdx.length) { args.push('-ss', String(g.music.offset || 0), '-t', String(round(total + 0.5)), '-i', vocalsStem); vocIdx = idx++; }

  // video finishing
  const vf = [];
  const vig = +g.grade.vignette || 0, grain = +g.grade.grain || 0, glow = +g.grade.glow || 0;
  if (vig > 0) vf.push(`vignette=a=${round(Math.PI / 9 + vig * Math.PI / 6)}`);
  if (grain > 0) vf.push(`noise=c0s=${Math.round(4 + grain * 16)}:c0f=t+u`);
  let vchain = `[0:v]${vf.length ? vf.join(',') : 'null'}`;
  // picture layers (stickers, extra logos, artwork) + brand logo (site logo.svg rasterised unchanged).
  // Each layer: centre position (fractions), width (fraction of frame width), opacity, rotation, time window.
  const layers = [];
  for (const o of g.overlays || []) {
    if (o.type !== 'image' || o.start >= total) continue;
    const src = g.sources[o.source]; if (!src?.path) continue;
    layers.push({ file: src.path, pos: o.pos, width: o.width, opacity: o.opacity ?? 1, rotate: o.rotate || 0, start: o.start, end: o.end });
  }
  if (B.logo?.enabled && B.logo.file && (await exists(B.logo.file))) {
    const lw = Math.min(w, h) * (B.logo.width || 0.16) * (w > h ? 1.4 : 1.6) / w; // historic sizing: fraction of the short side
    let pos = B.logo.pos;
    if (!pos) {
      // named anchor with a margin (pre-drag behaviour), expressed as a centre point
      const ar = (B.logo.aspect || 616 / 1224), m = Math.min(w, h) * (B.logo.margin ?? 0.04), pw = lw * w, ph = pw * ar;
      const an = anchorPos(B.logo.position || 'top-right', { w, h }).an;
      const x = an % 3 === 1 ? m + pw / 2 : an % 3 === 0 ? w - m - pw / 2 : w / 2;
      const y = an >= 7 ? m + ph / 2 : an <= 3 ? h - h * (h > w * 1.2 ? 0.2 : 0.05) - ph / 2 : h / 2;
      pos = { x: x / w, y: y / h };
    }
    layers.push({ file: B.logo.file, pos, width: lw, opacity: B.logo.opacity ?? 0.9, rotate: B.logo.rotate || 0, start: B.logo.start, end: B.logo.end });
  }
  if (glow > 0) vchain += `,split[g0][g1];[g1]gblur=sigma=${Math.max(4, Math.round(w / 90))}[gb];[g0][gb]blend=all_mode=screen:all_opacity=${round(glow * 0.45)}`;
  // preview renders also write a text-free copy for the phone's layer editor (boxes are drawn live on top)
  const clean = quality === 'preview' ? path.join(outDir, `${name}_${aspect.replace(':', 'x')}_clean.mp4`) : null;
  if (clean) { vchain += `,split[vmain][vcl0];[vcl0]format=yuv420p[vclean];[vmain]null`; }
  layers.forEach((L, k) => {
    args.push('-loop', '1', '-i', L.file); const i = idx++;
    const lw = Math.max(2, Math.round((L.width * w) / 2) * 2);
    const rot = L.rotate ? `,rotate=${round(L.rotate * Math.PI / 180, 4)}:c=none:ow=rotw(${round(L.rotate * Math.PI / 180, 4)}):oh=roth(${round(L.rotate * Math.PI / 180, 4)})` : '';
    fcs.push(`[${i}:v]scale=${lw}:-2,format=rgba,colorchannelmixer=aa=${round(L.opacity, 3)}${rot}[lay${k}]`);
    const en = L.start != null || L.end != null ? `:enable='between(t,${round(L.start || 0, 3)},${round(L.end ?? total + 1, 3)})'` : '';
    vchain += `[vl${k}];[vl${k}][lay${k}]overlay=x=${Math.round(L.pos.x * w)}-w/2:y=${Math.round(L.pos.y * h)}-h/2:shortest=1${en}`;
  });
  if (hasEvents) vchain += `,ass='${filterPath(ass)}':fontsdir='${filterPath(process.env.STUDIO_FONTS || B.fonts.dir)}'`;
  fcs.push(`${vchain},format=yuv420p[vout]`);

  // audio: source dialogue, music (ducked under dialogue), SFX bus (ducked under vocals/dialogue)
  if (withAudio) fcs.push('[0:a]asplit=3[src][srcsc][srcsc2]');
  if (musicIdx > 0) {
    const fadeOut = g.mode === 'mv' ? '' : `,afade=t=out:st=${round(Math.max(0, total - 1.2))}:d=1.2`;
    fcs.push(`[${musicIdx}:a]aresample=48000,aformat=channel_layouts=stereo,volume=${g.audio.musicGain ?? 1},afade=t=in:d=0.05${fadeOut}[mus0]`);
    if (withAudio && g.audio.duck) { fcs.push('[mus0][srcsc]sidechaincompress=threshold=0.03:ratio=8:attack=15:release=350[mus]'); aParts.push('[mus]'); }
    else { aParts.push('[mus0]'); if (withAudio) fcs.push('[srcsc]anullsink'); }
  } else if (withAudio) fcs.push('[srcsc]anullsink');
  if (withAudio) aParts.push('[src]');
  if (sfxIdx.length) {
    sfxIdx.forEach(({ i, s }, k) => fcs.push(`[${i}:a]aresample=48000,aformat=channel_layouts=stereo,volume=${s.gain},adelay=${Math.round(s.start * 1000)}:all=1[sx${k}]`));
    fcs.push(`${sfxIdx.map((_, k) => `[sx${k}]`).join('')}amix=inputs=${sfxIdx.length}:normalize=0:duration=longest[sfx0]`);
    if (vocIdx > 0) fcs.push(`[${vocIdx}:a]aresample=48000,aformat=channel_layouts=stereo[voc];[sfx0][voc]sidechaincompress=threshold=0.02:ratio=6:attack=10:release=250[sfx]`);
    else if (withAudio && g.audio.duck) fcs.push('[sfx0][srcsc2]sidechaincompress=threshold=0.03:ratio=5:attack=10:release=250[sfx]');
    else fcs.push('[sfx0]anull[sfx]');
    aParts.push('[sfx]');
  }
  if (withAudio && !(sfxIdx.length && vocIdx < 0 && g.audio.duck)) fcs.push('[srcsc2]anullsink');
  if (!aParts.length) { args.push('-f', 'lavfi', '-t', String(round(total)), '-i', 'anullsrc=r=48000:cl=stereo'); aParts.push(`[${idx++}:a]`); }
  fcs.push(`${aParts.join('')}amix=inputs=${aParts.length}:normalize=0:duration=first,atrim=0:${round(total, 3)},loudnorm=I=${g.audio.loudness}:TP=-1:LRA=11,aresample=48000[aout]`);

  const file = path.join(outDir, `${name}_${aspect.replace(':', 'x')}${quality === 'preview' ? '_preview' : ''}.mp4`);
  args.push('-filter_complex', fcs.join(';'), '-map', '[vout]', '-map', '[aout]', '-t', String(round(total, 3)),
    ...venc(quality), '-pix_fmt', 'yuv420p', '-r', String(fps), '-c:a', 'aac', '-b:a', '256k', '-ar', '48000', '-movflags', '+faststart', file);
  if (clean) args.push('-map', '[vclean]', '-an', '-t', String(round(total, 3)), ...venc('preview'), '-pix_fmt', 'yuv420p', '-r', String(fps), '-movflags', '+faststart', clean);
  await runOk(FFMPEG, args, {
    timeoutMs: 120 * 60e3,
    onStderr: (s) => { const m = s.match(/out_time_us=(\d+)/); if (m) onProgress?.(0.7 + 0.3 * Math.min(1, +m[1] / 1e6 / total)); },
  });
  return { file, duration: round(total), ass, w, h, clean };
}

/** Measure integrated loudness (LUFS) + true peak of a rendered file. */
export async function measureLoudness(file) {
  const r = await run(FFMPEG, ['-hide_banner', '-nostats', '-i', file, '-af', 'ebur128=peak=true', '-f', 'null', '-']);
  const I = r.stderr.match(/I:\s+(-?[\d.]+) LUFS/g)?.pop()?.match(/-?[\d.]+/)?.[0];
  const P = r.stderr.match(/Peak:\s+(-?[\d.]+) dBFS/g)?.pop()?.match(/-?[\d.]+/)?.[0];
  return { lufs: I ? +I : null, truePeak: P ? +P : null };
}

/** Thumbnail: frame at the hook, punchy contrast + glow + big outlined text. */
export async function thumbnail(video, at, text, out, { h = 1920, fontfile } = {}) {
  const t = String(text || '').replace(/[\\':%]/g, ' ').slice(0, 40);
  const font = fontfile ? `fontfile='${filterPath(fontfile)}'` : "font='Arial Black'";
  const vf = ['eq=contrast=1.25:saturation=1.35:gamma=0.95', 'unsharp=5:5:1.0',
    'split[a][b];[b]gblur=sigma=12[bl];[a][bl]blend=all_mode=screen:all_opacity=0.25'];
  if (t) vf.push(`drawtext=text='${t}':${font}:fontsize=${Math.round(h / 11)}:fontcolor=white:borderw=${Math.max(2, Math.round(h / 90))}:bordercolor=black:shadowx=${Math.round(h / 240)}:shadowy=${Math.round(h / 240)}:x=(w-tw)/2:y=h*0.62`);
  await runOk(FFMPEG, ['-v', 'error', '-y', '-ss', String(at), '-i', video, '-frames:v', '1', '-filter_complex', vf.join(','), '-q:v', '2', out]);
  return out;
}

export async function readText(f) { return readFile(f, 'utf8'); }
