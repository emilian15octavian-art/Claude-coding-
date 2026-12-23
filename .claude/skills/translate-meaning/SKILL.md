---
name: translate-meaning
description: Write and translate text so the meaning stays exact and it reads as if written in that language. Use for any site text, post, caption, song description or Bible verse in another language, for proofreading English source text, and whenever someone says a translation is wrong, stiff or mixes languages.
---

# Translate the meaning, then make it beautiful

DIP's rule (23 Dec 2026): English comes first and is corrected first. A visitor sees **one language at a time**. No errors of interpretation.

## Steps (loop from andrewyng/translation-agent, MIT)
1. **Fix the English.** Spelling, facts, one idea per sentence. Never start from a text that already mixes languages.
2. **Say what it means** in one plain sentence. Note the tone, who speaks, and any image (debt, scars, grace).
3. **Look up the fixed words** in `src/content/i18n/_glossary.json` (GitLab site repo). Add a word when its meaning could drift. Song titles, names and quoted lyrics are never translated.
4. **Translate the meaning**, not the words. An idiom becomes that language's own idiom, or a plain sentence.
5. **Criticise it** on four points, naming the exact words: accuracy (added, missing, wrong), fluency (grammar, agreement, punctuation of that language), style (the band: blunt, warm, no hype), terms (same word every time).
6. **Improve it**, then read it without the English. If it sounds translated, rewrite the sentence.
7. **Translate it back to English in your head.** If the back-translation would change a fact, a promise, a number or a belief, it fails.
8. **Check:** `npm run check:i18n` (fixed words, numbers, nothing missing), `check:spelling`, and LanguageTool (`tools/lang/README.md`).

## Faith words and Bible verses
- Use the word that language's churches and Bible use: grace is благодат in Serbian, not милост (mercy); redemption is răscumpărare, not mântuire (salvation).
- Never translate a Bible verse yourself. Quote a published translation in that language, give book, chapter and verse, and check the numbering (Psalms differ between traditions).
- Doubt is doubt. Don't soften it, don't turn it into unbelief.

## Looks
- Quotes: „ ” Romanian, Polish, Hungarian · « » French (with spaces), Russian, Greek, Arabic · „ “ German, Bulgarian, Serbian · “ ” English, Italian, Spanish.
- Arabic reads right to left: arrows turn around (←), Latin names stay left to right.
- Similar length to the English on buttons and headings; check at 390 px.

## Texts the band posts from the admin page
`npm run live:missing` lists posts, milestones and launch titles without a translation. Add the exact original to `src/content/live-i18n/_source.json`, the corrected English to `en.json`, and every other language. Until then the site shows the original.

## Honesty
A grammar tool cannot judge meaning, and neither tool nor AI replaces a native speaker. New languages keep `status: needs native review` until a person has read them.
