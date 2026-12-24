// Text kit: ready-made text templates (style + animation + placement in one tap, like CapCut's
// text templates), platform safe zones drawn over the preview, and smart line breaks.

/** Areas each platform's own buttons cover on a vertical video (fractions of the frame). */
export const PLATFORM_UI = {
  tiktok: { name: 'TikTok', zones: [[0.86, 0.3, 1, 0.82], [0, 0.8, 1, 1], [0, 0, 1, 0.07]] },
  reels: { name: 'Reels', zones: [[0.85, 0.42, 1, 0.86], [0, 0.82, 1, 1], [0, 0, 1, 0.06]] },
  shorts: { name: 'Shorts', zones: [[0.84, 0.38, 1, 0.84], [0, 0.84, 1, 1], [0, 0, 1, 0.08]] },
};
export const SAFE_BOX = (aspect) => (aspect === '9:16' ? { x0: 0.06, x1: 0.86, y0: 0.08, y1: 0.8 } : { x0: 0.04, x1: 0.96, y0: 0.05, y1: 0.95 });

/** Draw the safe-zone guide (preview only, never exported). */
export function drawSafeZones(ctx, W, H, aspect, platform = 'tiktok') {
  ctx.save();
  if (aspect === '9:16') {
    ctx.fillStyle = 'rgba(229,56,59,0.18)'; for (const [x0, y0, x1, y1] of PLATFORM_UI[platform]?.zones || []) ctx.fillRect(x0 * W, y0 * H, (x1 - x0) * W, (y1 - y0) * H);
  }
  const z = SAFE_BOX(aspect); ctx.setLineDash([8, 6]); ctx.strokeStyle = 'rgba(255,209,102,0.9)'; ctx.lineWidth = Math.max(1, W / 400);
  ctx.strokeRect(z.x0 * W, z.y0 * H, (z.x1 - z.x0) * W, (z.y1 - z.y0) * H);
  ctx.setLineDash([]); ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.beginPath();
  for (const f of [1 / 3, 2 / 3]) { ctx.moveTo(f * W, 0); ctx.lineTo(f * W, H); ctx.moveTo(0, f * H); ctx.lineTo(W, f * H); }
  ctx.stroke(); ctx.restore();
}

/** Text templates: one tap = text + style + in/out/loop animation + timing + place. */
export const TEXT_TEMPLATES = [
  // v7 kinetic typography (letter by letter)
  { id: 'k-wave', name: 'Kinetic wave', text: 'FEEL THE WAVE', style: 'title', y: 0.42, anim: { in: 'wave', out: 'letters-out', loop: 'wave', inSec: 0.5 }, len: 3 },
  { id: 'k-scramble', name: 'Hacker scramble', text: 'SYSTEM OVERRIDE', style: 'stamp', y: 0.3, anim: { in: 'scramble', out: 'glitch', loop: 'jitter', inSec: 0.8 }, len: 3 },
  { id: 'k-drop', name: 'Letters drop in', text: 'DROP', style: 'title', y: 0.45, anim: { in: 'drop', out: 'fall', loop: 'beat-letters', inSec: 0.6 }, len: 3 },
  { id: 'k-elastic', name: 'Elastic pop', text: 'NO WAY', style: 'hook', y: 0.35, anim: { in: 'elastic', out: 'letters-out', loop: 'bounce-letters', inSec: 0.5 }, len: 2.5 },
  { id: 'k-neon', name: 'Neon switch-on', text: 'OPEN TONIGHT', style: 'neon', y: 0.4, anim: { in: 'neon-on', out: 'fade', loop: 'flicker', inSec: 0.9 }, len: 3.5 },
  { id: 'k-cascade', name: 'Cascade', text: 'RISE UP', style: 'title', y: 0.45, anim: { in: 'cascade', out: 'scatter', loop: 'none', inSec: 0.6 }, len: 3 },
  { id: 'k-rise-blur', name: 'Cinematic rise', text: 'A FILM BY BLEEDING DEBTS 316', style: 'bd-title', y: 0.5, anim: { in: 'rise-blur', out: 'blur-out', loop: 'none', inSec: 1.2, outSec: 0.8 }, len: 4 },
  { id: 'k-zoom-letters', name: 'Letters slam', text: 'IMPACT', style: 'metal', y: 0.45, anim: { in: 'zoom-letters', out: 'scatter', loop: 'beat-letters', inSec: 0.4 }, len: 2.5 },
  { id: 'k-swing', name: 'Swing in', text: 'HELLO', style: 'comic', y: 0.4, anim: { in: 'swing', out: 'fall', loop: 'wave', inSec: 0.6 }, len: 2.5 },
  { id: 'k-rainbow', name: 'Rainbow wave', text: 'GOOD VIBES', style: 'title', y: 0.4, anim: { in: 'letters', out: 'letters-out', loop: 'rainbow', inSec: 0.5 }, len: 3 },
  { id: 'k-metal', name: 'Metal title', text: 'INSURREXION', style: 'metal', y: 0.45, anim: { in: 'scramble', out: 'scatter', loop: 'beat-letters', inSec: 0.7 }, len: 3 },
  { id: 'k-worship', name: 'Worship verse', text: 'HE IS RISEN', style: 'verse', y: 0.5, anim: { in: 'rise-blur', out: 'blur-out', loop: 'float', inSec: 1, outSec: 0.8 }, len: 4 },
  { id: 'k-horror', name: 'Horror jitter', text: 'DONT LOOK BACK', style: 'horror', y: 0.45, anim: { in: 'neon-on', out: 'glitch', loop: 'jitter', inSec: 0.6 }, len: 3 },
  { id: 'k-comic', name: 'Comic bounce', text: 'BOOM!', style: 'comic', y: 0.4, anim: { in: 'elastic', out: 'pop', loop: 'bounce-letters', inSec: 0.4 }, len: 2 },
  { id: 'k-countdown', name: 'Countdown', text: '3 2 1', style: 'title', y: 0.45, anim: { in: 'words', out: 'zoom', loop: 'beat', inSec: 0.3 }, len: 3 },
  { id: 'k-chapter', name: 'Chapter card', text: 'CHAPTER I', style: 'bd-title', y: 0.5, anim: { in: 'letters', out: 'letters-out', loop: 'none', inSec: 0.8, outSec: 0.6 }, len: 3 },
  { id: 'hook-red', name: 'Hook (red box)', text: 'WAIT FOR THE DROP', style: 'hook', y: 0.22, anim: { in: 'pop', out: 'fade', loop: 'pulse', inSec: 0.25 }, len: 2.5 },
  { id: 'big-reveal', name: 'Big reveal', text: 'NEW SINGLE', style: 'title', y: 0.45, anim: { in: 'zoom', out: 'zoom', loop: 'beat', inSec: 0.4 }, len: 2.5 },
  { id: 'type-on', name: 'Typewriter', text: 'they said we would never make it', style: 'caption', y: 0.3, anim: { in: 'type', out: 'fade', loop: 'none' }, len: 3.5 },
  { id: 'word-pop', name: 'Word by word', text: 'EVERY WORD HITS', style: 'hook', y: 0.4, anim: { in: 'words', out: 'pop', loop: 'none' }, len: 2.5 },
  { id: 'glitch-in', name: 'Glitch title', text: 'BLEEDING DEBTS 316', style: 'glitch', y: 0.45, anim: { in: 'glitch', out: 'glitch', loop: 'flicker' }, len: 2.5 },
  { id: 'neon-sign', name: 'Neon sign', text: 'LIVE TONIGHT', style: 'neon', y: 0.35, anim: { in: 'blur', out: 'fade', loop: 'flicker', inSec: 0.6 }, len: 3 },
  { id: 'gothic', name: 'Gothic verse', text: 'Psalm 150', style: 'metal', y: 0.5, anim: { in: 'spread', out: 'fade', loop: 'float', inSec: 0.8 }, len: 3.5 },
  { id: 'lower-third', name: 'Lower third', text: 'MR. D.I.P. · VOCALS', style: 'lower', x: 0.36, y: 0.78, anim: { in: 'wipe', out: 'wipe', loop: 'none', inSec: 0.45 }, len: 4 },
  { id: 'rec', name: 'REC stamp', text: '● REC  LIVE SESSION', style: 'stamp', x: 0.3, y: 0.1, anim: { in: 'type', out: 'fade', loop: 'blink' }, len: 4 },
  { id: 'comment', name: 'Comment reply', text: 'Replying to @fan: when is the album out?', style: 'bubble', y: 0.25, anim: { in: 'pop', out: 'fade', loop: 'none' }, len: 3.5 },
  { id: 'comic-boom', name: 'Comic boom', text: 'BOOM!', style: 'comic', y: 0.4, anim: { in: 'bounce', out: 'pop', loop: 'shake' }, len: 1.5 },
  { id: 'marquee', name: 'Scrolling site line', text: 'bleedingdebts316 · new single out now · link in bio', style: 'marquee', y: 0.9, anim: { in: 'fade', out: 'fade', loop: 'marquee' }, len: 8 },
  { id: 'verse-gold', name: 'Gold verse', text: 'Grace in the noise', style: 'verse', y: 0.6, anim: { in: 'flip', out: 'fade', loop: 'float', inSec: 0.6 }, len: 3 },
  { id: 'question', name: 'Question hook', text: 'WOULD YOU PLAY THIS IN CHURCH?', style: 'hook', y: 0.2, anim: { in: 'slide-down', out: 'slide-up', loop: 'none' }, len: 3 },
  { id: 'countdown', name: 'Countdown', text: '3 · 2 · 1', style: 'title', y: 0.45, anim: { in: 'words', out: 'zoom', loop: 'beat' }, len: 2 },
  { id: 'subtitle', name: 'Clean subtitle', text: 'Subtitle line', style: 'subtitle', y: 0.74, anim: { in: 'fade', out: 'fade', loop: 'none', inSec: 0.15, outSec: 0.15 }, len: 2.5 },
  { id: 'title-card', name: 'BD316 title card', text: 'Cornucopium', style: 'bd-title', y: 0.5, anim: { in: 'fade', out: 'fade', loop: 'none', inSec: 0.8, outSec: 0.8 }, len: 4 },
  { id: 'circle-in', name: 'Circle reveal', text: 'OUT NOW', style: 'hook', y: 0.5, anim: { in: 'circle', out: 'fade', loop: 'pulse', inSec: 0.5 }, len: 2.5 },
  { id: 'side-slide', name: 'Side slide', text: 'SWIPE FOR PART 2 →', style: 'caption', y: 0.72, anim: { in: 'slide-left', out: 'slide-down', loop: 'float' }, len: 3 },
  { id: 'rotate-hit', name: 'Rotate hit', text: 'NO FILLER', style: 'marker', y: 0.38, anim: { in: 'rotate', out: 'pop', loop: 'beat' }, len: 2 },
];

/** Balanced line breaks: split a long line into 2-3 lines of near-equal width (pro subtitle rule). */
export function balanceLines(text, maxChars = 22) {
  const words = String(text).replace(/\s*\n\s*/g, ' ').trim().split(/\s+/); if (!words.length) return '';
  const total = words.join(' ').length; if (total <= maxChars) return words.join(' ');
  const n = Math.min(3, Math.ceil(total / maxChars)); const goal = total / n; const lines = [[]]; let len = 0;
  for (const w of words) { if (len + w.length > goal * 1.05 && lines.length < n && lines.at(-1).length) { lines.push([]); len = 0; } lines.at(-1).push(w); len += w.length + 1; }
  return lines.map((l) => l.join(' ')).join('\n');
}
