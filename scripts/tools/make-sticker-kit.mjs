/**
 * PVC sticker print kit for the band's QR code: what a sticker printer asks for.
 *   For each design (branded = rounded dots + logo, plain = classic squares) and size (50 mm, 80 mm):
 *     *_PRINT.pdf    vector, page = sticker + 3 mm bleed on every side, white background to the bleed edge,
 *                    black converted to pure K (DeviceGray) with Ghostscript when available
 *     *_CUTLINE.pdf  the same page with the die-cut path (magenta hairline, rounded corners r = 4 mm) for the cutter
 *   master SVGs (vector, any size) + 1200 dpi PNGs, and a README for the printer (EN + RO).
 * Every PDF is rendered and the codes are checked by scripts/checks/qr.mjs style decoding in the caller.
 * usage: node scripts/tools/make-sticker-kit.mjs [outDir]   (default src/assets/press/sticker-kit; needs Playwright Chromium; Ghostscript optional)
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import sharp from 'sharp';
import { chromium } from 'playwright';

const out = path.resolve(process.argv[2] || 'src/assets/press/sticker-kit'); // zipped by scripts/postbuild.mjs (7b)
fs.mkdirSync(out, { recursive: true });
const press = 'public/press';
const DESIGNS = { branded: `${press}/bleeding-debts-316-qr-brand.svg`, plain: `${press}/bleeding-debts-316-website-qr.svg` };
const SIZES = [50, 80]; // mm, square stickers
const BLEED = 3, SAFE = 3, RADIUS = 4; // mm
const svgData = (file) => `data:image/svg+xml;base64,${fs.readFileSync(file).toString('base64')}`;
const gs = spawnSync('gs', ['--version']).status === 0;

const page = (size, svg, cut) => {
  const P = size + BLEED * 2, code = size - SAFE * 2; // the SVG already carries the 4-module white quiet zone
  return `<!doctype html><html><head><style>
    @page { size: ${P}mm ${P}mm; margin: 0 }
    html, body { margin: 0; width: ${P}mm; height: ${P}mm; background: #fff }
    img { position: absolute; left: ${BLEED + SAFE}mm; top: ${BLEED + SAFE}mm; width: ${code}mm; height: ${code}mm }
    svg.cut { position: absolute; left: 0; top: 0; width: ${P}mm; height: ${P}mm }
  </style></head><body><img src="${svgData(svg)}" alt="">${cut ? `<svg class="cut" viewBox="0 0 ${P} ${P}"><rect x="${BLEED}" y="${BLEED}" width="${size}" height="${size}" rx="${RADIUS}" fill="none" stroke="#ec008c" stroke-width="0.1"/></svg>` : ''}</body></html>`;
};

const browser = await chromium.launch();
const tab = await browser.newPage();
const made = [];
for (const [design, svg] of Object.entries(DESIGNS)) {
  for (const size of SIZES) {
    for (const cut of [false, true]) {
      const name = `BD316-QR-sticker-${design}-${size}mm_${cut ? 'CUTLINE' : 'PRINT'}.pdf`;
      const P = size + BLEED * 2;
      await tab.setContent(page(size, svg, cut), { waitUntil: 'load' });
      const raw = path.join(out, cut ? name : `_rgb_${name}`);
      await tab.pdf({ path: raw, width: `${P}mm`, height: `${P}mm`, printBackground: true, preferCSSPageSize: true });
      if (!cut) {
        // pure K black: printers keep a 1-ink black sharp on PVC (no 4-colour registration blur)
        const r = gs ? spawnSync('gs', ['-q', '-dBATCH', '-dNOPAUSE', '-dSAFER', '-sDEVICE=pdfwrite', '-sColorConversionStrategy=Gray', '-dProcessColorModel=/DeviceGray', '-dCompatibilityLevel=1.6', '-dPDFSETTINGS=/prepress', `-sOutputFile=${path.join(out, name)}`, raw]) : { status: 1 };
        if (r.status === 0) fs.rmSync(raw); else fs.renameSync(raw, path.join(out, name));
      }
      made.push(name);
    }
  }
}
await browser.close();
for (const [design, svg] of Object.entries(DESIGNS)) {
  fs.copyFileSync(svg, path.join(out, `BD316-QR-${design}-vector.svg`));
  await sharp(svg, { density: 1200 }).resize(2362, 2362).flatten({ background: '#fff' }).png({ compressionLevel: 9 }).toFile(path.join(out, `BD316-QR-${design}-50mm-1200dpi.png`));
}
fs.writeFileSync(path.join(out, 'README-PRINTER.txt'), `BLEEDING DEBTS 316 · QR sticker print files
QR opens: https://bleedingdebts316.com/qr (the band's links, in the phone's language)

FILES
  *_PRINT.pdf     send these to print. Vector. Page = sticker + 3 mm bleed on every side.
                  Black is pure K (100 % black only${gs ? '' : ': convert to K-only if your RIP needs it'}). White background.
  *_CUTLINE.pdf   same page with the die-cut line (magenta hairline, rounded corners 4 mm). Do not print the line.
  branded = rounded dots + band logo (recommended)   plain = classic squares (maximum scan range)
  50mm / 80mm = finished sticker size (square). Safe area: 3 mm inside the cut.
  *-vector.svg    master artwork, any size.   *-1200dpi.png   raster backup (50 mm at 1200 dpi).

MATERIAL: white PVC (gloss or matte), black print. Matte scans better under strong light.
RULES: do not scale below 20 mm code width; keep the white border around the code; no colour changes
(dark code on light background only); do not stretch. Please send a proof; we scan it before the run.

RO · Fișiere pentru autocolante PVC: trimiteți fișierele *_PRINT.pdf la tipar (vector, 3 mm bleed, negru 100 % K).
*_CUTLINE.pdf conține linia de tăiere (colțuri rotunjite 4 mm), nu se tipărește. Autocolant pătrat 50 sau 80 mm,
PVC alb, tipar negru. Nu micșorați codul sub 20 mm și păstrați chenarul alb. Vă rugăm trimiteți o probă înainte.
`);
console.log(`${made.length} PDFs + SVG/PNG masters in ${out}${gs ? ' (black converted to K with Ghostscript)' : ' (Ghostscript not found: RGB black)'}`);
