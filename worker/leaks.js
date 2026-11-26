// 🧯 Leak detector: text a model wrote ABOUT a post instead of the post itself (26 Nov 2026: the Promoter queued
// "Here are the extracted HOOK PATTERNS with [blanks]…", "Hook 1 (interrupt the scroll): … [doing X]", "Blank line",
// "Link in bio"). Shared by the Promoter's caption guard (root cause) and the Fixer (repair before posting).
export const LEAKS = [
  [/\[(?:[a-z][^\]\n]{0,40}|blanks?|x|y|name|song|thing)\]/i, 'a [placeholder] was left in the text'],
  [/\bhook (?:patterns?|templates?|formula)s?\b|\breusable\b.*\bpatterns?\b|\btemplates? with\b/i, 'it talks about hook patterns/templates instead of being a post'],
  [/^\s*(?:here (?:are|is)|let'?s (?:fill|create|use|write)|example(?: filled-in)?(?: hooks?)?:|this week'?s hook|using one of|possible hook|option \d|version \d)\b/im, 'it is a note to the editor, not a caption'],
  [/^\s*(?:hook(?:\s*\d)?|blank line|caption|body|cta|call to action|hashtags?|on-?screen(?: text)?|title|line \d)\s*(?:\(|:|$)/im, 'it still has writing labels (Hook:, Blank line, CTA:)'],
  [/\(insert [^)]*\)|\binsert (?:pattern|hook|text|song|name)\b/i, 'it says "insert …"'],
  [/^\s*#{1,3}\s+\S/m, 'a markdown heading (# Title) would show literally'],
];
// "link in bio" is not a leak (the rest of the caption is fine): the Fixer just removes the phrase (band rule: never).
export const LINK_IN_BIO = /\s*\(?\blink in (?:the |our )?bio\b\)?[.!]*/gi;
export const leaksIn = (text) => LEAKS.filter(([re]) => re.test(String(text || ''))).map(([, why]) => why);
