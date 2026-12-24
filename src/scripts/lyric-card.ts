/** [data-card]: turns one part of the lyrics into a 1080x1350 picture over the still of its own video, made on the visitor's device. */
import { sendPicture } from './send-picture';

const W = 1080, H = 1350, PAD = 84;
const FONT = "'Sofia Sans Extra Condensed Variable', 'Arial Narrow', Impact, sans-serif";

export const drawCard = async (lines: string[], song: string, pic: string, hot: string): Promise<Blob> => {
  const img = new Image(); img.src = pic;
  await Promise.all([img.decode().catch(() => undefined), document.fonts.load(`900 100px ${FONT}`, lines.join(''))]);
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d')!;
  x.fillStyle = '#0b0a0a'; x.fillRect(0, 0, W, H);
  if (img.naturalWidth) { const s = Math.max(W / img.naturalWidth, H / img.naturalHeight), w = img.naturalWidth * s, h = img.naturalHeight * s; x.drawImage(img, (W - w) / 2, (H - h) / 2, w, h); }
  const g = x.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, 'rgb(11 10 10 / 0.35)'); g.addColorStop(0.35, 'rgb(11 10 10 / 0.6)'); g.addColorStop(1, 'rgb(11 10 10 / 0.94)');
  x.fillStyle = g; x.fillRect(0, 0, W, H);
  // the biggest lettering that fits: lines stay whole while that is still big enough to read, else they wrap between words
  const room = H - 2 * PAD - 150, wide = W - 2 * PAD;
  const at = (px: number) => { x.font = `900 ${px}px ${FONT}`; };
  const fits = (r: string[], px: number) => r.length * px * 0.95 <= room && r.every((l) => x.measureText(l).width <= wide);
  const wrap = () => lines.flatMap((line) => {
    const out: string[] = []; let row = '';
    for (const w of line.split(' ')) { const next = row ? `${row} ${w}` : w; if (row && x.measureText(next).width > wide) { out.push(row); row = w; } else row = next; }
    return [...out, row];
  });
  let size = 190, rows = lines;
  for (at(size); size > 56 && !fits(rows, size); at(size)) size -= 2;
  if (!fits(rows, size)) for (size = 120, at(size), rows = wrap(); size > 36 && !fits(rows, size); rows = wrap()) { size -= 2; at(size); }
  x.fillStyle = '#f4f0ea'; x.textBaseline = 'alphabetic';
  const base = H - PAD - 130;
  rows.forEach((r, i) => x.fillText(r, PAD, base - (rows.length - 1 - i) * size * 0.95));
  x.fillStyle = hot; x.fillRect(PAD, base + 44, 150, 12);
  x.font = `900 52px ${FONT}`; x.fillText(song, PAD, H - PAD);
  x.fillStyle = '#f4f0ea'; x.font = `800 40px ${FONT}`; x.textAlign = 'right'; x.fillText('bleedingdebts316.com', W - PAD, H - PAD);
  return new Promise((ok, no) => { c.toBlob((b) => (b ? ok(b) : no(new Error('no picture'))), 'image/jpeg', 0.9); });
};

document.querySelectorAll<HTMLButtonElement>('[data-card]').forEach((b) => b.addEventListener('click', async () => {
  if (b.getAttribute('aria-busy')) return;
  b.setAttribute('aria-busy', 'true');
  const { pic, hot, song } = b.closest<HTMLElement>('[data-pic]')!.dataset, part = b.closest('.part')!;
  try { await sendPicture(await drawCard(part.querySelector<HTMLElement>('.words')!.innerText.split('\n').filter(Boolean), song!, pic!, hot!), `bleedingdebts316-${part.id}.jpg`); } finally { b.removeAttribute('aria-busy'); }
}));
