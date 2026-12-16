// Layer editor: every text, lyric block, logo and picture on the video is a box on the preview.
// Drag to move, corner handle (or two-finger pinch) to resize, top handle to rotate, tap to edit.
// All values are fractions of the output frame, so one layout fits every resolution; the PC renders
// exactly what is stored in the edit graph (libass for text, FFmpeg overlay for pictures + logo).

// Base font sizes at 1080 px short side: keep in step with lib/captions.mjs.
const BASE = { hook: 84, text: 88, caption: 88, description: 46, cta: 64, 'movie-title': 124, 'kinetic-pop': 112, glitch: 112, 'lower-third': 54, 'imdb-credit': 124, lyrics: { heavy: 112, pop: 88, karaoke: 88, clean: 58 } };
// Left/right margins (px at 1080) of each libass style: text wraps inside them on the render.
const MARGIN = { hook: 70, description: 70, 'movie-title': 40, 'imdb-credit': 40, lyrics: 60 };
const KINDS = [['hook', 'Hook'], ['caption', 'Caption'], ['text', 'Text'], ['description', 'Description'], ['cta', 'Call to action'], ['movie-title', 'Movie title'], ['kinetic-pop', 'Kinetic pop'], ['glitch', 'Glitch title'], ['lower-third', 'Lower third'], ['imdb-credit', 'Credits (Main | Sub)']];
const ANIMS = [['auto', 'Default'], ['pop', 'Pop'], ['fade', 'Fade'], ['slide', 'Slide in'], ['zoom', 'Slow zoom'], ['none', 'None']];
const FONTS = [['heavy', 'Nunito Black'], ['bold', 'Nunito ExtraBold'], ['body', 'Nunito']];
const WEIGHT = { heavy: 900, bold: 800, body: 700 };
const ANCHOR_AT = (vertical) => {
  const yTop = vertical ? 0.14 : 0.2, yBot = vertical ? 0.74 : 0.88, xL = 0.08, xR = vertical ? 0.84 : 0.92;
  return { top: [0.5, yTop, 8], center: [0.5, 0.5, 5], middle: [0.5, 0.5, 5], bottom: [0.5, yBot, 2], 'top-left': [xL, yTop, 7], 'top-right': [xR, yTop, 9], 'bottom-left': [xL, yBot, 1], 'bottom-right': [xR, yBot, 3], left: [xL, 0.5, 4], right: [xR, 0.5, 6], 'upper-third': [0.5, 0.33, 5], 'lower-third': [0.5, 0.66, 5] };
};
const DEF_ANCHOR = { hook: 'top', description: 'lower-third', cta: 'bottom', 'lower-third': 'bottom-left' };
const LOGO_AR = 616 / 1224;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const r3 = (v) => Math.round(v * 1000) / 1000;

export function initLayers(ctx) {
  const { $, el, api, q, saveSoon, player, onChange } = ctx;
  const stage = $('#stage');
  const frame = el('div', { class: 'lframe', hidden: true, 'aria-label': 'Layers on the video' });
  const guideX = el('div', { class: 'guide gx', hidden: true }), guideY = el('div', { class: 'guide gy', hidden: true });
  frame.append(guideX, guideY);
  stage.append(frame);
  let on = false, sel = null, brand = null, showAll = false;
  api('/api/brand').then((b) => { brand = b; draw(); }).catch(() => {});

  const g = () => ctx.current()?.graph;
  const out = () => {
    const a = $('#outsel').value || g()?.outputs?.[0] || '9:16';
    const m = a.match(/^(\d+)x(\d+)$/); if (m) return { W: +m[1], H: +m[2] };
    const [x, y] = a.split(':').map(Number); return x >= y ? { W: Math.round(1080 * x / y), H: 1080 } : { W: 1080, H: Math.round(1080 * y / x) };
  };
  // the output frame drawn over the video picture (letterboxed inside the <video> box)
  function place() {
    const vr = player.getBoundingClientRect(), sr = stage.getBoundingClientRect(), { W, H } = out();
    let w = vr.width, h = vr.width * H / W; if (h > vr.height) { h = vr.height; w = h * W / H; }
    Object.assign(frame.style, { left: `${vr.left - sr.left + (vr.width - w) / 2}px`, top: `${vr.top - sr.top + (vr.height - h) / 2}px`, width: `${w}px`, height: `${h}px` });
    return { w, h, W, H };
  }
  // ---- model helpers: every layer is {key, kind, get(), set(patch)}
  const kindOf = (o) => (o.type === 'title' ? o.preset || 'movie-title' : o.type);
  function layers() {
    const G = g(); if (!G) return [];
    const L = (G.overlays || []).map((o) => ({ key: o.id, o, kind: o.type === 'image' ? 'image' : 'text' }));
    if ((G.words || []).length && G.captions?.enabled !== false) L.push({ key: 'lyrics', o: G.captions, kind: 'lyrics' });
    const lg = { ...(brand?.logo || {}), ...(G.brand?.logo || {}) };
    if (lg.enabled !== false && brand) L.push({ key: 'logo', o: lg, kind: 'logo' });
    return L;
  }
  const logoSet = (patch) => { const G = g(); G.brand = { ...(G.brand || {}), logo: { ...(G.brand?.logo || {}), ...patch } }; };
  function center(l, f) {
    const { W, H } = f, vertical = H > W * 1.2;
    if (l.kind === 'logo' && !l.o.pos) {
      const an = (ANCHOR_AT(vertical)[l.o.position || 'top-right'] || [0, 0, 9])[2];
      const pw = Math.min(W, H) * (l.o.width || 0.16) * (W > H ? 1.4 : 1.6), ph = pw * LOGO_AR, m = Math.min(W, H) * (l.o.margin ?? 0.04);
      const x = an % 3 === 1 ? m + pw / 2 : an % 3 === 0 ? W - m - pw / 2 : W / 2;
      const y = an >= 7 ? m + ph / 2 : an <= 3 ? H - H * (vertical ? 0.2 : 0.05) - ph / 2 : H / 2;
      return { x: x / W, y: y / H, an: 5 };
    }
    if (l.o.pos) return { ...l.o.pos, an: 5 };
    const name = l.kind === 'lyrics' ? l.o.position || 'center' : l.o.anchor || DEF_ANCHOR[kindOf(l.o)] || 'center';
    const [x, y, an] = ANCHOR_AT(vertical)[name] || [0.5, 0.5, 5];
    return { x, y, an };
  }
  const visible = (l, t) => showAll || sel === l.key || l.kind === 'lyrics' || (l.kind === 'logo' ? (l.o.start == null || t >= l.o.start) && (l.o.end == null || t <= l.o.end) : t >= l.o.start && t <= l.o.end);
  const lyricLine = (t) => {
    const G = g(), off = G.music?.offset || 0, ws = (G.words || []).map((w) => ({ ...w, start: w.start - off }));
    const i = Math.max(0, ws.findIndex((w) => w.start > t) - 1); return ws.slice(Math.max(0, i - 2), i + 3).map((w) => w.w).join(' ') || 'Lyrics';
  };

  function draw() {
    if (!on || !g()) { frame.hidden = true; return; }
    frame.hidden = false;
    const f = place(), s = f.h / f.H, short = Math.min(f.W, f.H) / 1080, t = player.currentTime || 0;
    frame.querySelectorAll('.layer').forEach((n) => n.remove());
    for (const l of layers()) {
      if (!visible(l, t)) continue;
      const c = center(l, f), o = l.o, node = el('div', { class: `layer k-${l.kind}${sel === l.key ? ' sel' : ''}`, tabindex: 0, role: 'button', 'aria-label': `${l.kind === 'text' ? kindOf(o) : l.kind}: ${o.text || ''}`, 'data-key': l.key });
      const tx = { 1: 0, 2: -50, 0: -100 }[c.an % 3], ty = c.an >= 7 ? 0 : c.an >= 4 ? -50 : -100;
      node.style.left = `${c.x * 100}%`; node.style.top = `${c.y * 100}%`;
      node.style.transform = `translate(${tx}%, ${ty}%) rotate(${o.rotate || 0}deg)`;
      if (o.opacity !== undefined) node.style.opacity = o.opacity;
      if (l.kind === 'image' || l.kind === 'logo') {
        const src = l.kind === 'logo' ? q('/api/brand/logo') : q(`/api/uploads/${o.source.replace(/^img/, '')}`);
        const pw = l.kind === 'logo' ? Math.min(f.W, f.H) * (o.width || 0.16) * (f.W > f.H ? 1.4 : 1.6) : o.width * f.W;
        node.append(el('img', { src, alt: '', draggable: 'false' })); node.style.width = `${pw * s}px`;
      } else {
        const k = l.kind === 'lyrics' ? 'lyrics' : kindOf(o), base = k === 'lyrics' ? BASE.lyrics[o.style] || 88 : BASE[k] || 88;
        const px = base * ((o.size || 0.06) / 0.06) * short * s;
        const txt = l.kind === 'lyrics' ? lyricLine(t) : k === 'imdb-credit' ? o.text.split('|')[0] : o.text;
        const span = el('span', {}, txt); node.append(span);
        node.style.width = 'max-content'; node.style.maxWidth = `${(f.W - 2 * (MARGIN[k] ?? 60) * short) * s}px`; node.style.whiteSpace = 'pre-wrap'; node.style.textWrap = 'balance';
        const B = brand?.colors || {}, col = (c) => B[c] || c;
        const boxDef = { hook: brand?.hook?.box || 'red', cta: brand?.cta?.box || 'gold', description: '#000000b0', 'lower-third': 'red' }[k];
        const box = o.box === 'none' ? null : o.box ? col(o.box) : boxDef ? col(boxDef) : null;
        const fill = l.kind === 'lyrics' ? col(o.fill || (g().mode === 'mv' ? brand?.lyrics?.fill : brand?.captions?.fill) || 'white') : col(o.color || (k === 'cta' ? brand?.cta?.fill || 'black' : 'white'));
        Object.assign(span.style, { fontSize: `${px}px`, color: fill, fontWeight: WEIGHT[o.font] || (k === 'description' ? 800 : 900), background: box || 'transparent', padding: box ? `${0.12 * px}px ${0.25 * px}px` : '0', WebkitTextStroke: box ? '0' : `${Math.max(1, px / 14)}px ${col(o.outline || 'black')}`, paintOrder: 'stroke fill', textShadow: box ? 'none' : `0 ${px / 25}px ${px / 12}px #000a` });
      }
      if (sel === l.key) node.append(el('span', { class: 'h h-size', 'aria-hidden': 'true' }), el('span', { class: 'h h-rot', 'aria-hidden': 'true' }));
      frame.append(node);
    }
  }

  // ---- direct manipulation (pointer events: finger, pen, mouse)
  const ptrs = new Map(); let drag = null;
  const find = (key) => layers().find((l) => l.key === key);
  function setPos(l, x, y) {
    const p = { x: r3(clamp(x, 0, 1)), y: r3(clamp(y, 0, 1)) };
    if (l.kind === 'logo') logoSet({ pos: p });
    else if (l.kind === 'lyrics') { l.o.pos = p; } else { l.o.pos = p; delete l.o.anchor; }
  }
  function setScale(l, k0, k) {
    if (l.kind === 'logo') logoSet({ width: r3(clamp(k0 * k, 0.03, 0.8)) });
    else if (l.kind === 'image') l.o.width = r3(clamp(k0 * k, 0.02, 1));
    else l.o.size = r3(clamp(k0 * k, 0.01, 0.3));
  }
  const scaleOf = (l) => (l.kind === 'logo' ? l.o.width || 0.16 : l.kind === 'image' ? l.o.width : l.o.size || 0.06);
  const setRot = (l, r) => { r = Math.round(r); if (Math.abs(r % 90) < 4 || Math.abs(r % 90) > 86) r = Math.round(r / 90) * 90; r = ((r + 180) % 360 + 360) % 360 - 180; if (l.kind === 'logo') logoSet({ rotate: r }); else l.o.rotate = r; };

  frame.addEventListener('pointerdown', (e) => {
    const node = e.target.closest('.layer'); ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (ptrs.size === 2 && sel) { // pinch: scale + rotate the selected layer
      const l = find(sel); const [a, b] = [...ptrs.values()];
      drag = { mode: 'pinch', l, d0: Math.hypot(b.x - a.x, b.y - a.y), a0: Math.atan2(b.y - a.y, b.x - a.x), k0: scaleOf(l), r0: l.o.rotate || 0 };
      return;
    }
    if (!node) { sel = null; draw(); ctx.onSelect?.(null); return; }
    e.preventDefault(); frame.setPointerCapture(e.pointerId);
    const key = node.dataset.key, l = find(key); if (!l) return;
    if (sel !== key) { sel = key; ctx.onSelect?.(l); }
    const fr = frame.getBoundingClientRect(), c = center(l, { W: out().W, H: out().H });
    const cx = fr.left + c.x * fr.width, cy = fr.top + c.y * fr.height;
    if (e.target.classList.contains('h-size')) drag = { mode: 'size', l, cx, cy, d0: Math.hypot(e.clientX - cx, e.clientY - cy), k0: scaleOf(l) };
    else if (e.target.classList.contains('h-rot')) drag = { mode: 'rot', l, cx, cy };
    else drag = { mode: 'move', l, fr, dx: e.clientX - cx, dy: e.clientY - cy, moved: false };
    frame.classList.add('dragging'); draw();
  });
  frame.addEventListener('pointermove', (e) => {
    if (ptrs.has(e.pointerId)) ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (!drag) return;
    const l = find(drag.l.key) || drag.l; // the graph object can be replaced by a save mid-gesture
    if (drag.mode === 'pinch' && ptrs.size === 2) {
      const [a, b] = [...ptrs.values()];
      setScale(l, drag.k0, Math.hypot(b.x - a.x, b.y - a.y) / (drag.d0 || 1));
      setRot(l, drag.r0 + (Math.atan2(b.y - a.y, b.x - a.x) - drag.a0) * 180 / Math.PI);
    } else if (drag.mode === 'move') {
      let x = (e.clientX - drag.dx - drag.fr.left) / drag.fr.width, y = (e.clientY - drag.dy - drag.fr.top) / drag.fr.height;
      const sx = Math.abs(x - 0.5) < 0.02, sy = Math.abs(y - 0.5) < 0.02; if (sx) x = 0.5; if (sy) y = 0.5; // snap to centre lines
      guideX.hidden = !sx; guideY.hidden = !sy; drag.moved = true;
      setPos(l, x, y);
    } else if (drag.mode === 'size') setScale(l, drag.k0, Math.hypot(e.clientX - drag.cx, e.clientY - drag.cy) / (drag.d0 || 1));
    else if (drag.mode === 'rot') setRot(l, Math.atan2(e.clientY - drag.cy, e.clientX - drag.cx) * 180 / Math.PI + 90);
    draw();
  });
  const end = (e) => {
    ptrs.delete(e.pointerId);
    if (!drag) return;
    guideX.hidden = guideY.hidden = true; frame.classList.remove('dragging');
    if (drag.mode !== 'move' || drag.moved) { saveSoon(); onChange?.(); }
    drag = ptrs.size ? drag : null;
    if (drag?.mode === 'pinch') drag = null;
  };
  frame.addEventListener('pointerup', end); frame.addEventListener('pointercancel', end);
  frame.addEventListener('keydown', (e) => {
    const l = sel && find(sel); if (!l) return;
    const c = center(l, out()), st = e.shiftKey ? 0.05 : 0.005;
    const mv = { ArrowLeft: [-st, 0], ArrowRight: [st, 0], ArrowUp: [0, -st], ArrowDown: [0, st] }[e.key];
    if (mv) { e.preventDefault(); setPos(l, c.x + mv[0], c.y + mv[1]); }
    else if (e.key === '+' || e.key === '=') setScale(l, scaleOf(l), 1.1);
    else if (e.key === '-') setScale(l, scaleOf(l), 1 / 1.1);
    else if ((e.key === 'Delete' || e.key === 'Backspace') && l.kind !== 'lyrics') { e.preventDefault(); remove(l); return; }
    else return;
    draw(); saveSoon(); onChange?.();
  });
  frame.addEventListener('focusin', (e) => { const n = e.target.closest('.layer'); if (n && sel !== n.dataset.key) { sel = n.dataset.key; draw(); ctx.onSelect?.(find(sel)); frame.querySelector(`[data-key="${sel}"]`)?.focus(); } });

  function remove(l) {
    if (l.kind === 'logo') logoSet({ enabled: false });
    else { const G = g(); G.overlays = G.overlays.filter((o) => o.id !== l.key); }
    sel = null; ctx.onSelect?.(null); draw(); saveSoon(); onChange?.();
  }
  for (const ev of ['timeupdate', 'loadedmetadata', 'seeked']) player.addEventListener(ev, () => !drag && draw());
  addEventListener('resize', () => draw());
  $('#outsel').addEventListener('change', () => draw());

  return {
    get on() { return on; },
    toggle(v = !on) { on = v; player.controls = !on; draw(); return on; },
    showAll(v) { showAll = v; draw(); },
    select(key) { sel = key; draw(); const l = key && find(key); ctx.onSelect?.(l || null); if (l && l.kind !== 'lyrics' && l.o.start != null) player.currentTime = Math.min((player.duration || 1e9) - 0.05, l.o.start + 0.05); },
    selected: () => sel && find(sel),
    draw, remove, find, logoSet, KINDS, ANIMS, FONTS, kindOf,
  };
}
