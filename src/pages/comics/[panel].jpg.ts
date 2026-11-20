/**
 * /comics/ep{n}-{i}.jpg: panels of the weekly photo-comic (src/lib/comics.ts), built at build time (free).
 * Manga look: the band photo in hard black-and-white ink with a screentone dot pattern, a white gutter and black frame,
 * a gold caption box and white speech bubbles. RUSH is a black silhouette (members/rush-silhouette.png) on the red desk glow,
 * with a neko cat-meme face when emotional; Mr. D.O.M. appears full body:
 * he stays mysterious. 1080x1350 JPEG (4:5, Instagram's carousel size).
 */
import type { APIRoute, GetStaticPaths } from 'astro';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import satori from 'satori';
import { Resvg } from '@resvg/resvg-js';
import sharp from 'sharp';
import type { Sharp, OverlayOptions } from 'sharp';
import { EPISODES, SERIES, panelIds } from '../../lib/comics';

const require = createRequire(import.meta.url);
const font = (p: string) => fs.readFileSync(require.resolve(p));
let fonts: Parameters<typeof satori>[1]['fonts'] | undefined;
const loadFonts = () => (fonts ??= [
  { name: 'Nunito', data: font('@fontsource/nunito/files/nunito-latin-900-normal.woff'), weight: 900, style: 'normal' },
  { name: 'NunitoExt', data: font('@fontsource/nunito/files/nunito-latin-ext-900-normal.woff'), weight: 900, style: 'normal' },
]);
const W = 1080, H = 1350, G = 30; // canvas and white gutter
const img = (f: string) => path.join(process.cwd(), 'src/assets/images', f.includes('/') ? f : `gallery/${f}`);

export const getStaticPaths: GetStaticPaths = () => EPISODES.flatMap((e) => panelIds(e).map((panel) => ({ params: { panel } })));

type El = { type: string; props: Record<string, unknown> };
const h = (type: string, style: Record<string, unknown>, children?: unknown): El => ({ type, props: { style, children } });

// screentone: a fine dot grid that sits over the ink (classic manga printing look)
const tone = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><defs><pattern id="d" width="9" height="9" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><circle cx="4.5" cy="4.5" r="1.6" fill="#000"/></pattern></defs><rect width="100%" height="100%" fill="url(#d)" opacity="0.22"/></svg>`);
const frame = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><path fill="#fff" fill-rule="evenodd" d="M0 0H${W}V${H}H0Z M${G} ${G}V${H - G}H${W - G}V${G}Z"/><rect x="${G}" y="${G}" width="${W - 2 * G}" height="${H - 2 * G}" fill="none" stroke="#000" stroke-width="8"/></svg>`);

// Manga ink: white highlights, screentone dots in the mid-tones, solid black shadows and bold ink outlines (edge detection),
// built from the real photo. Generic shonen-manga print technique, not any one artist's style.
const dots = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><defs><pattern id="d" width="10" height="10" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><circle cx="5" cy="5" r="2.3" fill="#000"/></pattern></defs><rect width="100%" height="100%" fill="#fff"/><rect width="100%" height="100%" fill="url(#d)"/></svg>`);
const ink = async (file: string, darker = false) => {
  const g = await sharp(img(file)).resize(W, H, { fit: 'cover', position: 'attention' }).grayscale().normalise().toBuffer();
  const mean = (await sharp(g).stats()).channels[0].mean; // thresholds follow each photo's brightness
  const rgb = (b: Sharp) => b.toColourspace('srgb').removeAlpha().png().toBuffer();
  const light = await rgb(sharp(g).threshold(Math.round(Math.min(200, mean * (darker ? 1.5 : 1.25) + 20)))); // white where light
  const shadow = await rgb(sharp(g).threshold(Math.round(Math.max(18, mean * (darker ? 0.7 : 0.45))))); // black only in the deepest shadows
  // sharp runs operations in a fixed order, so edge detection and negation are separate steps
  const edges = await sharp(g).blur(1.1).convolve({ width: 3, height: 3, kernel: [-1, -1, -1, -1, 8, -1, -1, -1, -1] }).png().toBuffer();
  const lines = await rgb(sharp(await sharp(edges).negate().png().toBuffer()).threshold(225)); // ink outlines
  const tone = await sharp(dots).composite([{ input: light, blend: 'screen' }]).png().toBuffer(); // dots only in mid-tones and shadows
  return sharp({ create: { width: W, height: H, channels: 3, background: '#fff' } })
    .composite([{ input: tone, blend: 'multiply' }, { input: shadow, blend: 'multiply' }, { input: lines, blend: 'multiply' }]).png().toBuffer();
};
// speed lines radiating from the centre (action panels)
const speed = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">${Array.from({ length: 72 }, (_, k) => { const a = (k / 72) * Math.PI * 2, r1 = 330 + (k % 3) * 40; return `<line x1="${W / 2 + Math.cos(a) * r1}" y1="${H / 2 + Math.sin(a) * r1}" x2="${W / 2 + Math.cos(a) * 1200}" y2="${H / 2 + Math.sin(a) * 1200}" stroke="#000" stroke-width="${k % 2 ? 3 : 6}"/>`; }).join('')}</svg>`);
// RUSH stays mysterious: a pure black silhouette cut from his avatar (members/rush-silhouette.png) against the red glow
// of the mixing desk. When he gets emotional his "face" is a cat-meme neko reaction (original drawings, below).
const stage = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><defs><radialGradient id="r" cx="50%" cy="70%" r="75%"><stop offset="0%" stop-color="#7a1416"/><stop offset="55%" stop-color="#2a0708"/><stop offset="100%" stop-color="#060202"/></radialGradient></defs><rect width="100%" height="100%" fill="url(#r)"/></svg>`);
const catSvg = (mood: string) => {
  const eyes: Record<string, string> = {
    deadpan: '<path d="M112 190h56M232 190h56" stroke="#000" stroke-width="14" stroke-linecap="round"/>',
    cry: '<path d="M110 196q30-30 60 0M230 196q30-30 60 0" stroke="#000" stroke-width="12" fill="none" stroke-linecap="round"/><path d="M128 212q-14 50 4 70M272 212q14 50-4 70" stroke="#5ab4ff" stroke-width="16" fill="none" stroke-linecap="round"/>',
    shock: '<circle cx="140" cy="186" r="30" fill="#fff" stroke="#000" stroke-width="10"/><circle cx="260" cy="186" r="30" fill="#fff" stroke="#000" stroke-width="10"/><circle cx="140" cy="186" r="8"/><circle cx="260" cy="186" r="8"/><path d="M318 110q22 30 4 52q-20-16-4-52z" fill="#5ab4ff" stroke="#000" stroke-width="6"/>',
    smug: '<path d="M110 192q30-18 60 4M230 196q30-22 60-4" stroke="#000" stroke-width="12" fill="none" stroke-linecap="round"/><path d="M106 168l64 8M294 168l-64 8" stroke="#000" stroke-width="10" stroke-linecap="round"/>',
    love: '<path d="M140 210l-30-30a18 18 0 0 1 30-22a18 18 0 0 1 30 22z" fill="#e5383b" stroke="#000" stroke-width="6"/><path d="M260 210l-30-30a18 18 0 0 1 30-22a18 18 0 0 1 30 22z" fill="#e5383b" stroke="#000" stroke-width="6"/><ellipse cx="100" cy="250" rx="26" ry="14" fill="#ff8fa3"/><ellipse cx="300" cy="250" rx="26" ry="14" fill="#ff8fa3"/>',
  };
  const mouth = mood === 'shock' ? '<ellipse cx="200" cy="268" rx="20" ry="28" fill="#000"/>' : mood === 'cry' ? '<path d="M168 282q32-26 64 0" stroke="#000" stroke-width="10" fill="none" stroke-linecap="round"/>' : '<path d="M168 256q16 22 32 0q16 22 32 0" stroke="#000" stroke-width="10" fill="none" stroke-linecap="round"/>';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400"><path d="M60 150L80 30L170 100Q200 92 230 100L320 30L340 150Q370 210 340 270Q300 350 200 352Q100 350 60 270Q30 210 60 150Z" fill="#fff" stroke="#000" stroke-width="14" stroke-linejoin="round"/><path d="M92 70l14 50M308 70l-14 50" stroke="#ffb3c1" stroke-width="18" stroke-linecap="round"/>${eyes[mood] ?? eyes.deadpan}<path d="M190 232h20l-10 12z" fill="#ff8fa3" stroke="#000" stroke-width="5"/>${mouth}<path d="M40 230h70M40 256h66M290 230h70M294 256h66" stroke="#000" stroke-width="6" stroke-linecap="round"/></svg>`;
};
const rushArt = async (cat?: string) => {
  const sil = await sharp(img('members/rush-silhouette.png')).resize(W, H, { fit: 'cover', position: 'top' }).png().toBuffer();
  const layers: OverlayOptions[] = [{ input: sil }];
  if (cat) layers.push({ input: new Resvg(catSvg(cat), { fitTo: { mode: 'width', value: 470 } }).render().asPng(), top: 210, left: 270 });
  return sharp(stage).composite(layers).png().toBuffer();
};

// Mr. D.O.M.: the site mascot, full body (public/play/dom-full.svg), on a black stage with a gold spotlight
const spot = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><defs><radialGradient id="s" cx="50%" cy="38%" r="55%"><stop offset="0%" stop-color="#ffd166" stop-opacity="0.55"/><stop offset="100%" stop-color="#000" stop-opacity="0"/></radialGradient></defs><rect width="100%" height="100%" fill="#0b0b0b"/><rect width="100%" height="100%" fill="url(#s)"/></svg>`);
const domArt = async () => {
  const mascot = new Resvg(fs.readFileSync(path.join(process.cwd(), 'public/play/dom-full.svg')), { fitTo: { mode: 'width', value: 520 } }).render().asPng();
  return sharp(spot).composite([{ input: tone, blend: 'multiply' }, { input: Buffer.from(mascot), top: 130, left: Math.round((W - 520) / 2) }]).png().toBuffer();
};
const bubble = (text: string, top: boolean) => h('div', { display: 'flex', position: 'absolute', left: 70, right: 70, [top ? 'top' : 'bottom']: top ? 190 : 90, justifyContent: 'center' }, [
  h('div', { display: 'flex', position: 'relative', background: '#fff', border: '7px solid #000', borderRadius: 60, padding: '30px 44px', fontSize: text.length > 60 ? 44 : 54, lineHeight: 1.12, color: '#000', textAlign: 'center', maxWidth: 900 }, [
    h('div', { display: 'flex' }, text),
    h('div', { display: 'flex', position: 'absolute', [top ? 'bottom' : 'top']: -30, left: 120, width: 52, height: 52, background: '#fff', borderRight: '7px solid #000', borderBottom: '7px solid #000', transform: top ? 'rotate(45deg)' : 'rotate(225deg)' }),
  ]),
]);
const captionBox = (text: string) => h('div', { display: 'flex', position: 'absolute', top: 64, left: 64, maxWidth: 760, background: '#ffd166', border: '6px solid #000', padding: '16px 24px', fontSize: 36, lineHeight: 1.15, color: '#000', textTransform: 'uppercase' }, text);
const tag = (text: string) => h('div', { display: 'flex', position: 'absolute', bottom: 46, right: 60, fontSize: 24, letterSpacing: 3, color: '#e5383b', background: '#000', padding: '6px 12px' }, text);

const render = async (base: Buffer, layers: El[], withTone = true) => {
  const svg = await satori(h('div', { display: 'flex', position: 'relative', width: W, height: H, fontFamily: 'Nunito, NunitoExt', fontWeight: 900 }, layers) as never, { width: W, height: H, fonts: loadFonts() as never });
  const text = new Resvg(svg, { fitTo: { mode: 'width', value: W } }).render().asPng();
  return sharp(base).composite([...(withTone ? [{ input: tone, blend: 'multiply' as const }] : []), { input: frame }, { input: Buffer.from(text) }]).jpeg({ quality: 80, mozjpeg: true }).toBuffer();
};

export const GET: APIRoute = async ({ params }) => {
  const [epPart, idx] = String(params.panel).split('-');
  const e = EPISODES.find((x) => `ep${x.n}` === epPart)!;
  const next = EPISODES.find((x) => x.n === e.n + 1);
  let jpg: Buffer;
  if (idx === '0') { // cover
    const base = await sharp(await ink(e.panels[0].kind === 'rush' ? 'gallery/bd316-55.jpg' : (e.panels[0] as { photo: string }).photo, true)).modulate({ brightness: 0.45 }).toBuffer();
    jpg = await render(base, [
      h('div', { display: 'flex', position: 'absolute', top: 90, left: 76, right: 76, fontSize: 30, letterSpacing: 4, color: '#ffd166' }, SERIES),
      h('div', { display: 'flex', flexDirection: 'column', position: 'absolute', left: 76, right: 76, bottom: 150 }, [
        h('div', { display: 'flex', fontSize: 44, color: '#e5383b', letterSpacing: 6 }, `EPISODE ${e.n}`),
        h('div', { display: 'flex', fontSize: e.title.length > 22 ? 92 : 112, lineHeight: 0.98, color: '#fff', textTransform: 'uppercase', marginTop: 16 }, e.title),
        h('div', { display: 'flex', fontSize: 36, color: '#d9d9d9', marginTop: 26, lineHeight: 1.2 }, e.logline),
      ]),
    ]);
  } else if (idx === 'end' || idx === 'peek') { // end cards
    const base = await sharp(await ink('gallery/bd316-55.jpg', true)).modulate({ brightness: 0.35 }).toBuffer();
    const peek = idx === 'peek';
    jpg = await render(base, [h('div', { display: 'flex', flexDirection: 'column', position: 'absolute', left: 76, right: 76, top: 0, bottom: 0, justifyContent: 'center' }, [
      h('div', { display: 'flex', fontSize: 40, color: '#e5383b', letterSpacing: 6 }, peek ? 'WHAT HAPPENS NEXT?' : 'NEXT WEEK'),
      h('div', { display: 'flex', fontSize: 96, lineHeight: 1, color: '#fff', textTransform: 'uppercase', marginTop: 18 }, peek ? 'Read the full episode' : (next ? next.title : 'New episodes soon')),
      h('div', { display: 'flex', fontSize: 40, color: '#ffd166', marginTop: 34 }, peek ? 'Free on our site · link in bio' : 'Every episode, free: bleedingdebts316 site → Comic'),
    ])]);
  } else {
    const p = e.panels[Number(idx) - 1];
    const base0 = p.kind === 'rush' ? await rushArt(p.cat) : p.kind === 'dom' ? await domArt() : await ink(p.photo);
    const base = p.kind === 'sfx' ? await sharp(base0).composite([{ input: speed, blend: 'multiply' }]).png().toBuffer() : base0;
    const layers: El[] = [];
    if (p.caption) layers.push(captionBox(p.caption));
    if (p.kind === 'sfx') layers.push(h('div', { display: 'flex', position: 'absolute', left: 60, right: 60, top: 520, justifyContent: 'center', fontSize: 150, color: '#ffd166', transform: 'rotate(-8deg)', textShadow: '8px 8px 0 #000, -4px -4px 0 #000' }, p.sfx));
    else layers.push(bubble(p.bubble ?? '', p.kind === 'rush' || p.kind === 'dom' ? false : !p.caption));
    if (p.kind === 'dom') layers.push(h('div', { display: 'flex', position: 'absolute', top: p.caption ? 170 : 70, right: 70, fontSize: 30, letterSpacing: 6, color: '#ffd166' }, 'MR. D.O.M.'));
    if (p.kind === 'rush') layers.push(h('div', { display: 'flex', position: 'absolute', top: p.caption ? 170 : 70, right: 70, fontSize: 30, letterSpacing: 6, color: '#e5383b' }, 'RUSH'));
    layers.push(tag(`EP ${e.n} · ${idx}/${e.panels.length}`));
    jpg = await render(base, layers, false);
  }
  return new Response(new Uint8Array(jpg), { headers: { 'Content-Type': 'image/jpeg' } });
};
