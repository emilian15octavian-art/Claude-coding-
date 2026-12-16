// Lyrics/transcript timing: LRC (incl. enhanced word tags), SRT, faster-whisper JSON -> word list.
import { round } from './util.mjs';

const ts = (m, s) => +m * 60 + +s;

/** Spread a line's words over its duration, weighted by word length. */
export function spreadWords(text, start, end) {
  const words = text.split(/\s+/).filter(Boolean);
  const total = words.reduce((n, w) => n + w.length + 1, 0) || 1;
  let t = start; const out = [];
  for (const w of words) { const d = ((end - start) * (w.length + 1)) / total; out.push({ w, start: round(t), end: round(t + d) }); t += d; }
  return out;
}

export function parseLrc(text, duration = 0) {
  const lines = [];
  for (const raw of text.split(/\r?\n/)) {
    const tags = [...raw.matchAll(/\[(\d+):(\d+(?:\.\d+)?)\]/g)];
    if (!tags.length) continue;
    const body = raw.replace(/\[[^\]]*\]/g, '').trim();
    for (const t of tags) lines.push({ start: ts(t[1], t[2]), body });
  }
  lines.sort((a, b) => a.start - b.start);
  const words = [];
  lines.forEach((l, i) => {
    const end = lines[i + 1]?.start ?? (duration || l.start + 4);
    if (!l.body) return;
    const wt = [...l.body.matchAll(/<(\d+):(\d+(?:\.\d+)?)>\s*([^<]+)/g)];
    if (wt.length) wt.forEach((m, k) => { const s = ts(m[1], m[2]); const e = wt[k + 1] ? ts(wt[k + 1][1], wt[k + 1][2]) : end; m[3].trim().split(/\s+/).forEach((w) => words.push({ w, start: round(s), end: round(e), line: i })); });
    else spreadWords(l.body, l.start, Math.min(end, l.start + 8)).forEach((w) => words.push({ ...w, line: i }));
  });
  return words;
}

export function parseSrt(text) {
  const words = []; let line = 0;
  for (const block of text.replace(/\r/g, '').split(/\n\n+/)) {
    const m = block.match(/(\d+):(\d+):(\d+)[,.](\d+)\s*-->\s*(\d+):(\d+):(\d+)[,.](\d+)/);
    if (!m) continue;
    const s = +m[1] * 3600 + +m[2] * 60 + +m[3] + +m[4] / 1000, e = +m[5] * 3600 + +m[6] * 60 + +m[7] + +m[8] / 1000;
    const body = block.split('\n').slice(block.split('\n').findIndex((l) => l.includes('-->')) + 1).join(' ').replace(/<[^>]+>/g, '').trim();
    spreadWords(body, s, e).forEach((w) => words.push({ ...w, line })); line++;
  }
  return words;
}

/** faster-whisper output from py/transcribe.py: {segments:[{words:[{word,start,end}]}]} */
export function parseWhisper(j) {
  const words = [];
  (j.segments || []).forEach((s, line) => (s.words || []).forEach((w) => words.push({ w: w.word.trim(), start: round(w.start), end: round(w.end), line })));
  return words.filter((w) => w.w);
}

export function parseLyrics(name, text, duration) {
  if (/\.json$/i.test(name)) return parseWhisper(JSON.parse(text));
  if (/\.srt$/i.test(name) || /-->/.test(text)) return parseSrt(text);
  if (/\[\d+:\d+/.test(text)) return parseLrc(text, duration);
  throw new Error('lyrics must be .lrc, .srt or whisper .json (plain text has no timing: run transcribe first)');
}

/** Group words into caption lines (max chars, break on line index or pauses). */
export function groupLines(words, maxChars = 22) {
  const lines = []; let cur = [];
  for (const w of words) {
    const len = cur.reduce((n, x) => n + x.w.length + 1, 0);
    const pause = cur.length && w.start - cur[cur.length - 1].end > 0.6;
    if (cur.length && (len + w.w.length > maxChars || pause || w.line !== cur[0].line)) { lines.push(cur); cur = []; }
    cur.push(w);
  }
  if (cur.length) lines.push(cur);
  return lines.map((ws) => ({ start: ws[0].start, end: ws[ws.length - 1].end, words: ws, text: ws.map((x) => x.w).join(' ') }));
}

const STOP = new Set('the a an and or but of to in on at for with my your our his her their is are was were be been i you he she it we they me him them this that these those so oh yeah la na just all no not do dont im its can will from up down out into over as by if then than when what who'.split(' '));
/** Visual keywords from lyrics (used when Ollama is offline). */
export function keywords(text, n = 3) {
  const counts = new Map();
  for (const w of text.toLowerCase().replace(/[^a-z\u00C0-\u024F\s']/g, ' ').split(/\s+/)) if (w.length > 3 && !STOP.has(w)) counts.set(w, (counts.get(w) || 0) + 1);
  return [...counts.entries()].sort((a, b) => b[1] - a[1] || b[0].length - a[0].length).slice(0, n).map(([w]) => w);
}
