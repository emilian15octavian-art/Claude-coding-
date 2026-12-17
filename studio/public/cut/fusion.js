// DaVinci Resolve Fusion title analyser (.setting macros, as packed in .drfx / "Plugin Titles.zip").
// Fusion titles can't run outside Resolve, so we read WHAT each title animates (its BezierSpline
// keyframes and PolyPath motion paths) and rebuild the same motion with our own canvas renderer:
// a slide keeps its direction, a background bar that grows stays a wipe bar, 45 flickering Level
// keys stay a glitch. Text, fonts and colours become editable defaults (brand look by default).
// Pure functions: used by the phone (import from Drive/phone files) and the PC worker (registry).

const num = (s) => (s === undefined ? NaN : +s);

/** Keyframe frame numbers of every BezierSpline, by spline name. */
function splines(text) {
  const out = {};
  const re = /\n\s*([A-Za-z0-9_]+)\s*=\s*BezierSpline\s*\{[\s\S]*?KeyFrames\s*=\s*\{([\s\S]*?)\n\s*\}\s*\n/g;
  for (const m of text.matchAll(re)) {
    const frames = [...m[2].matchAll(/\[(-?[0-9.]+)\]\s*=\s*\{\s*(-?[0-9.e-]+)/g)].map((k) => ({ f: +k[1], v: +k[2] }));
    if (frames.length) out[m[1]] = frames;
  }
  return out;
}

/** Motion paths: first and last point of each PolyPath (the slide direction). */
function paths(text) {
  const out = [];
  for (const m of text.matchAll(/PolyPath\s*\{[\s\S]*?Points\s*=\s*\{([\s\S]*?)\n\s*\}/g)) {
    const pts = [...m[1].matchAll(/X\s*=\s*(-?[0-9.e-]+),\s*Y\s*=\s*(-?[0-9.e-]+)/g)].map((p) => [+p[1], +p[2]]);
    if (pts.length >= 2) out.push({ dx: pts.at(-1)[0] - pts[0][0], dy: pts.at(-1)[1] - pts[0][1] });
  }
  return out;
}

const rgb = (r, g, b) => `#${[r, g, b].map((v) => Math.round(Math.max(0, Math.min(1, v)) * 255).toString(16).padStart(2, '0')).join('')}`;

/** Analyse one .setting file. Returns a motion recipe (all fields plain JSON). */
export function analyseFusion(text, file = 'title.setting') {
  const name = String(file).split(/[\\/]/).pop().replace(/\.setting$/i, '');
  const fonts = [...new Set([...text.matchAll(/Font\s*=\s*Input\s*\{\s*Value\s*=\s*"([^"]+)"/g)].map((m) => m[1]))];
  const lines = [...text.matchAll(/StyledText\s*=\s*Input\s*\{\s*Value\s*=\s*"([^"]*)"/g)].map((m) => m[1].replace(/\\n/g, '\n').trim()).filter(Boolean).slice(0, 2);
  const sp = splines(text); const keys = Object.keys(sp);
  const has = (re) => keys.filter((k) => re.test(k));
  const globalOut = num(text.match(/GlobalOut\s*=\s*Input\s*\{\s*Value\s*=\s*([0-9.]+)/)?.[1]);
  const allFrames = Object.values(sp).flat().map((k) => k.f);
  const end = Number.isFinite(globalOut) ? globalOut : Math.max(150, ...allFrames);
  const firstHalf = allFrames.filter((f) => f > 0 && f <= end / 2), secondHalf = allFrames.filter((f) => f > end / 2);
  const fps = 30;
  const inSec = firstHalf.length ? Math.min(2, Math.max(...firstHalf) / fps) : 0.5;
  const outSec = secondHalf.length ? Math.min(2, (end - Math.min(...secondHalf)) / fps) : 0.4;
  const mv = paths(text); const big = mv.reduce((b, p) => (Math.hypot(p.dx, p.dy) > Math.hypot(b.dx, b.dy) ? p : b), { dx: 0, dy: 0 });
  const levelKeys = has(/Level$/).reduce((a, k) => a + sp[k].length, 0);
  const motion = {
    move: Math.hypot(big.dx, big.dy) > 0.02 ? { dx: +big.dx.toFixed(3), dy: +big.dy.toFixed(3) } : null,
    scale: has(/(^|[^a-z])Size$|XSize|YSize/).length > 0,
    fade: has(/Opacity|Blend/).length > 0 || (levelKeys > 0 && levelKeys < 20),
    rotate: has(/(^|_)Angle$|AngleZ/).length > 0,
    flip3d: has(/LayoutAngle[XY]|AngleX|AngleY/).length > 0,
    spread: has(/CharacterSpacing/).length > 0,
    bar: has(/^Background.*(Width|Height)$|^(Width|Height)$|Rectangle.*(Width|Height)/).length > 0 || /Background\d*\s*=\s*Background/.test(text) && has(/Width|Height/).length > 0,
    ellipse: has(/Ellipse/).length > 0,
    glow: /=\s*Glow\s*\{/.test(text),
    grain: /=\s*FilmGrain\s*\{/.test(text),
    glitch: /PrismBlur|MosaicBlur|Duplicate/.test(text) || levelKeys >= 20,
    vslide: has(/LineSpacing|VAnchor/).length > 0,
    typeOn: has(/WriteOn|(^|_)Start$|(^|_)End$/).length > 0,
    border: has(/BorderWidth|Solid|Length/).length > 0,
  };
  const textBlock = text.match(/TextPlus\s*\{[\s\S]*?Inputs\s*=\s*\{([\s\S]*?)\n\t{5}\}/)?.[1] || '';
  const tr = num(textBlock.match(/Red1\s*=\s*Input\s*\{\s*Value\s*=\s*([0-9.]+)/)?.[1]), tg = num(textBlock.match(/Green1\s*=\s*Input\s*\{\s*Value\s*=\s*([0-9.]+)/)?.[1]), tb = num(textBlock.match(/Blue1\s*=\s*Input\s*\{\s*Value\s*=\s*([0-9.]+)/)?.[1]);
  const color = [tr, tg, tb].some(Number.isFinite) ? rgb(Number.isFinite(tr) ? tr : 1, Number.isFinite(tg) ? tg : 1, Number.isFinite(tb) ? tb : 1) : '#ffffff';
  const bl = /blink/i.test(lines.join(' ') + name) || (levelKeys >= 8 && levelKeys < 20 && !motion.move);
  return { name, fonts, lines, durSec: +(end / fps).toFixed(2), inSec: +inSec.toFixed(2), outSec: +outSec.toFixed(2), motion: { ...motion, blink: bl }, color, splines: keys.length };
}

/** Turn a recipe into our text-item animation ("pro" title). Brand colours unless keepColors. */
export function recipeToTitle(r, { keepColors = false } = {}) {
  const m = r.motion; let inA = 'fade', loop = 'none';
  if (m.glitch) inA = 'glitch';
  else if (m.typeOn) inA = 'type';
  else if (m.spread) inA = 'spread';
  else if (m.flip3d) inA = 'flip';
  else if (m.rotate) inA = 'rotate';
  else if (m.ellipse) inA = 'circle';
  else if (m.bar && m.move) inA = 'wipe';
  else if (m.move) inA = Math.abs(m.move.dx) >= Math.abs(m.move.dy) ? (m.move.dx > 0 ? 'slide-right' : 'slide-left') : (m.move.dy > 0 ? 'slide-up' : 'slide-down');
  else if (m.vslide) inA = 'slide-up';
  else if (m.scale) inA = 'pop';
  else if (m.bar) inA = 'wipe';
  if (m.blink) loop = 'blink';
  if (m.glow) loop = loop === 'none' ? 'glow' : loop;
  const bar = m.ellipse ? 'circle' : m.border ? 'frame' : m.bar ? (m.move && Math.abs(m.move.dy) > Math.abs(m.move.dx) ? 'side' : 'wipe') : 'none';
  const font = /arial black|impact|heavy/i.test(r.fonts.join(' ')) ? 'Anton' : 'Montserrat';
  return {
    pro: { bar, inSec: Math.max(0.25, Math.min(1.2, r.inSec)), outSec: Math.max(0.2, Math.min(0.8, r.outSec)), grain: !!m.grain, from: r.name },
    anim: { in: inA, out: m.glitch ? 'glitch' : inA.startsWith('slide') || inA === 'wipe' ? 'wipe' : 'fade', loop },
    style: 'pro', custom: keepColors ? { font, color: r.color } : { font },
    text: r.lines[0] || 'TITLE', sub: r.lines[1] || '',
  };
}

/** Index a whole pack: [{file, text}] -> recipes (skips non-.setting entries and broken files). */
export function analysePack(files) {
  const out = [];
  for (const f of files) {
    if (!/\.setting$/i.test(f.file || f.name || '')) continue;
    try { out.push(analyseFusion(f.text, f.file || f.name)); } catch { /* not a Fusion macro: skipped */ }
  }
  return out.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
}
