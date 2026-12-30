import { logoKey } from './brand.js';
import { drawLayer, needsGpu } from './pip.js';
// Text + sticker layer, drawn on a 2D canvas over the GPU frame (preview and export share it).
// Styles default to the Bleeding Debts 316 look: Nunito Black, white/red/gold, logo bottom right.

export const FONTS = [
  { id: 'Nunito', file: 'brand/Nunito-Black.ttf', weight: 900, brand: true },
  { id: 'Anton', file: 'build/fonts/anton-latin-400-normal.woff2' },
  { id: 'Bebas Neue', file: 'build/fonts/bebas-neue-latin-400-normal.woff2' },
  { id: 'Oswald', file: 'build/fonts/oswald-latin-700-normal.woff2', weight: 700 },
  { id: 'Montserrat', file: 'build/fonts/montserrat-latin-800-normal.woff2', weight: 800 },
  { id: 'Russo One', file: 'build/fonts/russo-one-latin-400-normal.woff2' },
  { id: 'Bangers', file: 'build/fonts/bangers-latin-400-normal.woff2' },
  { id: 'Permanent Marker', file: 'build/fonts/permanent-marker-latin-400-normal.woff2' },
  { id: 'Playfair Display', file: 'build/fonts/playfair-display-latin-700-italic.woff2', weight: 700, style: 'italic' },
  { id: 'Roboto Mono', file: 'build/fonts/roboto-mono-latin-700-normal.woff2', weight: 700 },
  { id: 'Pacifico', file: 'build/fonts/pacifico-latin-400-normal.woff2' },
  { id: 'Creepster', file: 'build/fonts/creepster-latin-400-normal.woff2' },
  { id: 'UnifrakturCook', file: 'build/fonts/unifrakturcook-latin-700-normal.woff2', weight: 700 },
];
export async function loadFonts(base = '') {
  await Promise.all(FONTS.map(async (f) => {
    try { const ff = new FontFace(f.id, `url(${base}${f.file})`, { weight: String(f.weight || 400), style: f.style || 'normal' }); await ff.load(); document.fonts.add(ff); } catch { /* falls back to Nunito/system */ }
  }));
}

const RED = '#e5383b', GOLD = '#ffd166';
// size = fraction of frame height
export const STYLES = {
  hook: { name: 'BD316 Hook', font: 'Nunito', size: 0.055, color: '#ffffff', box: RED, boxPad: 0.35, upper: true },
  title: { name: 'Big Title', font: 'Anton', size: 0.085, color: GOLD, stroke: '#000000', strokeW: 0.08, shadow: true, upper: true },
  caption: { name: 'Caption', font: 'Nunito', size: 0.042, color: '#ffffff', stroke: '#000000', strokeW: 0.16 },
  lyric: { name: 'Gold Lyrics', font: 'Nunito', size: 0.05, color: '#ffffff', active: GOLD, stroke: '#000000', strokeW: 0.16, upper: false },
  subtitle: { name: 'Subtitle', font: 'Nunito', size: 0.034, color: '#ffffff', box: 'rgba(0,0,0,0.55)', boxPad: 0.3 },
  glitch: { name: 'Glitch', font: 'Russo One', size: 0.07, color: '#ffffff', glitch: true, upper: true },
  verse: { name: 'Verse', font: 'Playfair Display', size: 0.05, color: GOLD, shadow: true },
  lower: { name: 'Lower Third', font: 'Montserrat', size: 0.036, color: '#ffffff', bar: RED, upper: true },
  stamp: { name: 'REC Stamp', font: 'Roboto Mono', size: 0.03, color: RED, upper: true },
  bubble: { name: 'Comment Bubble', font: 'Nunito', size: 0.036, color: '#111111', box: '#ffffff', boxPad: 0.5, round: true },
  neon: { name: 'Neon', font: 'Bebas Neue', size: 0.08, color: '#ffffff', glow: '#00e5ff', upper: true },
  marker: { name: 'Marker', font: 'Permanent Marker', size: 0.06, color: '#ffffff', stroke: RED, strokeW: 0.06 },
  metal: { name: 'Metal Gothic', font: 'UnifrakturCook', size: 0.08, color: '#ffffff', stroke: RED, strokeW: 0.05, shadow: true },
  horror: { name: 'Horror', font: 'Creepster', size: 0.08, color: RED, stroke: '#000000', strokeW: 0.05 },
  // Measured from the official BD316 videos: thin yellow italic title card, small yellow italic
  // lyric line at the bottom, white bold launch hooks, scrolling site line.
  'bd-title': { name: 'BD316 Title Card', font: 'Helvetica Neue', weight: 300, style: 'italic', size: 0.055, color: '#f2e85c' },
  'bd-lyric': { name: 'BD316 Lyric Line', font: 'Helvetica Neue', weight: 400, style: 'italic', size: 0.03, color: '#f2e85c', shadow: true },
  'bd-hook': { name: 'BD316 Launch Hook', font: 'Nunito', size: 0.042, color: '#ffffff', shadow: true },
  marquee: { name: 'Scrolling Line', font: 'Nunito', size: 0.034, color: '#ffffff', shadow: true, upper: false },
  comic: { name: 'Comic', font: 'Bangers', size: 0.075, color: GOLD, stroke: '#000000', strokeW: 0.12, upper: true },
  // Pro titles: motion rebuilt from Dip's DaVinci "Plugin Titles" pack (fusion.js); brand colours
  pro: { name: 'Pro Title', font: 'Montserrat', size: 0.062, color: '#ffffff', accent: RED, subColor: GOLD, upper: true, shadow: true },
};
export const TEXT_ANIMS = { in: ['none', 'fade', 'pop', 'slide-up', 'slide-down', 'slide-left', 'slide-right', 'zoom', 'type', 'words', 'bounce', 'glitch', 'blur', 'spread', 'flip', 'rotate', 'wipe', 'circle', 'letters', 'wave', 'scramble', 'drop', 'elastic', 'cascade', 'neon-on', 'rise-blur', 'zoom-letters', 'swing'], out: ['none', 'fade', 'pop', 'slide-up', 'slide-down', 'zoom', 'wipe', 'glitch', 'letters-out', 'scatter', 'blur-out', 'fall'], loop: ['none', 'pulse', 'beat', 'shake', 'float', 'flicker', 'blink', 'glow', 'marquee', 'wave', 'jitter', 'rainbow', 'bounce-letters', 'beat-letters'] };
/** Animations drawn letter by letter (kinetic typography). */
export const LETTER_ANIMS = new Set(['letters', 'wave', 'scramble', 'drop', 'elastic', 'cascade', 'neon-on', 'rise-blur', 'zoom-letters', 'swing', 'letters-out', 'scatter', 'fall', 'jitter', 'rainbow', 'bounce-letters', 'beat-letters']);
export const PRO_BARS = ['none', 'wipe', 'side', 'frame', 'circle'];

/** Keyframes (v9): item.kf = [{t (seconds from item start), ease?, ...some of x, y, scale, rot, opacity, size}].
 *  Each property is its own lane: it eases only between the keys that set it, so a key that only fades
 *  does not freeze the position. Every key carries its own ease into the next key. */
export const EASES = {
  smooth: (u) => u * u * (3 - 2 * u), linear: (u) => u, in: (u) => u * u * u, out: (u) => 1 - (1 - u) ** 3,
  inout: (u) => (u < 0.5 ? 4 * u * u * u : 1 - (-2 * u + 2) ** 3 / 2), back: (u) => 1 + 2.70158 * (u - 1) ** 3 + 1.70158 * (u - 1) ** 2,
  bounce: (u) => { const n = 7.5625, d = 2.75; if (u < 1 / d) return n * u * u; if (u < 2 / d) return n * (u -= 1.5 / d) * u + 0.75; if (u < 2.5 / d) return n * (u -= 2.25 / d) * u + 0.9375; return n * (u -= 2.625 / d) * u + 0.984375; },
  elastic: (u) => (u === 0 || u === 1 ? u : 2 ** (-10 * u) * Math.sin((u * 10 - 0.75) * ((2 * Math.PI) / 3)) + 1), hold: () => 0,
};
export const EASE_NAMES = { smooth: 'Smooth', linear: 'Linear', in: 'Ease in', out: 'Ease out', inout: 'Ease in-out', back: 'Overshoot', bounce: 'Bounce', elastic: 'Elastic', hold: 'Hold (jump)' };
export const KF_PROPS = ['x', 'y', 'scale', 'rot', 'opacity', 'size'];
export function keyed(item, t) {
  const k = item.kf; if (!k?.length) return item;
  const local = t - (item.start || 0); const ks = [...k].sort((a, b) => a.t - b.t); const out = { ...item };
  for (const f of KF_PROPS) {
    const lane = ks.filter((q) => q[f] !== undefined); if (!lane.length) continue;
    let a = lane[0], b = lane.at(-1);
    if (local <= a.t) { out[f] = a[f]; continue; } if (local >= b.t) { out[f] = b[f]; continue; }
    for (let i = 0; i < lane.length - 1; i++) if (local >= lane[i].t && local <= lane[i + 1].t) { a = lane[i]; b = lane[i + 1]; break; }
    const u = (EASES[a.ease] || EASES.smooth)((local - a.t) / Math.max(1e-6, b.t - a.t)); out[f] = a[f] + (b[f] - a[f]) * u;
  }
  return out;
}

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const easeOut = (t) => 1 - (1 - t) ** 3;
const back = (t) => 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2;

export function styleOf(t) { return { ...STYLES.caption, ...(STYLES[t.style] || {}), ...(t.custom || {}) }; }

function wrap(ctx, text, maxW) {
  const lines = [];
  for (const para of String(text).split('\n')) {
    let line = '';
    for (const w of para.split(/\s+/)) { const tryL = line ? `${line} ${w}` : w; if (ctx.measureText(tryL).width > maxW && line) { lines.push(line); line = w; } else line = tryL; }
    lines.push(line);
  }
  return lines;
}

/** Draw one text item at time t. Returns its bounding box (px) for hit-testing. */
export function drawText(ctx, W, H, item0, t, beats = []) {
  const item = keyed(item0, t);
  const st = styleOf(item); const local = t - item.start, dur = item.end - item.start;
  if (local < 0 || local > dur) return null;
  const pro = item.pro || null; const a = item.anim || {}; const inS = a.inSec || pro?.inSec || 0.35, outS = a.outSec || pro?.outSec || 0.3; const kin = clamp(local / inS, 0, 1), kout = clamp((dur - local) / outS, 0, 1);
  let alpha = item.opacity ?? 1, sc = item.scale || 1, dx = 0, dy = 0, rot = item.rot || 0, visibleChars = Infinity, wordsShown = Infinity, blur = 0;
  const inA = a.in || 'none', outA = a.out || 'none';
  if (inA === 'fade') alpha *= easeOut(kin);
  if (inA === 'pop') sc *= kin < 1 ? back(kin) : 1;
  if (inA === 'zoom') { sc *= 0.3 + 0.7 * easeOut(kin); alpha *= kin; }
  if (inA === 'slide-up') { dy += (1 - easeOut(kin)) * 0.08 * H; alpha *= kin; }
  if (inA === 'slide-down') { dy -= (1 - easeOut(kin)) * 0.08 * H; alpha *= kin; }
  if (inA === 'bounce') sc *= kin < 1 ? 1 + Math.sin(kin * Math.PI * 3) * (1 - kin) * 0.4 : 1;
  if (inA === 'blur') { blur = (1 - kin) * 12; alpha *= kin; }
  if (inA === 'slide-left') { dx += (1 - easeOut(kin)) * 0.25 * W; alpha *= Math.min(1, kin * 2); }
  if (inA === 'slide-right') { dx -= (1 - easeOut(kin)) * 0.25 * W; alpha *= Math.min(1, kin * 2); }
  let spacing = 0, flipY = 1, reveal = 1, circle = 1;
  if (inA === 'spread') { spacing = (1 - easeOut(kin)) * 0.6; alpha *= kin; }
  if (inA === 'flip') flipY = Math.max(0.02, Math.sin(easeOut(kin) * Math.PI / 2));
  if (inA === 'rotate') { rot += (1 - easeOut(kin)) * -90; sc *= 0.6 + 0.4 * easeOut(kin); alpha *= kin; }
  if (inA === 'wipe') reveal = easeOut(kin);
  if (inA === 'circle') circle = easeOut(kin);
  if (inA === 'type') visibleChars = Math.floor(clamp(local / Math.max(0.4, Math.min(dur * 0.6, String(item.text).length * 0.045)), 0, 1) * String(item.text).length);
  // item.wt: real word start times (s, from the line start) from lyric detection / alignment
  const wt = Array.isArray(item.wt) && item.wt.length ? item.wt : null; const wordAt = wt ? Math.max(0, wt.filter((x) => x <= local + 0.02).length - 1) : -1;
  if (inA === 'words') { const n = String(item.text).split(/\s+/).length; wordsShown = wt ? wordAt + 1 : Math.floor(clamp(local / Math.max(0.3, dur * 0.8), 0, 1) * n) + 1; }
  if (outA === 'fade') alpha *= kout;
  if (outA === 'pop' || outA === 'zoom') sc *= 0.5 + 0.5 * kout;
  if (outA === 'slide-up') dy -= (1 - kout) * 0.08 * H;
  if (outA === 'slide-down') dy += (1 - kout) * 0.08 * H;
  if (outA === 'wipe') reveal = Math.min(reveal, easeOut(kout));
  if (outA === 'blur-out') { blur = Math.max(blur, (1 - kout) * 14); alpha *= kout; }
  if (outA === 'glitch' && kout < 1) { dx += (((local * 977) % 1) - 0.5) * 0.04 * W * (1 - kout); alpha *= kout > 0.2 ? 1 : kout * 5; }
  const loop = a.loop || 'none';
  if (loop === 'pulse') sc *= 1 + 0.04 * Math.sin(local * 6);
  if (loop === 'float') dy += Math.sin(local * 2) * 0.006 * H;
  if (loop === 'shake') { dx += Math.sin(local * 60) * 0.004 * W; dy += Math.cos(local * 47) * 0.004 * H; }
  if (loop === 'marquee') dx += W * (0.75 - ((local * 0.22) % 1.5));
  if (loop === 'flicker') alpha *= Math.sin(local * 40) > -0.6 ? 1 : 0.3;
  if (loop === 'blink' && kin >= 1) alpha *= Math.floor(local * 2.5) % 2 ? 0.25 : 1;
  if (loop === 'beat' && beats.length) { const last = beats.filter((b) => b <= t).at(-1); if (last !== undefined) sc *= 1 + 0.08 * Math.max(0, 1 - (t - last) / 0.18); }
  if (inA === 'glitch' && kin < 1) { dx += (((local * 1543) % 1) - 0.5) * 0.04 * W * (1 - kin); alpha *= Math.floor(local * 24) % 3 ? 1 : 0.35; }
  if (alpha <= 0.01) return null;

  const fs = Math.round(st.size * H * (item.size || 1));
  ctx.save();
  ctx.font = `${st.style || ''} ${st.weight || 900} ${fs}px "${st.font}", Nunito, sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.globalAlpha = alpha;
  if (blur) ctx.filter = `blur(${blur}px)`;
  if (spacing && 'letterSpacing' in ctx) ctx.letterSpacing = `${(spacing * fs).toFixed(1)}px`;
  const gl = loop === 'glow' ? (st.accent || '#e5383b') : null;
  const raw = st.upper ? String(item.text).toUpperCase() : String(item.text);
  const lines = loop === 'marquee' ? [raw] : wrap(ctx, raw.slice(0, visibleChars), W * (item.maxW || 0.86) / Math.max(0.2, item.scale || 1));
  const lh = fs * 1.18, bh = lines.length * lh, bw = Math.max(...lines.map((l) => ctx.measureText(l).width), 1);
  const cx = item.x * W + dx, cy = item.y * H + dy;
  ctx.translate(cx, cy); ctx.rotate((rot * Math.PI) / 180); ctx.scale(sc, sc * flipY);
  const pad = (st.boxPad || 0) * fs;
  const sub = item.sub ? String(st.upper ? item.sub.toUpperCase() : item.sub) : ''; const sfs = fs * 0.46;
  if (pro) drawProBar(ctx, pro.bar, st, bw, bh, fs, sub ? sfs * 1.5 : 0, kin, kout, local);
  if (reveal < 1) { ctx.beginPath(); ctx.rect(-bw / 2 - fs, -bh / 2 - fs, (bw + fs * 2) * reveal, bh + fs * 2 + (sub ? sfs * 2 : 0)); ctx.clip(); }
  if (circle < 1) { ctx.beginPath(); ctx.arc(0, 0, Math.max(1, circle * Math.hypot(bw, bh) * 0.6), 0, Math.PI * 2); ctx.clip(); }
  if (gl) { st.glow = gl; }
  if (st.box && st.box !== 'none') { ctx.fillStyle = st.box; roundRect(ctx, -bw / 2 - pad, -bh / 2 - pad * 0.7, bw + pad * 2, bh + pad * 1.4, st.round ? fs * 0.6 : fs * 0.18); ctx.fill(); }
  if (st.bar) { ctx.fillStyle = st.bar; ctx.fillRect(-bw / 2 - fs * 0.6, -bh / 2 - fs * 0.2, fs * 0.22, bh + fs * 0.4); }
  let wordIdx = 0; let charBase = 0;
  const perL = LETTER_ANIMS.has(inA) || LETTER_ANIMS.has(outA) || LETTER_ANIMS.has(loop);
  let beatK = 0; if (beats.length) { const last = beats.filter((b) => b <= t).at(-1); if (last !== undefined) beatK = Math.max(0, 1 - (t - last) / 0.2); }
  const activeWord = st.active ? (wt ? wordAt : Math.floor(clamp(local / Math.max(0.3, dur * 0.85), 0, 0.999) * raw.split(/\s+/).length)) : -1;
  lines.forEach((ln, li) => {
    const y = -bh / 2 + lh * (li + 0.5);
    if (wordsShown !== Infinity || activeWord >= 0) {
      const words = ln.split(' '); let x = -ctx.measureText(ln).width / 2;
      for (const w of words) {
        const ww = ctx.measureText(w + ' ').width;
        if (wordIdx < wordsShown) drawGlyphs(ctx, st, w, x + ctx.measureText(w).width / 2, y, fs, wordIdx === activeWord ? st.active : null);
        x += ww; wordIdx++;
      }
    } else if (perL) { charBase = drawLetters(ctx, st, ln, y, fs, { inA, outA, loop, local, dur, inS, outS, base: charBase, total: raw.length, beatK, H }); }
    else drawGlyphs(ctx, st, ln, 0, y, fs, null);
  });
  if (sub) {
    const kd = clamp((local - inS * 0.4) / inS, 0, 1); ctx.globalAlpha = alpha * easeOut(kd);
    ctx.font = `${st.style || ''} 700 ${Math.round(sfs)}px "${st.font}", Nunito, sans-serif`; if ('letterSpacing' in ctx) ctx.letterSpacing = `${(sfs * 0.18).toFixed(1)}px`;
    drawGlyphs(ctx, { ...st, color: st.subColor || st.color, stroke: null, glow: null }, sub, 0, bh / 2 + sfs * 0.95 + (1 - easeOut(kd)) * sfs, sfs, null);
  }
  ctx.restore();
  // hit box at the RESTING size and place, so text is tappable even while it pops/zooms/slides in (v9)
  const rs = Math.max(sc, (item.scale || 1) * 0.6), rx = item.x * W, ry = item.y * H;
  const hw = Math.max(22, (bw / 2 + pad + fs * 0.2) * rs), hh = Math.max(22, (bh / 2 + pad + fs * 0.1) * rs), sh = sub ? sfs * 2.2 * rs : 0;
  return { x: rx - hw, y: ry - hh, w: hw * 2, h: hh * 2 + sh, cx: rx, cy: ry };
}
const GL = '!#$%&*+0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ?';
/** Kinetic typography: each letter gets its own timing (stagger), offset, scale, rotation and alpha. */
function drawLetters(ctx, st, ln, y, fs, o) {
  const chars = [...ln]; const total = Math.max(1, o.total); const w = ctx.measureText(ln).width; let x = -w / 2;
  const stagger = Math.min(0.06, (o.inS * 1.6) / total), each = Math.max(0.12, o.inS);
  chars.forEach((ch, j) => {
    const i = o.base + j; const cw = ctx.measureText(ch).width;
    const pi = clamp((o.local - i * stagger) / each, 0, 1), po = clamp((o.dur - o.local - (total - i) * Math.min(0.04, o.outS / total)) / Math.max(0.1, o.outS), 0, 1);
    let a = 1, dx = 0, dy = 0, sc = 1, r = 0, glyph = ch, color = null, bl = 0;
    switch (o.inA) {
      case 'letters': sc = pi < 1 ? back(pi) : 1; a = Math.min(1, pi * 3); break;
      case 'wave': dy = (1 - easeOut(pi)) * fs * 0.9; a = pi; break;
      case 'scramble': if (pi < 1 && ch !== ' ') glyph = GL[Math.floor((o.local * 30 + i * 7) % GL.length)]; a = Math.min(1, 0.4 + pi); break;
      case 'drop': { const e = pi < 1 ? 1 - Math.abs(Math.cos(pi * Math.PI * 1.5)) * (1 - pi) : 1; dy = -(1 - e) * fs * 2.2 * (pi < 0.35 ? 1 : 0.4); a = Math.min(1, pi * 4); break; }
      case 'elastic': sc = pi < 1 ? 1 + Math.sin(pi * Math.PI * 4) * (1 - pi) * 0.6 : 1; a = Math.min(1, pi * 4); break;
      case 'cascade': r = (1 - easeOut(pi)) * -70; dy = (1 - easeOut(pi)) * -fs * 0.6; a = pi; break;
      case 'neon-on': a = pi >= 1 ? 1 : ((Math.floor(o.local * 40 + i * 13) % 5) > 1 ? pi : 0.05); break;
      case 'rise-blur': dy = (1 - easeOut(pi)) * fs * 0.5; a = pi; bl = (1 - pi) * 8; break;
      case 'zoom-letters': sc = 3 - 2 * easeOut(pi); a = pi; break;
      case 'swing': r = (1 - easeOut(pi)) * 90 * (j % 2 ? 1 : -1); a = pi; break;
      default: break;
    }
    switch (o.outA) {
      case 'letters-out': sc *= po; a *= po; break;
      case 'scatter': dx += (1 - po) * ((i * 7919) % 200 - 100) / 100 * fs * 3; dy += (1 - po) * ((i * 104729) % 200 - 100) / 100 * fs * 3; r += (1 - po) * 180; a *= po; break;
      case 'fall': dy += (1 - po) ** 2 * o.H * 0.4; r += (1 - po) * 40 * (j % 2 ? 1 : -1); a *= po; break;
      default: break;
    }
    switch (o.loop) {
      case 'wave': dy += Math.sin(o.local * 6 - i * 0.55) * fs * 0.12; break;
      case 'jitter': dx += (((Math.floor(o.local * 12) * 31 + i * 17) % 7) - 3) * fs * 0.012; dy += (((Math.floor(o.local * 12) * 13 + i * 29) % 7) - 3) * fs * 0.012; break;
      case 'rainbow': color = `hsl(${(i * 24 + o.local * 120) % 360} 90% 60%)`; break;
      case 'bounce-letters': dy -= Math.max(0, Math.sin(o.local * 8 - i * 0.7)) * fs * 0.18; break;
      case 'beat-letters': sc *= 1 + o.beatK * 0.35 * ((i % 3) === 0 ? 1 : 0.4); dy -= o.beatK * fs * 0.08 * (j % 2 ? 1 : -1); break;
      default: break;
    }
    if (a > 0.01 && ch !== ' ') {
      ctx.save(); ctx.globalAlpha *= a; if (bl) ctx.filter = `blur(${bl.toFixed(1)}px)`;
      ctx.translate(x + cw / 2 + dx, y + dy); ctx.rotate((r * Math.PI) / 180); ctx.scale(sc, sc);
      drawGlyphs(ctx, color ? { ...st, color } : st, glyph, 0, 0, fs, null); ctx.restore();
    }
    x += cw;
  });
  return o.base + chars.length + 1;
}
function drawGlyphs(ctx, st, s, x, y, fs, activeColor) {
  if (st.glow) { ctx.shadowColor = st.glow; ctx.shadowBlur = fs * 0.5; }
  else if (st.shadow) { ctx.shadowColor = 'rgba(0,0,0,0.75)'; ctx.shadowBlur = fs * 0.25; ctx.shadowOffsetY = fs * 0.06; }
  if (st.stroke) { ctx.lineJoin = 'round'; ctx.lineWidth = Math.max(2, fs * (st.strokeW || 0.1)); ctx.strokeStyle = st.stroke; ctx.strokeText(s, x, y); }
  if (st.glitch) { ctx.fillStyle = 'rgba(0,229,255,0.8)'; ctx.fillText(s, x - fs * 0.05, y); ctx.fillStyle = 'rgba(229,56,59,0.85)'; ctx.fillText(s, x + fs * 0.05, y); }
  ctx.fillStyle = activeColor || st.color; ctx.fillText(s, x, y);
  ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
}
/** Animated accent behind a Pro title: wipe bar, side bar, frame or circle (from the Fusion pack). */
function drawProBar(ctx, bar, st, bw, bh, fs, subH, kin, kout, local) {
  if (!bar || bar === 'none') return;
  const k = easeOut(kin) * easeOut(kout), acc = st.accent || '#e5383b'; ctx.save(); ctx.shadowBlur = 0;
  const w = bw + fs * 0.9, h = bh + fs * 0.35 + subH;
  if (bar === 'wipe') { ctx.fillStyle = acc; ctx.globalAlpha *= 0.92; ctx.fillRect(-w / 2, -bh / 2 - fs * 0.18, w * k, h); }
  if (bar === 'side') { ctx.fillStyle = acc; ctx.fillRect(-w / 2 - fs * 0.25, -bh / 2 - fs * 0.18 + h * (1 - k), fs * 0.16, h * k); }
  if (bar === 'frame') { ctx.strokeStyle = acc; ctx.lineWidth = Math.max(2, fs * 0.07); const per = 2 * (w + h) * k; ctx.setLineDash([per, 4 * (w + h)]); ctx.strokeRect(-w / 2, -bh / 2 - fs * 0.18, w, h); }
  if (bar === 'circle') { ctx.strokeStyle = acc; ctx.lineWidth = Math.max(2, fs * 0.06); ctx.beginPath(); ctx.arc(0, subH / 2, Math.max(1, Math.max(w, h) * 0.62), -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * k + local * 0.4); ctx.stroke(); }
  ctx.restore();
}
function roundRect(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }

/** Draw a sticker (emoji, logo, or image media). images: Map id -> ImageBitmap/HTMLImageElement. */
export function drawSticker(ctx, W, H, s0, t, images, pip = null, beats = []) {
  if (t < s0.start || t > s0.end) return null;
  let s = keyed(s0, t);
  const a = s.anim || {}; const local = t - s.start, dur = s.end - s.start; let alpha = s.opacity ?? 1, sc = s.scale || 0.3, dx = 0, dy = 0, sx = 1, rotA = 0;
  const kin = clamp(local / (a.inSec || 0.35), 0, 1), kout = clamp((dur - local) / (a.outSec || 0.3), 0, 1), ei = easeOut(kin);
  switch (a.in || 'none') {
    case 'none': break;
    case 'pop': sc *= kin < 1 ? back(kin) : 1; break;
    case 'zoom': sc *= 0.3 + 0.7 * ei; alpha *= kin; break;
    case 'slide-up': dy += (1 - ei) * 0.1 * H; alpha *= kin; break;
    case 'slide-down': dy -= (1 - ei) * 0.1 * H; alpha *= kin; break;
    case 'slide-left': dx += (1 - ei) * 0.3 * W; alpha *= Math.min(1, kin * 2); break;
    case 'slide-right': dx -= (1 - ei) * 0.3 * W; alpha *= Math.min(1, kin * 2); break;
    case 'bounce': sc *= kin < 1 ? 1 + Math.sin(kin * Math.PI * 3) * (1 - kin) * 0.4 : 1; break;
    case 'rotate': rotA += (1 - ei) * -90; sc *= 0.6 + 0.4 * ei; alpha *= kin; break;
    case 'flip': sx = Math.max(0.02, Math.sin(ei * Math.PI / 2)); break;
    case 'glitch': if (kin < 1) { dx += (((local * 977) % 1) - 0.5) * 0.05 * W * (1 - kin); alpha *= kin > 0.3 ? 1 : 0.4; } break;
    default: alpha *= ei; // fade, blur, type, words, spread, wipe, circle read as a soft fade on a layer
  }
  switch (a.out || 'none') {
    case 'none': break;
    case 'pop': case 'zoom': sc *= 0.5 + 0.5 * kout; alpha *= kout; break;
    case 'slide-up': dy -= (1 - kout) * 0.1 * H; alpha *= kout; break;
    case 'slide-down': dy += (1 - kout) * 0.1 * H; alpha *= kout; break;
    case 'glitch': if (kout < 1) { dx += (((local * 977) % 1) - 0.5) * 0.05 * W * (1 - kout); alpha *= kout > 0.2 ? 1 : kout * 5; } break;
    default: alpha *= kout;
  }
  switch (a.loop || 'none') {
    case 'pulse': case 'glow': sc *= 1 + 0.05 * Math.sin(local * 6); break;
    case 'spin': rotA += local * 90; break;
    case 'float': case 'marquee': dy += Math.sin(local * 2) * 0.008 * H; break;
    case 'shake': dx += Math.sin(local * 60) * 0.004 * W; dy += Math.cos(local * 47) * 0.004 * H; break;
    case 'flicker': alpha *= Math.sin(local * 40) > -0.6 ? 1 : 0.3; break;
    case 'blink': if (kin >= 1) alpha *= Math.floor(local * 2.5) % 2 ? 0.25 : 1; break;
    case 'beat': if (beats.length) { const last = beats.filter((b) => b <= t).at(-1); if (last !== undefined) sc *= 1 + 0.08 * Math.max(0, 1 - (t - last) / 0.18); } break;
    default:
  }
  if (rotA) s = { ...s, rot: (s.rot || 0) + rotA };
  const size = sc * Math.min(W, H); const cx = s.x * W + dx, cy = s.y * H + dy;
  ctx.save(); ctx.globalAlpha = clamp(alpha, 0, 1); ctx.translate(cx, cy); ctx.rotate(((s.rot || 0) * Math.PI) / 180); if (sx !== 1) ctx.scale(sx, 1);
  let w = size, h = size;
  if (s.kind === 'emoji') { ctx.font = `${size}px "Noto Color Emoji", "Apple Color Emoji", sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(s.value, 0, size * 0.05); }
  else {
    const img = (s.kind === 'video' || needsGpu(s)) && pip ? pip(s, t) : images?.get(s.kind === 'logo' ? logoKey(s) : s.media);
    if (img) { const iw = img.videoWidth || img.width || 1, ih = img.videoHeight || img.height || 1; const ar = iw / ih; w = ar >= 1 ? size : size * ar; h = ar >= 1 ? size / ar : size; if (s.flip) ctx.scale(-1, 1); drawLayer(ctx, img, w, h, s); }
  }
  ctx.restore();
  return { x: cx - w / 2, y: cy - h / 2, w, h, cx, cy };
}

/** Draw all overlays at t; returns hit boxes keyed by item id. */
/** While an item is selected for editing it is shown at rest (after its in-animation, before its out),
 *  like CapCut: a just-added sticker or text can be grabbed at once instead of being 0 px wide. */
function restT(it, t) {
  if (t < it.start || t > it.end) return t; const a = it.anim || {}; const i0 = it.start + (a.in && a.in !== 'none' ? (a.inSec ?? 0.35) + 0.02 : 0), o0 = it.end - (a.out && a.out !== 'none' ? (a.outSec ?? 0.35) + 0.02 : 0);
  return i0 < o0 ? Math.min(Math.max(t, i0), o0) : t;
}
export function drawOverlays(ctx, W, H, p, t, images, { clear = false, skip = null, pip = null, still = null } = {}) {
  if (clear) ctx.clearRect(0, 0, W, H); const boxes = {};
  for (const s of p.stickers || []) { if (skip === s.id) continue; if (s.hidden) continue; const b = drawSticker(ctx, W, H, s, still === s.id ? restT(s, t) : t, images, pip, p.beats?.beats || []); if (b) boxes[s.id] = b; }
  for (const it of p.text || []) { if (skip === it.id) continue; const b = drawText(ctx, W, H, it, still === it.id ? restT(it, t) : t, p.beats?.beats || []); if (b) boxes[it.id] = b; }
  return boxes;
}
