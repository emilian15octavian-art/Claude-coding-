#!/usr/bin/env node
/**
 * 🎬 Reel maker: turns the site's designed 4:5 images (carousel slides, comic sneak peeks) into 9:16 Instagram/TikTok/
 * Shorts reels with motion, using ffmpeg (free, open source, preinstalled on Claude's cloud machines).
 * Each slide: slow push-in over a blurred copy of itself (fills 9:16), cross-fade to the next. ~9 s, H.264 + AAC.
 * Sound: a silent track by default (Instagram lets the band add trending audio later); pass --audio file.mp3 to lay a
 * band song under every reel (starting at --at seconds, faded out at the end).
 *
 * Run after a build (it reads the rendered images from dist/):
 *   npm run build && node scripts/tools/make-reels.mjs            # all reels
 *   node scripts/tools/make-reels.mjs --only comic-3 --audio song.mp3 --at 42
 * Writes public/reels/<id>.mp4 and src/lib/reels.json (read by /health.json → the 📅 Promoter posts one reel on
 * Tuesday and Thursday evenings). Commit both, then ship as usual. Re-running only rebuilds missing reels unless --force.
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const arg = (k) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : null; };
const force = process.argv.includes('--force');
const only = arg('only'), audio = arg('audio'), at = Number(arg('at') || 0);
const dist = path.join(root, 'dist');
const out = path.join(root, 'public/reels');
fs.mkdirSync(out, { recursive: true });

const D = 2.6, X = 0.4, FPS = 30; // seconds per slide, cross-fade, frame rate
const exists = (f) => fs.existsSync(path.join(dist, f));
if (!exists('slides') || !exists('comics')) { console.error('Build first: npm run build (the reels are made from dist/slides and dist/comics)'); process.exit(1); }

// What to make: variant 1 of every carousel theme + every comic sneak peek
const themes = [...new Set(fs.readdirSync(path.join(dist, 'slides')).map((f) => f.match(/^([a-z]+)-1-\d\.jpg$/)?.[1]).filter(Boolean))];
const comics = [...new Set(fs.readdirSync(path.join(dist, 'comics')).map((f) => f.match(/^ep(\d+)-peek\.jpg$/)?.[1]).filter(Boolean))].map(Number).sort((a, b) => a - b);
const jobs = [
  ...themes.map((t) => ({ id: `${t}-1`, theme: t, frames: [1, 2, 3, 4].map((n) => `slides/${t}-1-${n}.jpg`) })),
  ...comics.map((n) => ({ id: `comic-${n}`, theme: 'comic', comic: n, frames: [0, 1, 2, 'peek'].map((k) => `comics/ep${n}-${k}.jpg`) })),
].filter((j) => (!only || j.id === only) && j.frames.every(exists));

const make = (job) => {
  const file = path.join(out, `${job.id}.mp4`);
  if (fs.existsSync(file) && !force) return file;
  const n = job.frames.length, total = n * D - (n - 1) * X;
  const inputs = job.frames.flatMap((f) => ['-loop', '1', '-t', String(D), '-i', path.join(dist, f)]);
  const frames = Math.round(D * FPS);
  const per = job.frames.map((_, i) => `[${i}:v]split[a${i}][b${i}];`
    + `[a${i}]scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,boxblur=28:2,eq=brightness=-0.22[bg${i}];`
    + `[b${i}]scale=2160:-2,zoompan=z='1+0.07*on/${frames}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${frames}:s=1080x1350:fps=${FPS}[fg${i}];`
    + `[bg${i}][fg${i}]overlay=0:(H-h)/2:shortest=1,fps=${FPS},format=yuv420p,setsar=1,trim=duration=${D}[v${i}]`).join(';');
  let chain = '', last = 'v0';
  for (let i = 1; i < n; i++) { const o = i === n - 1 ? 'vout' : `x${i}`; chain += `;[${last}][v${i}]xfade=transition=fade:duration=${X}:offset=${(i * (D - X)).toFixed(2)}[${o}]`; last = o; }
  const aIn = audio ? ['-ss', String(at), '-t', String(total), '-i', audio] : ['-f', 'lavfi', '-t', String(total), '-i', 'anullsrc=r=44100:cl=stereo'];
  const aFilter = audio ? `;[${n}:a]afade=t=in:d=0.3,afade=t=out:st=${(total - 0.8).toFixed(2)}:d=0.8[aout]` : `;[${n}:a]anull[aout]`;
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...inputs, ...aIn, '-filter_complex', per + chain + aFilter,
    '-map', '[vout]', '-map', '[aout]', '-c:v', 'libx264', '-preset', 'slow', '-crf', '28', '-profile:v', 'high', '-pix_fmt', 'yuv420p',
    '-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart', '-t', String(total), file], { stdio: 'inherit' });
  return file;
};

const index = fs.existsSync(path.join(root, 'src/lib/reels.json')) ? JSON.parse(fs.readFileSync(path.join(root, 'src/lib/reels.json'), 'utf8')) : [];
for (const job of jobs) {
  const file = make(job);
  const entry = { id: job.id, theme: job.theme, ...(job.comic ? { comic: job.comic } : {}), url: `/reels/${job.id}.mp4`, seconds: +(job.frames.length * D - (job.frames.length - 1) * X).toFixed(1), from: job.frames.map((f) => `/${f}`), sound: audio ? 'song' : 'silent' };
  const k = index.findIndex((x) => x.id === job.id); if (k >= 0) index[k] = entry; else index.push(entry);
  console.log(`🎬 ${job.id}: ${(fs.statSync(file).size / 1e6).toFixed(2)} MB`);
}
index.sort((a, b) => a.id.localeCompare(b.id));
fs.writeFileSync(path.join(root, 'src/lib/reels.json'), `${JSON.stringify(index, null, 2)}\n`);
console.log(`${index.length} reels in src/lib/reels.json`);
