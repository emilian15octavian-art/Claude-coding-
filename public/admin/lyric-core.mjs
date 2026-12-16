// 🎤 Lyric Studio core (AS-4): pure functions for timed lyrics, shared by the admin UI and tests/lyric.test.mjs.
// A line is { t: seconds from the start of the reel, text, words?: [{ t, text }] }. The text always comes from the
// band's sheets (content-lyrics/ via hooks.json); these helpers only move times, never invent words.

const two = (n) => String(Math.floor(n)).padStart(2, '0');
const lrcStamp = (t) => `[${two(t / 60)}:${two(t % 60)}.${two((t % 1) * 100)}]`;
const srtStamp = (t) => `${two(t / 3600)}:${two((t % 3600) / 60)}:${two(t % 60)},${String(Math.round((t % 1) * 1000)).padStart(3, '0').slice(0, 3)}`;

export const sortLines = (lines) => [...lines].filter((l) => l && l.text && Number.isFinite(l.t) && l.t >= 0).sort((a, b) => a.t - b.t);

// .lrc: [mm:ss.xx]line; word-level "enhanced" stamps <mm:ss.xx>word are read when present
export const toLrc = (lines, { title, artist = 'Bleeding Debts 316' } = {}) => [
  ...(title ? [`[ti:${title}]`] : []), `[ar:${artist}]`,
  ...sortLines(lines).map((l) => `${lrcStamp(l.t)}${l.words?.length ? l.words.map((w) => `<${lrcStamp(w.t).slice(1, -1)}>${w.text}`).join(' ') : l.text}`),
].join('\n') + '\n';

export const fromLrc = (txt) => {
  const out = [];
  for (const raw of String(txt).split(/\r?\n/)) {
    const stamps = [...raw.matchAll(/\[(\d{1,2}):(\d{1,2}(?:[.:]\d{1,3})?)\]/g)];
    if (!stamps.length) continue;
    const body = raw.replace(/\[[^\]]*\]/g, '').trim();
    const words = [...body.matchAll(/<(\d{1,2}):(\d{1,2}(?:\.\d{1,3})?)>\s*([^<]+)/g)].map((m) => ({ t: +m[1] * 60 + parseFloat(m[2]), text: m[3].trim() }));
    const text = words.length ? words.map((w) => w.text).join(' ') : body;
    if (!text) continue;
    for (const s of stamps) out.push({ t: +s[1] * 60 + parseFloat(s[2].replace(':', '.')), text, ...(words.length ? { words } : {}) });
  }
  return sortLines(out);
};

// .srt: each line lasts until the next one starts (or `tail` seconds for the last)
export const toSrt = (lines, tail = 3) => {
  const ls = sortLines(lines);
  return ls.map((l, i) => `${i + 1}\n${srtStamp(l.t)} --> ${srtStamp(ls[i + 1] ? ls[i + 1].t : l.t + tail)}\n${l.text}\n`).join('\n');
};
export const fromSrt = (txt) => sortLines(String(txt).replace(/\r/g, '').split(/\n\n+/).map((block) => {
  const m = block.match(/(\d{2}):(\d{2}):(\d{2})[,.](\d{1,3})\s*-->/);
  if (!m) return null;
  const text = block.split('\n').slice(block.split('\n').findIndex((x) => x.includes('-->')) + 1).join(' ').trim();
  return { t: +m[1] * 3600 + +m[2] * 60 + +m[3] + +m[4].padEnd(3, '0') / 1000, text };
}).filter(Boolean));

// the Hook Reel textarea format: "seconds | line"
export const toRows = (lines) => sortLines(lines).map((l) => `${l.t.toFixed(2)} | ${l.text}`).join('\n');

// tap-to-time: the band taps once per line while the song plays; tap i becomes line i's start (rounded to 10 ms)
export const applyTaps = (texts, taps) => texts.map((text, i) => (Number.isFinite(taps[i]) ? { t: Math.round(Math.max(0, taps[i]) * 100) / 100, text } : null)).filter(Boolean);

// nudge one line (or all from it) by ms, never before 0 and never past the next line
export const nudge = (lines, i, ms, { ripple = false } = {}) => {
  const ls = sortLines(lines).map((l) => ({ ...l }));
  const d = ms / 1000;
  for (let k = i; k < (ripple ? ls.length : i + 1); k++) ls[k].t = Math.max(0, Math.round((ls[k].t + d) * 1000) / 1000);
  if (!ripple && ls[i + 1] && ls[i].t >= ls[i + 1].t) ls[i].t = Math.max(0, ls[i + 1].t - 0.05);
  if (i > 0 && ls[i].t <= ls[i - 1].t) ls[i].t = ls[i - 1].t + 0.05;
  return ls;
};

// peaks for a waveform: N buckets of max |sample| from a mono Float32Array (WebAudio getChannelData)
export const peaks = (samples, n) => {
  const out = new Float32Array(n), size = Math.max(1, Math.floor(samples.length / n));
  for (let b = 0; b < n; b++) { let m = 0; for (let i = b * size, e = Math.min(samples.length, i + size); i < e; i++) { const v = Math.abs(samples[i]); if (v > m) m = v; } out[b] = m; }
  return out;
};

// every line must appear on the band's sheet (normalised); returns the lines that do not
export const offSheet = (lines, sheet) => {
  const norm = (s) => s.toLowerCase().replace(/[^a-z0-9ăâîșțşţ ]/g, '').replace(/\s+/g, ' ').trim();
  const S = norm(sheet);
  return lines.filter((l) => !S.includes(norm(l.text)));
};

// the Hook Reel's own rows ("seconds | line", # comments ignored) back into lines
export const fromRows = (txt) => sortLines(String(txt).split('\n').map((r) => r.trim()).filter((r) => r && !r.startsWith('#')).map((r) => {
  const m = /^(\d+(?:[.,]\d+)?)\s*\|\s*(.+)$/.exec(r);
  return m ? { t: +m[1].replace(',', '.'), text: m[2].trim() } : null;
}).filter(Boolean));

// what kind of lyric text was pasted: 'lrc' ([mm:ss.xx]), 'srt' (00:00:01,000 --> …), 'rows' (seconds | line) or 'plain'
export const detectFormat = (txt) => {
  const s = String(txt);
  if (/^\s*\[\d{1,2}:\d{2}(?:[.:]\d{1,3})?\]/m.test(s)) return 'lrc';
  if (/\d{2}:\d{2}:\d{2}[,.]\d{3}\s*-->/.test(s)) return 'srt';
  if (/^\s*\d+(?:[.,]\d+)?\s*\|/m.test(s)) return 'rows';
  return 'plain';
};
