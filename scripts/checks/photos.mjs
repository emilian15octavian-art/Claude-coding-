// Duplicate photos: compares every gallery photo with every other one (a "fingerprint" of the
// picture, robust to colour grading, sharpening and small crops) and fails when two look like the
// same frame. Stops the same video still from being added twice.
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { result, root } from './lib.mjs';

const r = result('photos', 'Photos: no duplicates in the gallery');
const dir = path.join(root, 'src/assets/images/gallery');
const files = fs.readdirSync(dir).filter((f) => /\.(jpe?g|png|webp)$/i.test(f) && !f.startsWith('example-')).sort();

// Difference hash on a 17×16 grayscale thumbnail of the middle of the picture (top 85 %: subtitles live at the bottom).
const hash = async (file) => {
  const img = sharp(path.join(dir, file));
  const { width, height } = await img.metadata();
  const w = Math.round(width * 0.8), h = Math.round(height * 0.75);
  const buf = await sharp(path.join(dir, file))
    .extract({ left: Math.round((width - w) / 2), top: Math.round(height * 0.05), width: w, height: h })
    .grayscale().normalise().resize(17, 16, { fit: 'fill' }).raw().toBuffer();
  const bits = [];
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) bits.push(buf[y * 17 + x] > buf[y * 17 + x + 1] ? 1 : 0);
  return bits;
};
const dist = (a, b) => a.reduce((n, v, i) => n + (v !== b[i]), 0);

const hashes = await Promise.all(files.map(async (f) => [f, await hash(f)]));
const LIMIT = Number(process.env.PHOTO_DUP_LIMIT ?? 50); // of 256 bits
let closest = 256;
for (let i = 0; i < hashes.length; i++) {
  for (let j = i + 1; j < hashes.length; j++) {
    const d = dist(hashes[i][1], hashes[j][1]);
    closest = Math.min(closest, d);
    if (d <= LIMIT) r.error(`${hashes[i][0]} and ${hashes[j][0]} look like the same photo (difference ${d}/256)`, 'Delete one of them (the image and its JSON file in src/content/gallery/).');
  }
}
// Generated posts (carousel slides, text cards) read the gallery folder directly: they must skip the example-*.jpg
// placeholders, or a post goes out with "EXAMPLE PHOTO" on it (happened on 20 Nov 2026).
for (const f of ['src/pages/slides/[slide].jpg.ts', 'src/pages/posts/[post].jpg.ts']) {
  const src = fs.readFileSync(path.join(root, f), 'utf8');
  if (/images\/gallery/.test(src) && !/example-/.test(src)) r.error(`${f} reads the gallery without skipping the example-*.jpg placeholders`);
}
r.note(`${files.length} photos compared; the two most alike differ by ${closest}/256 (duplicates are ≤ ${LIMIT}).`);
r.finish();
