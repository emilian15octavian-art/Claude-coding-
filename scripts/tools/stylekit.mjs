#!/usr/bin/env node
// BD316 Style Kit: applies DIP's Four Editors looks (LUT + overlay + transition + SFX) to any media with ffmpeg.
// The pack's files are licensed for our own videos only: they live in DIP's Drive / his PC / a session scratchpad,
// never in git or on the public site. This tool reads them from --kit <dir> (files named <driveId>.<ext>).
//
//   node scripts/tools/stylekit.mjs looks
//   node scripts/tools/stylekit.mjs need <look>                     -> Drive ids to fetch into the kit dir
//   node scripts/tools/stylekit.mjs apply --look <look> --in <file> --out <file> --kit <dir> [--strength 0..1]
//   node scripts/tools/stylekit.mjs compress --in <packDir> --out <mirrorDir>   (DIP's PC, synced Drive folder)
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync, statSync, mkdirSync, existsSync, writeFileSync, copyFileSync } from 'node:fs';
import { join, extname, dirname, relative, basename } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const LOOKS = JSON.parse(readFileSync(join(ROOT, '.claude/library/stylekit/looks.json'), 'utf8')).looks;
const PARTS = ['lut', 'overlay', 'transition', 'sfx'];
const VIDEO = new Set(['.mp4', '.mov', '.m4v', '.webm', '.mkv']);
const IMAGE = new Set(['.jpg', '.jpeg', '.png', '.webp']);
const AUDIO = new Set(['.wav', '.mp3', '.m4a', '.ogg', '.opus', '.flac', '.aac']);

function args(argv) {
  const o = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i].startsWith('--')) o[argv[i].slice(2)] = argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[++i] : true;
    else o._.push(argv[i]);
  }
  return o;
}

function die(msg) { process.stderr.write(`stylekit: ${msg}\n`); process.exit(1); }

function look(name) {
  const l = LOOKS[name];
  if (!l) die(`unknown look "${name}". Looks: ${Object.keys(LOOKS).join(', ')}`);
  return l;
}

function kitFile(kit, id) {
  if (!existsSync(kit)) die(`kit dir not found: ${kit}`);
  const f = readdirSync(kit).find((n) => n.startsWith(`${id}.`));
  if (!f) die(`missing ${id} in ${kit}: run "need" and fetch it first`);
  return join(kit, f);
}

function probe(file) {
  const out = execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_type,width,height:format=duration', '-of', 'json', file]);
  const j = JSON.parse(out);
  const v = (j.streams || []).find((s) => s.codec_type === 'video');
  return {
    width: v?.width, height: v?.height,
    audio: (j.streams || []).some((s) => s.codec_type === 'audio'),
    duration: Number(j.format?.duration) || 0,
  };
}

function ff(list) { execFileSync('ffmpeg', ['-v', 'error', '-y', ...list], { stdio: ['ignore', 'inherit', 'inherit'] }); }

// lut3d takes a filter-graph path: escape the characters the graph parser treats specially.
const gpath = (p) => p.replace(/\\/g, '/').replace(/([:'\[\],;=])/g, '\\$1');

function applyVideo(l, kit, inp, out, s) {
  const p = probe(inp);
  const W = p.width - (p.width % 2), H = p.height - (p.height % 2);
  const lut = kitFile(kit, l.lut.id), ov = kitFile(kit, l.overlay.id), tr = kitFile(kit, l.transition.id), sfx = kitFile(kit, l.sfx.id);
  const fit = `scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H},setsar=1,format=gbrp`;
  const td = Math.min(1.2, Math.max(0.4, p.duration / 8)).toFixed(2);
  const graph = [
    `[0:v]scale=${W}:${H},setsar=1,lut3d=${gpath(lut)},format=gbrp[g]`,
    `[1:v]${fit}[o]`,
    `[g][o]blend=all_mode=${l.overlay.mode || 'screen'}:all_opacity=${((l.overlay.opacity ?? 0.35) * s).toFixed(2)}:shortest=0[b]`,
    `[2:v]${fit},trim=0:${td},setpts=PTS-STARTPTS[t]`,
    `[b][t]blend=all_mode=screen:all_opacity=${(0.75 * s).toFixed(2)}:eof_action=pass:shortest=0,format=yuv420p[v]`,
    p.audio
      ? `[3:a]volume=${(0.55 * s).toFixed(2)}[x];[0:a][x]amix=inputs=2:duration=first:normalize=0,loudnorm=I=-14:TP=-1.5:LRA=11[a]`
      : `[3:a]volume=${(0.7 * s).toFixed(2)},apad,atrim=0:${p.duration.toFixed(3)},loudnorm=I=-14:TP=-1.5:LRA=11[a]`,
  ].join(';');
  ff(['-i', inp, '-stream_loop', '-1', '-i', ov, '-i', tr, '-i', sfx, '-filter_complex', graph,
    '-map', '[v]', '-map', '[a]', '-t', p.duration.toFixed(3), '-c:v', 'libx264', '-preset', 'medium', '-crf', '20',
    '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', out]);
}

function applyImage(l, kit, inp, out, s) {
  const p = probe(inp);
  const W = p.width, H = p.height;
  const lut = kitFile(kit, l.lut.id), ov = kitFile(kit, l.overlay.id);
  const graph = `[0:v]lut3d=${gpath(lut)},format=gbrp[g];[1:v]scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H},setsar=1,format=gbrp[o];` +
    `[g][o]blend=all_mode=${l.overlay.mode || 'screen'}:all_opacity=${((l.overlay.opacity ?? 0.3) * 0.8 * s).toFixed(2)}[v]`;
  ff(['-i', inp, '-i', ov, '-filter_complex', graph, '-map', '[v]', '-frames:v', '1', out]);
}

function applyAudio(l, kit, inp, out, s) {
  const sfx = kitFile(kit, l.sfx.id);
  const graph = `[1:a]volume=${(0.6 * s).toFixed(2)}[x];[0:a][x]amix=inputs=2:duration=first:normalize=0,loudnorm=I=-14:TP=-1.5:LRA=11[a]`;
  ff(['-i', inp, '-i', sfx, '-filter_complex', graph, '-map', '[a]', out]);
}

function compress(src, dst) {
  let n = 0, inBytes = 0, outBytes = 0;
  const walk = (d) => readdirSync(d, { withFileTypes: true }).forEach((e) => {
    const f = join(d, e.name);
    if (e.isDirectory()) return walk(f);
    if (e.name.startsWith('.')) return;
    const ext = extname(e.name).toLowerCase();
    const rel = relative(src, f);
    mkdirSync(dirname(join(dst, rel)), { recursive: true });
    const base = join(dst, rel).slice(0, -ext.length);
    inBytes += statSync(f).size;
    let o;
    if (ext === '.cube' || ext === '.png' || ext === '.drfx' || ext === '.pdf' || ext === '.txt') {
      o = join(dst, rel); if (!existsSync(o)) copyFileSync(f, o);
    } else if (ext === '.wav' || ext === '.mp3') {
      o = `${base}.opus`; if (!existsSync(o)) ff(['-i', f, '-c:a', 'libopus', '-b:a', '128k', '-ar', '48000', o]);
    } else if (VIDEO.has(ext)) {
      o = `${base}.mp4`;
      const p = probe(f);
      const vertical = p.height > p.width;
      const size = vertical ? '1080:1920' : '1920:1080';
      if (!existsSync(o)) ff(['-i', f, '-t', '10', '-vf', `scale=${size}:force_original_aspect_ratio=decrease,pad=${size}:(ow-iw)/2:(oh-ih)/2,setsar=1`,
        '-c:v', 'libx264', '-preset', 'slow', '-crf', '22', '-pix_fmt', 'yuv420p', '-an', '-movflags', '+faststart', o]);
    } else return;
    outBytes += statSync(o).size; n++;
    if (n % 100 === 0) process.stdout.write(`${n} files...\n`);
  });
  walk(src);
  process.stdout.write(`compressed ${n} files: ${(inBytes / 1e9).toFixed(2)} GB -> ${(outBytes / 1e9).toFixed(2)} GB in ${dst}\n`);
}

const a = args(process.argv.slice(2));
const cmd = a._[0];
if (cmd === 'looks') {
  for (const [k, v] of Object.entries(LOOKS)) process.stdout.write(`${k}: ${v.about}\n`);
} else if (cmd === 'need') {
  const l = look(a._[1]);
  for (const k of PARTS) process.stdout.write(`${k}\t${l[k].id}\t${l[k].title}\n`);
} else if (cmd === 'apply') {
  if (!a.look || !a.in || !a.out || !a.kit) die('apply needs --look --in --out --kit');
  const l = look(a.look);
  const s = Math.min(1, Math.max(0, a.strength === undefined ? 1 : Number(a.strength)));
  const ext = extname(a.in).toLowerCase();
  if (VIDEO.has(ext)) applyVideo(l, a.kit, a.in, a.out, s);
  else if (IMAGE.has(ext)) applyImage(l, a.kit, a.in, a.out, s);
  else if (AUDIO.has(ext)) applyAudio(l, a.kit, a.in, a.out, s);
  else die(`unsupported media type: ${ext}`);
  process.stdout.write(`${a.look} applied: ${basename(a.out)}\n`);
} else if (cmd === 'selftest') {
  // Uses generated stand-ins (identity LUT, noise overlay, tone SFX), so it runs anywhere without the licensed pack.
  const t = a.dir || join(ROOT, 'node_modules', '.cache', 'stylekit-selftest');
  mkdirSync(t, { recursive: true });
  const fake = { lut: { id: 'L' }, overlay: { id: 'O', mode: 'softlight', opacity: 0.5 }, transition: { id: 'T' }, sfx: { id: 'S' } };
  const n = 17, rows = ['LUT_3D_SIZE 17'];
  for (let b = 0; b < n; b++) for (let g = 0; g < n; g++) for (let r = 0; r < n; r++) rows.push(`${(r / 16).toFixed(6)} ${(g / 16).toFixed(6)} ${(b / 16).toFixed(6)}`);
  writeFileSync(join(t, 'L.cube'), rows.join('\n') + '\n');
  ff(['-f', 'lavfi', '-i', 'nullsrc=s=320x240:d=2,geq=random(1)*255:128:128', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', join(t, 'O.mp4')]);
  ff(['-f', 'lavfi', '-i', 'color=c=orange:s=320x240:d=1', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', join(t, 'T.mp4')]);
  ff(['-f', 'lavfi', '-i', 'sine=f=220:d=0.5', join(t, 'S.wav')]);
  ff(['-f', 'lavfi', '-i', 'testsrc2=s=360x640:d=3', '-f', 'lavfi', '-i', 'sine=f=440:d=3', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-shortest', join(t, 'in.mp4')]);
  ff(['-f', 'lavfi', '-i', 'testsrc2=s=400x300', '-frames:v', '1', join(t, 'in.png')]);
  ff(['-f', 'lavfi', '-i', 'sine=f=330:d=2', join(t, 'in.wav')]);
  applyVideo(fake, t, join(t, 'in.mp4'), join(t, 'out.mp4'), 1);
  applyImage(fake, t, join(t, 'in.png'), join(t, 'out.png'), 1);
  applyAudio(fake, t, join(t, 'in.wav'), join(t, 'out.wav'), 1);
  const v = probe(join(t, 'out.mp4')), i = probe(join(t, 'out.png')), w = probe(join(t, 'out.wav'));
  const ok = v.width === 360 && v.height === 640 && v.audio && Math.abs(v.duration - 3) < 0.2 && i.width === 400 && w.audio;
  process.stdout.write(`selftest ${ok ? 'ok' : 'FAILED'}: video ${v.width}x${v.height} ${v.duration.toFixed(2)}s audio=${v.audio}; image ${i.width}x${i.height}; audio ${w.duration.toFixed(2)}s\n`);
  process.exit(ok ? 0 : 1);
} else if (cmd === 'compress') {
  if (!a.in || !a.out) die('compress needs --in --out');
  compress(a.in, a.out);
} else {
  die('commands: looks | need <look> | apply --look --in --out --kit [--strength] | compress --in --out | selftest');
}
