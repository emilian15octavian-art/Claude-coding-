#!/usr/bin/env node
/**
 * ✂️ Song clip maker (hive edition of the Clipper): turns the band's own music videos into ready-to-post 9:16 reels.
 * Internal tools only: the Clipper's moment scoring and lo-fi look (public/tools/clipper/build.js), the approved sound
 * bank (.claude/skills/video-sound-effects/bank), satori for the text, ffmpeg for everything else.
 *
 * Story of every reel (≈14 s): a relatable hook line on top → 2.5 s build with ONE riser → the drop lands with a boom,
 * a white flash and a camera shake → punch-in zooms (each with a swoosh) on the video's own scene cuts → end card
 * "full song free · link in bio". Lo-fi camcorder look (grain, fringe, scanlines, REC) on top. The song is the
 * band's own: the clip keeps its real audio, levelled to Instagram's -14 LUFS.
 * Plus one compilation: 4 songs, ~4 s each, numbered, "which one is yours?".
 *
 * Input: enhanced masters (made once: see MAINTENANCE.md → Content generators) in --masters <dir>, named
 * killer-maze.mp4, insurrexion-mania.mp4, gray-gats-be.mp4, cornucopium.mp4.
 *   node scripts/tools/make-clips.mjs --masters <dir> [--only killer-maze] [--force]
 * Writes public/reels/song-<id>.mp4 (+ song-mix.mp4) and adds them to src/lib/reels.json (theme "song").
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const require = createRequire(import.meta.url);
const satori = (await import('satori')).default;
const { Resvg } = await import('@resvg/resvg-js');
await import(pathToFileURL(path.join(root, 'public/tools/clipper/build.js')).href);
const B = globalThis.ClipBuild;

const arg = (k) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : null; };
const masters = arg('masters'), only = arg('only'), force = process.argv.includes('--force');
if (!masters) { console.error('Usage: node scripts/tools/make-clips.mjs --masters <dir with the enhanced videos>'); process.exit(1); }
const out = path.join(root, 'public/reels');
const tmp = fs.mkdtempSync(path.join(process.env.TMPDIR || '/tmp', 'clips-'));
fs.mkdirSync(out, { recursive: true });

// Hooks: relatable or honest lines (true facts only; nothing about real people). Gray Gats Be stays serious: its video
// has a cemetery and crosses, and faith imagery is never the joke.
const SONGS = [
  // meme: one short CC0 meme hit (≤ 1.2 s) where the joke lands; never on the serious one
  { id: 'killer-maze', title: 'KILLER MAZE', hook: 'me trying to find\nthe exit at IKEA', meme: { n: 315, at: 0.5 } },
  { id: 'insurrexion-mania', title: 'INSURREXION MANIA', hook: 'when the riff hits at 2 AM\nand you work at 8', meme: { n: 301, at: 1.2 } },
  { id: 'cornucopium', title: 'CORNUCOPIUM', hook: 'my face when someone says\nmetal can’t be Christian', meme: { n: 311, at: 1.4 } },
  { id: 'gray-gats-be', title: 'GRAY GATS BE', hook: 'turn the sound up.\nthen tell us what you felt.' },
];
const W = 1080, H = 1920, FW = 1080, FH = 864, FY = Math.round((H - FH) / 2); // 5:4 video band in the middle
const PRE = 2.5, LEN = 14; // build-up before the drop, total reel length

// ---- sound bank: only approved files, checked by sha256 (rule from the video-sound-effects skill)
const bankDir = path.join(root, '.claude/skills/video-sound-effects/bank');
const bank = JSON.parse(fs.readFileSync(path.join(bankDir, 'bank.json'), 'utf8')).entries;
const sfx = (n) => {
  const e = bank.find((x) => x.n === n); if (!e) throw new Error(`Sound #${n} is not in the bank`);
  const f = path.join(bankDir, e.file);
  if (createHash('sha256').update(fs.readFileSync(f)).digest('hex') !== e.sha256) throw new Error(`Sound #${n} does not match its sha256`);
  return f;
};
const S = { riser: 41, boom: 300, swooshA: 24, swooshB: 26, pop: 16, shutter: 55, ooh: 306 };
const MEME_MAX = 1.2; // meme hits stay short: about a second

// ---- text layers (satori → transparent PNG, full frame)
const font = (p) => fs.readFileSync(require.resolve(p));
const fonts = [
  { name: 'Nunito', data: font('@fontsource/nunito/files/nunito-latin-900-normal.woff'), weight: 900, style: 'normal' },
  { name: 'NunitoExt', data: font('@fontsource/nunito/files/nunito-latin-ext-900-normal.woff'), weight: 900, style: 'normal' },
];
const h = (type, style, children) => ({ type, props: { style, children } });
let pngN = 0;
const png = async (children) => {
  const svg = await satori(h('div', { display: 'flex', position: 'relative', width: W, height: H, fontFamily: 'Nunito, NunitoExt', fontWeight: 900 }, children), { width: W, height: H, fonts });
  const f = path.join(tmp, `t${pngN++}.png`);
  fs.writeFileSync(f, new Resvg(svg, { fitTo: { mode: 'width', value: W } }).render().asPng());
  return f;
};
const lines = (t, style) => h('div', { display: 'flex', flexDirection: 'column', alignItems: 'center', ...style }, t.split('\n').map((l) => h('div', { display: 'flex' }, l)));
const hookPng = (t) => png([lines(t, { position: 'absolute', top: 210, left: 60, right: 60, fontSize: 64, lineHeight: 1.12, color: '#fff', textAlign: 'center', textShadow: '0 4px 0 #000' })]);
const recPng = () => png([
  h('div', { display: 'flex', position: 'absolute', top: 120, left: 70, alignItems: 'center', fontSize: 34, color: '#fff', letterSpacing: 3 }, [
    h('div', { display: 'flex', width: 26, height: 26, borderRadius: 13, background: '#e5383b', marginRight: 14 }), 'REC']),
  h('div', { display: 'flex', position: 'absolute', top: 120, right: 70, fontSize: 30, color: '#ffd166', letterSpacing: 3 }, 'BD316 CAM'),
]);
const labelPng = (title) => png([h('div', { display: 'flex', flexDirection: 'column', alignItems: 'center', position: 'absolute', top: FY + FH + 70, left: 60, right: 60 }, [
  h('div', { display: 'flex', fontSize: 30, letterSpacing: 6, color: '#e5383b' }, 'BLEEDING DEBTS 316'),
  h('div', { display: 'flex', fontSize: 58, color: '#fff', marginTop: 8 }, title),
])]);
const endPng = (top, sub) => png([h('div', { display: 'flex', flexDirection: 'column', alignItems: 'center', position: 'absolute', top: FY + FH + 240, left: 60, right: 60 }, [
  h('div', { display: 'flex', fontSize: 50, color: '#ffd166', textAlign: 'center' }, top),
  h('div', { display: 'flex', fontSize: 32, color: '#fff', marginTop: 10 }, sub),
])]);
const numPng = (k, title) => png([h('div', { display: 'flex', position: 'absolute', top: FY - 120, left: 70, alignItems: 'center' }, [
  h('div', { display: 'flex', width: 84, height: 84, borderRadius: 42, background: '#e5383b', color: '#000', fontSize: 52, alignItems: 'center', justifyContent: 'center', marginRight: 22 }, String(k)),
  h('div', { display: 'flex', fontSize: 50, color: '#fff' }, title),
])]);

// ---- analysis: loudness envelope (Clipper scoring) and scene cuts (ffmpeg scdet)
// ffmpeg prints filter metadata on stderr
const meta = (args) => spawnSync('ffmpeg', ['-hide_banner', '-nostats', ...args, '-f', 'null', '-'], { encoding: 'utf8', maxBuffer: 1 << 28 }).stderr || '';
const probe = (f) => +execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f], { encoding: 'utf8' });
const envelope = (f) => {
  const HOP = 0.1;
  const txt = meta(['-i', f, '-vn', '-af', 'aresample=16000,asetnsamples=1600,astats=metadata=1:reset=1,ametadata=print:key=lavfi.astats.Overall.RMS_level']);
  if (!/RMS_level=/.test(txt)) throw new Error(`No loudness data from ffmpeg for ${f}`);
  const env = [...txt.matchAll(/RMS_level=(-?[\d.]+|-inf)/g)].map((m) => (m[1] === '-inf' ? 0 : 10 ** (+m[1] / 20)));
  return { env, hop: HOP };
};
const cutsIn = (f, start, len) => {
  const txt = meta(['-ss', String(start), '-t', String(len), '-i', f, '-an', '-vf', 'scale=320:-2,scdet=threshold=9,metadata=print:key=lavfi.scd.time']);
  return [...txt.matchAll(/lavfi\.scd\.time=([\d.]+)/g)].map((m) => +m[1]);
};
const bestMoment = (f) => {
  const dur = probe(f), { env, hop } = envelope(f);
  // the clip starts PRE seconds before the hit; skip intros and outros
  const picks = B.scoreMoments(env, hop, dur, LEN - PRE, 6).filter((p) => p.start > Math.max(PRE + 8, dur * 0.12) && p.start + LEN < dur * 0.97);
  return { dur, env, hop, hit: (picks[0] ?? { start: Math.min(dur * 0.35, dur - LEN - 1) }).start };
};
// Musical hits inside [a, b] seconds (strongest loudness jumps, ≥ 1.2 s apart): punch-in points when the video has few cuts
const onsets = (env, hop, a, b) => {
  const i0 = Math.max(1, Math.floor(a / hop)), i1 = Math.min(env.length - 1, Math.ceil(b / hop));
  const flux = []; for (let i = i0; i <= i1; i++) flux.push({ t: i * hop, f: Math.max(0, env[i] - env[i - 1]) });
  const picked = [];
  for (const x of flux.sort((p, q) => q.f - p.f)) { if (x.f <= 0) break; if (picked.every((t) => Math.abs(t - x.t) >= 1.2)) picked.push(x.t); if (picked.length >= 6) break; }
  return picked.sort((p, q) => p - q);
};

// ---- picture: blurred backdrop + the full 5:4 video with punch-ins and a shake/flash on the drop, then the lo-fi look
const zoomExpr = (cuts, drop) => {
  const terms = [`0.14*exp(-(t-${drop})*6)*gte(t,${drop})`, ...cuts.map((c) => `0.07*exp(-(t-${c.toFixed(2)})*7)*gte(t,${c.toFixed(2)})`)];
  return terms.join('+');
};
const pictureChain = (input, cuts, drop, label) => [
  `[${input}:v]fps=30,split[s1${label}][s2${label}]`,
  `[s1${label}]scale=270:480:force_original_aspect_ratio=increase,crop=270:480,boxblur=10:2,scale=${W}:${H},eq=brightness=-0.2[bg${label}]`,
  `[s2${label}]scale=w='${FW}*(1+${zoomExpr(cuts, drop)})':h=-2:eval=frame:flags=lanczos,crop=${FW}:${FH}:x='(iw-${FW})/2+16*sin(t*95)*exp(-(t-${drop})*7)*gte(t,${drop})':y='(ih-${FH})/2'[fg${label}]`,
  `[bg${label}][fg${label}]overlay=0:${FY},${B.lookChain('lofi')},eq=brightness='0.45*exp(-(t-${drop})*11)*gte(t,${drop})':eval=frame,format=yuv420p[v${label}]`,
].join(';');

// ---- sound: the song (faded, levelled) + bank effects at exact times
const mixChain = (songLabel, cues, firstSfxInput, len) => {
  const parts = [`[${songLabel}]afade=t=in:d=0.25,afade=t=out:st=${(len - 1.2).toFixed(2)}:d=1.2,aresample=48000,aformat=channel_layouts=stereo[song]`];
  cues.forEach((c, k) => parts.push(`[${firstSfxInput + k}:a]aresample=48000,aformat=channel_layouts=stereo,${c.max ? `atrim=0:${c.max},afade=t=out:st=${Math.max(0, c.max - 0.15)}:d=0.15,` : ''}adelay=${Math.round(c.at * 1000)}|${Math.round(c.at * 1000)},volume=${c.vol}[x${k}]`));
  parts.push(`[song]${cues.map((_, k) => `[x${k}]`).join('')}amix=inputs=${cues.length + 1}:normalize=0:duration=first,loudnorm=I=-14:TP=-1.5:LRA=11,aresample=48000[aout]`);
  return parts.join(';');
};
const overlayChain = (vin, layers) => {
  let label = vin; const parts = [];
  layers.forEach((l, k) => { const o = `o${k}`; parts.push(`[${label}][${l.input}:v]overlay=0:0:enable='between(t,${l.from.toFixed(2)},${l.to.toFixed(2)})'[${o}]`); label = o; });
  return { chain: parts.join(';'), out: label };
};
// cover photo for the Promoter (first image) and Bluesky (which gets a photo, not the video)
const poster = (file, at) => { const jpg = file.replace(/\.mp4$/, '.jpg'); execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-ss', String(at), '-i', file, '-frames:v', '1', '-q:v', '3', jpg]); return `/reels/${path.basename(jpg)}`; };
const encode = (inputs, complex, vout, file, len) => execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...inputs, '-filter_complex', complex, '-map', `[${vout}]`, '-map', '[aout]',
  '-c:v', 'libx264', '-preset', 'slow', '-crf', '21', '-profile:v', 'high', '-pix_fmt', 'yuv420p', '-r', '30', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', '-t', String(len), file], { stdio: 'inherit' });

// sound plan: one riser into the drop, the boom ON the drop, alternating swooshes on punch-ins (never the same sound twice
// in a row), a pop when the end card appears. Times are seconds in the reel.
const plan = (drop, cuts, len, meme) => {
  const cues = [];
  if (meme) cues.push({ n: meme.n, at: meme.at, vol: 1.1, max: MEME_MAX });
  if (drop >= 2) cues.push({ n: S.riser, at: drop - 2.0, vol: 0.9 }); // its build peaks ~2 s in
  cues.push({ n: S.boom, at: drop, vol: 1.5 });
  cuts.forEach((c, k) => cues.push({ n: k % 2 ? S.swooshB : S.swooshA, at: Math.max(0, c - 0.08), vol: 0.9 }));
  cues.push({ n: S.pop, at: len - 2.6, vol: 0.8 });
  return cues;
};

const index = fs.existsSync(path.join(root, 'src/lib/reels.json')) ? JSON.parse(fs.readFileSync(path.join(root, 'src/lib/reels.json'), 'utf8')) : [];
const save = (entry) => { const k = index.findIndex((x) => x.id === entry.id); if (k >= 0) index[k] = entry; else index.push(entry); };
const songs = SONGS.filter((s) => fs.existsSync(path.join(masters, `${s.id}.mp4`)) && (!only || only === s.id || only === 'mix'));
const rec = await recPng();

for (const s of songs) {
  if (only === 'mix') break;
  const file = path.join(out, `song-${s.id}.mp4`), src = path.join(masters, `${s.id}.mp4`);
  const m = bestMoment(src); const start = Math.max(0, m.hit - PRE);
  if (!fs.existsSync(file) || force) {
    const drop = PRE;
    // punch-ins: the video's own scene cuts first, topped up with the song's hits
    const inWin = (c) => c > drop + 0.8 && c < LEN - 3;
    const sceneCuts = cutsIn(src, start, LEN).filter(inWin);
    const hits = onsets(m.env, m.hop, start + drop + 0.8, start + LEN - 3).map((t) => t - start).filter(inWin);
    const cuts = [...sceneCuts, ...hits].sort((a, b) => a - b).reduce((a, c) => (a.length < 6 && (!a.length || c - a.at(-1) >= 1.2) ? [...a, c] : a), []);
    const [hook, label, end] = [await hookPng(s.hook), await labelPng(s.title), await endPng('full song free on our site', 'link in bio')];
    const cues = plan(drop, cuts, LEN, s.meme);
    const inputs = ['-ss', String(start), '-t', String(LEN), '-i', src, '-loop', '1', '-i', rec, '-loop', '1', '-i', hook, '-loop', '1', '-i', label, '-loop', '1', '-i', end, ...cues.flatMap((c) => ['-i', sfx(c.n)])];
    const ov = overlayChain('v0', [{ input: 1, from: 0, to: LEN }, { input: 2, from: 0, to: drop + 1.5 }, { input: 3, from: drop + 1.5, to: LEN - 2.6 }, { input: 4, from: LEN - 2.6, to: LEN }]);
    encode(inputs, [pictureChain(0, cuts, drop, '0'), ov.chain, mixChain('0:a', cues, 5, LEN)].join(';'), ov.out, file, LEN);
    console.log(`✂️ song-${s.id}: from ${start.toFixed(1)} s, drop at ${drop} s, ${cuts.length} punch-ins, ${cues.length} sounds, ${(fs.statSync(file).size / 1e6).toFixed(1)} MB`);
  }
  const cover = poster(file, PRE + 0.6);
  save({ id: `song-${s.id}`, theme: 'song', song: s.title, url: `/reels/song-${s.id}.mp4`, seconds: LEN, from: [cover], says: `${s.title} (official video clip): ${s.hook.replace(/\n/g, ' ')}`, sound: 'song', source: { start: +start.toFixed(2) } });
}

// ---- compilation: 4 songs × 4 s, each starting ON its hit, numbered; hook up front, question at the end
if (songs.length === 4 && (!only || only === 'mix')) {
  const file = path.join(out, 'song-mix.mp4'), SEG = 4, len = SEG * 4 + 2;
  if (!fs.existsSync(file) || force) {
    const inputs = [], parts = [], at = [];
    for (const [k, s] of songs.entries()) {
      const src = path.join(masters, `${s.id}.mp4`), m = bestMoment(src);
      const L = k === 3 ? SEG + 2 : SEG; at.push(k * SEG);
      inputs.push('-ss', String(m.hit), '-t', String(L), '-i', src);
      parts.push(pictureChain(k, [], 0, String(k)).replace(`format=yuv420p[v${k}]`, `format=yuv420p,trim=duration=${L},setpts=PTS-STARTPTS[v${k}]`));
      parts.push(`[${k}:a]atrim=duration=${L},asetpts=PTS-STARTPTS,afade=t=in:d=0.05,afade=t=out:st=${L - 0.08}:d=0.08[a${k}]`);
    }
    parts.push(`${songs.map((_, k) => `[v${k}][a${k}]`).join('')}concat=n=4:v=1:a=1[vc][ac]`);
    const pngs = [rec, await hookPng('2 guys. 4 songs. 0 label.'), ...(await Promise.all(songs.map((s, k) => numPng(k + 1, s.title)))), await endPng('which one is yours? 1, 2, 3 or 4', 'all 4 free on our site · link in bio')];
    pngs.forEach((p) => inputs.push('-loop', '1', '-i', p));
    const base = 4; // first png input
    const ov = overlayChain('vc', [{ input: base, from: 0, to: len }, { input: base + 1, from: 0, to: 2.2 }, ...songs.map((_, k) => ({ input: base + 2 + k, from: at[k] + (k ? 0 : 2.2), to: at[k] + SEG })), { input: base + 6, from: len - 2.6, to: len }]);
    // sounds: boom on the first hit, a swoosh on each cut (alternating), a shutter as each new number lands is NOT added
    // (one sound per movement: the cut is the movement), pop on the end card
    const cues = [{ n: S.boom, at: 0, vol: 1.3 }, ...[1, 2, 3].map((k) => ({ n: k % 2 ? S.swooshA : S.swooshB, at: at[k] - 0.08, vol: 0.9 })), { n: S.ooh, at: len - 2.6, vol: 1.0, max: MEME_MAX }];
    const sfxStart = base + pngs.length;
    cues.forEach((c) => inputs.push('-i', sfx(c.n)));
    encode(inputs, [...parts, ov.chain, mixChain('ac', cues, sfxStart, len)].join(';'), ov.out, file, len);
    console.log(`✂️ song-mix: 4 × ${SEG} s, ${(fs.statSync(file).size / 1e6).toFixed(1)} MB`);
  }
  save({ id: 'song-mix', theme: 'song', song: 'compilation', url: '/reels/song-mix.mp4', seconds: 18, from: [poster(file, 1.0)], says: 'compilation of our 4 official videos: which one is yours, 1, 2, 3 or 4?', sound: 'song' });
}

index.sort((a, b) => a.id.localeCompare(b.id));
fs.writeFileSync(path.join(root, 'src/lib/reels.json'), `${JSON.stringify(index, null, 2)}\n`);
fs.rmSync(tmp, { recursive: true, force: true });
console.log(`${index.length} reels in src/lib/reels.json`);
