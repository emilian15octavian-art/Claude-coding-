/**
 * Makes the band's QR codes (posters, stickers, merch, socials) in public/press/:
 *   bleeding-debts-316-website-qr.svg   vector, for print at any size
 *   bleeding-debts-316-qr.png           2048 px, for phones and social media
 *   bleeding-debts-316-qr-logo.png      2048 px with the band logo in the middle
 *   bleeding-debts-316-qr-print.pdf     A4: page 1 poster, page 2 sticker sheet (12 × 5 cm)
 * Industry standard: black on white, 4-module quiet zone (ISO/IEC 18004), error correction Q (H with the logo),
 * and a short address (/qr → the Links page in the visitor's language) so the code has few, large dots.
 * Run again only if the website address changes: node scripts/tools/make-qr.mjs
 * (needs Playwright's Chromium for the PDF; it is preinstalled in Claude Code sessions).
 */
import fs from 'node:fs';
import QRCode from 'qrcode';
import sharp from 'sharp';

const SITE = (process.env.SITE_URL || 'https://claude-coding.bleedingdebts316.workers.dev').replace(/\/$/, '');
const URL_QR = `${SITE}/qr`;
const out = 'public/press';
const BLACK = '#000000', WHITE = '#ffffff';

// 1) Vector SVG (print)
const svg = await QRCode.toString(URL_QR, { type: 'svg', errorCorrectionLevel: 'Q', margin: 4, color: { dark: BLACK, light: WHITE } });
fs.writeFileSync(`${out}/bleeding-debts-316-website-qr.svg`, svg);

// 2) PNG 2048 px (phones, socials)
await sharp(Buffer.from(svg), { density: 600 }).resize(2048, 2048, { kernel: 'nearest' }).png({ compressionLevel: 9 }).toFile(`${out}/bleeding-debts-316-qr.png`);

// 3) PNG with the logo: error correction H (30 % may be covered), logo box ≤ 22 % of the width
const svgH = await QRCode.toString(URL_QR, { type: 'svg', errorCorrectionLevel: 'H', margin: 4, color: { dark: BLACK, light: WHITE } });
const base = await sharp(Buffer.from(svgH), { density: 600 }).resize(2048, 2048, { kernel: 'nearest' }).png().toBuffer();
const box = Math.round(2048 * 0.22);
const logo = await sharp(`${out}/logo/bleeding-debts-316-logo-black-transparent.png`).trim().resize(Math.round(box * 0.84), Math.round(box * 0.84), { fit: 'inside' }).toBuffer();
const lm = await sharp(logo).metadata();
const plate = await sharp({ create: { width: box, height: box, channels: 4, background: WHITE } })
  .composite([{ input: logo, left: Math.round((box - lm.width) / 2), top: Math.round((box - lm.height) / 2) }]).png().toBuffer();
await sharp(base).composite([{ input: plate, left: Math.round((2048 - box) / 2), top: Math.round((2048 - box) / 2) }])
  .png({ compressionLevel: 9 }).toFile(`${out}/bleeding-debts-316-qr-logo.png`);

// 4) Print PDF (A4): poster + sticker sheet, rendered by Chromium
const logoSvg = fs.readFileSync(`${out}/logo/bleeding-debts-316-logo-black.svg`, 'utf8');
const img = (s) => `data:image/svg+xml;base64,${Buffer.from(s).toString('base64')}`;
const short = URL_QR.replace(/^https:\/\//, '');
const html = `<!doctype html><html><head><meta charset="utf-8"><style>
  @page { size: A4; margin: 0; }
  * { box-sizing: border-box; } body { margin: 0; font-family: Arial, Helvetica, sans-serif; color: #000; }
  .page { width: 210mm; height: 297mm; page-break-after: always; display: flex; flex-direction: column; align-items: center; }
  .poster { justify-content: center; gap: 9mm; }
  .poster .logo { width: 120mm; } .poster .qr { width: 140mm; height: 140mm; }
  .poster h1 { font-size: 30pt; letter-spacing: 1pt; margin: 0; text-align: center; }
  .poster p { font-size: 13pt; margin: 0; }
  .sheet { padding: 13mm 15mm; display: grid; grid-template-columns: repeat(3, 60mm); grid-auto-rows: 67mm; gap: 0; justify-content: center; align-content: start; }
  .sticker { border: 0.2mm dashed #999; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2mm; }
  .sticker .qr { width: 50mm; height: 50mm; } .sticker b { font-size: 9pt; letter-spacing: 0.6pt; }
</style></head><body>
  <section class="page poster">
    <img class="logo" src="${img(logoSvg)}" alt="">
    <img class="qr" src="${img(svg)}" alt="">
    <h1>SCAN FOR MUSIC · VIDEOS · SHOWS</h1>
    <p>${short}</p>
  </section>
  <section class="page sheet">${Array.from({ length: 12 }, () => `<div class="sticker"><img class="qr" src="${img(svg)}" alt=""><b>BLEEDING DEBTS 316</b></div>`).join('')}</section>
</body></html>`;
try {
  const { chromium } = await import('playwright');
  const browser = await chromium.launch();
  const page = await browser.newPage();
  await page.setContent(html, { waitUntil: 'load' });
  await page.pdf({ path: `${out}/bleeding-debts-316-qr-print.pdf`, format: 'A4', printBackground: true, preferCSSPageSize: true });
  await browser.close();
} catch (e) {
  console.warn(`PDF skipped (Playwright/Chromium not available): ${e.message}`);
}
console.log(`QR codes for ${URL_QR} written to ${out}/.`);
