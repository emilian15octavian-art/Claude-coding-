/*
 * The page carries an open wound. One thin, broken line runs down behind the page. As you scroll it opens a little,
 * a few threads of pixels leak from its edges, and half of a real lyric shows inside. Then it closes again.
 * Black and white like the band's look, mostly empty space: you should notice it, not be told about it.
 * Headings tear for a moment when you scroll hard and heal when you stop.
 *
 * Rules it keeps (craft notes of Motionsites-AI/cinematic-scroll, MIT; own code):
 * one loop, eased scroll, scrolling back up plays it backwards, nothing over the text.
 * Costs nothing at rest: no frame is drawn unless something still moves. Off for reduced motion, data saver
 * and "calm" pages. Never flashes: everything grows or shrinks, nothing blinks.
 */
const LYRICS = [
  ["MY SOUL", "AIN'T", "GONNA", 'REST'],
  ['ESCAPE', 'THE SOUND', 'OF THE', 'SILENCE'],
  ['DECIPHER,', 'GREAT', 'OLD', 'LIES'],
  ['TAKE A', 'RIGHT', 'OR LEFT', 'FOR', 'NOTHING'],
];

const root = document.documentElement;
const saveData = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
const quiet = matchMedia('(prefers-reduced-motion: reduce)');
const canvas = document.createElement('canvas');
const ctx = canvas.getContext('2d');

if (ctx && !quiet.matches && !saveData && !root.classList.contains('calm')) start(ctx);

function start(g: CanvasRenderingContext2D) {
  canvas.className = 'bleed';
  canvas.setAttribute('aria-hidden', 'true');
  document.querySelector('.aether')?.after(canvas);

  const CELL = 4; // one drawn pixel is 4 screen pixels: that is what makes it digital, and cheap
  const words = document.createElement('canvas');
  const wg = words.getContext('2d')!;
  let W = 0, H = 0, light = false, verse = -1;
  let seam: { x: number; wide: number; left: number; right: number }[] = [];
  let leaks: { y: number; side: number; reach: number; off: number }[] = [];
  // the same page is always cut the same way
  const noise = (n: number) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
  const smooth = (n: number) => { const i = Math.floor(n), f = n - i, u = f * f * (3 - 2 * f); return noise(i) * (1 - u) + noise(i + 1) * u; };

  const size = () => {
    const w = Math.ceil(innerWidth / CELL), h = Math.ceil(innerHeight / CELL);
    if (w === W && Math.abs(h - H) < 24) return; // a phone's address bar must not restart the drawing
    W = canvas.width = words.width = w;
    H = canvas.height = words.height = h;
    // the cut: a slanted line that wanders, with small sharp steps, thick in the middle and gone at both ends
    seam = Array.from({ length: H }, (_, y) => {
      const t = y / H;
      const x = W * (0.66 - 0.3 * t) + (smooth(y / 26) - 0.5) * W * 0.2 + (noise(Math.floor(y / 5) + 40) - 0.5) * 5;
      return { x, wide: Math.max(0, Math.sin(Math.PI * (t * 1.16 - 0.08))) ** 1.4 * (0.45 + 0.55 * smooth(y / 11 + 90)), left: noise(y + 200), right: noise(y + 700) };
    });
    leaks = Array.from({ length: 9 }, (_, i) => ({ y: Math.floor(H * (0.2 + 0.07 * i + 0.03 * noise(i + 3))), side: i % 2 ? 1 : -1, reach: 0.07 + 0.24 * noise(i + 31) ** 2, off: noise(i + 60) }));
    verse = -1;
  };
  const write = (n: number) => {
    if (n === verse) return;
    verse = n;
    const lines = LYRICS[n];
    wg.clearRect(0, 0, W, H);
    wg.textAlign = 'center';
    wg.textBaseline = 'middle';
    wg.fillStyle = '#fff';
    const longest = Math.max(...lines.map((l) => l.length));
    const px = Math.floor(Math.min((W * 1.9) / longest, (H * 0.8) / lines.length));
    wg.font = `900 ${px}px 'Sofia Sans Extra Condensed Variable', 'Arial Narrow', Impact, sans-serif`;
    lines.forEach((l, i) => wg.fillText(l, W / 2, H / 2 + (i - (lines.length - 1) / 2) * px * 0.92));
  };

  const heads = new Set<HTMLElement>();
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver((es) => es.forEach((e) => {
      const el = e.target as HTMLElement;
      if (e.isIntersecting) heads.add(el); else { heads.delete(el); el.classList.remove('tear'); }
    }));
    document.querySelectorAll<HTMLElement>('#main h1, #main h2').forEach((el) => io.observe(el));
  }

  let seen = 0, tear = 0, last = 0, running = false;
  const goal = () => { const max = root.scrollHeight - innerHeight; return max > 0 ? Math.min(1, Math.max(0, scrollY / max)) : 0; };
  let from = scrollY;

  const draw = (now: number) => {
    const dt = Math.min(50, now - last || 16);
    last = now;
    const g0 = goal();
    seen += (g0 - seen) * (1 - Math.exp(-dt / 160));
    // how hard you scroll, in screens a second; a jump link is not a scream
    const speed = Math.min(6, Math.abs(scrollY - from) / innerHeight / (dt / 1000));
    from = scrollY;
    tear += (Math.max(0, Math.min(1, (speed - 0.5) / 3.5)) - tear) * (1 - Math.exp(-dt / (speed > 0.5 ? 90 : 260)));

    g.clearRect(0, 0, W, H);
    // the wound opens in every part of the page, then nearly closes before the next lyric
    const part = Math.min(LYRICS.length - 0.001, seen * LYRICS.length);
    write(Math.floor(part));
    const open = Math.sin(Math.PI * (part % 1)) ** 1.2;
    const most = Math.min(W * 0.2, 46);
    const gap = (y: number) => seam[y].wide * most * (0.05 + 0.95 * open + 0.25 * tear);
    const slip = (y: number) => (tear > 0.02 ? Math.round((noise(Math.floor(y / 6) + Math.floor(seen * 300)) - 0.5) * tear * 18) : 0);
    const ink = light ? '0 0 0' : '244 240 234';

    // inside: the lyric, seen only through the opening
    g.fillStyle = `rgb(${ink} / ${light ? 0.13 : 0.16})`;
    for (let y = 0; y < H; y++) { const half = gap(y) / 2; if (half > 0.6) g.fillRect(Math.round(seam[y].x - half) + slip(y), y, Math.round(half * 2), 1); }
    g.globalCompositeOperation = 'destination-in';
    g.drawImage(words, 0, 0);
    // behind the letters it is darker than the page, deepest in the middle: that is what makes it a cut and not a drawing
    g.globalCompositeOperation = 'destination-over';
    for (let y = 0; y < H; y++) {
      const half = gap(y) / 2;
      if (half < 1) continue;
      for (const [k, a] of [[0.55, 1], [1, 0.6]]) { g.fillStyle = `rgb(0 0 0 / ${(light ? 0.09 : 0.55) * a})`; g.fillRect(Math.round(seam[y].x - half * k) + slip(y), y, Math.round(half * 2 * k), 1); }
    }
    g.globalCompositeOperation = 'source-over';

    // the lips of the cut: two broken hairlines, with a pixel torn loose here and there
    for (let y = 0; y < H; y++) {
      const c = seam[y], half = gap(y) / 2, at = slip(y);
      if (c.wide < 0.03) continue;
      if (c.left > 0.14) { g.fillStyle = `rgb(${ink} / ${0.14 + 0.3 * c.left * c.wide})`; g.fillRect(Math.round(c.x - half) + at, y, 1, 1); }
      if (c.right > 0.24) { g.fillStyle = `rgb(${ink} / ${0.1 + 0.24 * c.right * c.wide})`; g.fillRect(Math.round(c.x + half) + at, y, 1, 1); }
      if (c.left > 0.93) g.fillRect(Math.round(c.x - half - 2 - 9 * c.right * (open + tear)) + at, y, 1, 1);
    }
    // it leaks: a few thin threads run straight down and fade, each ends in one drop
    for (const l of leaks) {
      const grow = Math.max(0, Math.min(1, open * 1.5 - l.off * 0.5));
      const long = Math.round(H * l.reach * grow);
      if (long < 2) continue;
      const x = Math.round(seam[l.y].x + (l.side * gap(l.y)) / 2) + slip(l.y);
      for (let i = 0; i < long; i++) { if (noise(l.y + i * 3) < 0.18) continue; g.fillStyle = `rgb(${ink} / ${0.05 + 0.2 * (i / long)})`; g.fillRect(x, l.y + i, 1, 1); }
      g.fillStyle = `rgb(${ink} / 0.42)`;
      g.fillRect(x, l.y + long, 1, 2);
    }

    for (const el of heads) {
      if (tear > 0.02) { el.classList.add('tear'); el.style.setProperty('--tear', tear.toFixed(3)); } else if (el.classList.contains('tear')) el.classList.remove('tear');
    }
    if (tear > 0.004 || Math.abs(g0 - seen) > 0.0004) requestAnimationFrame(draw);
    else { running = false; last = 0; heads.forEach((el) => el.classList.remove('tear')); }
  };
  const wake = () => { if (!running && !quiet.matches && !document.hidden) { running = true; last = 0; requestAnimationFrame(draw); } };
  const theme = () => { light = root.dataset.theme ? root.dataset.theme === 'light' : false; wake(); };

  addEventListener('scroll', wake, { passive: true });
  addEventListener('resize', () => { size(); wake(); }, { passive: true });
  new MutationObserver(theme).observe(root, { attributes: true, attributeFilter: ['data-theme'] });
  quiet.addEventListener('change', () => { canvas.hidden = quiet.matches; heads.forEach((el) => el.classList.remove('tear')); });
  size();
  theme();
}

export {};
