// 🧯 Leak detector: text a model wrote ABOUT a post instead of the post itself (26 Nov 2026: the Promoter queued
// "Here are the extracted HOOK PATTERNS with [blanks]…", "Hook 1 (interrupt the scroll): … [doing X]", "Blank line").
// Shared by the Promoter's caption guard (root cause), the editor (holds) and the Fixer (repairs bot posts).
// Kept narrow on purpose: real captions use lyric tags ([Chorus], [x2]), "Here is our new song", "Version 2 is out".
const SECTION = /^(?:chorus|verse(?: \d)?|bridge|intro|outro|pre-?chorus|instrumental|breakdown|solo|x\d|live[^\]]*|official[^\]]*|mania|remix|demo|acoustic)$/i;
const TEMPLATE_WORD = /\b(?:doing x|blanks?|common belief|everyday thing|unexpected|insert|name|song|thing|impressive result|hidden|secret|little-known|expected|underdogs?|completely different|x|y)\b|\//i;
const placeholders = (t) => [...String(t).matchAll(/\[([^\]\n]{1,40})\]/g)].map((m) => m[1].trim()).filter((inner) => !SECTION.test(inner) && TEMPLATE_WORD.test(inner));
export const LEAKS = [
  [(t) => placeholders(t).length > 0, 'a [placeholder] was left in the text'],
  [/\bhook (?:patterns?|templates?|formulas?)\b|\breusable (?:hook )?patterns?\b|\btemplates? with\b/i, 'it talks about hook patterns/templates instead of being a post'],
  [/^\s*(?:here are the\b|let'?s fill\b|example filled-in\b|this week'?s hook\b|using one of the\b|possible hooks?:)/im, 'it is a note to the editor, not a caption'],
  [/^\s*(?:hook(?:\s*\d)?|blank line|cta|call to action|on-?screen text)\s*(?:\(|:|$)/im, 'it still has writing labels (Hook:, Blank line, CTA:)'],
  // first line only: a model's label for the caption ("Here's a possible carousel post caption for Bleeding Debts 316:",
  // "hook stacking caption for Bleeding Debts 316", "Caption:"). Real captions like "Here's a new version of Killer Maze"
  // or "Drop your best caption below:" stay allowed.
  [(t) => { const l = String(t).split('\n').find((x) => x.trim())?.trim() ?? ''; return /^here(?:'s| is) (?:a |an |the |your )?[a-z ]{0,40}\bcaption\b/i.test(l) || /\b(?:caption|post) for bleeding debts(?: 316)?\s*:?$/i.test(l) || /^(?:caption|rewritten (?:caption|version)|rewrite)\s*:$/i.test(l); }, 'it starts with a line about the caption ("… caption for Bleeding Debts 316:"), not the caption itself'],
  [/\(insert [^)]*\)|\binsert (?:pattern|hook|text|song|name)\b/i, 'it says "insert …"'],
  [/^\s*#{1,3}\s+[A-Z][^\n#]*$/m, 'a markdown heading (# Title) would show literally'],
];
// "link in bio" is not a leak (the rest of the caption is fine): the Fixer replaces it with "on our site" (band rule).
export const LINK_IN_BIO_TEST = /\blinks?(?:'s| is)? in (?:the |my |our )?(?:bio|profile)\b/i;
export const linkInBioOut = (t) => String(t).replace(/\blinks?(?:'s| is)? in (?:the |my |our )?(?:bio|profile)\b/gi, 'on our site');
export const leaksIn = (text) => { const t = String(text || ''); return LEAKS.filter(([rule]) => (typeof rule === 'function' ? rule(t) : rule.test(t))).map(([, why]) => why); };
