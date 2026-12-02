/* 🎨 Photo & Video Lab (admin): light and colour for any photo or video, in the browser, nothing uploaded.
   - AUTO: per-colour levels (0.5 % / 99.5 % points), gray-world white balance (shown as warmth/tint), exposure as a
     gamma that brings the median brightness near 0.475, a gentle contrast lift. Videos: the same from 8 sampled frames.
   - Manual sliders, the band looks (ClipLooks from /tools/clipper/looks.js) with a strength slider, and a prompt box
     with a plain word parser (no AI, no network) that moves the same sliders.
   - Export: photos as JPG/PNG at full size, optionally upscaled (steps of at most 2x, high-quality smoothing, light
     sharpening) or, after ✨ Hi-res (AI), from a Real-ESRGAN 4x of the photo (sr-worker.js, self-hosted, on this device)
     fitted to the exact size with the same resampler; any AI failure falls back to the plain upscaler. Videos as MP4 H.264 with ffmpeg.wasm from the Clipper (/tools/clipper/vendor), audio kept.
   One colour model for both: photos run it per pixel; videos get it as a 3D LUT (lut3d) generated from the same code,
   so the exported video matches the preview. Fallback if lut3d fails: colorlevels + colorchannelmixer + eq + curves.
   Rules from reel.js: ffmpeg args go without a shell (no single quotes in filters). */
(() => {
  const $ = (id) => document.getElementById(id);
  if (!$('lab-box')) return;
  const LK = window.ClipLooks || { LOOKS: { none: { label: 'No grade', vf: 'null' } }, lookFor: () => 'null' };
  const el = (tag, text, cls) => { const e = document.createElement(tag); if (text != null) e.textContent = text; if (cls) e.className = cls; return e; };
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const even = (n) => Math.max(2, Math.round(n / 2) * 2);
  const tick = () => new Promise((ok) => setTimeout(ok, 20)); // let the page paint the status before heavy work
  const TARGET = 0.475, PREVIEW_MAX = 960, HIRES_LONG = 3840, MAX_UP = 6, MAX_PIXELS = 16e6, WT = 0.0025, CUBE = 33;
  const isVideo = (f) => /^video\//.test(f.type) || /\.(mp4|mov|webm|m4v)$/i.test(f.name);
  const isImage = (f) => /^image\/(jpeg|png|webp)$/.test(f.type) || /\.(jpe?g|png|webp)$/i.test(f.name);

  // ---------- state ----------
  const SL = { exposure: [-2, 2, 0.05, 'Exposure'], brightness: [-100, 100, 1, 'Brightness'], contrast: [-100, 100, 1, 'Contrast'], highlights: [-100, 100, 1, 'Highlights'], shadows: [-100, 100, 1, 'Shadows'], saturation: [-100, 100, 1, 'Saturation'], vibrance: [-100, 100, 1, 'Vibrance'], warmth: [-100, 100, 1, 'Warmth (temperature)'], tint: [-100, 100, 1, 'Tint (green to magenta)'], sharpen: [0, 100, 1, 'Sharpen'], vignette: [0, 100, 1, 'Vignette'] };
  const fresh = () => ({ ...Object.fromEntries(Object.keys(SL).map((k) => [k, 0])), levels: null, levelsOn: true, look: 'none', lookAmt: 100, rot: 0, flipH: false, flipV: false, crop: 'orig' });
  let P = fresh(), media = null, before = null, beforeData = null, after = null, ffmpeg = null, busy = false, stopped = false, outUrl = null, outBlob = null, inPath = null;
  const msg = (t) => { $('lab-msg').textContent = t || ''; };
  const phase = (t) => { $('lab-phase').textContent = t || ''; };
  const sign = (v, dp = 0) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(dp)}`;
  const fmt = (k, v) => (k === 'exposure' ? `${sign(v, 2)} EV` : k === 'sharpen' || k === 'vignette' ? String(v) : sign(v));
  const lookName = (k) => (LK.LOOKS[k]?.label || k).replace(/\s*\(.*\)$/, '');

  // ---------- sliders (built here: one row per setting) ----------
  for (const [k, [min, max, step, label]] of Object.entries(SL)) {
    const f = el('div', null, 'field'), id = `lab-s-${k}`;
    const lab = el('label', label); lab.htmlFor = id;
    const out = el('output', fmt(k, 0)); out.id = `lab-o-${k}`; out.htmlFor = id;
    const inp = el('input'); inp.type = 'range'; inp.id = id; inp.min = String(min); inp.max = String(max); inp.step = String(step); inp.value = '0';
    inp.addEventListener('input', () => { P[k] = +inp.value; out.textContent = fmt(k, P[k]); schedule(); });
    f.append(lab, ' ', out, inp); $('lab-sliders').append(f);
  }
  function syncUI() {
    for (const k of Object.keys(SL)) { $(`lab-s-${k}`).value = String(P[k]); $(`lab-o-${k}`).textContent = fmt(k, P[k]); }
    $('lab-levels').disabled = !P.levels; $('lab-levels').checked = !!P.levels && P.levelsOn;
    $('lab-lookamt').value = String(P.lookAmt); $('lab-o-lookamt').textContent = `${P.lookAmt}%`;
    for (const b of $('lab-looks').children) b.setAttribute('aria-pressed', String(b.dataset.look === P.look));
    $('lab-crop').value = P.crop; $('lab-fliph').setAttribute('aria-pressed', String(P.flipH)); $('lab-flipv').setAttribute('aria-pressed', String(P.flipV));
  }

  // ---------- looks: one-tap buttons ----------
  for (const [k, v] of Object.entries(LK.LOOKS)) {
    const b = el('button', k === 'none' ? 'No look' : v.label, 'ghost'); b.type = 'button'; b.dataset.look = k; b.setAttribute('aria-pressed', String(k === 'none'));
    b.addEventListener('click', () => { P.look = k; syncUI(); schedule(); });
    $('lab-looks').append(b);
  }
  $('lab-lookamt').addEventListener('input', () => { P.lookAmt = +$('lab-lookamt').value; $('lab-o-lookamt').textContent = `${P.lookAmt}%`; schedule(); });
  $('lab-levels').addEventListener('change', () => { P.levelsOn = $('lab-levels').checked; schedule(); });

  // ---------- colour model ----------
  function spline(pts) { // natural cubic spline through the points (what ffmpeg's curves filter uses)
    const n = pts.length, x = pts.map((p) => p[0]), y = pts.map((p) => p[1]), h = [], al = [0], l = [1], mu = [0], z = [0], c = Array(n).fill(0), b = [], d = [];
    for (let i = 0; i < n - 1; i++) h[i] = x[i + 1] - x[i];
    for (let i = 1; i < n - 1; i++) { al[i] = (3 / h[i]) * (y[i + 1] - y[i]) - (3 / h[i - 1]) * (y[i] - y[i - 1]); l[i] = 2 * (x[i + 1] - x[i - 1]) - h[i - 1] * mu[i - 1]; mu[i] = h[i] / l[i]; z[i] = (al[i] - h[i - 1] * z[i - 1]) / l[i]; }
    for (let j = n - 2; j >= 0; j--) { c[j] = z[j] - mu[j] * c[j + 1]; b[j] = (y[j + 1] - y[j]) / h[j] - (h[j] * (c[j + 1] + 2 * c[j])) / 3; d[j] = (c[j + 1] - c[j]) / (3 * h[j]); }
    return (v) => { let i = 0; while (i < n - 2 && v > x[i + 1]) i++; const t = v - x[i]; return y[i] + b[i] * t + c[i] * t * t + d[i] * t * t * t; };
  }
  const gainsOf = (p) => [1 + WT * p.warmth, 1 - WT * p.tint, 1 - WT * p.warmth];
  const curvePts = (p) => [[0, 0], [0.25, 0.25 + p.shadows * 0.0012], [0.75, 0.75 + p.highlights * 0.0012], [1, 1]];
  // per colour channel: levels -> white balance -> exposure (gamma) -> contrast/brightness -> highlights/shadows curve
  function chanFn(p) {
    const lv = p.levelsOn && p.levels, gn = gainsOf(p), inv = 1 / 2 ** (p.exposure / 2), cf = 1 + p.contrast / 100, br = p.brightness / 400;
    const cv = p.shadows || p.highlights ? spline(curvePts(p)) : null;
    return (v, c) => {
      if (lv) v = (v * 255 - lv.lo[c]) / (lv.hi[c] - lv.lo[c]);
      v = clamp(clamp(v, 0, 1) * gn[c], 0, 1) ** inv;
      v = clamp((v - 0.5) * cf + 0.5 + br, 0, 1);
      return cv ? clamp(cv(v), 0, 1) : v;
    };
  }
  const luma = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
  function satVib(p) { // saturation and vibrance (vibrance boosts dull colours more than strong ones, like ffmpeg's)
    const s = 1 + p.saturation / 100, vb = p.vibrance / 100;
    if (s === 1 && !vb) return null;
    return (q) => {
      if (s !== 1) { const y = luma(q[0], q[1], q[2]); for (let i = 0; i < 3; i++) q[i] = y + (q[i] - y) * s; }
      if (vb) { const mx = Math.max(q[0], q[1], q[2]), mn = Math.min(q[0], q[1], q[2]), k = 1 + vb * (1 - Math.sign(vb) * (mx - mn)), y = luma(q[0], q[1], q[2]); for (let i = 0; i < 3; i++) q[i] = y + (q[i] - y) * k; }
    };
  }
  // The band looks are ffmpeg filter strings; photos and previews read them with this small interpreter
  // (eq, colorbalance, colorchannelmixer, hue=s, vignette, noise), videos use the string itself.
  function lookOps(key) {
    const vf = LK.LOOKS[key]?.vf || 'null', ops = []; let vig = 0, grain = 0;
    const num = (s, d) => { if (s == null) return d; const m = /^PI\/([\d.]+)$/.exec(s); return m ? Math.PI / +m[1] : Number.isFinite(+s) ? +s : d; };
    for (const part of vf.split(',')) {
      const at = part.indexOf('='), name = at < 0 ? part : part.slice(0, at), a = {};
      (at < 0 ? '' : part.slice(at + 1)).split(':').forEach((kv, i) => { const e = kv.indexOf('='); if (e < 0) a[String(i)] = kv; else a[kv.slice(0, e)] = kv.slice(e + 1); });
      if (name === 'eq') {
        const c = num(a.contrast, 1), b = num(a.brightness, 0), s = num(a.saturation, 1), g = num(a.gamma, 1);
        ops.push((q) => { for (let i = 0; i < 3; i++) q[i] = clamp((q[i] - 0.5) * c + 0.5 + b, 0, 1) ** (1 / g); const y = luma(q[0], q[1], q[2]); for (let i = 0; i < 3; i++) q[i] = y + (q[i] - y) * s; });
      } else if (name === 'colorbalance') {
        const v = (k) => num(a[k], 0), S = [v('rs'), v('gs'), v('bs')], M = [v('rm'), v('gm'), v('bm')], H = [v('rh'), v('gh'), v('bh')];
        ops.push((q) => {
          const l = (Math.max(q[0], q[1], q[2]) + Math.min(q[0], q[1], q[2])) / 2;
          const ws = clamp((0.333 - l) * 4 + 0.5, 0, 1) * 0.7, wm = clamp((l - 0.333) * 4 + 0.5, 0, 1) * clamp((1 - l - 0.333) * 4 + 0.5, 0, 1) * 0.7, wh = clamp((l + 0.333 - 1) * 4 + 0.5, 0, 1) * 0.7;
          for (let i = 0; i < 3; i++) q[i] = clamp(q[i] + S[i] * ws + M[i] * wm + H[i] * wh, 0, 1);
        });
      } else if (name === 'colorchannelmixer') {
        const m = ['rr', 'rg', 'rb', 'gr', 'gg', 'gb', 'br', 'bg', 'bb'].map((k, i) => num(a[k], i % 4 === 0 ? 1 : 0));
        ops.push((q) => { const [r, g, b] = q; q[0] = m[0] * r + m[1] * g + m[2] * b; q[1] = m[3] * r + m[4] * g + m[5] * b; q[2] = m[6] * r + m[7] * g + m[8] * b; });
      } else if (name === 'hue') {
        const s = num(a.s, 1); ops.push((q) => { const y = luma(q[0], q[1], q[2]); for (let i = 0; i < 3; i++) q[i] = y + (q[i] - y) * s; });
      } else if (name === 'vignette') vig = num(a.angle ?? a['0'], Math.PI / 5);
      else if (name === 'noise') grain = num(a.alls, 0);
    }
    return { fn: ops.length ? (q) => { for (const o of ops) o(q); } : null, vig, grain };
  }
  // the whole colour step for one pixel (floats 0..1); withLook=false for the video LUT (the look runs in ffmpeg there)
  function colourFn(p, withLook) {
    const ch = chanFn(p), sv = satVib(p), L = withLook && p.look !== 'none' ? lookOps(p.look) : null, k = L?.fn ? p.lookAmt / 100 : 0, q = [0, 0, 0], o = [0, 0, 0];
    return (r, g, b) => {
      q[0] = ch(r, 0); q[1] = ch(g, 1); q[2] = ch(b, 2);
      if (sv) sv(q);
      if (k) { o[0] = q[0]; o[1] = q[1]; o[2] = q[2]; L.fn(o); for (let i = 0; i < 3; i++) q[i] += (clamp(o[i], 0, 1) - q[i]) * k; }
      return q;
    };
  }
  function colourPass(img, p) {
    const ch = chanFn(p), T = [0, 1, 2].map((c) => { const t = new Float32Array(256); for (let i = 0; i < 256; i++) t[i] = ch(i / 255, c); return t; });
    const sv = satVib(p), L = p.look !== 'none' ? lookOps(p.look) : null, k = L?.fn ? p.lookAmt / 100 : 0, d = img.data, q = [0, 0, 0], o = [0, 0, 0];
    for (let i = 0; i < d.length; i += 4) {
      q[0] = T[0][d[i]]; q[1] = T[1][d[i + 1]]; q[2] = T[2][d[i + 2]];
      if (sv) sv(q);
      if (k) { o[0] = q[0]; o[1] = q[1]; o[2] = q[2]; L.fn(o); for (let j = 0; j < 3; j++) q[j] += (clamp(o[j], 0, 1) - q[j]) * k; }
      d[i] = q[0] * 255; d[i + 1] = q[1] * 255; d[i + 2] = q[2] * 255;
    }
  }
  function sharpenPass(img, amt) { // unsharp mask over the 3x3 neighbourhood
    if (!(amt > 0)) return;
    const { width: w, height: h, data: d } = img, s = new Uint8ClampedArray(d), row = w * 4;
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
      const i0 = y * row + x * 4;
      for (let c = 0; c < 3; c++) {
        const i = i0 + c, m = (s[i - row - 4] + s[i - row] + s[i - row + 4] + s[i - 4] + s[i] + s[i + 4] + s[i + row - 4] + s[i + row] + s[i + row + 4]) / 9;
        d[i] = s[i] + amt * (s[i] - m);
      }
    }
  }
  function edgePass(img, p) { // vignette (manual + the look's, like ffmpeg's cos^4 falloff) and the look's film grain
    const L = p.look !== 'none' ? lookOps(p.look) : null, k = L ? p.lookAmt / 100 : 0;
    const am = (p.vignette / 100) * (Math.PI / 3), al = L ? L.vig : 0, grain = L ? L.grain * k : 0;
    if (!am && !(al && k) && !grain) return;
    const { width: w, height: h, data: d } = img, cx = w / 2, cy = h / 2, dmax = Math.hypot(cx, cy);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const dn = Math.hypot(x - cx, y - cy) / dmax; let f = 1;
      if (am) { const c = Math.cos(am * dn); f *= c * c * c * c; }
      if (al && k) { const c = Math.cos(al * dn); f *= 1 - k + k * c * c * c * c; }
      const n = grain ? (Math.random() - 0.5) * grain : 0, i = (y * w + x) * 4;
      d[i] = d[i] * f + n; d[i + 1] = d[i + 1] * f + n; d[i + 2] = d[i + 2] * f + n;
    }
  }

  // ---------- AUTO ----------
  function autoFrom(datas) {
    const H = [new Float64Array(256), new Float64Array(256), new Float64Array(256)]; let n = 0;
    for (const d of datas) for (let i = 0; i < d.length; i += 4) { if (d[i + 3] < 8) continue; H[0][d[i]]++; H[1][d[i + 1]]++; H[2][d[i + 2]]++; n++; }
    if (!n) return null;
    const pct = (h, f) => { let acc = 0; for (let i = 0; i < 256; i++) { acc += h[i]; if (acc >= f * n) return i; } return 255; };
    const lo = [0, 1, 2].map((c) => Math.min(pct(H[c], 0.005), 100)), hi = lo.map((l, c) => Math.max(pct(H[c], 0.995), 150, l + 64));
    const lvl = (v, c) => clamp((v - lo[c]) / (hi[c] - lo[c]), 0, 1);
    const m = [0, 1, 2].map((c) => { let s = 0; for (let i = 0; i < 256; i++) s += H[c][i] * lvl(i, c); return Math.max(1e-3, s / n); });
    const gray = (m[0] + m[1] + m[2]) / 3, gr = m.map((x) => clamp(gray / x, 0.7, 1.4));
    // gray-world gains expressed as warmth (red up, blue down) and tint (green down), each clamped to ±25 %
    const R = gr[0] / gr[1], B = gr[2] / gr[1], q = R / B, aW = (q - 1) / (q + 1), aT = 1 - (1 + aW) / R;
    const warmth = Math.round(clamp(aW / WT, -100, 100)), tint = Math.round(clamp(aT / WT, -100, 100)), gn = [1 + WT * warmth, 1 - WT * tint, 1 - WT * warmth];
    const LH = new Float64Array(1024); let cnt = 0;
    for (const d of datas) for (let i = 0; i < d.length; i += 4) { if (d[i + 3] < 8) continue; const y = luma(clamp(lvl(d[i], 0) * gn[0], 0, 1), clamp(lvl(d[i + 1], 1) * gn[1], 0, 1), clamp(lvl(d[i + 2], 2) * gn[2], 0, 1)); LH[Math.min(1023, Math.floor(y * 1024))]++; cnt++; }
    let acc = 0, med = 0.5; for (let i = 0; i < 1024; i++) { acc += LH[i]; if (acc >= cnt / 2) { med = (i + 0.5) / 1024; break; } }
    const gam = Math.log(clamp(med, 0.02, 0.98)) / Math.log(TARGET), exposure = Math.round(clamp(2 * Math.log2(gam), -2, 2) * 20) / 20;
    const inv = 1 / 2 ** (exposure / 2); let s1 = 0, s2 = 0;
    for (let i = 0; i < 1024; i++) { const v = ((i + 0.5) / 1024) ** inv; s1 += LH[i] * v; s2 += LH[i] * v * v; }
    const sd = Math.sqrt(Math.max(0, s2 / cnt - (s1 / cnt) ** 2)), contrast = sd < 0.2 ? Math.round(Math.min(15, (0.2 - sd) * 150)) : 0;
    return { levels: { lo, hi }, warmth, tint, exposure, contrast, median: med };
  }
  const small = (src, w, h, max = 256) => { const s = Math.min(1, max / Math.max(w, h)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w * s)); c.height = Math.max(1, Math.round(h * s)); const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(src, 0, 0, c.width, c.height); return g.getImageData(0, 0, c.width, c.height).data; };
  function runAuto() {
    if (!media) { msg('Pick a photo or video first.'); return false; }
    const srcs = media.kind === 'image' ? [small(media.src, media.w, media.h)] : media.samples.map((c) => small(c, c.width, c.height));
    const a = autoFrom(srcs); if (!a) return false;
    Object.assign(P, { levels: a.levels, levelsOn: true, warmth: a.warmth, tint: a.tint, exposure: a.exposure, contrast: a.contrast, brightness: 0 });
    syncUI(); schedule();
    const L = a.levels, ch = ['R', 'G', 'B'].map((c, i) => `${c} ${L.lo[i]}–${L.hi[i]}`).join(', ');
    $('lab-auto-out').textContent = `Auto chose: exposure ${fmt('exposure', a.exposure)}, warmth ${sign(a.warmth)}, tint ${sign(a.tint)}, contrast ${sign(a.contrast)}, levels ${ch} (median brightness was ${a.median.toFixed(2)}, target ${TARGET}). Tweak any slider below.`;
    return true;
  }
  $('lab-auto').addEventListener('click', runAuto);
  $('lab-reset').addEventListener('click', () => { P = fresh(); $('lab-auto-out').textContent = ''; $('lab-understood').textContent = ''; syncUI(); rebuildBefore(); });

  // ---------- prompt box: words -> slider moves (deterministic, no AI) ----------
  const RULES = [ // specific phrases first; a matched phrase is removed so "darker edges" does not also mean "darker"
    [/\b(reset|start over|undo all|undo everything)\b/, { reset: 1 }],
    [/\b(fix|correct|repair|auto)\b( the)?( lighting| light| colou?rs?| exposure| white balance)?/, { auto: 1 }],
    [/\b(dystopian|dystopia|apocalyptic|post-apocalyptic|killer maze|cold blue|bleak)\b/, { look: 'killer-maze' }],
    [/\b(dark green|cornucopium|green night|forest)\b/, { look: 'cornucopium' }],
    [/\b(gr[ae]y gatz( be)?|gatsby|warm contrast)\b/, { look: 'gray-gatz-be' }],
    [/\b(insurre?xt?ion|psychedelic|teal sky)\b/, { look: 'insurrexion-mania' }],
    [/\b(blackwhite|monochrome|mono|gr[ae]yscale|noir)\b/, { look: 'bw' }],
    [/\b(cinematic|tealorange|film look|movie)\b/, { contrast: 12, warmth: 8, tint: -4, vibrance: 10, vignette: 20, highlights: -10 }],
    [/\bmoody\b/, { exposure: -0.2, contrast: 10, saturation: -15, vignette: 25, shadows: -10 }],
    [/\b(vintage|faded|retro|old film|old)\b/, { contrast: -15, shadows: 20, saturation: -20, warmth: 10, vignette: 15 }],
    [/\b(punchy|pop|vivid|vibrant)\b/, { contrast: 15, vibrance: 25, saturation: 10 }],
    [/\b(brighten|lighten|lift|brighter|light up|fix|show)\b( the| my| our)? (faces?|skin|people|portraits?)\b|\bfaces?\b/, { shadows: 20, exposure: 0.1, highlights: -5 }],
    [/\b(lift|open|brighten|brighter|raise|more)\b( the)? shadows?\b/, { shadows: 25 }],
    [/\b(deeper|darker|crush)\b( the)? shadows?\b/, { shadows: -25 }],
    [/\b(recover|lower|tame|less|darker|reduce)\b( the)? highlights?\b/, { highlights: -25 }],
    [/\b(brighter|more)\b( the)? highlights?\b/, { highlights: 25 }],
    [/\b(vignette|dark(er)? (edges|corners))\b/, { vignette: 25 }],
    [/\b(no|without|remove)( the)? vignette\b/, { vignetteOff: 1 }],
    [/\b(less|lower|reduce|softer)\b( the)? contrast\b|\bflat(ter)?\b/, { contrast: -15 }],
    [/\b(more|higher|add|strong(er)?)\b( the)? contrast\b|\bcontrast(y)?\b/, { contrast: 15 }],
    [/\b(less|lower|reduce)\b( the)? (saturat(ed|ion)|colou?rs?)\b|\bdesaturat\w*|\bmuted\b|\bwashed out\b/, { saturation: -20 }],
    [/\b(more )?saturat(ed|ion|e)\b|\bcolou?rful\b|\bmore colou?rs?\b/, { saturation: 20 }],
    [/\b(soft|softer|dreamy|gentle)\b/, { contrast: -12, highlights: -10, shadows: 10 }],
    [/\b(sharper|sharpen|sharp|crisp|crisper|more detail)\b/, { sharpen: 30 }],
    [/\b(warmer|warm|golden|sunny|sunset)\b/, { warmth: 15 }],
    [/\b(cooler|cool|colder|cold|bluer|icy)\b/, { warmth: -15 }],
    [/\b(more magenta|less green)\b/, { tint: 10 }],
    [/\b(more green|greener|less magenta)\b/, { tint: -10 }],
    [/\b(brighter|brighten|lighter|lighten|bright|more light)\b/, { exposure: 0.3 }],
    [/\b(darker|darken|dark|dim|dimmer|less light)\b/, { exposure: -0.3 }],
  ];
  const WEAK = /\b(a (little )?bit|a little|slightly|a touch|somewhat|little|bit)\b/, STRONG = /\b(very|much|a lot|really|way|super|extra|lots|strongly|more and more)\b/;
  const FILLER = new Set('make it the a an and more please with my this that photo picture image video clip look looks bit too so less some lot of to be is in on me'.split(' '));
  const HINT = 'I understand: warmer, cooler, brighter, darker, more/less contrast, more/less saturated, sharper, soft, moody, punchy, cinematic teal and orange, vintage/faded, black and white, vignette, lift shadows, brighten faces, recover highlights, fix the lighting, reset, and the band looks (dystopian or apocalyptic = Killer Maze, dark green = Cornucopium, warm contrast = Gray Gatz Be, teal or psychedelic = InsurREXtion). Add "a bit" or "very" for strength.';
  function parsePrompt(text) {
    const t = ` ${text.toLowerCase().replace(/[’']/g, '')} `.replace(/black\s*(and|&|n)\s*white|\bb\s*[&/]\s*w\b/g, ' blackwhite ').replace(/teal\s*(and|&)\s*orange/g, ' tealorange ');
    const delta = {}, unknown = []; let look = null, lookAmt = 0, auto = false, reset = false, vigOff = false;
    for (let clause of t.split(/\s*(?:,|;|\.|\band\b|\bbut\b|\bplus\b|\bthen\b|\bwith\b)\s*/)) {
      if (!clause.trim()) continue;
      const amt = WEAK.test(clause) ? 0.5 : STRONG.test(clause) ? 1.6 : 1;
      clause = clause.replace(WEAK, ' ').replace(STRONG, ' ');
      for (const [re, d] of RULES) {
        if (!re.test(clause)) continue;
        clause = clause.replace(re, ' ');
        if (d.reset) reset = true; else if (d.auto) auto = true; else if (d.vignetteOff) vigOff = true;
        else if (d.look) { look = d.look; lookAmt = Math.round(clamp(80 * amt, 20, 100)); }
        else for (const [k, v] of Object.entries(d)) delta[k] = (delta[k] || 0) + v * amt;
      }
      const left = clause.split(/[^a-zăâîșțé-]+/).filter((w) => w && !FILLER.has(w));
      if (left.length) unknown.push(...left);
    }
    return { delta, look, lookAmt, auto, reset, vigOff, unknown };
  }
  function applyPrompt() {
    const text = $('lab-prompt').value.trim(), out = $('lab-understood');
    if (!text) { out.textContent = HINT; return; }
    const r = parsePrompt(text), parts = [];
    if (r.reset) { P = fresh(); parts.push('reset'); }
    if (r.auto) { if (media && runAuto()) parts.push('auto light & colour'); }
    for (const [k, v] of Object.entries(r.delta)) {
      const [min, max, step] = SL[k], nv = clamp(Math.round((P[k] + v) / step) * step, min, max), real = +(nv - P[k]).toFixed(2);
      P[k] = +nv.toFixed(2); if (real) parts.push(`${k} ${fmt(k, real)}`);
    }
    if (r.vigOff) { P.vignette = 0; parts.push('vignette off'); }
    if (r.look) { P.look = r.look; P.lookAmt = r.lookAmt; parts.push(`look ${lookName(r.look)} ${r.lookAmt}%`); }
    syncUI(); if (r.reset) rebuildBefore(); schedule();
    const un = [...new Set(r.unknown)];
    out.textContent = parts.length
      ? `Understood: ${parts.join(', ')}.${un.length ? ` Not understood: ${un.join(', ')}.` : ''}`
      : `Not understood${un.length ? `: ${un.join(', ')}` : ''}. ${HINT}`;
    out.dataset.parts = parts.join('|');
    $('lab-ai').hidden = !un.length; // the words the parser missed can be handed to the free AI (text only)
    return parts.length;
  }
  // Free AI helper (the admin's existing /api/fans/admin/ai-ask, Cloudflare Workers AI): only the typed words are
  // sent, never the photo. The AI rewrites them into the parser's own words, and the parser applies those, so the
  // AI cannot set anything the sliders cannot.
  const adminKey = () => { if (window.bd316AdminKey) return window.bd316AdminKey; try { return localStorage.getItem('bd316-admin') || $('key')?.value.trim() || ''; } catch { return $('key')?.value.trim() || ''; } }; // live logged-in key first
  async function askAi() {
    const text = $('lab-prompt').value.trim(), out = $('lab-understood'), b = $('lab-ai');
    if (!text) return;
    const k = adminKey(); if (!k) { out.textContent = 'Log in with your admin key first to use the free AI helper.'; return; }
    b.disabled = true; out.textContent = 'Asking the free AI (only your words are sent, not the photo)…';
    try {
      const r = await fetch('/api/fans/admin/ai-ask', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${k}` }, body: JSON.stringify({ prompt: `Rewrite this photo edit request using ONLY these words, comma separated, nothing else: warmer, cooler, brighter, darker, more contrast, less contrast, more saturated, less saturated, sharper, soft, moody, punchy, cinematic, vintage, black and white, vignette, lift shadows, brighten faces, recover highlights, a bit, very. Request: "${text.slice(0, 200).replace(/"/g, "'")}"` }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok || !d.text) { out.textContent = `The free AI did not answer (${d.error || r.status}). ${HINT}`; return; }
      const lines = String(d.text).split('\n').map((l) => l.replace(/^[^:]{0,40}:\s*/, '').trim()).filter(Boolean);
      const known = (l) => { const q = parsePrompt(l); return Object.keys(q.delta).length + (q.look ? 1 : 0) + (q.auto ? 1 : 0); };
      const words = (lines.sort((a, b) => known(b) - known(a))[0] || '').slice(0, 200);
      $('lab-prompt').value = words; const n = applyPrompt(); $('lab-prompt').value = text;
      if (n) out.textContent = `${out.textContent} (AI read it as: “${words}”)`;
    } catch { out.textContent = 'Could not reach the free AI. The word list above still works offline.'; } finally { b.disabled = false; }
  }
  $('lab-ai').addEventListener('click', askAi);
  $('lab-apply').addEventListener('click', applyPrompt);
  $('lab-prompt').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); applyPrompt(); } });

  // ---------- geometry (photos): crop, rotate, flip ----------
  const CROPS = { orig: 0, '1:1': 1, '4:5': 4 / 5, '9:16': 9 / 16, '16:9': 16 / 9, '3:2': 3 / 2 };
  function geomCanvas(src, sw, sh, maxSide, maxPix) {
    const rot = ((P.rot % 360) + 360) % 360, swap = rot === 90 || rot === 270, rw = swap ? sh : sw, rh = swap ? sw : sh, ar = CROPS[P.crop];
    let cw = rw, chh = rh; if (ar) { if (rw / rh > ar) cw = rh * ar; else chh = rw / ar; }
    const s = Math.min(1, maxSide / Math.max(cw, chh), Math.sqrt(maxPix / (cw * chh)));
    const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(cw * s)); c.height = Math.max(1, Math.round(chh * s));
    const g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high';
    g.translate(c.width / 2, c.height / 2); g.scale(s, s); g.rotate((rot * Math.PI) / 180); g.scale(P.flipH ? -1 : 1, P.flipV ? -1 : 1);
    g.drawImage(src, -sw / 2, -sh / 2, sw, sh);
    return c;
  }
  $('lab-crop').addEventListener('change', () => { P.crop = $('lab-crop').value; rebuildBefore(); });
  $('lab-rot').addEventListener('click', () => { P.rot = (P.rot + 90) % 360; rebuildBefore(); });
  $('lab-fliph').addEventListener('click', () => { P.flipH = !P.flipH; syncUI(); rebuildBefore(); });
  $('lab-flipv').addEventListener('click', () => { P.flipV = !P.flipV; syncUI(); rebuildBefore(); });

  // ---------- preview: one canvas, before left of the line, after right of it ----------
  const cv = $('lab-cv');
  function rebuildBefore() {
    if (!media) return;
    before = media.kind === 'image' ? geomCanvas(media.src, media.w, media.h, PREVIEW_MAX, Infinity) : media.frame;
    beforeData = before.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, before.width, before.height);
    after = document.createElement('canvas'); after.width = before.width; after.height = before.height;
    cv.width = before.width; cv.height = before.height;
    schedule(); updateRes();
  }
  let raf = 0;
  function schedule() { if (!beforeData || raf) return; raf = requestAnimationFrame(() => { raf = 0; drawAfter(); }); }
  function drawAfter() {
    const img = new ImageData(new Uint8ClampedArray(beforeData.data), beforeData.width, beforeData.height);
    colourPass(img, P); sharpenPass(img, (P.sharpen / 100) * 1.5); edgePass(img, P);
    after.getContext('2d').putImageData(img, 0, 0); drawCompare();
  }
  function drawCompare() {
    if (!before) return;
    const g = cv.getContext('2d'), W = cv.width, H = cv.height, x = Math.round((+$('lab-split').value / 100) * W);
    g.drawImage(after, 0, 0);
    if (x > 0) g.drawImage(before, 0, 0, x, H, 0, 0, x, H);
    g.fillStyle = '#ffd166'; g.fillRect(Math.max(0, x - 1), 0, 2, H);
    const fs = Math.max(12, Math.round(W / 40)); g.font = `800 ${fs}px Nunito, system-ui, sans-serif`; g.textBaseline = 'top';
    const tag = (t, tx, align) => { g.textAlign = align; g.lineWidth = 3; g.strokeStyle = 'rgba(0,0,0,0.7)'; g.strokeText(t, tx, fs * 0.5); g.fillStyle = '#fff'; g.fillText(t, tx, fs * 0.5); };
    if (x > fs * 4) tag('Before', fs * 0.5, 'left');
    if (W - x > fs * 4) tag('After', W - fs * 0.5, 'right');
  }
  $('lab-split').addEventListener('input', drawCompare);
  let dragging = false; // drag on the picture to move the line (horizontal only; vertical swipes still scroll)
  const splitAt = (e) => { const r = cv.getBoundingClientRect(); $('lab-split').value = String(Math.round(clamp((e.clientX - r.left) / r.width, 0, 1) * 100)); drawCompare(); };
  cv.addEventListener('pointerdown', (e) => { dragging = true; try { cv.setPointerCapture(e.pointerId); } catch { /* old browsers */ } splitAt(e); });
  cv.addEventListener('pointermove', (e) => { if (dragging) splitAt(e); });
  ['pointerup', 'pointercancel'].forEach((t) => cv.addEventListener(t, () => { dragging = false; }));

  // ---------- open a file ----------
  async function openFile(f) {
    if (busy) { msg('Wait until the current export is done (or press Stop).'); return; }
    msg(''); phase(''); $('lab-result').hidden = true; $('lab-auto-out').textContent = ''; $('lab-understood').textContent = '';
    if (!isImage(f) && !isVideo(f)) { msg(`Not a photo (JPG, PNG, WebP) or video (MP4, MOV, WebM): ${f.name}`); return; }
    const keep = { look: P.look, lookAmt: P.lookAmt };
    P = { ...fresh(), ...keep }; syncUI();
    if (media?.url) URL.revokeObjectURL(media.url);
    try { media?.src?.close?.(); } catch { /* not a bitmap */ }
    $('lab-ai').hidden = true;
    ai = null;
    await dropInput();
    media = null; before = beforeData = null;
    try {
      if (isImage(f)) {
        phase('Opening the photo…');
        let src;
        const dims = await new Promise((ok) => { const i = new Image(), u = URL.createObjectURL(f); i.onload = () => { URL.revokeObjectURL(u); ok([i.naturalWidth, i.naturalHeight]); }; i.onerror = () => { URL.revokeObjectURL(u); ok([0, 0]); }; i.src = u; });
        const px = dims[0] * dims[1], k = px > MAX_PIXELS ? Math.sqrt(MAX_PIXELS / px) : 1; // huge photo: decode straight to 16 MP (export is capped there anyway)
        try { src = k < 1 ? await createImageBitmap(f, { resizeWidth: Math.round(dims[0] * k), resizeHeight: Math.round(dims[1] * k), resizeQuality: 'high' }) : await createImageBitmap(f); } catch {
          src = await new Promise((ok, no) => { const i = new Image(), u = URL.createObjectURL(f); i.onload = () => { URL.revokeObjectURL(u); ok(i); }; i.onerror = () => { URL.revokeObjectURL(u); no(new Error(`This photo cannot be opened in this browser: ${f.name}`)); }; i.src = u; });
        }
        media = { kind: 'image', file: f, src, w: src.width || src.naturalWidth, h: src.height || src.naturalHeight };
      } else {
        phase('Reading the video (sampling 8 frames)…');
        media = await openVideo(f);
      }
    } catch (e) { phase(''); msg(String(e?.message || e)); $('lab-work').hidden = true; return; }
    $('lab-work').hidden = false;
    const vid = media.kind === 'video';
    $('lab-geo').hidden = vid; $('lab-sr-box').hidden = vid; $('lab-trim').hidden = !vid; $('lab-vframe').hidden = !vid; $('lab-img-out').hidden = vid; $('lab-vid-out').hidden = !vid;
    $('lab-meta').textContent = vid ? `🎞️ ${f.name} · ${media.w}×${media.h} · ${media.dur.toFixed(1)} s · ${(f.size / 1048576).toFixed(1)} MB` : `🖼️ ${f.name} · ${media.w}×${media.h} · ${(f.size / 1048576).toFixed(1)} MB`;
    $('lab-droptext').textContent = 'Tap or drop to open another photo or video';
    if (vid) { $('lab-trim-a').value = '0'; $('lab-trim-b').value = media.dur.toFixed(1); $('lab-trim-a').max = $('lab-trim-b').max = media.dur.toFixed(1); $('lab-ptime').max = String(Math.max(0, media.dur - 0.05)); $('lab-ptime').value = String(media.frameAt); $('lab-o-ptime').textContent = `${media.frameAt.toFixed(1)} s`; }
    rebuildBefore();
    let did = false;
    if ($('lab-autodrop').checked) did = runAuto();
    phase(did ? `Auto applied ✅ Ready for a ${resText()} export.` : 'Ready. Press Auto, use the sliders or describe the edit.');
    if (!vid) { aiInfo(); autoAi(); }
  }
  $('lab-file').addEventListener('change', (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) openFile(f); });
  const drop = $('lab-drop');
  const hasFiles = (e) => [...(e.dataTransfer?.types || [])].includes('Files');
  ['dragenter', 'dragover'].forEach((t) => drop.addEventListener(t, (e) => { if (!hasFiles(e)) return; e.preventDefault(); drop.classList.add('over'); }));
  ['dragleave', 'drop'].forEach((t) => drop.addEventListener(t, (e) => { e.preventDefault(); drop.classList.remove('over'); }));
  drop.addEventListener('drop', (e) => { const f = e.dataTransfer?.files?.[0]; if (f) openFile(f); });

  // ---------- video: frames through <video> (fast), or ffmpeg.wasm when the browser cannot play the file ----------
  const once = (t, ev, ms) => new Promise((ok, no) => { const tm = setTimeout(() => no(new Error('timeout')), ms); t.addEventListener(ev, () => { clearTimeout(tm); ok(); }, { once: true }); t.addEventListener('error', () => { clearTimeout(tm); no(new Error('cannot play')); }, { once: true }); });
  const frameCanvas = (src, w, h, maxW) => { const s = Math.min(1, maxW / w), c = document.createElement('canvas'); c.width = Math.max(2, Math.round(w * s)); c.height = Math.max(2, Math.round(h * s)); c.getContext('2d', { willReadFrequently: true }).drawImage(src, 0, 0, c.width, c.height); return c; };
  async function grabFrames(url, times, maxW) {
    const v = document.createElement('video'); v.muted = true; v.playsInline = true; v.preload = 'auto'; v.src = url;
    try {
      await once(v, 'loadedmetadata', 8000);
      const dur = v.duration, w = v.videoWidth, h = v.videoHeight;
      if (!(dur > 0) || !Number.isFinite(dur) || !w || !h) return null;
      const ts = times || Array.from({ length: 8 }, (_, i) => ((i + 0.5) / 8) * dur), out = [];
      for (const t of ts) { v.currentTime = clamp(t, 0, Math.max(0, dur - 0.05)); await once(v, 'seeked', 6000); out.push(frameCanvas(v, w, h, maxW)); }
      return { dur, w, h, frames: out };
    } catch { return null; } finally { v.removeAttribute('src'); v.load(); }
  }
  async function ffInfo(f, path) {
    logTail.length = 0; await f.exec(['-hide_banner', '-i', path]);
    const log = logTail.join('\n'), d = /Duration: (\d+):(\d+):(\d+(?:\.\d+)?)/.exec(log), s = /Video: .*?, (\d{2,5})x(\d{2,5})/.exec(log), r = /rotat\w*\s*(?:of|:)\s*(-?\d+)/.exec(log);
    if (!d || !s) throw new Error('The video engine cannot read this video. Try an MP4 (H.264).');
    let w = +s[1], h = +s[2]; if (r && Math.abs(+r[1]) % 180 === 90) [w, h] = [h, w];
    return { dur: +d[1] * 3600 + +d[2] * 60 + +d[3], w, h };
  }
  async function ffFrames(times, maxW, info) {
    const f = await loadFfmpeg(), path = await mountInput(f), out = [];
    for (const [i, t] of times.entries()) {
      const nm = `lab-f${i}.png`;
      await f.exec(['-hide_banner', '-ss', Math.max(0, t).toFixed(3), '-i', path, '-frames:v', '1', '-vf', `scale=${even(Math.min(maxW, info.w))}:-2`, nm]);
      try { const d = await f.readFile(nm); await f.deleteFile(nm); const b = await createImageBitmap(new Blob([d.buffer], { type: 'image/png' })); out.push(frameCanvas(b, b.width, b.height, maxW)); b.close?.(); } catch { /* past the end */ }
    }
    if (!out.length) throw new Error('No frames could be read from this video.');
    return out;
  }
  async function openVideo(file) {
    const url = URL.createObjectURL(file), m = { kind: 'video', file, url };
    const g = await grabFrames(url, null, PREVIEW_MAX);
    if (g) Object.assign(m, { dur: g.dur, w: g.w, h: g.h, samples: g.frames, viaVideo: true });
    else {
      phase('This browser cannot play the video here: loading the video engine to read it (about 10 MB)…');
      m.file = file; media = m; // mountInput reads media.file
      const f = await loadFfmpeg(), info = await ffInfo(f, await mountInput(f));
      Object.assign(m, info, { samples: await ffFrames(Array.from({ length: 8 }, (_, i) => ((i + 0.5) / 8) * info.dur), PREVIEW_MAX, info), viaVideo: false });
    }
    m.frameAt = ((3.5 / 8) * m.dur); m.frame = m.samples[3] || m.samples[0];
    return m;
  }
  let frameTimer = 0;
  $('lab-ptime').addEventListener('input', () => { $('lab-o-ptime').textContent = `${(+$('lab-ptime').value).toFixed(1)} s`; clearTimeout(frameTimer); frameTimer = setTimeout(showFrame, 250); });
  async function showFrame() {
    if (media?.kind !== 'video' || busy) return;
    const t = +$('lab-ptime').value;
    try {
      const fr = media.viaVideo ? (await grabFrames(media.url, [t], PREVIEW_MAX))?.frames?.[0] : (await ffFrames([t], PREVIEW_MAX, media))[0];
      if (fr) { media.frame = fr; media.frameAt = t; rebuildBefore(); }
    } catch (e) { msg(String(e?.message || e)); }
  }

  // ---------- ffmpeg.wasm (the Clipper's engine, loaded only when needed; same loader as reel.js) ----------
  const loadScript = (src, ready) => new Promise((res, rej) => { if (ready()) return res(); const s = document.createElement('script'); s.src = src; s.dataset.lab = src; s.onload = res; s.onerror = () => rej(new Error('The video engine files did not load. Check the connection and try again.')); document.head.append(s); });
  const logTail = [];
  let onTime = null;
  async function loadFfmpeg() {
    if (ffmpeg) return ffmpeg;
    phase('Loading the video engine (one time, about 10 MB)…');
    await loadScript('/tools/clipper/vendor/util.js', () => typeof FFmpegUtil !== 'undefined');
    await loadScript('/tools/clipper/vendor/ffmpeg.js', () => typeof FFmpegWASM !== 'undefined');
    if (typeof FFmpegWASM === 'undefined' || typeof FFmpegUtil === 'undefined') throw new Error('The video engine did not start. Refresh the page, or try Chrome or Firefox.');
    const f = new FFmpegWASM.FFmpeg();
    f.on('log', ({ message }) => {
      logTail.push(message); if (logTail.length > 40) logTail.shift();
      if (window.__labDebug) console.log(message); // set by the automated test to see the engine's log
      const m = /time=(\d+):(\d+):(\d+(?:\.\d+)?)/.exec(message); if (m && onTime) onTime(+m[1] * 3600 + +m[2] * 60 + +m[3]);
    });
    const base = new URL('/tools/clipper/vendor/', location.href).href;
    const coreURL = await FFmpegUtil.toBlobURL(base + 'ffmpeg-core.js', 'text/javascript');
    phase('Unpacking the video engine…');
    const resp = await fetch(base + 'ffmpeg-core.wasm.gz');
    if (!resp.ok) throw new Error(`Engine file missing (${resp.status}). Refresh the page.`);
    let bytes = new Uint8Array(await resp.arrayBuffer());
    if (bytes[0] === 0x1f && bytes[1] === 0x8b) {
      if (typeof DecompressionStream === 'undefined') throw new Error('This browser is too old to unpack the video engine. Try Chrome or Firefox.');
      bytes = new Uint8Array(await new Response(new Response(bytes).body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
    }
    await f.load({ coreURL, wasmURL: URL.createObjectURL(new Blob([bytes], { type: 'application/wasm' })) });
    ffmpeg = f; return f;
  }
  // the video is mounted (read from disk on demand, not copied into memory); copied in only if mounting fails
  async function mountInput(f) {
    if (inPath) return inPath;
    const ext = (/\.[a-z0-9]{2,4}$/i.exec(media.file.name)?.[0] || '.mp4').toLowerCase();
    try { try { await f.createDir('/labin'); } catch { /* exists */ } await f.mount('WORKERFS', { files: [new File([media.file], `in${ext}`)] }, '/labin'); inPath = `/labin/in${ext}`; } catch {
      await f.writeFile(`lab-in${ext}`, new Uint8Array(await media.file.arrayBuffer())); inPath = `lab-in${ext}`;
    }
    return inPath;
  }
  async function dropInput() {
    if (!inPath || !ffmpeg) { inPath = null; return; }
    try { if (inPath.startsWith('/labin/')) await ffmpeg.unmount('/labin'); else await ffmpeg.deleteFile(inPath); } catch { /* gone */ }
    inPath = null;
  }

  // ---------- output size ----------
  function imgTarget(mode = $('lab-hires').value) {
    const geo = geomDims(), long = Math.max(geo.w, geo.h);
    const goal = { '4k': HIRES_LONG, '2k': 2048 }[mode];
    let s = mode === '2x' ? 2 : goal && long < goal ? goal / long : 1;
    s = Math.max(1, Math.min(s, MAX_UP, Math.sqrt(MAX_PIXELS / (geo.w * geo.h))));
    return { w: Math.round(geo.w * s), h: Math.round(geo.h * s), s, geo };
  }
  function geomDims() { // full-size crop/rotation result, capped at MAX_PIXELS (phone canvas limit)
    const rot = ((P.rot % 360) + 360) % 360, swap = rot === 90 || rot === 270, rw = swap ? media.h : media.w, rh = swap ? media.w : media.h, ar = CROPS[P.crop];
    let cw = rw, chh = rh; if (ar) { if (rw / rh > ar) cw = rh * ar; else chh = rw / ar; }
    const s = Math.min(1, Math.sqrt(MAX_PIXELS / (cw * chh)));
    return { w: Math.max(1, Math.round(cw * s)), h: Math.max(1, Math.round(chh * s)) };
  }
  function vidTarget() {
    const sw = media.w, sh = media.h, short = Math.min(sw, sh), want = { source: short, 1080: 1080, 2160: 2160 }[$('lab-vres').value] || short;
    const s = Math.min(MAX_UP, Math.max(1, want / short));
    return { w: even(sw * s), h: even(sh * s), up: s > 1.001 };
  }
  const resText = () => { if (!media) return ''; const t = media.kind === 'image' ? imgTarget() : vidTarget(); return `${t.w}×${t.h}`; };
  function updateRes() {
    if (!media) return;
    $('lab-target').textContent = `Output: ${resText()}${media.kind === 'image' && imgTarget().s > 1.001 ? ` (upscaled ${imgTarget().s.toFixed(1)}x)` : ''}`;
    $('lab-vwarn').textContent = media.kind === 'video' && $('lab-vres').value === '2160' ? '⚠️ 4K video takes a long time and a lot of memory: on a phone it can stop halfway. Use a computer for 4K.' : '';
    aiInfo();
  }
  ['lab-hires', 'lab-vres'].forEach((id) => $(id).addEventListener('change', updateRes));
  $('lab-q').addEventListener('input', () => { $('lab-o-q').textContent = $('lab-q').value; });

  // ---------- export ----------
  const prog = $('lab-progress'), btn = $('lab-export');
  const resize = (c, w, h) => { const n = document.createElement('canvas'); n.width = w; n.height = h; const g = n.getContext('2d', { willReadFrequently: true }); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.drawImage(c, 0, 0, w, h); return n; };
  function upscale(c, W, H) { // steps of at most 2x with high-quality smoothing
    let cur = c;
    while (cur.width < W || cur.height < H) cur = resize(cur, Math.min(W, cur.width * 2), Math.min(H, cur.height * 2));
    return cur;
  }
  function fit(c, W, H) { // the AI result to the exact export size: halving steps down (or the upscaler if still smaller)
    if (c.width <= W && c.height <= H) return upscale(c, W, H);
    let cur = c;
    while (cur.width / 2 >= W && cur.height / 2 >= H) cur = resize(cur, Math.ceil(cur.width / 2), Math.ceil(cur.height / 2));
    return cur.width === W && cur.height === H ? cur : resize(cur, W, H);
  }

  // ---------- ✨ AI hi-res: Real-ESRGAN 4x in sr-worker.js (128 px tiles; the result is kept for this photo) ----------
  const AI_IN_MAX = MAX_PIXELS / 16, AI_AUTO_PX = 1e6, AI_AUTO_S = 30, AI_TILE_KEY = 'bd316-lab-tile-ms';
  let ai = null, aiWorker = null, aiReject = null;
  const tilesFor = (w, h) => { const n = (v) => (v <= 128 ? 1 : Math.ceil((v - 128) / 112) + 1); return n(w) * n(h); };
  const aiDims = () => { const k = Math.min(1, Math.sqrt(AI_IN_MAX / (media.w * media.h))); return { k, w: Math.max(1, Math.round(media.w * k)), h: Math.max(1, Math.round(media.h * k)) }; };
  const tileMs = () => { try { return clamp(+localStorage.getItem(AI_TILE_KEY) || 1600, 20, 60000); } catch { return 1600; } };
  const aiSecs = () => { const d = aiDims(); return (tilesFor(d.w, d.h) * tileMs()) / 1000 + (aiWorker ? 0 : 3); };
  // AI only where it adds detail. The model sees the photo reduced to <=1 MP (factor k), so it is used only when
  // (a) it sees every real pixel (k = 1), or (b) the reduction is mild (k >= 0.5, at most 4 MP) AND its 4x output
  // covers the export target (4k >= target scale). A bigger photo already has more real detail than the reduced AI
  // input: the export then comes from the original with the normal upscaler.
  const aiTarget = () => { const t = imgTarget(); return t.s > 1.001 ? t : imgTarget('4k'); }; // the button switches to 4K
  const aiHelps = (t = aiTarget()) => { const k = aiDims().k; return t.s > 1.001 && (k >= 1 || (k >= 0.5 && 4 * k >= t.s - 1e-6)); };
  const AI_NO_HELP = 'AI hi-res only helps photos smaller than the target; this one already has enough pixels. ⬇️ Make the file uses the original.';
  const secs = (v) => (v < 90 ? `${Math.max(1, Math.ceil(v))} s` : `${Math.round(v / 60)} min`);
  function aiInfo() {
    if (media?.kind !== 'image') return;
    const d = aiDims(), helps = aiHelps();
    $('lab-sr').textContent = !helps ? '✨ Hi-res (AI): not needed' : ai?.media === media ? '✨ Hi-res (AI): ready' : `✨ Hi-res (AI), about ${secs(aiSecs())}`;
    if (!helps) { $('lab-sr-info').textContent = AI_NO_HELP; return; }
    $('lab-sr-info').textContent = ai?.media === media ? `✨ AI 4x ready (${ai.canvas.width}×${ai.canvas.height}): every upscaled export of this photo uses it.`
      : `Real-ESRGAN 4x on this device, about ${secs(aiSecs())}${d.k < 1 ? ` (the photo is first reduced to ${d.w}×${d.h}: 16 MP limit)` : ''}. Nothing is uploaded.`;
  }
  function stopAi() { try { aiWorker?.terminate(); } catch { /* gone */ } aiWorker = null; }
  function runAi() {
    const m = media, d = aiDims(), c = resize(m.src, d.w, d.h), px = c.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, d.w, d.h).data;
    if (!aiWorker) aiWorker = new Worker('/admin/sr-worker.js', { type: 'module' });
    const w = aiWorker;
    return new Promise((ok, no) => {
      aiReject = no;
      w.onmessage = (e) => {
        const x = e.data;
        if (x.type === 'loading') phase('Loading the AI (one time, about 9 MB)…');
        else if (x.type === 'progress') {
          try { localStorage.setItem(AI_TILE_KEY, String(Math.round(x.ms))); } catch { /* private mode */ }
          prog.value = x.done / x.total; phase(`✨ AI hi-res: tile ${x.done} of ${x.total}, about ${secs(((x.total - x.done) * x.ms) / 1000)} left…`);
        } else if (x.type === 'done') {
          const o = document.createElement('canvas'); o.width = x.w; o.height = x.h; o.getContext('2d').putImageData(new ImageData(x.data, x.w, x.h), 0, 0);
          ai = { media: m, canvas: o, ms: Math.round(x.ms), tiles: tilesFor(d.w, d.h) }; ok(o);
        } else if (x.type === 'error') { stopAi(); no(new Error(x.message)); }
      };
      w.onerror = (e) => { e.preventDefault?.(); stopAi(); no(new Error(e.message || 'the AI worker did not start')); };
      w.postMessage({ type: 'run', w: d.w, h: d.h, data: px }, [px.buffer]);
    }).finally(() => { aiReject = null; });
  }
  const working = (on, showStop) => {
    busy = on; btn.disabled = on; $('lab-sr').disabled = on;
    if (on) { stopped = false; $('lab-stop').hidden = !showStop; prog.hidden = !showStop; prog.value = 0; } else { onTime = null; $('lab-stop').hidden = true; prog.hidden = true; }
  };
  async function autoAi() { // on drop, for small photos with a short estimate. The model runs on the CPU (wasm); a
    // WebGPU adapter is only used as a hint that this is a capable device (phones without one are left to the button)
    const m = media;
    if (!navigator.gpu || m.w * m.h > AI_AUTO_PX || aiSecs() > AI_AUTO_S || !aiHelps()) return;
    let adapter = null; try { adapter = await navigator.gpu.requestAdapter(); } catch { /* none */ }
    if (!adapter || busy || media !== m) return;
    working(true, true);
    try { await runAi(); phase('✨ AI hi-res ready: ⬇️ Make the file uses it for upscaled exports.'); } catch (e) {
      if (stopped) phase('Stopped. ⬇️ Make the file still works with the normal upscaler.'); else msg(`AI hi-res did not work here (${String(e?.message || e)}); the normal upscaler is used.`);
    } finally { working(false); aiInfo(); }
  }
  $('lab-sr').addEventListener('click', async () => {
    if (busy) return;
    msg('');
    if (media?.kind !== 'image') { msg('Pick a photo first.'); return; }
    if (imgTarget().s <= 1.001) { $('lab-hires').value = '4k'; updateRes(); }
    if (!aiHelps()) { aiInfo(); msg(AI_NO_HELP); return; }
    working(true, true); $('lab-result').hidden = true;
    try {
      if (ai?.media !== media) {
        try { await runAi(); } catch (e) { if (stopped) throw e; msg(`AI hi-res did not work here (${String(e?.message || e)}); the normal upscaler was used.`); }
      }
      if (stopped) throw new Error('stopped');
      $('lab-stop').hidden = true; prog.hidden = true;
      await exportImage(); $('lab-result').scrollIntoView({ block: 'nearest' });
    } catch (e) { if (stopped) phase('Stopped.'); else { phase(''); msg(String(e?.message || e)); } } finally { working(false); aiInfo(); }
  });
  function showResult(blob, name, kind, w, h, extra) {
    if (outUrl) URL.revokeObjectURL(outUrl);
    outBlob = blob; outUrl = URL.createObjectURL(blob);
    const img = $('lab-out-img'), vid = $('lab-out-vid');
    img.hidden = kind !== 'image'; vid.hidden = kind !== 'video';
    if (kind === 'image') { img.src = outUrl; vid.removeAttribute('src'); } else { vid.src = outUrl; img.removeAttribute('src'); }
    const a = $('lab-download'); a.href = outUrl; a.download = name;
    $('lab-res').textContent = `${w}×${h} · ${(blob.size / 1048576).toFixed(1)} MB${extra || ''}`;
    $('lab-res').dataset.w = String(w); $('lab-res').dataset.h = String(h);
    const file = new File([blob], name, { type: blob.type }), share = $('lab-share');
    share.hidden = !(navigator.canShare && navigator.canShare({ files: [file] }));
    share.onclick = () => navigator.share({ files: [file], title: 'Bleeding Debts 316' }).catch(() => {});
    $('lab-result').hidden = false;
  }
  const baseName = () => (media.file.name.replace(/\.[^.]+$/, '').replace(/[^\w-]+/g, '-').slice(0, 40) || 'edit');
  async function exportImage() {
    const t = imgTarget(), fmtSel = $('lab-format').value, png = fmtSel === 'png', mime = { png: 'image/png', webp: 'image/webp' }[fmtSel] || 'image/jpeg';
    phase(`Applying the edit at full size (${t.geo.w}×${t.geo.h})…`); await tick();
    const useAi = ai?.media === media && aiHelps(t), src = useAi ? ai.canvas : media.src;
    const c = geomCanvas(src, useAi ? src.width : media.w, useAi ? src.height : media.h, Infinity, MAX_PIXELS), g = c.getContext('2d', { willReadFrequently: true });
    let img = g.getImageData(0, 0, c.width, c.height); colourPass(img, P); g.putImageData(img, 0, 0);
    let out = c;
    if (useAi) { phase(`Fitting the AI result to ${t.w}×${t.h}…`); await tick(); out = fit(c, t.w, t.h); } else if (t.s > 1.001) { phase(`Upscaling to ${t.w}×${t.h}…`); await tick(); out = upscale(c, t.w, t.h); }
    phase('Sharpening and finishing…'); await tick();
    const og = out.getContext('2d', { willReadFrequently: true });
    img = og.getImageData(0, 0, out.width, out.height);
    sharpenPass(img, (P.sharpen / 100) * 1.5 + (t.s > 1.001 && !useAi ? 0.35 : 0)); edgePass(img, P); og.putImageData(img, 0, 0);
    phase('Saving…'); await tick();
    const blob = await new Promise((ok, no) => out.toBlob((b) => (b ? ok(b) : no(new Error('This device ran out of memory for that size. Choose a smaller Hi-res option.'))), mime, png ? undefined : +$('lab-q').value / 100));
    const ext = { 'image/png': 'png', 'image/webp': 'webp' }[blob.type] || 'jpg'; // old Safari makes PNG when asked for WebP
    if (fmtSel === 'webp' && ext !== 'webp') msg('This browser cannot save WebP, so the file is a PNG.');
    showResult(blob, `${baseName()}-bd316.${ext}`, 'image', out.width, out.height, ` · ${ext.toUpperCase()}${useAi ? ' · ✨ AI 4x' : ''}`);
    phase(`Done ✅ ${out.width}×${out.height}`);
  }
  function cubeText(p) {
    const fn = colourFn(p, false), rows = [`LUT_3D_SIZE ${CUBE}`], m = CUBE - 1;
    for (let b = 0; b < CUBE; b++) for (let g = 0; g < CUBE; g++) for (let r = 0; r < CUBE; r++) { const q = fn(r / m, g / m, b / m); rows.push(`${q[0].toFixed(4)} ${q[1].toFixed(4)} ${q[2].toFixed(4)}`); }
    return rows.join('\n') + '\n';
  }
  function basicFilters(p) { // fallback without lut3d: the same steps as separate ffmpeg filters
    const f = [], n = (v) => (+v).toFixed(4), gn = gainsOf(p);
    if (p.levelsOn && p.levels) { const { lo, hi } = p.levels; f.push(`colorlevels=rimin=${n(lo[0] / 255)}:gimin=${n(lo[1] / 255)}:bimin=${n(lo[2] / 255)}:rimax=${n(hi[0] / 255)}:gimax=${n(hi[1] / 255)}:bimax=${n(hi[2] / 255)}`); }
    f.push(`colorchannelmixer=rr=${n(gn[0])}:gg=${n(gn[1])}:bb=${n(gn[2])}`);
    f.push(`eq=gamma=${n(2 ** (p.exposure / 2))}:contrast=${n(1 + p.contrast / 100)}:brightness=${n(p.brightness / 400)}:saturation=${n(1 + p.saturation / 100)}`);
    if (p.shadows || p.highlights) f.push(`curves=all=${curvePts(p).map(([x, y]) => `${x}/${n(clamp(y, 0, 1))}`).join(' ')}`);
    if (p.vibrance) f.push(`vibrance=intensity=${n(p.vibrance / 100)}`);
    return f.join(',');
  }
  async function exportVideo() {
    const a = clamp(+$('lab-trim-a').value || 0, 0, media.dur), b = clamp(+$('lab-trim-b').value || media.dur, 0, media.dur), len = b - a;
    if (!(len > 0.1)) throw new Error('The end must be after the start (trim).');
    const T = vidTarget(), f = await loadFfmpeg(); if (stopped) throw new Error('stopped');
    const path = await mountInput(f);
    phase('Preparing the colour…'); await f.writeFile('lab.cube', new TextEncoder().encode(cubeText(P)));
    const graph = (mode) => {
      const colour = mode === 'lut' ? 'lut3d=file=lab.cube:interp=tetrahedral' : mode === 'basic' ? basicFilters(P) : 'null';
      let s = `[0:v]${colour},format=yuv420p`;
      if (P.sharpen) s += `,unsharp=5:5:${((P.sharpen / 100) * 1.5).toFixed(2)}`;
      const g = [], k = P.lookAmt / 100;
      if (mode !== 'plain' && P.look !== 'none' && k > 0) {
        if (k >= 0.995) g.push(`${s},${LK.lookFor(P.look)},format=yuv420p[c]`);
        else g.push(`${s},split[a][b]`, `[b]${LK.lookFor(P.look)},format=yuv420p[l]`, `[l][a]blend=all_mode=normal:all_opacity=${k.toFixed(3)}[c]`);
      } else g.push(`${s}[c]`);
      let t = '[c]null';
      if (P.vignette) t += `,vignette=angle=${((P.vignette / 100) * (Math.PI / 3)).toFixed(4)}`;
      t += T.up ? `,scale=${T.w}:${T.h}:flags=lanczos,unsharp=5:5:0.4` : `,scale=${T.w}:${T.h}`;
      g.push(`${t},setsar=1,format=yuv420p[vout]`);
      return g.join(';');
    };
    const big = T.w * T.h > 2.2e6;
    const enc = ['-map', '[vout]', '-map', '0:a:0?', '-c:v', 'libx264', '-preset', big ? 'ultrafast' : 'veryfast', '-crf', '20', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', '-t', len.toFixed(3), 'lab-out.mp4'];
    onTime = (t) => { prog.value = Math.min(1, t / len); phase(`Rendering ${Math.round(Math.min(1, t / len) * 100)}%…`); };
    let data = null, used = null;
    for (const mode of ['lut', 'basic', 'plain']) {
      phase('Rendering 0%…'); logTail.length = 0;
      const code = await f.exec(['-hide_banner', '-ss', a.toFixed(3), '-t', len.toFixed(3), '-i', path, '-filter_complex', graph(mode), ...enc]);
      if (stopped) throw new Error('stopped');
      try { data = code === 0 ? await f.readFile('lab-out.mp4') : null; } catch { data = null; }
      try { await f.deleteFile('lab-out.mp4'); } catch { /* none */ }
      if (data && data.length > 1000) { used = mode; break; }
      data = null;
    }
    try { await f.deleteFile('lab.cube'); } catch { /* gone */ }
    if (!data) throw new Error(`The video engine could not make the video. ${logTail.filter((m) => /error|invalid|unable|not found|failed|memory/i.test(m)).slice(-2).join(' ') || 'Try a shorter trim, Source resolution, or a computer.'}`);
    if (used === 'basic') msg('The precise colour step is not available on this device, so a close match was used.');
    if (used === 'plain') msg('The colour edit could not be applied on this device; the video was exported without it.');
    showResult(new Blob([data.buffer], { type: 'video/mp4' }), `${baseName()}-bd316.mp4`, 'video', T.w, T.h, ` · ${len.toFixed(1)} s · MP4`);
    prog.value = 1; phase(`Done ✅ ${T.w}×${T.h}, ${len.toFixed(1)} s`);
  }
  btn.addEventListener('click', async () => {
    if (busy) return;
    msg('');
    if (!media) { msg('Pick a photo or video first.'); return; }
    const vid = media.kind === 'video'; working(true, vid); $('lab-result').hidden = true;
    try { await (vid ? exportVideo() : exportImage()); $('lab-result').scrollIntoView({ block: 'nearest' }); } catch (e) {
      if (stopped) phase('Stopped.'); else { phase(''); msg(String(e?.message || e)); }
    } finally { working(false); }
  });
  $('lab-stop').addEventListener('click', () => {
    stopped = true; phase('Stopping…');
    if (aiReject) { stopAi(); aiReject(new Error('stopped')); return; } // AI run: the loaded video engine stays
    try { ffmpeg?.terminate(); } catch { /* already stopped */ } ffmpeg = null; inPath = null;
  });

  // for the automated check: the parser and the current settings (read-only copies)
  window.__lab = { parse: parsePrompt, get: () => JSON.parse(JSON.stringify(P)), out: () => outBlob, ai: () => ai && { canvas: ai.canvas, ms: ai.ms, tiles: ai.tiles } };
})();
