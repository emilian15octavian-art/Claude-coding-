/* Pure, testable builders for Clipper Studio: ffmpeg arguments, moment scoring and caption timing.
   Works in the browser (window.ClipBuild) and in Node (module.exports) so a simulation can check it.
   Key rule: args are passed to ffmpeg WITHOUT a shell, so filter expressions use NO single quotes,
   and any comma inside a filter parameter (e.g. between(t,a,b), min(a,b)) is escaped as "\,". */
(function (root) {
  const fxs = (fx) => Math.min(1, Math.max(0, Number.isFinite(+fx) ? +fx : 0.5)).toFixed(3);
  // Fill the frame: scale to cover, then crop. fx (0..1) moves the crop window left/right (0.5 = centre).
  const reframe = (P, fx = 0.5) => `scale=${P.w}:${P.h}:force_original_aspect_ratio=increase,crop=${P.w}:${P.h}:(iw-${P.w})*${fxs(fx)}:(ih-${P.h})/2,setsar=1`;
  // fps is fixed at 30 before and inside zoompan: zoompan otherwise re-times every frame to 25 fps, which slows the picture against the sound.
  const zoom = (P) => `fps=30,zoompan=z=min(zoom+0.0006\\,1.08):d=1:x=iw/2-(iw/zoom/2):y=ih/2-(ih/zoom/2):s=${P.w}x${P.h}:fps=30`;
  const even = (n) => Math.max(2, Math.round(n / 2) * 2);
  // Looks. 'lofi' = the camcorder / phone-footage trend: crushed colour, slight RGB fringe and softness, moving film
  // grain, faint scanlines and a vignette. It turns compression artefacts into style instead of fighting them.
  // (The fast engine in fast.js draws the same look on a canvas.) Every filter is in ffmpeg and in ffmpeg.wasm.
  const LOOKS = {
    clean: '',
    lofi: 'eq=contrast=1.1:saturation=0.85:gamma=0.96,rgbashift=rh=-3:bh=3:edge=smear,gblur=sigma=0.5,noise=alls=12:allf=t+u,drawgrid=w=iw:h=4:t=1:c=black@0.16,vignette=angle=PI/4.5',
  };
  const lookChain = (look) => LOOKS[look] || '';

  // The base picture, ending in label [b0]. fit: 'fill' (crop) or 'blur' (whole picture over a blurred copy of itself).
  function baseChain(P, { fit = 'fill', fx = 0.5, punch = false } = {}) {
    if (fit === 'blur') {
      const bw = even(P.w / 4), bh = even(P.h / 4);
      return `[0:v]split=2[s1][s2];` +
        `[s1]scale=${bw}:${bh}:force_original_aspect_ratio=increase,crop=${bw}:${bh},boxblur=8:2,scale=${P.w}:${P.h},setsar=1[bg];` +
        `[s2]scale=${P.w}:${P.h}:force_original_aspect_ratio=decrease,setsar=1[fg];` +
        `[bg][fg]overlay=(W-w)/2:(H-h)/2${punch ? ',' + zoom(P) : ''}[b0]`;
    }
    return `[0:v]${reframe(P, fx)}${punch ? ',' + zoom(P) : ''}[b0]`;
  }

  // overlays: [{ from, to, x, y }] in draw order; input 0 is the video, overlay PNGs are inputs 1..N.
  // bar: a retention progress bar along the bottom that fills over the clip.
  function filterComplex(P, overlays = [], opts = {}) {
    if (typeof opts === 'boolean') opts = { punch: opts };
    const parts = [baseChain(P, opts)];
    let label = 'b0', n = 0;
    if (lookChain(opts.look)) { parts.push(`[b0]${lookChain(opts.look)}[bl]`); label = 'bl'; }
    overlays.forEach((o, i) => {
      const out = `b${++n}`;
      const en = `enable=between(t\\,${(+o.from).toFixed(2)}\\,${(+o.to).toFixed(2)})`;
      parts.push(`[${label}][${i + 1}:v]overlay=${o.x}:${o.y}:${en}[${out}]`);
      label = out;
    });
    if (opts.bar && opts.len > 0) {
      const bh = even(P.h * 0.008), out = `b${++n}`;
      parts.push(`color=c=0xe5383b:s=${P.w}x${bh}:d=${(+opts.len).toFixed(2)}[pb]`);
      parts.push(`[${label}][pb]overlay=x=-w+w*t/${(+opts.len).toFixed(2)}:y=H-h[${out}]`);
      label = out;
    }
    parts.push(`[${label}]format=yuv420p[vout]`);
    return { complex: parts.join(';'), out: 'vout', inputs: overlays.length };
  }

  // Bitrate is capped so a clip stays under ~21 MB whatever its length (the Studio upload limit is 24 MB).
  const ENC = (crf, len) => {
    const kbps = Math.max(600, Math.min(6000, Math.floor((21 * 8192) / Math.max(1, +len || 20)) - 160));
    return ['-c:v', 'libx264', '-preset', 'ultrafast', '-crf', String(crf || 26), '-maxrate', `${kbps}k`, '-bufsize', `${kbps * 2}k`, '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', '-shortest'];
  };

  // Full exec args. overlayFiles: array of filenames already written to the ffmpeg FS (PNG).
  function argsFor({ start, len, P, overlays = [], overlayFiles = [], punch = false, bar = false, fit = 'fill', fx = 0.5, look = 'clean', crf, out, src = 'in' }) {
    const fc = filterComplex(P, overlays, { punch, bar, fit, fx, len, look });
    const a = ['-ss', String(start), '-t', String(len), '-i', src]; // -t before -i: it limits THIS input, not the next one
    for (const f of overlayFiles) a.push('-i', f);
    a.push('-filter_complex', fc.complex, '-map', `[${fc.out}]`, '-map', '0:a?', ...ENC(crf, len), '-t', String(len), out);
    return a;
  }

  // Plain reframe only — the always-works fallback.
  function baseArgs({ start, len, P, out, crf, src = 'in' }) {
    return ['-ss', String(start), '-t', String(len), '-i', src, '-vf', reframe(P), ...ENC(crf, len), '-t', String(len), out];
  }

  /* ---------- moment scoring (audio loudness envelope -> ranked clip starts) ----------
     env: loudness per hop (any scale). Returns [{ start, len, score (0..1), parts: { energy, hook, dynamics } }], best first.
     - energy: how loud the clip is overall
     - hook: how hard the first 3 seconds hit compared with what came just before (a drop, a scream, a first line)
     - dynamics: how much the clip moves (not one flat level)
     Starts are snapped to the nearest sudden rise so a clip begins ON the hit, not just before or after it. */
  function scoreMoments(env, hop, dur, len, want, { auto = false } = {}) {
    const n = env.length; if (!n || !(dur > 0)) return [];
    const sorted = Array.from(env).sort((a, b) => a - b);
    const ref = sorted[Math.floor(n * 0.95)] || sorted[n - 1] || 1;
    const e = Array.from(env, (v) => Math.min(1.5, v / (ref || 1)));
    const pre = new Float64Array(n + 1); for (let i = 0; i < n; i++) pre[i + 1] = pre[i] + e[i];
    const mean = (a, b) => { a = Math.max(0, a); b = Math.min(n, b); return b > a ? (pre[b] - pre[a]) / (b - a) : 0; };
    const flux = e.map((v, i) => (i ? Math.max(0, v - e[i - 1]) : 0));
    const per = Math.max(1, Math.round(len / hop)), h3 = Math.max(1, Math.round(3 / hop)), h2 = Math.max(1, Math.round(2 / hop));
    const step = Math.max(1, Math.round(0.5 / hop));
    const cands = [];
    for (let i = 0; i + per <= n; i += step) {
      const energy = mean(i, i + per);
      const hook = Math.max(0, mean(i, i + h3) - mean(i - h2, i)) + 0.35 * mean(i, i + h3);
      let v = 0; for (let j = i; j < i + per; j++) v += (e[j] - energy) ** 2;
      cands.push({ i, energy, hook, dynamics: Math.sqrt(v / per) });
    }
    if (!cands.length) return [{ start: 0, len: Math.min(len, dur), score: 0.5, parts: { energy: 0.5, hook: 0.5, dynamics: 0.5 } }];
    const mx = (k) => Math.max(1e-9, ...cands.map((c) => c[k]));
    const mE = mx('energy'), mH = mx('hook'), mD = mx('dynamics');
    for (const c of cands) { c.parts = { energy: c.energy / mE, hook: c.hook / mH, dynamics: c.dynamics / mD }; c.score = 0.4 * c.parts.energy + 0.4 * c.parts.hook + 0.2 * c.parts.dynamics; }
    cands.sort((a, b) => b.score - a.score);
    const snapR = Math.max(1, Math.round(1 / hop));
    const picks = [];
    for (const c of cands) {
      // snap to the strongest sudden rise within ±1 s
      let bi = c.i, bf = 0;
      for (let j = Math.max(1, c.i - snapR); j <= Math.min(n - 1, c.i + snapR); j++) if (flux[j] > bf) { bf = flux[j]; bi = j; }
      let start = Math.max(0, bi * hop - 0.12), L = len;
      if (auto) { // end on the quietest point between 75% and 150% of the asked length (a natural breath)
        let qi = -1, qv = Infinity;
        for (let j = bi + Math.round(per * 0.75); j <= Math.min(n - 1, bi + Math.round(per * 1.5)); j++) if (e[j] < qv) { qv = e[j]; qi = j; }
        if (qi > 0) L = Math.max(5, qi * hop - start);
      }
      if (start + L > dur) { if (auto) L = dur - start; else start = Math.max(0, dur - L); }
      if (L < Math.min(5, len)) continue;
      if (picks.every((p) => start + L <= p.start + p.len * 0.2 || start >= p.start + p.len * 0.8)) picks.push({ start: +start.toFixed(2), len: +L.toFixed(2), score: c.score, parts: c.parts });
      if (picks.length >= want) break;
    }
    return picks;
  }

  /* ---------- caption timing ----------
     words: [{ text, start, end }] -> phrases of at most maxWords / maxChars, broken on pauses and sentence ends. */
  function phrases(words, { maxWords = 3, maxChars = 18, gap = 0.6 } = {}) {
    const out = []; let cur = [];
    const flush = () => { if (cur.length) { out.push({ words: cur, start: cur[0].start, end: cur[cur.length - 1].end }); cur = []; } };
    for (const w of words) {
      const t = String(w.text || '').trim(); if (!t) continue;
      const prev = cur[cur.length - 1];
      const chars = cur.reduce((s, x) => s + x.text.length + 1, 0) + t.length;
      if (prev && (cur.length >= maxWords || chars > maxChars || w.start - prev.end > gap || /[.!?…]$/.test(prev.text))) flush();
      cur.push({ text: t, start: +w.start, end: +w.end });
    }
    flush();
    return out;
  }
  // When the speech model only gives sentence-level times, spread the words across the sentence by their length.
  function spreadWords(chunks) {
    const out = [];
    for (const c of chunks) {
      const ws = String(c.text || '').trim().split(/\s+/).filter(Boolean); if (!ws.length) continue;
      // times from the speech model can be missing or nonsense: fall back to a sane window (max 30 s per sentence)
      const fin = (v) => (Number.isFinite(+v) && +v >= 0 && +v < 86400 ? +v : NaN);
      const a = fin(c.start) || 0, e0 = fin(c.end);
      const b = Math.min(a + 30, Math.max(a + 0.2 * ws.length, e0 > a ? e0 : a + 0.4 * ws.length));
      const total = ws.reduce((s, w) => s + w.length + 1, 0); let t = a;
      for (const w of ws) { const d = (b - a) * (w.length + 1) / total; out.push({ text: w, start: +t.toFixed(3), end: +(t + d).toFixed(3) }); t += d; }
    }
    return out;
  }
  // One overlay per highlighted word: [{ phrase (index), active (word index), from, to }], clipped to the clip length.
  function karaokeSteps(phr, len, max = 90) {
    const steps = [];
    phr.forEach((p, pi) => p.words.forEach((w, wi) => {
      const next = p.words[wi + 1];
      const from = Math.max(0, w.start), to = Math.min(len, next ? next.start : Math.max(w.end, w.start + 0.25));
      if (to - from >= 0.04) steps.push({ phrase: pi, active: wi, from, to });
    }));
    if (steps.length <= max) return steps;
    // too many words for one clip: show whole phrases instead (no per-word highlight)
    return phr.map((p, pi) => ({ phrase: pi, active: -1, from: Math.max(0, p.start), to: Math.min(len, Math.max(p.end, p.start + 0.4)) })).filter((s) => s.to > s.from).slice(0, max);
  }

  const api = { LOOKS, lookChain, reframe, baseChain, filterComplex, argsFor, baseArgs, scoreMoments, phrases, spreadWords, karaokeSteps };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.ClipBuild = api;
})(typeof window !== 'undefined' ? window : globalThis);
