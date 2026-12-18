// Lyric detection on the phone: Whisper (transformers.js, Apache-2.0, model downloaded once from
// huggingface.co and cached) hears the song and returns timed words; the words are grouped into
// on-screen lines; when you paste the lyric sheet, the sheet is aligned to what was heard so every
// line and word gets its time and Whisper's wrong words are replaced by your real words.
// Everything stays editable in the Lyrics editor (text, times, split, merge).

export const MODELS = {
  base: { id: 'onnx-community/whisper-base_timestamped', size: 75, name: 'Base (75 MB, good on vocals)' },
  tiny: { id: 'onnx-community/whisper-tiny_timestamped', size: 40, name: 'Tiny (40 MB, faster)' },
  small: { id: 'onnx-community/whisper-small_timestamped', size: 250, name: 'Small (250 MB, best, slow)' },
};

// ---------- text helpers ----------
export const norm = (w) => String(w).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9']/g, '');
const lev = (a, b) => { if (a === b) return 0; const m = a.length, n = b.length; if (!m || !n) return Math.max(m, n); let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) { const cur = [i]; for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); prev = cur; } return prev[n]; };
/** 0..1 similarity of two words (sounds-alike spelling mistakes score high). */
export const wordSim = (a, b) => { const x = norm(a), y = norm(b); if (!x || !y) return 0; return 1 - lev(x, y) / Math.max(x.length, y.length); };

/** Whisper chunks [{text, timestamp:[s,e]}] -> [{w, s, e}] (drops empty / bracket noise like [Music]). */
export function chunksToWords(chunks) {
  const out = [];
  for (const c of chunks || []) {
    const w = String(c.text || '').trim(); const [s, e] = c.timestamp || [];
    if (!w || /^[[(♪].*[\])♪]$/.test(w) || /^[♪♫\s]+$/.test(w) || !Number.isFinite(s)) continue;
    out.push({ w, s: +s.toFixed(3), e: +(Number.isFinite(e) ? e : s + 0.3).toFixed(3) });
  }
  return out;
}

/** Group heard words into on-screen lines: break on a pause, a sentence end, or a long line. */
export function wordsToLines(words, { gap = 0.65, maxWords = 7, maxSec = 4.5 } = {}) {
  const lines = []; let cur = [];
  const flush = () => { if (cur.length) lines.push({ text: cur.map((x) => x.w).join(' ').replace(/\s+([,.!?;:])/g, '$1'), start: cur[0].s, end: cur.at(-1).e, words: cur }); cur = []; };
  for (const w of words) {
    const prev = cur.at(-1);
    if (prev && (w.s - prev.e > gap || cur.length >= maxWords || w.e - cur[0].s > maxSec || /[.!?]$/.test(prev.w))) flush();
    cur.push(w);
  }
  flush(); return lines;
}

/**
 * Align the lyric sheet (lines you typed/pasted) to the heard words. Global alignment (Needleman-Wunsch)
 * over words with fuzzy matching, so wrong/missing/extra heard words do not shift everything after them.
 * Sheet words that got no match take times interpolated between their matched neighbours.
 * Returns [{text, start, end, words:[{w, s, e, heard, ok}]}], one per sheet line, plus stats.
 */
export function alignSheet(sheetLines, heard, { songLen } = {}) {
  const sheet = []; sheetLines.forEach((line, li) => String(line).split(/\s+/).filter(Boolean).forEach((w) => sheet.push({ w, li })));
  const n = sheet.length, m = heard.length; if (!n) return { lines: [], matched: 0, fixed: 0 };
  const GAP = -0.45; const score = (i, j) => { const s = wordSim(sheet[i].w, heard[j].w); return s >= 0.5 ? s : s - 1; };
  // DP in typed arrays (n*m up to ~600x900 for a whole song)
  const W = m + 1; const D = new Float32Array((n + 1) * W); const B = new Uint8Array((n + 1) * W);
  for (let i = 1; i <= n; i++) { D[i * W] = i * GAP; B[i * W] = 1; }
  for (let j = 1; j <= m; j++) { D[j] = j * GAP; B[j] = 2; }
  for (let i = 1; i <= n; i++) for (let j = 1; j <= m; j++) {
    const a = D[(i - 1) * W + j - 1] + score(i - 1, j - 1), b = D[(i - 1) * W + j] + GAP, c = D[i * W + j - 1] + GAP;
    if (a >= b && a >= c) { D[i * W + j] = a; B[i * W + j] = 0; } else if (b >= c) { D[i * W + j] = b; B[i * W + j] = 1; } else { D[i * W + j] = c; B[i * W + j] = 2; }
  }
  const pair = new Array(n).fill(-1);
  for (let i = n, j = m; i > 0 || j > 0;) { const b = B[i * W + j]; if (i > 0 && j > 0 && b === 0) { if (wordSim(sheet[i - 1].w, heard[j - 1].w) >= 0.5) pair[i - 1] = j - 1; i--; j--; } else if (i > 0 && (b === 1 || j === 0)) i--; else j--; }
  // times: matched words take the heard time; the rest are spread between matched neighbours
  const T = sheet.map((x, i) => (pair[i] >= 0 ? { s: heard[pair[i]].s, e: heard[pair[i]].e } : null));
  const end = songLen || heard.at(-1)?.e || n * 0.5;
  for (let i = 0; i < n; i++) if (!T[i]) {
    let a = i - 1; while (a >= 0 && !T[a]) a--; let b = i + 1; while (b < n && !T[b]) b++;
    const t0 = a >= 0 ? T[a].e : Math.max(0, (b < n ? T[b].s : end) - (b - a - 1) * 0.4), t1 = b < n ? T[b].s : Math.min(end, t0 + (b - a - 1) * 0.4);
    const cnt = b - a - 1, d = Math.max(0.12, (t1 - t0) / cnt);
    for (let q = a + 1; q < b; q++) { const s = t0 + (q - a - 1) * d; T[q] = { s, e: s + d * 0.9, guess: true }; }
    i = b - 1;
  }
  const lines = sheetLines.map((text) => ({ text: String(text).trim(), words: [] }));
  let fixed = 0;
  sheet.forEach((x, i) => { const h = pair[i] >= 0 ? heard[pair[i]].w : null; const ok = !!h && norm(h) === norm(x.w); if (h && !ok) fixed++;
    lines[x.li].words.push({ w: x.w, s: +T[i].s.toFixed(3), e: +T[i].e.toFixed(3), heard: h, ok, guess: !!T[i].guess }); });
  for (const l of lines) { l.start = l.words[0]?.s ?? 0; l.end = l.words.at(-1)?.e ?? l.start + 1; }
  // keep lines in order and on screen long enough to read (min 0.8 s, never overlapping the next line)
  lines.forEach((l, i) => { const nx = lines[i + 1]; l.end = Math.max(l.end, l.start + 0.8); if (nx && l.end > nx.start - 0.05) l.end = Math.max(l.start + 0.3, nx.start - 0.05); });
  return { lines: lines.filter((l) => l.words.length), matched: pair.filter((x) => x >= 0).length, total: n, fixed, unmatched: pair.filter((x) => x < 0).length };
}

/** Lines needing a look: unmatched (guessed) words or heard-but-different words. */
export const reviewFlags = (line) => (line.words || []).filter((w) => w.guess || (w.heard && !w.ok)).map((w) => w.w);

// ---------- audio ----------
/**
 * Decode a song to 16 kHz mono focused on the voice: mid (L+R) channel, band-pass 150 Hz - 5 kHz,
 * gentle compression. Uses OfflineAudioContext (browser).
 */
export async function vocalPcm(blob, { from = 0, to = Infinity } = {}) {
  const ab = await blob.arrayBuffer(); const ctx = new OfflineAudioContext(1, 16000, 16000);
  const buf = await ctx.decodeAudioData(ab.slice(0));
  const a = Math.max(0, from), b = Math.min(buf.duration, to); const len = Math.max(1, Math.ceil((b - a) * 16000));
  const oc = new OfflineAudioContext(1, len, 16000); const src = oc.createBufferSource(); src.buffer = buf;
  const hp = oc.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 150;
  const lp = oc.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 5000;
  const cmp = oc.createDynamicsCompressor(); cmp.threshold.value = -28; cmp.ratio.value = 3;
  src.connect(hp).connect(lp).connect(cmp).connect(oc.destination); src.start(0, a, b - a);
  return (await oc.startRendering()).getChannelData(0);
}

let asrCache = null;
/** Load Whisper once (download progress reported), reusing it for the session. */
export async function loadAsr(modelKey = 'base', onProgress) {
  const id = (MODELS[modelKey] || MODELS.base).id;
  if (asrCache?.id === id) return asrCache.asr;
  // transformers.js is a separate bundle (build/asr.js) so the editor itself stays small; the ONNX
  // runtime ships in the app (build/ort/), only the model is downloaded (once, then cached)
  const asrUrl = new URL('build/asr.js', document.baseURI).href;
  const T = await import(/* runtime */ asrUrl);
  T.env.allowLocalModels = false; T.env.useBrowserCache = true;
  if (T.env.backends?.onnx?.wasm) { const ort = new URL('build/ort/', document.baseURI).href; T.env.backends.onnx.wasm.wasmPaths = { mjs: `${ort}ort-wasm-simd-threaded.asyncify.mjs`, wasm: `${ort}ort-wasm-simd-threaded.asyncify.wasm` }; T.env.backends.onnx.wasm.numThreads = 1; }
  const files = new Map();
  const asr = await T.pipeline('automatic-speech-recognition', id, { dtype: 'q8', device: 'wasm',
    progress_callback: (e) => { if (e.status === 'progress' && e.total) { files.set(e.file, [e.loaded, e.total]); const [l, t] = [...files.values()].reduce((s, [x, y]) => [s[0] + x, s[1] + y], [0, 0]); onProgress?.(l / t, `Downloading the lyric model ${Math.round(l / 1e6)}/${Math.round(t / 1e6)} MB (once)`); } } });
  asrCache = { id, asr }; return asr;
}

/**
 * Detect the sung words in a song. opts: {model, lang ('en'|'ro'|null=auto), from, to, onProgress, asr (inject for tests)}
 * Returns {words:[{w,s,e}], lines, text, seconds}.
 */
export async function detectLyrics(blob, opts = {}) {
  const t0 = performance.now();
  // watchdog: Cancel (opts.signal) or a stalled download/inference never leaves the app stuck
  let last = Date.now(), limit = opts.stallMs ?? 45000, iv = 0;
  const watch = new Promise((_, rej) => { iv = setInterval(() => { if (opts.signal?.aborted) rej(new Error('Cancelled')); else if (Date.now() - last > limit) rej(new Error('network stalled: no progress')); }, 250); });
  const step = (p, ms) => { last = Date.now(); limit = ms ?? opts.stallMs ?? 45000; return Promise.race([p, watch]); };
  const prog = (f, t) => { last = Date.now(); opts.onProgress?.(f, t); };
  try {
  const asr = opts.asr || (await step(loadAsr(opts.model, prog)));
  prog(0, 'Listening to the vocals');
  const pcm = await step(vocalPcm(blob, opts)); const from = Math.max(0, opts.from || 0);
  // 30 s windows, 5 s overlap; words are kept from the window they sit most inside
  const W = 30 * 16000, HOP = 25 * 16000; const words = [];
  for (let off = 0; off < pcm.length; off += HOP) {
    const part = pcm.subarray(off, Math.min(pcm.length, off + W)); if (part.length < 8000) break;
    const r = await step(asr(part, { return_timestamps: 'word', language: opts.lang || null, task: 'transcribe' }), opts.windowMs ?? 300000);
    const base = off / 16000;
    for (const w of chunksToWords(r.chunks)) { const s = w.s + base, e = w.e + base; if (off > 0 && s < base + 2.5) continue; if (off + W < pcm.length && s > base + 27.5) continue; words.push({ w: w.w, s: +(s + from).toFixed(3), e: +(e + from).toFixed(3) }); }
    prog(Math.min(1, (off + W) / pcm.length), `Hearing the words ${Math.min(100, Math.round(((off + W) / pcm.length) * 100))}%`);
    if (off + W >= pcm.length) break;
  }
  return { words, lines: wordsToLines(words), text: words.map((x) => x.w).join(' '), seconds: (performance.now() - t0) / 1000 };
  } finally { clearInterval(iv); }
}

/** Text items for the timeline from detected/aligned lines (word times kept for karaoke highlight). */
export function lyricTextItems(lines, { style = 'lyric', offset = 0, uid = (p) => `${p}${Math.random().toString(36).slice(2, 8)}`, len = Infinity } = {}) {
  return lines.filter((l) => l.end - offset > 0 && l.start - offset < len).map((l) => {
    const start = Math.max(0, l.start - offset), end = Math.min(len, l.end - offset);
    return { id: uid('t'), text: l.text, style, lyric: true, start: +start.toFixed(3), end: +Math.max(start + 0.3, end).toFixed(3), x: 0.5, y: style === 'bd-lyric' ? 0.93 : 0.72, scale: 1, rot: 0,
      wt: (l.words || []).map((w) => +Math.max(0, w.s - offset - start).toFixed(3)), review: reviewFlags(l).length ? reviewFlags(l) : undefined,
      anim: style === 'bd-lyric' ? { in: 'fade', out: 'fade', loop: 'none' } : { in: 'words', out: 'fade', loop: 'none' } };
  });
}
