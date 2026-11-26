---
name: autonomous-core
description: Entry point for the band's autonomous protocol - routes to the right engine: social swarm (outliers, hooks, comments, virality score, 14-day calendar), course ingestion, hive evolution (recall, peers, sharing), autonomous growth (daily repair + scouting), clone partners with the Omega supervisor gate. Use when the band types /autonomous-core or asks for "the full autonomous run", a "swarm", or "everything at once".
---

# Autonomous core (router, band protocol 26 Nov 2026)

Pick the engine, then load its skill. Project rules in `CLAUDE.md` always apply (execution contract, 4 gates,
approvals, band rules, Omega gate before "done").

| The band asks for | Load | Output |
|---|---|---|
| a niche/swarm run, outliers, hooks, comment pain points, a scored calendar | `social-swarm` (triad via `clone-partner`) | `.claude/library/social/<niche>/calendar.md` + `research/` |
| learn a course, deck, PDF or lecture | `course-ingest` | `.claude/library/courses/<slug>/` + skills |
| "did we solve this before", sync sessions | `hive-evolution` | recalled steps, peer messages |
| daily self-improvement, new tools | `autonomous-growth` (scheduled 03:13 UTC) | `.claude/growth-log.md` |
| anything non-trivial | `clone-partner` + Omega audit | PASS with 0 defects |

## Swarm run (what "/autonomous-core spawn a 4-bot swarm for <niche>" does)
1. **Harvester:** official sources only: YouTube Data API via Composio (`YOUTUBE_SEARCH_YOU_TUBE` last 14 days by
   views → `YOUTUBE_GET_VIDEO_DETAILS_BATCH` + `YOUTUBE_LIST_CHANNELS` → outlier = views ≥ 3x the channel's average
   views per video), the band's Instagram (`INSTAGRAM_GET_IG_USER_MEDIA` with insights), the hive's Trend Scout.
   No scraping of other accounts, no downloading their clips; X has no read route connected.
2. **Deconstructor:** `scripts/tools/hook-analyze.py` on the band's own reels (cuts, energy peaks, hook words);
   other creators' videos are judged from titles, stats and comments only.
3. **Comment miner:** `YOUTUBE_LIST_COMMENT_THREADS2` (relevance) on the top outliers; the band's own IG comments;
   group into pain points, questions, debate triggers, emotions, hook patterns, short quotes.
4. **Scorer + planner:** posts in `calendar-data.json`, scored with `viralScore` (`worker/viral.js`), rendered to
   `calendar.md`; reels ≥ 85, carousels ≥ 80; captions pass `leaksIn` and the band rules. Queuing is the band's call.
