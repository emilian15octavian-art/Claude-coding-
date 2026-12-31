/*
 * The page bleeds. Red pixel drips run down behind the page as you scroll, one of the band's real lyrics
 * shows through the blood, and headings tear apart when you scroll hard and heal when you stop.
 *
 * Rules it keeps (craft notes of Motionsites-AI/cinematic-scroll, MIT; own code):
 * one loop, eased scroll, scrolling back up plays it backwards, nothing over the text, one accent colour.
 * Costs nothing at rest: no frame is drawn unless something still moves. Off for reduced motion, data saver
 * and "calm" pages. Never flashes: the red only grows or shrinks, the tear eases in and out.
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

  const CELL = 5; // one drawn pixel is 5 screen pixels: that is what makes it digital, and cheap
  const words = document.createElement('canvas');
  const wg = words.getContext('2d')!;
  let W = 0, H = 0, light = false, verse = -1;
  let drips: { reach: number; lag: number; phase: number }[] = [];
  // the same page always bleeds the same way
  const noise = (n: number) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

  const size = () => {
    const w = Math.ceil(innerWidth / CELL), h = Math.ceil(innerHeight / CELL);
    if (w === W && Math.abs(h - H) < 24) return; // a phone's address bar must not restart the drawing
    W = canvas.width = words.width = w;
    H = canvas.height = words.height = h;
    drips = Array.from({ length: W }, (_, x) => {
      const clump = noise(Math.floor(x / 4)), fine = noise(x + 900);
      return { reach: 0.25 + 0.75 * (0.65 * clump + 0.35 * fine), lag: 0.35 + 0.65 * noise(x + 77), phase: noise(x + 5) * 6.28 };
    });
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
    // the wound opens in every part of the page, then closes a little before the next lyric
    const part = Math.min(LYRICS.length - 0.001, seen * LYRICS.length);
    write(Math.floor(part));
    const open = Math.sin(Math.PI * Math.min(1, (part % 1) * 1.02)) ** 0.8;
    const deep = Math.min(1.1, (0.08 + 0.92 * open) * Math.min(1, seen * 14) + tear * 0.18);

    g.fillStyle = light ? '#f6d3d5' : '#3d070b';
    for (let x = 0; x < W; x++) {
      const d = drips[x];
      const y = Math.round(H * deep * d.reach * (1 - 0.25 * d.lag * (1 - open)));
      g.fillRect(x, 0, 1, y);
    }
    // the lyric is a hole in the blood: you only read it where the page has bled far enough
    g.globalCompositeOperation = 'destination-out';
    const rows = 5;
    for (let y = 0; y < H; y += rows) {
      const slip = tear > 0.02 ? Math.round((noise(y + Math.floor(seen * 400)) - 0.5) * tear * 26) : 0;
      g.drawImage(words, 0, y, W, rows, slip, y, W, rows);
    }
    g.globalCompositeOperation = 'source-over';
    // drops at the tips, and pixels breaking off below them: dark at rest so small text stays easy to read, bright while it screams
    for (let x = 0; x < W; x++) {
      const d = drips[x];
      const y = Math.round(H * deep * d.reach * (1 - 0.25 * d.lag * (1 - open)));
      if (y < 3) continue;
      g.fillStyle = light ? '#efb9bd' : '#7c0f15';
      g.fillRect(x, y - 2, 1, 2);
      if (d.lag > 0.82) { g.fillStyle = tear > 0.12 ? (light ? '#c1121f' : '#e5383b') : light ? '#e79aa0' : '#8d1218'; g.fillRect(x, y, 1, 1 + Math.round(3 * tear)); g.fillRect(x, y + 4 + Math.round(9 * tear + 3 * Math.sin(d.phase + seen * 60)), 1, 1); }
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
