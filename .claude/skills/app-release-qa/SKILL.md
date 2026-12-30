---
name: app-release-qa
description: Release gate for BD316 Studio (or any app with a UI) before a version goes to Dip. Use before building or sending any APK/AAB, after any UI change, and whenever Dip reports "it didn't work on my phone". Runs a numbered 100-check test the way a person uses the app (real typing, taps, drags, scrolls), then the full regression, and only then the release.
---

# App release QA (100 checks)

Born from a real miss: in v7 Dip typed captions in the "Edit text" box and they were lost, because
the text was only saved by the red Done button and every test set text through code, never by typing.
Rule: **a feature is tested only when the test does what a finger does.**

## The gate (do all, in order)

1. **Reproduce the reported bug first** with a real interaction (keyboard typing, tap ✓, tap outside,
   back). Write the failing check, then fix, then see it pass.
2. **Run the 100 checks:** `cd studio && node scripts/build-web.mjs && node test/release100.mjs`.
   Every check has a number, a name and PASS/FAIL. A release needs 100/100.
3. **Full regression:** `npm test` (unit), then the UI suites one at a time, never two at once
   (they share CPU and time out): `ui e2e edge v3 v4ui v5ui v6ui v7ui az sim release100 speech` (speech = real talking clips: play twice, split, extract voice, auto captions, export with the speech in it).
4. **Release build:** `ANDROID_HOME=~/android-sdk node scripts/release.mjs`, then run
   `release100.mjs android-app/www` and `sim.mjs android-app/www` on the exact files inside the APK.
5. **Verify the APK:** apksigner (v1+v2+v3, release cert), aapt2 versionCode/versionName.
6. Report honestly: what passed, what was mocked, what was not tested (no real phone here).

## What the 100 checks must cover (add to them, never remove)

- **Typing:** every text box in the app is typed into with the keyboard and survives ✓, tap
  outside, closing the editor and reopening the draft (Edit text, lyric lines, captions, AI bar,
  search boxes, brand kit, rename).
- **Touch:** tap every toolbar button of every selection type (root, clip, text, sticker, layer,
  audio, effect) and check it does what its label says (a panel opens or the project changes).
- **Moving:** drag text/stickers on the preview, pinch/rotate handles, drag every timeline block in
  time and across rows, trim both edges, reorder clips, scroll left/right/up/down, zoom.
- **Cutting:** split and delete on every item type, undo/redo each.
- **Banks:** filters, adjust presets, effects, transitions, text styles/templates/animations,
  stickers, sounds, packs: each applies and each can be removed again.
- **Brand:** BD316 / own artist / no brand; logo on/off per video and as default; no BD316 words
  leak into a "no brand" or own-artist edit; QA bots never re-add a logo that was switched off.
- **AI:** Director short + long with 4 versions, AI team bots, prompt bar, QA army never rewrites
  text the user typed.
- **Persistence:** reload the page; the draft, texts, positions and settings are still there.
- **Export:** MP4 plays, right size, loudness near -14 LUFS, caption editable.
- **Stability:** monkey run, no page errors, no NaN in the project, no stuck loading screen.

## Rules

- Never mark a check passed by setting state through code when a person would type or tap: use
  `page.keyboard.type`, `locator.click`, `mouse.down/move/up`.
- One failing check blocks the release. Fix the cause, add a guard check, re-run all 100.
- Log new failure classes in `.agent-core/FAILURES.md` (symptom, cause, fix, guard).
