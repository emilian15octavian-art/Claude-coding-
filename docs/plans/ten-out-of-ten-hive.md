# Plan: 10/10 hive — scorecard, senses, brand signature, hunters, merch forecaster (locked 4 Dec 2026)

Band request (4 Dec): the site and Hive Admin keep improving themselves toward 10/10; the hive gets "see / hear /
feel" senses; every post carries the same signature logo; hunter bots find features and organic reach; a merch
forecaster built on real data; a "Hive Command" admin view. Runs with `docs/plans/content-factory.md` (same release
train; the War Room and Hive Command share one admin task).

## Adapted to this codebase (decisions, autonomy rule)
- Back end = worker modules, not `src/services/*.ts`: `worker/tenten.js`, `worker/senses.js`, `worker/brand.js`,
  `worker/hunter.js`, `worker/merch.js`; config `src/content/settings/brand-signature.json` (served to admin + tools).
  `/admitere` does not exist in this codebase (checked 2 Dec): nothing to preserve there.
- **"Auto-upgrade without approval", made real and safe:** the worker cannot rewrite the site. The loop is:
  scorecard (worker + `scripts/tools/tenten-audit.mjs` real-browser audit at 1440×900 and 390×844) → every area
  under 90 becomes a concrete finding → findings land in the Claude desk + `TASKS.md` (via the session) → a daily
  scheduled Claude session fixes the top findings on the work branch with the full gate, logs Before → After, and
  queues a release; production deploys still go through the band's question box (safety rule, never bypassed).
- **Senses use only real signals:** SEE = rendered geometry/CLS/overflow/broken images from the audit + media
  frame/thumbnail checks via `.claude/tools/inspect-media.sh` (band media); HEAR = audio facts of the band's own
  tracks (duration, loudness, tempo where librosa runs) + mentions/comments from the band's own connected accounts
  via official APIs (Meta comments need `instagram_manage_comments`, band-side T05–T08); FEEL = worker latency and
  error rates (heal/Medic logs, delivery retries), wall/survey reactions, and a plain-language mood per theme
  (faith, doubt, grace, after-day-jobs, Romania) computed from real text the hive already stores. Where a channel
  has no data, it says "no data yet" — never a made-up number.
- **Signature logo:** one config (mark file, corner = bottom-right safe zone above platform UI, size % of short
  side, margin, backing). Applied by the compositor in the admin studios (canvas / ffmpeg.wasm, client side) and
  `scripts/tools/` for the PC pipeline; each prepared media item records `brand: {sig: <config hash>}`. Pre-publish
  gate in the Courier: media without a matching signature is held with a desk alert and a one-tap "apply logo" in
  admin (the worker cannot composite pixels for free). Text-only posts are exempt.
- **Hunters:** read public pages/repos only (postiz-app, mixpost, trypost, OpenPost, beat-synced-edit, lyricreel,
  FIZX, arcuspantheon.com and viryl.studio public behaviour); patterns into REFS.md, findings into tasks. No
  copying of code, names, art or UI. Organic reach = compliant metadata (llms.txt, JSON-LD, `/feed.xml` alias of
  the RSS feed) and posts that pass the grader; external outreach stays drafts-only (band rule).
- **Merch forecaster:** inputs = real hook/track performance the hive has (post metrics, wall reactions, survey,
  most-used lyric lines from `hooks.json`, recurring motifs); output = ranked concepts with the signal behind each
  score, "insufficient data" when signals are thin, recommended print-on-demand route (free to start, no upfront
  stock), readiness checklist. Never invented sales numbers.
- Bots obey the hive rules (cooldown ≥ 8 h, ≤ 40 requests/shift, TEAM cost).

## Tasks
- **TT-1 Scorecard + audit:** `worker/tenten.js` (4 areas × site/admin, 0–100 and x/10), `scripts/tools/tenten-audit.mjs`
  (real browser, both viewports: overflow, overlap, small targets, empty/loading/error states, CLS, broken media);
  findings with fixes; Before → After log in KV. Verify: `npm run check:worker` + audit run exits 0 with a report.
- **TT-2 Senses:** `worker/senses.js` See/Hear/Feel states from real data, "no data yet" otherwise. Verify: check:worker.
- **TT-3 Brand signature:** config + compositor (admin) + Courier gate (hold + alert, approved items still need it).
  Verify: check:worker (unsigned media held, signed passes, text exempt) + check:admin.
- **TT-4 Hunters + organic reach:** `worker/hunter.js` findings → desk; `/feed.xml`; llms.txt/JSON-LD additions (shared
  with QOL-SEO). Verify: check:worker, check:links.
- **TT-5 Merch forecaster:** `worker/merch.js` ranked blueprint from real signals. Verify: check:worker (thin data →
  "insufficient data", ranking follows the signals).
- **TT-6 Admin "Hive Command" + "War Room" (with CF-4):** score + log, senses, coherence, hunter queue, merch board,
  pace/waves/grade cards. Verify: check:admin + test:supervisor at 1440×900 and 390×844.
- **TT-7 Daily overhaul session:** scheduled task (fresh session, daily) runs the audit, fixes the top 1–3 findings on
  the work branch through the integrity gate and release gate, logs Before → After; never deploys by itself.
