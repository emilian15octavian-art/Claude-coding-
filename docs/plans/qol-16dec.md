# QoL pass, 16 Dec 2026 (DIP: "add any git for overall quality of life optimisation from a-z")

## Done
- **Instant page loads (desktop):** Astro's built-in prefetch turned on (`astro.config.mjs`, hover/focus strategy).
  It had been off since the first build with no reason recorded. No new dependency; the script is a normal bundled
  file, so the hash-based CSP is untouched. Astro skips it on Save-Data and 2G. Verified in Chromium: hovering
  "Music" on /en/ fetches /en/music/ ahead of the click. Phones: the hover strategy does not prefetch on touch;
  `viewport` would, but it spends fans' mobile data on pages they may never open, so it stays off.
- **Dead code report:** knip 6.56.2 run once (audited, nothing installed). Real finds removed:
  `src/components/DoomForecast.astro`, `src/components/ReleaseCard.astro` (unused for 6 weeks).
- **SECURITY_AUDIT.md tidy:** 16 rows had been appended under "Keys and secrets", so the guard hook did not count
  the approved ones. Approved rows moved to Approved; rejected / reference-only rows to "Rejected or limited".

## Knip false positives (do not "fix")
- `@fontsource/nunito`, `@fontsource/noto-sans*`: used by the OG/comic/post image routes (satori font files).
- Worker exports (bots.js, fans.js, composio.js...): imported by `scripts/checks/worker.mjs` through dynamic paths.
- Hook, shield and skill scripts: entry points run by Claude Code, not imported.

## Open (next QoL candidates)
- `miniflare` and `undici` are used by checks/tools but only arrive through wrangler: pin them as devDependencies
  on the next dependency round (audit first).
- 4 moderate advisories in astro → svgo → css-select → css-what (build-time only): take the upstream fix when
  Astro ships it.
