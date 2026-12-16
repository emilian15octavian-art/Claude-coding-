// QR codes: every QR file the band can print or share (public/press: SVG, PNG, the A4 print PDF's source) must scan
// to <site>/qr: the address the site really serves (astro.config.mjs `site`), not an old one. Decoded with jsQR
// (Apache-2.0, no dependencies) from the real pixels, plus print-style stress: small, blurred, low-contrast copies.
// Found 16 Dec 2026: all five codes still pointed to the retired workers.dev address. Fix: node scripts/tools/make-qr.mjs
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import jsQR from 'jsqr';
import { result, root } from './lib.mjs';

const r = result('qr', 'QR codes scan to the live site and survive print sizes');
const site = (process.env.SITE_URL || 'https://bleedingdebts316.com').replace(/\/$/, '');
const want = `${site}/qr`;
const dir = path.join(root, 'public/press');
const files = fs.readdirSync(dir).filter((f) => /qr.*\.(svg|png)$/i.test(f)).sort();
if (!files.length) r.error('No QR files in public/press', 'Run node scripts/tools/make-qr.mjs');

// decode at a size in px, optionally blurred / low contrast (simulates a small print or a poor phone camera)
const read = async (file, px, { blur = 0, contrast = 1 } = {}) => {
  let img = sharp(path.join(dir, file), { density: 300 }).resize(px, px, { fit: 'contain', background: '#fff' }).flatten({ background: '#fff' });
  if (blur) img = img.blur(blur);
  if (contrast !== 1) img = img.linear(contrast, 128 * (1 - contrast));
  const { data, info } = await img.ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return jsQR(new Uint8ClampedArray(data), info.width, info.height, { inversionAttempts: 'dontInvert' })?.data ?? null;
};

// Minimum sizes that must scan. The branded code (round dots + logo) is printed ≥ 3 cm; plain codes ≥ 2 cm.
const CASES = [
  ['600 px (screen / poster)', 600, {}],
  ['200 px (≈ 1.7 cm at 300 dpi)', 200, {}],
  ['200 px blurred (phone shake)', 200, { blur: 1.2 }],
  ['300 px at 40 % contrast (grey print, glossy paper)', 300, { contrast: 0.4 }],
];
let n = 0;
for (const f of files) {
  for (const [label, px, opt] of CASES) {
    n++;
    const got = await read(f, px, opt).catch((e) => `error: ${e.message}`);
    if (got !== want) r.error(`${f} @ ${label}: scans to ${got === null ? 'nothing' : `"${got}"`}, want "${want}"`, got && got !== want && !String(got).startsWith('error') ? 'The code points to an old address: run node scripts/tools/make-qr.mjs and commit public/press.' : 'Keep black on white with the 4-module quiet zone (make-qr.mjs).');
  }
}
// the A4 print sheet is generated next to them and must exist (posters + 12 stickers)
if (!fs.existsSync(path.join(dir, 'bleeding-debts-316-qr-print.pdf'))) r.error('public/press/bleeding-debts-316-qr-print.pdf is missing', 'Run node scripts/tools/make-qr.mjs (needs Playwright Chromium).');
r.note(`${files.length} QR files × ${CASES.length} print/screen cases (${n} scans) → ${want}.`);
r.finish();
