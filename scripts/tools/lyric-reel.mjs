#!/usr/bin/env node
/**
 * 🎤 Lyric reel: any free-to-use or own video + a band song + lyric lines → a 9:16 reel with big word-by-word lyric
 * text shown line by line as it is sung, centred or low, in the band's look (Nunito Black, white with a black outline, band-red accent).
 * Like "lyric studio" apps, but only with footage the band may use: its own videos, or free-use stock (Pixabay/Pexels
 * licence: commercial use, no attribution). Never film/anime/TV clips.
 *
 *   node scripts/tools/lyric-reel.mjs --video clip.mp4 [--video more.mp4 …] --audio song.flac --at 153.4 --dur 15 \
 *     --lyrics lines.txt [--words words.json] [--pos center|low] [--hook "TEXT ON FRAME 1"] --out reel.mp4
 *
 * Default: each lyric line simply appears on screen while it is sung (band choice). --karaoke adds a word-by-word fill.
 * lines.txt: one lyric line per row as "start_seconds | text" (seconds from --at), e.g. "0.0 | cutting winds approaching".
 * words.json (optional): word timings from faster-whisper ([{word,start,end}], seconds in the song) for exact sync;
 *   without it each line's words are spread evenly until the next line.
 * --hook: a big text hook shown for the first 1.6 s (the cold-viewer rule: the point lands in frame 1).
 * Output: 1080x1920, 30 fps, H.264 + AAC at -14 LUFS. Several --video files are cut together evenly.
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import '../../public/tools/clipper/looks.js'; // sets globalThis.ClipLooks (same file the admin studio loads)
const { lookFor, LYRIC_STYLE } = globalThis.ClipLooks;

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const args = process.argv.slice(2);
const all = (k) => args.flatMap((a, i) => (a === `--${k}` ? [args[i + 1]] : []));
const one = (k, d = null) => all(k)[0] ?? d;
const videos = all('video'), audio = one('audio'), at = Number(one('at', 0)), dur = Number(one('dur', 15));
const pos = one('pos', 'center'), out = one('out', 'lyric-reel.mp4'), hook = one('hook');
const look = one('look', 'none'), bold = args.includes('--bold'); // --look = song grade from the official videos; --bold = old big white caps
const karaoke = args.includes('--karaoke'); // band choice (26 Nov 2026): plain lines on screen; word fill only if asked
if (!videos.length || !audio || !one('lyrics')) { console.error('Need --video, --audio and --lyrics (see the header)'); process.exit(1); }

// lyric lines → [{t, text}] relative to the reel start
const lines = fs.readFileSync(one('lyrics'), 'utf8').split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#'))
  .map((l) => { const [t, ...rest] = l.split('|'); return { t: Number(t), text: rest.join('|').trim() }; })
  .filter((l) => Number.isFinite(l.t) && l.text && l.t < dur).sort((a, b) => a.t - b.t);
const wordsJson = one('words') ? JSON.parse(fs.readFileSync(one('words'), 'utf8')).map((w) => ({ ...w, start: w.start - at, end: w.end - at })) : null;

const ts = (s) => { s = Math.max(0, s); const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = (s % 60).toFixed(2).padStart(5, '0'); return `${h}:${String(m).padStart(2, '0')}:${x}`; };
const esc = (t) => t.replace(/[{}\\]/g, '');

// ASS karaoke: each word fills from soft white to full white as it is sung; the line pops in
const marginV = pos === 'low' ? 420 : 0; // low: above Instagram/TikTok buttons and caption area
const align = pos === 'low' ? 2 : 5;
const hex = LYRIC_STYLE.color.replace('#', ''); const assCol = `&H00${hex.slice(4, 6)}${hex.slice(2, 4)}${hex.slice(0, 2)}`;
// Default (canon): like the official videos - lemon-yellow sentence-case lines, low and centred, in the site font
const lyricStyle = bold
  ? `Style: Lyric,Nunito,104,&H00FFFFFF,&H70FFFFFF,&H00000000,&H64000000,-1,0,0,0,100,100,0,0,1,7,3,${align},80,80,${marginV},1\n`
  : `Style: Lyric,${LYRIC_STYLE.font},${LYRIC_STYLE.size},${assCol},${assCol},&H50000000,&H90000000,-1,0,0,0,100,100,0,0,1,1.5,2,2,90,90,${pos === 'center' && args.includes('--center') ? 860 : LYRIC_STYLE.lowMargin},1\n`;
let ass = `[Script Info]\nScriptType: v4.00+\nPlayResX: 1080\nPlayResY: 1920\nWrapStyle: 0\n\n[V4+ Styles]\n`
  + 'Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding\n'
  + lyricStyle
  + 'Style: Hook,Nunito,118,&H0066D1FF,&H0066D1FF,&H00000000,&H78000000,-1,0,0,0,100,100,0,0,1,8,4,8,70,70,260,1\n'
  + '\n[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\n';
if (hook) ass += `Dialogue: 1,${ts(0)},${ts(1.6)},Hook,,0,0,0,,{\\fad(0,250)\\fscx108\\fscy108\\t(0,250,\\fscx100\\fscy100)}${esc(hook.toUpperCase())}\n`;
lines.forEach((l, i) => {
  const end = Math.min(dur, lines[i + 1]?.t ?? Math.min(dur, l.t + 4));
  const words = l.text.split(/\s+/);
  let ws = wordsJson?.filter((w) => w.start >= l.t - 0.15 && w.start < end) ?? [];
  if (ws.length !== words.length) { const step = (end - l.t) / words.length; ws = words.map((w, k) => ({ start: l.t + k * step, end: l.t + (k + 1) * step })); }
  const shown = bold ? l.text.toUpperCase() : l.text;
  const k = !karaoke ? esc(shown) : words.map((w, j) => `{\\kf${Math.max(8, Math.round(((ws[j + 1]?.start ?? end) - ws[j].start) * 100))}}${esc(bold ? w.toUpperCase() : w)}`).join(' ');
  ass += `Dialogue: 0,${ts(l.t)},${ts(end)},Lyric,,0,0,0,,{\\fad(${bold ? '120,120' : '90,140'})${bold ? '\\fscx112\\fscy112\\t(0,160,\\fscx100\\fscy100)' : ''}}${k}\n`;
});

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'lyric-'));
const fontsDir = path.join(tmp, 'fonts'); fs.mkdirSync(fontsDir);
for (const f of ['nunito-latin-900-normal.woff', 'nunito-latin-ext-900-normal.woff']) fs.copyFileSync(path.join(root, 'node_modules/@fontsource/nunito/files', f), path.join(fontsDir, f));
const assFile = path.join(tmp, 'lyrics.ass'); fs.writeFileSync(assFile, ass);

// video: each clip scaled/cropped to 9:16, looped if short, cut evenly to fill the reel; slightly darkened for legibility
const per = dur / videos.length;
const inputs = videos.flatMap((v) => ['-stream_loop', '-1', '-t', String(per), '-i', v]);
const vf = videos.map((_, i) => `[${i}:v]scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,fps=30,setsar=1,${lookFor(look)},trim=duration=${per.toFixed(3)},setpts=PTS-STARTPTS[v${i}]`).join(';');
const cat = `${videos.map((_, i) => `[v${i}]`).join('')}concat=n=${videos.length}:v=1:a=0[vc]`;
const subs = `[vc]ass=${assFile.replace(/:/g, '\\:')}:fontsdir=${fontsDir.replace(/:/g, '\\:')}[vout]`;
const a = videos.length;
const af = `[${a}:a]afade=t=in:d=0.25,afade=t=out:st=${(dur - 0.8).toFixed(2)}:d=0.8,loudnorm=I=-14:TP=-1.5:LRA=11,aresample=48000[aout]`;
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...inputs, '-ss', String(at), '-t', String(dur), '-i', audio,
  '-filter_complex', `${vf};${cat};${subs};${af}`, '-map', '[vout]', '-map', '[aout]',
  '-c:v', 'libx264', '-preset', 'medium', '-crf', '21', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', '-t', String(dur), out], { stdio: 'inherit' });
fs.rmSync(tmp, { recursive: true, force: true });
console.log(`🎤 ${out}: ${(fs.statSync(out).size / 1e6).toFixed(1)} MB, ${lines.length} lyric line(s), ${pos}${hook ? ', hook on frame 1' : ''}`);
