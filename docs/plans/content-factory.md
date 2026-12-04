# Plan: Asset-aware viral content factory + grade-booster (locked 4 Dec 2026)

Band request (4 Dec): 5–6 strong posts a day at Bucharest-calibrated global waves, no lazy generic drafts, no posts
stuck in verification; creators must see real assets; weak drafts get coached up, not discarded; a "War Room" in admin.
Also (same day): site-wide quality of life + findability (SEO/GEO) using the installed skills.

## Adapted to this codebase (decisions, autonomy rule)
- Paths follow the repo: back end is the Cloudflare worker (`worker/*.js`), not `src/services/*.ts`:
  `worker/assetbrain.js`, `worker/grader.js` (rubric + coach), `worker/waves.js` (scheduler); manifest
  `data/soundbank-manifest.json` built by `.claude/tools/index-assets.mjs` (committed JSON, imported by the worker).
- **X is out** (no free cross-posting, band 2 Dec). Targets = connected accounts (Meta FB/IG/Threads, Bluesky,
  Telegram, Discord, TikTok/YouTube via Metricool) through the existing Courier + per-account results.
- **Hive rules stay:** cooldown ≥ 8 h per bot, ≤ 40 requests per shift (`check:rules`). The factory is one Promoter
  upgrade, not a new spammy bot: it drafts a day's 6 waves in one shift (template + ≤ 3 coaching passes, AI calls
  capped by TEAM cost), and the Courier publishes each item at its wave time. Courier timing: the cron runs at
  `37 2,8,11,16,18,20` UTC; waves that fall between runs need either a cheap publish-only trigger or posting via
  Metricool's own scheduler (which publishes at the exact time). Decision: schedule TikTok/YouTube/IG through
  Metricool at the exact wave time; Courier-direct platforms go out at the nearest cron run ≤ 45 min after the wave;
  a cron change is proposed only if real data shows the delay hurts.
- **Grade bar:** new 100-point rubric, pass ≥ 85 for every format; it runs *with* the existing `examAndFix` +
  `VIRAL_BAR` gate (never instead of it). Only band approval (`item.approved`) skips. No fake metrics: the grade is a
  content-quality score, never shown as engagement.
- **Assets are real only:** the index lists what exists (repo `public/reels/*.mp4`, `content-lyrics/*.txt`,
  `hooks.json`, `content-lyrics/timing/`, release audio links, Palace scenes, Drive reels the hive already knows).
  Stems/drop markers are indexed when files exist; none are invented. Missing stems = a task for the band's PC
  (StemForge/stemdeck patterns), recorded, not faked.
- **Reference repos** (beatframe, remotion-ffmpeg-skill, StemSyncVideoEditor, StemForge, stemdeck, trypost,
  postiz-app, wondelai/skills, marketingskills, social-media-skills): shallow-clone to the scratchpad, read only,
  licence noted in SECURITY_AUDIT.md / REFS.md; adopt patterns, never copy code or brand.

## Tasks
- **CF-1 Asset brain:** `index-assets.mjs` → `data/soundbank-manifest.json` (id, kind, path/url, song, energy
  `high-drop|groove|ambient|scream`, theme `faith|doubt|grace|after-day-jobs|romania-diy`, best format, timestamp,
  lyric line from sheets/hooks only); `worker/assetbrain.js` picks assets for a brief. Every Promoter/factory draft
  carries ≥ 1 asset reference; text-only promo blurbs are rejected. Skill rules (hook, CIA, SEO, caption, human)
  are distilled into `worker/grader.js` rubric data (the worker can't read `.claude/skills` at runtime).
  Verify: `npm run check:worker` (index has tracks + lyrics + clips; draft without asset rejected).
- **CF-2 Grader + coach:** 5 pillars (Triple Hook 30, CIA 25, education/save 20, SEO/platform fit 15, asset
  grounding 10), deterministic scoring + optional AI audit; dead phrases ("new song out now", "link in bio") fail
  CIA; coach returns exact deductions and rewrites (≤ 3 passes, AI-call capped), final ≥ 85 or the item waits with
  its grade card (never published below the bar). Verify: test that "New song out now link in bio" scores < 50
  and the coach loop reaches ≥ 85 with a real asset attached, deterministically (template rewrites, no AI needed).
- **CF-3 Global wave scheduler:** 6 Bucharest slots 09:30, 13:15, 16:30, 19:45, 22:30, 01:15 (DST-correct via
  `Intl`, EET/EEST), format per wave, no audience gets the same piece twice; pace guard vs 5.5/day fills empty
  slots for every connected account. Verify: tests map the 6 slots to UTC/GMT/EST/PST in winter and summer, no
  duplicates per account, pace guard fills gaps.
- **CF-4 War Room (admin):** pace bar (shipped this month vs target, today's waves, average grade), "Fill next 24 h"
  button (runs factory, shows grade cards Before → After, asset, wave time, per-account status). Verify:
  `npm run check:admin && npm run test:supervisor`.
- **QOL-SEO:** site-wide findability with the installed skills (mkt-seo-audit, mkt-ai-seo, mkt-schema,
  mkt-site-architecture): audit → fix titles/descriptions/schema (MusicGroup, MusicRecording, VideoObject incl. the
  new Killer Maze video), sitemap/llms.txt, internal links, Core Web Vitals; plus visitor QoL found by the audit.
  Verify: `npm run check` 23/23 (seo/schema/html checks), live audit.
- Each task: integrity gate → tick with hash → commit + push; Omega review; release via the band's question box.
