/**
 * /posts/<id>.jpg: text posts for the 📅 Promoter (src/lib/posts.ts), built at build time (free, no AI image look).
 * Typographic card: near-black background with a faint black-and-white band photo, big Nunito type, the band-red rule
 * and kicker, gold footer. Four layouts: statement, list (numbered), verse (gold quote marks), question (big "?").
 * 1080x1350 JPEG (Instagram's 4:5 feed size).
 */
import type { APIRoute, GetStaticPaths } from 'astro';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import satori from 'satori';
import { Resvg } from '@resvg/resvg-js';
import sharp from 'sharp';
import { TEXT_POSTS } from '../../lib/posts';

const require = createRequire(import.meta.url);
const font = (p: string) => fs.readFileSync(require.resolve(p));
let fonts: Parameters<typeof satori>[1]['fonts'] | undefined;
const loadFonts = () => (fonts ??= [
  { name: 'Nunito', data: font('@fontsource/nunito/files/nunito-latin-900-normal.woff'), weight: 900, style: 'normal' },
  { name: 'NunitoExt', data: font('@fontsource/nunito/files/nunito-latin-ext-900-normal.woff'), weight: 900, style: 'normal' },
]);
const W = 1080, H = 1350;

export const getStaticPaths: GetStaticPaths = () => TEXT_POSTS.map((p) => ({ params: { post: p.id } }));

type El = { type: string; props: Record<string, unknown> };
const h = (type: string, style: Record<string, unknown>, children?: unknown): El => ({ type, props: { style, children } });
// gallery photos for backgrounds, never the example-*.jpg placeholders
const gallery = () => fs.readdirSync(path.join(process.cwd(), 'src/assets/images/gallery')).filter((f) => /\.jpe?g$/i.test(f) && !/^example-/.test(f)).sort();

// faint photo: each card gets a different band photo (stable per card), almost black so the text carries the post
const backdrop = async (i: number) => {
  const files = gallery();
  const file = path.join(process.cwd(), 'src/assets/images/gallery', files[(i * 7) % files.length]);
  return sharp(file).resize(W, H, { fit: 'cover', position: 'attention' }).grayscale().blur(3).linear(0.28, 4).toBuffer();
};

export const GET: APIRoute = async ({ params }) => {
  const i = TEXT_POSTS.findIndex((x) => x.id === params.post);
  const p = TEXT_POSTS[i];
  const lines = p.text.split('\n');
  const longest = Math.max(...lines.map((l) => l.length));
  // fit the longest line into the 900 px text column (Nunito Black: ~0.70 em per uppercase letter, ~0.60 lowercase)
  const upper = p.layout !== 'verse';
  const size = Math.min(p.layout === 'list' ? 92 : 124, Math.floor(900 / (longest * (upper ? 0.7 : 0.6))));
  const body: El[] = [];
  if (p.layout === 'verse') body.push(h('div', { display: 'flex', fontSize: 220, lineHeight: 0.6, color: '#ffd166', marginBottom: 10 }, '“'));
  body.push(h('div', { display: 'flex', flexDirection: 'column', fontSize: size, lineHeight: 1.04, color: '#fff', textTransform: upper ? 'uppercase' : 'none' }, lines.map((l) => h('div', { display: 'flex' }, l))));
  if (p.layout === 'list') body.push(h('div', { display: 'flex', flexDirection: 'column', marginTop: 40 }, (p.items ?? []).map((it, k) => h('div', { display: 'flex', alignItems: 'center', fontSize: 62, color: '#f2f2f2', marginTop: 18 }, [
    h('div', { display: 'flex', width: 92, height: 92, alignItems: 'center', justifyContent: 'center', background: '#e5383b', color: '#000', borderRadius: 46, fontSize: 54, marginRight: 30 }, String(k + 1)),
    h('div', { display: 'flex' }, it),
  ]))));
  const card = h('div', { display: 'flex', flexDirection: 'column', position: 'relative', width: W, height: H, padding: '110px 90px', fontFamily: 'Nunito, NunitoExt', fontWeight: 900, justifyContent: 'center' }, [
    ...(p.layout === 'question' ? [h('div', { display: 'flex', position: 'absolute', top: 640, left: 700, fontSize: 620, lineHeight: 1, color: '#e5383b', opacity: 0.25 }, '?')] : []),
    h('div', { display: 'flex', position: 'absolute', top: 96, left: 90, right: 90, fontSize: 34, letterSpacing: 5, color: '#e5383b' }, p.kicker),
    h('div', { display: 'flex', position: 'absolute', top: 150, left: 90, width: 140, height: 10, background: '#e5383b' }),
    h('div', { display: 'flex', flexDirection: 'column', position: 'relative' }, body),
    ...(p.foot ? [h('div', { display: 'flex', position: 'absolute', top: H - 140, left: 90, right: 90, fontSize: 34, letterSpacing: 4, color: '#ffd166' }, p.foot)] : []),
  ]);
  const svg = await satori(card as never, { width: W, height: H, fonts: loadFonts() as never });
  const text = new Resvg(svg, { fitTo: { mode: 'width', value: W } }).render().asPng();
  const jpg = await sharp(await backdrop(i)).composite([{ input: Buffer.from(text) }]).jpeg({ quality: 82, mozjpeg: true }).toBuffer();
  return new Response(new Uint8Array(jpg), { headers: { 'Content-Type': 'image/jpeg' } });
};
