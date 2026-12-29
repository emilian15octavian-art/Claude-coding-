---
name: learn-from-corrections
description: Makes a correction from DIP stick, in the right skill, for every chat. Use when DIP says something is wrong or repeats a wish - "don't", "not like that", "again", "no longer", "from now on", "always", "never". Not for a one-off choice such as a picture, a date or a yes.
---

# Learn from a correction

1. **Fix what DIP is looking at first.** Then check the same mistake elsewhere (other languages, pages, queued posts).
2. **Quote DIP's exact words** with the date. Never add a rule DIP did not say.
3. **One time or always?** Clear "always / never / from now on": it is a rule. Unclear: fix it once, note it, and make it a rule when it comes back.
4. **Find the home:** the one skill that made the mistake. A rule for every chat goes to `.claude/memory/OWNER.md`. Something a machine can test goes into a check too: text is forgotten, a check is not.
5. **Show the change** as a short before and after, and wait for DIP's yes. No waiting when DIP already said it as a standing rule: write it, then report it.
6. **Write it:** replace the old line instead of adding a second one; one line in that skill's `CHANGELOG.md`; run the case that failed again; push to main.

## Examples
- Good: "It js not Christmas yet" (24 Dec): rule "a feast starts on its day" in the site's `feasts.ts`, and a test that opens the page on the eve.
- Good: "Don't like that image, people will believe me make ai music": image replaced, rule in `OWNER.md`.
- Bad: apologising, fixing one post and leaving the same mistake in thirteen languages.
