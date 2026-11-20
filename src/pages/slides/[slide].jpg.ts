/**
 * /slides/<theme>-<variant>-<n>.jpg: carousel slides for the 📅 Promoter, generated at build time (free, no AI image
 * look). Old-school metal fanzine style: a band photo turned black-and-white, crushed contrast, film grain and a
 * dark vignette, with big raw uppercase type and the band-red rule. 1080x1350 JPEG (Instagram's 4:5 carousel size).
 * Every line is a TRUE fact the site already states (two guys from Romania, no label, music made after the day jobs,
 * free site with 8 games, Ko-fi founders for €5, newsletter first) or a Bible verse. Nothing invented.
 */
import type { APIRoute, GetStaticPaths } from 'astro';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import satori from 'satori';
import { Resvg } from '@resvg/resvg-js';
import sharp from 'sharp';
import { SLIDE_SETS, SLIDE_VARIANTS, slidePhoto } from '../../lib/slides';

const require = createRequire(import.meta.url);
const font = (p: string) => fs.readFileSync(require.resolve(p));
let fonts: Parameters<typeof satori>[1]['fonts'] | undefined;
const loadFonts = () => (fonts ??= [
  { name: 'Nunito', data: font('@fontsource/nunito/files/nunito-latin-900-normal.woff'), weight: 900, style: 'normal' },
  { name: 'NunitoExt', data: font('@fontsource/nunito/files/nunito-latin-ext-900-normal.woff'), weight: 900, style: 'normal' },
]);
const W = 1080, H = 1350;

export const getStaticPaths: GetStaticPaths = () =>
  SLIDE_SETS.flatMap((set) => Array.from({ length: SLIDE_VARIANTS }, (_, v) => set.slides.map((_s, n) => ({ params: { slide: `${set.theme}-${v + 1}-${n + 1}` } }))).flat());
// gallery photos for backgrounds, never the example-*.jpg placeholders
const gallery = () => fs.readdirSync(path.join(process.cwd(), 'src/assets/images/gallery')).filter((f) => /\.jpe?g$/i.test(f) && !/^example-/.test(f)).sort().map((f) => `gallery/${f}`);

type El = { type: string; props: Record<string, unknown> };
const h = (type: string, style: Record<string, unknown>, children?: unknown): El => ({ type, props: { style, children } });

// deterministic film grain (same output every build, so the files and their cache keys stay stable)
let grain: Buffer | undefined;
const grainLayer = async () => {
  if (grain) return grain;
  const raw = Buffer.alloc(W * H);
  let x = 2463534242;
  for (let i = 0; i < raw.length; i++) { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; raw[i] = 128 + (((x >>> 0) % 90) - 45); }
  grain = await sharp(raw, { raw: { width: W, height: H, channels: 1 } }).toColourspace('b-w').png().toBuffer();
  return grain;
};
const vignette = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><defs><radialGradient id="v" cx="50%" cy="45%" r="75%"><stop offset="45%" stop-color="#000" stop-opacity="0"/><stop offset="100%" stop-color="#000" stop-opacity="0.85"/></radialGradient><linearGradient id="b" x1="0" y1="0" x2="0" y2="1"><stop offset="40%" stop-color="#000" stop-opacity="0"/><stop offset="100%" stop-color="#000" stop-opacity="0.9"/></linearGradient></defs><rect width="100%" height="100%" fill="url(#v)"/><rect width="100%" height="100%" fill="url(#b)"/></svg>`);

export const GET: APIRoute = async ({ params }) => {
  const [theme, v, n] = String(params.slide).split('-');
  const ti = SLIDE_SETS.findIndex((s) => s.theme === theme); const set = SLIDE_SETS[ti];
  const vi = Number(v) - 1, ni = Number(n) - 1;
  const line = set.slides[ni];
  const photo = path.join(process.cwd(), 'src/assets/images', slidePhoto(gallery(), ti, vi, ni));
  const base = await sharp(photo).resize(W, H, { fit: 'cover', position: 'attention' }).grayscale().linear(1.45, -52).modulate({ brightness: 0.82 }).toBuffer();
  const last = ni === set.slides.length - 1;
  // size from the LONGEST line so nothing runs off the slide (uppercase Nunito 900 is ~0.62 em wide per letter)
  const longest = Math.max(...line.text.split('\n').map((l) => l.length));
  const size = Math.min(104, Math.floor((W - 152) / (longest * 0.62)));
  const tree = h('div', { display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', width: W, height: H, padding: '0 76px 120px', fontFamily: 'Nunito, NunitoExt' }, [
    h('div', { display: 'flex', width: 150, height: 14, background: '#e5383b', marginBottom: 34 }),
    h('div', { display: 'flex', flexDirection: 'column', fontSize: size, fontWeight: 900, color: '#f2f2f2', lineHeight: 1.02, letterSpacing: -2, textTransform: 'uppercase' },
      line.text.split('\n').map((l) => h('div', { display: 'flex' }, l))),
    line.small ? h('div', { display: 'flex', marginTop: 28, fontSize: 38, fontWeight: 900, color: line.gold ? '#ffd166' : '#b3b3b3', letterSpacing: 1 }, line.small) : h('div', { display: 'flex' }, ''),
    h('div', { display: 'flex', position: 'absolute', top: 64, left: 76, fontSize: 30, fontWeight: 900, color: '#e5383b', letterSpacing: 4 }, last ? 'BLEEDING DEBTS 316' : `${ni + 1}/${set.slides.length}  ·  BLEEDING DEBTS 316`),
  ]);
  const svg = await satori(tree as never, { width: W, height: H, fonts: loadFonts() as never });
  const text = new Resvg(svg, { fitTo: { mode: 'width', value: W } }).render().asPng();
  const jpg = await sharp(base)
    .composite([{ input: await grainLayer(), blend: 'overlay' }, { input: vignette, blend: 'over' }, { input: Buffer.from(text), blend: 'over' }])
    .jpeg({ quality: 80, mozjpeg: true }).toBuffer();
  return new Response(new Uint8Array(jpg), { headers: { 'Content-Type': 'image/jpeg' } });
};
