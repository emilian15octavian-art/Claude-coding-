---
name: social-swarm
description: Social intelligence for the band - find outlier posts (3-10x an account's own baseline) from official sources, deconstruct hooks and pacing in the band's own reels, mine the band's own comments, score every draft 0-100 for virality with rewrite tips, and plan ready-to-shoot reel/carousel blueprints and calendars. Use for content planning, "what's working", trend research, scoring a draft, or a week of posts.
---

# Social swarm (band protocol, 26 Nov 2026)

Run as a triad when it is big (see `clone-partner`): Gamma harvests, Beta scores/critiques, Alpha writes the plan.
Band rules apply: no Spotify links, no fake engagement or bots posing as fans, no login bots on the band's accounts.

## Bot 1: trend and outlier harvester (official sources only)
- YouTube Data API (the hive's Trend Scout already pulls the week's most-viewed metal Shorts), the band's own Instagram
  insights and posts via Composio (`INSTAGRAM_*` tools), Metricool analytics, public RSS/Atom feeds, the `ig-viral`
  skill's method. Outlier = views ≥ 3x the same account's median of its last 12 posts (never raw views alone).
- Not used: scraping TikTok/Instagram profiles of other accounts or downloading their clips (platform terms,
  copyright); ScrapeCreators is a paid API on hold until the band approves it (SECURITY_AUDIT.md).

## Bot 2: hook and pacing deconstructor (the band's own reels)
`.venv/bin/python scripts/tools/hook-analyze.py reel.mp4 --json out.json` → scene cuts (OpenCV), energy peaks
(librosa), words in the 0-3 s hook (faster-whisper), verdicts (motion in the hook, pacing, clean loop). Use it on
every reel before queuing; cut on the energy peaks; keep a change (cut, hit, text) at 0 s.

## Bot 3: comment miner (the band's own posts)
Read comments on the band's Instagram posts (Composio, read-only) and the fan wall; group into questions, objections,
emotions, song requests; quote verbatim. Replies are drafts for the band (`ig-reply` skill), never auto-posted.

## Bot 4: virality scorer (0-100)
`viralScore(item)` in `worker/viral.js` (visual 20, audio 12, hook 14 + curiosity 8, searchable words 12, share ask 12,
3-6 hashtags 8, a closing question 8, 3-8 lines 6) with rewrite tips. The Courier stores it on each post
(`item.exam.viral`). Target ≥ 85 before queuing; the viral exam (pass/fail) still gates posting.

## Scenario engine: blueprints and calendar
Write to `.claude/library/social/bleeding-debts-316/`:
- **Reel blueprint:** 0-3 s hook (visual + on-screen text + sound), 3-15 s tension/value, 15-25 s payoff, last 2 s loop
  back; song hook from `content-lyrics/hooks.json` (lyrics appear as sung, official-video look, `lyric-reel.mjs` or the
  admin 🎬 Hook Reel studio); shot list from the band's footage or on-theme free stock (`worker/scenes.js`).
- **Carousel blueprint:** cover that earns the swipe, slide-by-slide copy, last slide = share ask (`ig-carousel` skill).
- **Calendar:** `calendar.md`, 4-6 posts a day max, one hook reel daily; queue through the admin Studio (approval rules).
