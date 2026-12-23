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
// 🔥 Shonen staging for Mr. D.I.P. (generic manga technique, not any one series): radial focus lines that leave the
// face clear, a dutch-angle tilt, and the universal manga marks (anger vein, sweat drop).
const focus = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">${Array.from({ length: 140 }, (_, k) => {
  const a = (k / 140) * Math.PI * 2 + (k % 2) * 0.011, rIn = 360 + ((k * 37) % 90), rOut = 1100, w = 3 + ((k * 13) % 7);
  const cx = W / 2, cy = H * 0.42, x1 = cx + Math.cos(a) * rIn, y1 = cy + Math.sin(a) * rIn * 1.15;
  const xo = cx + Math.cos(a) * rOut, yo = cy + Math.sin(a) * rOut * 1.15, nx = -Math.sin(a) * w, ny = Math.cos(a) * w;
  return `<polygon points="${x1},${y1} ${xo + nx},${yo + ny} ${xo - nx},${yo - ny}" fill="#fff"/>`;
}).join('')}</svg>`);
const vein = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="180" height="180" viewBox="-50 -50 100 100"><g stroke="#000" stroke-width="13" fill="none" stroke-linecap="round">${[0, 90, 180, 270].map((r) => `<path transform="rotate(${r})" d="M8 -32 Q8 -8 32 -8"/>`).join('')}</g><g stroke="#e5383b" stroke-width="7" fill="none" stroke-linecap="round">${[0, 90, 180, 270].map((r) => `<path transform="rotate(${r})" d="M8 -32 Q8 -8 32 -8"/>`).join('')}</g></svg>`);
const sweat = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="120" height="170" viewBox="0 0 120 170"><path d="M60 8 C 92 62 108 92 108 118 A 48 48 0 0 1 12 118 C 12 92 28 62 60 8 Z" fill="#fff" stroke="#000" stroke-width="9"/><path d="M40 108 Q 42 132 62 138" stroke="#000" stroke-width="6" fill="none" stroke-linecap="round"/></svg>`);
const tilt = async (b: Buffer) => { // dutch angle: rotate, then crop back to the panel
  const r = await sharp(b).rotate(-6, { background: '#fff' }).toBuffer();
  const m = await sharp(r).metadata();
  return sharp(r).extract({ left: Math.round(((m.width ?? W) - W) / 2), top: Math.round(((m.height ?? H) - H) / 2), width: W, height: H }).png().toBuffer();
};
const fxFor = (p: { bubble?: string; fx?: string }) => p.fx ?? (/!/.test(p.bubble ?? '') || /[A-Z]{4,}/.test(p.bubble ?? '') ? 'focus' : 'none');
const dipArt = async (p: { photo: string; bubble?: string; caption?: string; fx?: string; cameo?: string }) => {
  const fx = fxFor(p);
  let b = await ink(p.photo, fx === 'focus');
  if (fx === 'focus') b = await sharp(await tilt(b)).composite([{ input: focus, blend: 'screen' }]).png().toBuffer(); // white lines read on dark ink
  const marks: OverlayOptions[] = [];
  // marks sit at the speech bubble's corner (a common manga placement; no face detection needed)
  // (just above the bubble's top-right corner, so the bubble drawn on top never hides them)
  if (fx === 'vein') marks.push({ input: await sharp(vein).resize(120).png().toBuffer(), top: 52, left: W - 200 });
  if (fx === 'sweat') marks.push({ input: await sharp(sweat).resize(84).png().toBuffer(), top: 46, left: W - 180 });
  if (p.cameo) marks.push({ input: await domCameo(p.cameo), top: H - 560, left: W - 380 });
  return marks.length ? sharp(b).composite(marks).png().toBuffer() : b;
};
// Mr. D.O.M. as the manga sidekick: small, in the corner of a D.I.P. panel, with a reaction mark above his head
const domCameo = async (react: string) => {
  const body = new Resvg(fs.readFileSync(path.join(process.cwd(), 'public/play/dom-full.svg')), { fitTo: { mode: 'width', value: 250 } }).render().asPng();
  const bub = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="330" height="440"><ellipse cx="225" cy="62" rx="92" ry="54" fill="#fff" stroke="#000" stroke-width="7"/><path d="M190 108 L170 150 L215 112 Z" fill="#fff" stroke="#000" stroke-width="7" stroke-linejoin="round"/><path d="M186 106 L214 106" stroke="#fff" stroke-width="9"/><text x="225" y="82" font-size="58" font-family="sans-serif" font-weight="900" text-anchor="middle" fill="#000">${react.replace(/[<&]/g, '')}</text></svg>`);
  return sharp({ create: { width: 330, height: 440, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([{ input: Buffer.from(body), top: 150, left: 20 }, { input: await sharp(bub).png().toBuffer(), top: 0, left: 0 }]).png().toBuffer();
};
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
// The evening news: Mr. D.O.M. behind a desk, a red world map glow, headline bar and ticker
const newsArt = async () => {
  const set = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><defs><radialGradient id="n" cx="50%" cy="42%" r="70%"><stop offset="0%" stop-color="#e5383b"/><stop offset="60%" stop-color="#5a0f12"/><stop offset="100%" stop-color="#0b0a0a"/></radialGradient></defs><rect width="100%" height="100%" fill="url(#n)"/><g fill="none" stroke="#0b0a0a" stroke-width="7" opacity="0.55">${[90, 200, 300, 380].map((r) => `<ellipse cx="540" cy="600" rx="${r}" ry="390"/>`).join('')}${[-240, -120, 0, 120, 240].map((y) => `<path d="M${540 - Math.sqrt(1 - (y / 390) ** 2) * 380} ${600 + y}H${540 + Math.sqrt(1 - (y / 390) ** 2) * 380}"/>`).join('')}</g></svg>`);
  const mascot = new Resvg(fs.readFileSync(path.join(process.cwd(), 'public/play/dom-full.svg')), { fitTo: { mode: 'width', value: 500 } }).render().asPng();
  const desk = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="430"><path d="M60 40H1020L1080 430H0Z" fill="#0b0a0a" stroke="#f4f0ea" stroke-width="8"/></svg>`);
  return sharp(set).composite([{ input: tone, blend: 'multiply' }, { input: Buffer.from(mascot), top: 380, left: 290 }, { input: await sharp(desk).png().toBuffer(), top: 920, left: 0 }]).png().toBuffer();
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
    const base = await sharp(await ink(e.panels[0].kind === 'rush' || e.panels[0].kind === 'news' ? 'gallery/bd316-55.jpg' : (e.panels[0] as { photo: string }).photo, true)).modulate({ brightness: 0.45 }).toBuffer();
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
      h('div', { display: 'flex', fontSize: 40, color: '#e5383b', letterSpacing: 6 }, peek ? 'WHAT HAPPENS NEXT?' : 'NEXT EPISODE'),
      h('div', { display: 'flex', fontSize: 96, lineHeight: 1, color: '#fff', textTransform: 'uppercase', marginTop: 18 }, peek ? 'Read the full episode' : (next ? next.title : 'New episodes soon')),
      h('div', { display: 'flex', fontSize: 40, color: '#ffd166', marginTop: 34 }, peek ? 'Free on our site · link in bio' : 'Every episode, free: bleedingdebts316 site → Comic'),
    ])]);
  } else {
    const p = e.panels[Number(idx) - 1];
    const base0 = p.kind === 'rush' ? await rushArt(p.cat) : p.kind === 'dom' ? await domArt() : p.kind === 'news' ? await newsArt() : p.kind === 'photo' ? await dipArt(p) : await ink(p.photo);
    const base = p.kind === 'sfx' ? await sharp(base0).composite([{ input: speed, blend: 'multiply' }]).png().toBuffer() : base0;
    const layers: El[] = [];
    if ('caption' in p && p.caption) layers.push(captionBox(p.caption));
    if (p.kind === 'news') layers.push(
      h('div', { display: 'flex', position: 'absolute', top: 70, left: 70, background: '#e5383b', color: '#0b0a0a', border: '6px solid #0b0a0a', padding: '8px 20px', fontSize: 34 }, 'LIVE'),
      h('div', { display: 'flex', position: 'absolute', top: 70, right: 70, background: '#0b0a0a', color: '#f4f0ea', padding: '14px 20px', fontSize: 34 }, '316 NEWS'),
      h('div', { display: 'flex', position: 'absolute', left: 30, right: 30, bottom: 175, background: '#f4f0ea', color: '#0b0a0a', padding: '18px 40px', fontSize: p.headline.length > 24 ? 66 : 84, lineHeight: 1 }, p.headline),
      h('div', { display: 'flex', position: 'absolute', left: 30, right: 30, bottom: 105, height: 70, alignItems: 'center', overflow: 'hidden', background: '#e5383b', color: '#0b0a0a', paddingLeft: 40, fontSize: 30, whiteSpace: 'nowrap' }, p.ticker));
    if (p.kind === 'sfx') layers.push(h('div', { display: 'flex', position: 'absolute', left: 60, right: 60, top: 520, justifyContent: 'center', fontSize: 150, color: '#ffd166', transform: 'rotate(-8deg)', textShadow: '8px 8px 0 #000, -4px -4px 0 #000' }, p.sfx));
    else layers.push(bubble(p.bubble ?? '', p.kind === 'news' ? true : p.kind === 'rush' || p.kind === 'dom' ? false : !p.caption));
    if (p.kind === 'dom') layers.push(h('div', { display: 'flex', position: 'absolute', top: p.caption ? 170 : 70, right: 70, fontSize: 30, letterSpacing: 6, color: '#ffd166' }, 'MR. D.O.M.'));
    if (p.kind === 'rush') layers.push(h('div', { display: 'flex', position: 'absolute', top: p.caption ? 170 : 70, right: 70, fontSize: 30, letterSpacing: 6, color: '#e5383b' }, 'RUSH'));
    layers.push(tag(`EP ${e.n} · ${idx}/${e.panels.length}`));
    jpg = await render(base, layers, false);
  }
  return new Response(new Uint8Array(jpg), { headers: { 'Content-Type': 'image/jpeg' } });
};
