// Cartoon reels drawn in code from the band's own characters (DIP, 24 Dec 2026). One film per file in tools/cartoons/.
//   node scripts/tools/make-cartoon.mjs <name> --videos <folder with the 4 music videos> --out <file.mp4> [--sheet <file.png>]
// Every frame comes from the second alone. The sound is not evened out: quiet and loud are part of the joke. --sheet writes only a contact sheet, to look before rendering. Nothing is posted.
import fs from 'node:fs'; import path from 'node:path'; import { spawn, execFileSync } from 'node:child_process'; import { once } from 'node:events';
import { chromium } from 'playwright'; import sharp from 'sharp';
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..'), arg = (k) => { const i = process.argv.indexOf(`--${k}`); return i < 0 ? null : process.argv[i + 1]; };
const { draw, total, sound } = await import(path.join(root, `tools/cartoons/${process.argv[2]}.mjs`)), FPS = 30, N = Math.round(total * FPS);
const src = fs.readFileSync(path.join(root, 'src/pages/comics/[panel].jpg.ts'), 'utf8'), at = src.indexOf('const catSvg');
const catSvg = new Function(`${src.slice(at, src.indexOf('const rushArt')).replace('(mood: string)', '(mood)').replace('const eyes: Record<string, string>', 'const eyes')}; return catSvg;`)();
const cat = Object.fromEntries(['smug', 'love', 'cry', 'shock', 'deadpan'].map((m) => [m, catSvg(m).replace('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400">', '<g>').replace('</svg>', '</g>')]));
const font = fs.readFileSync(path.join(root, 'node_modules/@fontsource-variable/sofia-sans-extra-condensed/files/sofia-sans-extra-condensed-latin-wght-normal.woff2')).toString('base64');
const b = await chromium.launch({ args: ['--no-sandbox'] });
const open = async () => { const p = await b.newPage({ viewport: { width: 1080, height: 1920 } }); await p.setContent(`<style>@font-face{font-family:D;font-weight:1 1000;src:url(data:font/woff2;base64,${font})}body{margin:0;overflow:hidden;font-family:D;font-weight:900}svg{display:block}</style><p>a</p>`); await p.evaluate(() => document.fonts.ready); return p; };
const shot = async (p, t) => { await p.evaluate((h) => { document.body.innerHTML = h; }, draw(t, cat)); return p.screenshot({ type: 'jpeg', quality: 95 }); };
if (arg('sheet')) {
  const p = await open(), ts = Array.from({ length: 16 }, (_, i) => Math.min(total - 0.03, (i + 0.5) * total / 16)); ts[0] = 0;
  const im = []; for (const [i, t] of ts.entries()) im.push({ input: await sharp(await shot(p, t)).resize(300).toBuffer(), left: (i % 8) * 306, top: Math.floor(i / 8) * 540 });
  await sharp({ create: { width: 8 * 306, height: 1080, channels: 3, background: '#777' } }).composite(im).png().toFile(arg('sheet'));
} else {
  const out = path.resolve(arg('out')), V = { k: 'killer-maze', c: 'cornucopium', g: 'gray-gatz-be', i: 'insurrexion-mania' }, wav = `${out}.wav`;
  const ins = [], fl = sound.map((s, i) => { ins.push(...(s.fx ? ['-i', path.join(root, `public/admin/banks/sfx/${s.fx}.mp3`)] : ['-ss', String(s.ss), '-t', String(s.dur), '-i', path.join(arg('videos'), `${V[s.v]}.mp4`)])); return `[${i}:a]aresample=48000,aformat=channel_layouts=stereo,volume=${s.gain}${s.low ? `,lowpass=f=${s.low}` : ''}${s.dur ? `,afade=t=out:st=${Math.max(0, s.dur - 0.06)}:d=0.06` : ''},adelay=${Math.round(s.at * 1000)}:all=1[a${i}]`; });
  execFileSync('ffmpeg', ['-v', 'error', '-y', ...ins, '-filter_complex', `${fl.join(';')};${sound.map((_, i) => `[a${i}]`).join('')}amix=inputs=${sound.length}:normalize=0:duration=longest,apad,atrim=0:${total},alimiter=limit=0.84:level=0,volume=0.72[o]`, '-map', '[o]', wav]);
  const ff = spawn('ffmpeg', ['-v', 'error', '-y', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', '-', '-i', wav, '-c:v', 'libx264', '-preset', 'medium', '-crf', '18', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', '-t', String(total), out], { stdio: ['pipe', 'inherit', 'inherit'] });
  const W = 4, pages = await Promise.all(Array.from({ length: W }, open)); // four pages draw side by side, frames are written in order
  for (let i = 0; i < N; i += W) for (const f of await Promise.all(pages.slice(0, Math.min(W, N - i)).map((p, j) => shot(p, (i + j) / FPS)))) if (!ff.stdin.write(f)) await once(ff.stdin, 'drain');
  ff.stdin.end(); await once(ff, 'close'); fs.unlinkSync(wav); console.log(out, N, 'frames');
}
await b.close();
