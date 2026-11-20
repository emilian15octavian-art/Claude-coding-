// Bleeding Debts 316 · motlab scenes: portrait 1080x1920, band colours, Nunito Black, lo-fi grain + scanlines.
const q = new URLSearchParams(location.search), S = parseFloat(q.get('scale') || '1'), W = 1080, H = 1920;
const cv = document.getElementById('c'); cv.width = W * S; cv.height = H * S;
const ctx = cv.getContext('2d');
const BLACK = '#0b0b0b', WHITE = '#ffffff', RED = '#e5383b', GOLD = '#ffd166', FONT = 'Nunito, system-ui, sans-serif';
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const ease = (x) => 1 - Math.pow(1 - clamp(x), 3);
const back = (x) => { x = clamp(x); const c = 1.7; return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2); }; // overshoot "slam"
const prog = (t, a, b) => clamp((t - a) / (b - a));
const font = new FontFace('Nunito', 'url(../fonts/nunito-latin-900-normal.woff)', { weight: '900' });
document.fonts.add(font); font.load();
// deterministic grain (same every render) + scanlines: the camcorder look of the other reels
const grain = (() => { const g = document.createElement('canvas'); g.width = 270; g.height = 480; const x = g.getContext('2d'), im = x.createImageData(270, 480); let r = 2463534242; for (let i = 0; i < im.data.length; i += 4) { r ^= r << 13; r ^= r >>> 17; r ^= r << 5; const v = (r >>> 0) % 255; im.data[i] = im.data[i + 1] = im.data[i + 2] = v; im.data[i + 3] = 26; } x.putImageData(im, 0, 0); return g; })();
function lofi(t) {
  ctx.save(); ctx.globalAlpha = 1; ctx.imageSmoothingEnabled = false;
  const o = Math.floor(t * 24) % 3; ctx.drawImage(grain, -o * 7, -o * 5, W + 30, H + 30);
  ctx.fillStyle = 'rgba(0,0,0,0.18)'; for (let y = 0; y < H; y += 6) ctx.fillRect(0, y, W, 2);
  const g = ctx.createRadialGradient(W / 2, H / 2, H * 0.25, W / 2, H / 2, H * 0.75); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.6)'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = WHITE; ctx.font = `900 34px ${FONT}`; ctx.fillText('● REC', 70, 130); ctx.fillStyle = RED; ctx.beginPath(); ctx.arc(62 - 18, 118, 0, 0, 7); ctx.fill();
  ctx.restore();
}
function words(list, t, y0, size, gap, color, start, step) { // each word slams in, one after another
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  list.forEach((w, i) => { const p = back(prog(t, start + i * step, start + i * step + 0.28)); if (p <= 0) return; ctx.save(); ctx.translate(W / 2, y0 + i * gap); ctx.scale(0.4 + 0.6 * p, 0.4 + 0.6 * p); ctx.globalAlpha = clamp(p * 1.5); ctx.fillStyle = color; ctx.font = `900 ${size}px ${FONT}`; ctx.fillText(w, 0, 0); ctx.restore(); });
}
function scene(total, draw) {
  window.TOTAL = total;
  window.renderAt = (t) => { ctx.setTransform(S, 0, 0, S, 0, 0); ctx.globalAlpha = 1; draw(t); lofi(t); };
  window.ready = Promise.all([document.fonts.ready, font.loaded]).then(() => window.renderAt(parseFloat(q.get('t') || '0')));
}
