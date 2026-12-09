// ✍️ Humaniser gate (DIP, 9 Dec 2026): text the hive writes must read like a person wrote it. "All text is human
// behaviour print, not plain AI text, also eliminating any text that contains characters AI uses (ex. "-")".
// humanise() fixes what is safe to fix without changing the meaning:
//   - a dash used as a pause (em dash, en dash, or a hyphen with spaces on both sides) becomes a comma, or a full
//     stop when the next words start a new sentence; hyphens inside words (nu-metal, 10-12) stay, they are spelling;
//   - invisible watermark characters (zero-width space, word joiner, BOM, soft hyphen, tag characters) are removed.
//     Joiners that languages need (ZWNJ in Persian, ZWJ in emoji, RTL marks) are kept.
// slopFindings() lists stock AI phrases (from the ig-human lexicon, .claude/skills/ig-human/slop.json) so a person
// can rewrite them; it never rewrites them itself, because the swap would change the band's voice.

const INVISIBLE = /[​⁠﻿­᠎]|\uDB40[\uDC00-\uDC7F]/g;
// a pause dash: em/en dash with or without spaces, or a spaced hyphen, between two words
const PAUSE = /(\S)\s*[—–]\s*(?=\S)|(\S) - (?=\S)/g;

export const humanise = (text) => {
  let s = String(text ?? '').replace(INVISIBLE, '');
  // keep URLs and hashtags as they are: humanise only the prose between them
  return s.split(/(https?:\/\/\S+|#[\p{L}\p{N}_]+)/u).map((part, i) => (i % 2 ? part : part.replace(PAUSE, (m, a, b, off, str) => {
    const before = a ?? b;
    const rest = str.slice(off + m.length);
    if (/[.!?…:]/.test(before)) return `${before} \u0000`; // already ends a sentence: the dash was decoration (next letter capitalised below)
    if (/^\d/.test(rest) && /\d/.test(before)) return m; // 10 – 12: a range, keep it
    return /^[A-Z]/.test(rest) && !/^(I|I'm|I've|I'll|DIP|RUSH|BD)\b/.test(rest) ? `${before}. ` : `${before}, `;
  }))).join('').replace(/\u0000(\p{Ll})?/gu, (m, c) => (c ? c.toUpperCase() : ''));
};

// what still looks machine-made after humanise(): returns short labels, empty when the text is clean
const SLOP = [
  'delve', 'deep dive', 'leverage', 'utilize', 'harness the power', 'embark on', 'unleash', 'elevate your',
  'game-changer', 'game changer', 'tapestry', 'testament to', 'in today\'s fast-paced world', 'in today\'s digital age',
  'ever-evolving', 'let\'s face it', 'here\'s the thing', 'picture this', 'imagine a world where', 'buckle up',
  'without further ado', 'it\'s worth noting', 'in conclusion', 'navigating the', 'unlock the', 'seamless',
  'cutting-edge', 'look no further', 'a journey of', 'stay tuned for more', 'we are thrilled to announce',
  'we\'re thrilled to announce', 'we are excited to announce', 'dive into',
];
const STRUCTURES = [
  [/\bit'?s not (?:just|only) [^.!?\n]{2,60}[,.] it'?s\b/i, '"it\'s not just X, it\'s Y"'],
  [/\bnot only\b[^.!?\n]{2,80}\bbut also\b/i, '"not only X but also Y"'],
  [/\b(?:this|it) is(?:n'?t| not) about [^.!?\n]{2,60}[.!] it'?s about\b/i, '"it isn\'t about X, it\'s about Y"'],
];
export const slopFindings = (text) => {
  const s = String(text ?? '');
  const low = s.toLowerCase();
  const out = [];
  if (s.replace(INVISIBLE, '') !== s) out.push('hidden watermark characters');
  if (/\u2014/.test(s) || /\D\s*\u2013|\u2013\s*\D/.test(s) || /\S - \S/.test(s)) out.push('dashes used as pauses');
  for (const w of SLOP) if (low.includes(w)) out.push(`"${w}"`);
  for (const [re, name] of STRUCTURES) if (re.test(s)) out.push(name);
  return out;
};
