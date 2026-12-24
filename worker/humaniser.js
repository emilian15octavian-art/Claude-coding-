// ✍️ Humaniser gate (DIP, 9 Dec 2026): text the hive writes must read like a person wrote it. "All text is human
// behaviour print, not plain AI text, also eliminating any text that contains characters AI uses (ex. "-")".
// humanise() fixes only what is safe to fix without changing the meaning:
//   - a dash used as a pause between two words on the same line (an em dash, or an en dash or hyphen with a space on
//     both sides) becomes a comma (Arabic comma in Arabic text). After a full stop, "!", "?", "…" or ":" it is
//     simply dropped.
//   - kept as written: hyphens inside words (nu-metal), unspaced en dashes (10–12), ranges with numbers on both
//     sides (9am - 5pm, Dec 10 - Dec 12), dashes that start or end a line (lists, signatures), links and hashtags.
//   - invisible watermark characters (zero-width space, word joiner, BOM, soft hyphen, tag characters) are removed.
//     Joiners that languages need (ZWNJ in Persian, ZWJ in emoji, RTL marks) are kept.
// slopFindings() lists stock AI phrases (from the ig-human lexicon, .claude/skills/ig-human/slop.json) so a person
// can rewrite them; it never rewrites them itself, because the swap would change the band's voice.

const INVISIBLE = /[​⁠﻿­᠎]|\uDB40[\uDC00-\uDC7F]/g;
// a pause dash between two words on one line: em dash (spaces optional), or a spaced en dash or hyphen
const PAUSE = /([^\s—–-])(?:[ \t]*—[ \t]*|[ \t]+[–-][ \t]+)(?=[^\s—–-])/gu;
const MONTH = /^(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec|mon|tue|wed|thu|fri|sat|sun|ian|iun|iul|noi)/i;

export const humanise = (text) => {
  const s = String(text ?? '').replace(INVISIBLE, '');
  // keep links and hashtags as they are: humanise only the prose between them
  return s.split(/(https?:\/\/\S+|www\.\S+|#[\p{L}\p{N}_]+)/u).map((part, i) => (i % 2 ? part : part.replace(PAUSE, (m, before, off, str) => {
    const lineStart = str.lastIndexOf('\n', off) + 1;
    const wordBefore = str.slice(lineStart, off + 1).split(/\s/).pop();
    const wordAfter = str.slice(off + m.length).split(/\s/)[0];
    if (/\d/.test(wordBefore) && (/^\d/.test(wordAfter) || MONTH.test(wordAfter))) return m; // a range: 9am - 5pm, Dec 10 - Dec 12
    // the sentence already ended (but not after an abbreviation such as Mr. or D.I.P.): the dash was decoration
    if (/[!?…:]/.test(before) || (before === '.' && !/^(?:\p{Lu}\.)+$|^(?:mr|mrs|ms|dr|st|vs)\.$/iu.test(wordBefore))) return `${before} `;
    if (/\p{Script=Arabic}/u.test(before)) return `${before}، `;
    return `${before}, `;
  }))).join('');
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
  // a dash that starts a line is a signature or a list ("— Johann Sebastian Bach"), the same rule as in humanise()
  const s = String(text ?? '').replace(/^[ \t]*[—–-][ \t]+/gm, '');
  const low = s.toLowerCase();
  const out = [];
  if (s.replace(INVISIBLE, '') !== s) out.push('hidden watermark characters');
  if (/\u2014/.test(s) || /\D\s*\u2013|\u2013\s*\D/.test(s) || /\S - \S/.test(s)) out.push('dashes used as pauses');
  for (const w of SLOP) if (low.includes(w)) out.push(`"${w}"`);
  for (const [re, name] of STRUCTURES) if (re.test(s)) out.push(name);
  return out;
};
