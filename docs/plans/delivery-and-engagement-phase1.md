# Phase 1 plan: delivery guarantee + performance bot + engagement-architect (2 Dec 2026, read-only)

Builds on the approved socials plan (Phase A in progress). Real stack is plain JS in `worker/`: the suggested
`engagementDiagnostics.ts` / `hookEngine.ts` become `worker/elab.js` / `worker/hookengine.js`; plus `deliveries.js`,
`metrics.js`, admin `public/admin/elab.js`.

## Why accounts get missed (from the code and the live Studio: 104 items, 13 failed, 9 held, 5 skipped)
1. New accounts are only added to Promoter posts: 33 marketing-series videos never targeted TikTok/YouTube.
2. Stale posts are dropped with no per-account record.
3. Capacity: the Courier posts ~1 item per wake-up (6/day) but the queue holds 7/day, so a backlog builds and posts
   expire after a day.
4. The Promoter queues posts its own viral exam then rejects (7 held 26 Nov–2 Dec, including both 08:30 and 11:30 today).
5. Auth errors wait silently, then get skipped, with no alert (Threads 20, FB video 14, IG publish 13).
6. One account failing 3 times marks the whole post failed, stopping the other accounts.
7. "ok" from Metricool means "accepted", not "published" (TikTok 17, YouTube 10, Threads 27 never verified).
8. Only Instagram is verified after posting.
9. No lock: "Post now" and the scheduled run can write the queue at the same time.
10. Rate-limit errors aren't classified, so no backoff.
11. The bots' request budget is maxed (40/40), mostly by two failing bots retrying every 8 h, so the Learner (stats)
    hasn't run for ~2 days.

## Design
- **`post_deliveries`** (D1): one row per post × account with idempotency key, status
  (queued/running/verifying/published/retrying/dead_letter + not_applicable/held), attempts, next retry, lease,
  container id, platform post id/url, error class, last error, verified at.
- **`post_metrics`** (D1): per checkpoint, nulls when a platform doesn't return a number (never fake zeros); engagement
  rate; performance score = 100 × this post vs the account's 30-day median (needs ≥ 8 posts).
- **Per-account lanes** with a lease (no double posts), pre-flight token refresh, two-step containers checked at the next
  wake-up, classified retries (auth pause, rate-limit backoff, transient with jitter, media hold, permanent → dead
  letter + admin desk card).
- **Watchdog** at every wake-up, on "Post now" and when the Studio opens: creates missing rows and alerts.
  A 5-minute cron would need the rules changed (288 runs/day) and would still only detect, not post.
- **Metrics bot** replaces the Learner (same budget): IG media list + reel insights, Metricool analytics for
  TikTok/YouTube/Threads/FB, Bluesky public counts. Checkpoints are real ages (1–9 h, 24 h, 72 h, 7 d).
- **Engagement Lab:** labels HOOK_FAILURE / RETENTION_DROP / CTA_DEAD_END / BREAKOUT_WINNER only where the platform
  gives the needed numbers (IG skip rate + average watch time; no retention data on Threads/Bluesky or carousels);
  otherwise "insufficient data". Account autopsy, best posting windows (≥ 3 posts per cell), recommendations as one-click
  proposals. Hook engine: Triple-Hook (audio and lyric lines only from `content-lyrics/hooks.json`), education pillar,
  CIA rewriter; every output passes the existing editor gate and viral exam; nothing auto-posts.
- **Admin:** "Account coverage X/Y" bar and per-account pills on each post, "Re-publish to missing accounts",
  dead-letter counter, new 🧪 Engagement Lab section, composer "Versions" drawer.

## Tasks
D0–D9 (delivery), M0–M7 (metrics, Lab, hook engine, agent): 1–3 files each, each with its check command; shadow mode
first (D1 written, KV still decides), then switch.

## Band decisions
1. Watchdog: every wake-up (fits the rules) or a 5-minute cron (rule change).
2. Volume: cap 6 posts/day, or raise the Courier's budget 15→20, or add wake-ups (rule change).
3. Send marketing-series and band posts to every connected account by default, with per-post opt-out?
4. Add `not_applicable` and `held` statuses.
5. CTA ban: only the exact "new song out now, link in bio", or every link-in-bio-only call to action (conflicts with current templates).
6. Cap retries of costly failing bots at 24 h to free budget for stats?
7. Approve the one-time KV→D1 backfill (dry run first); does a click on "Re-publish to missing accounts" count as approval?
8. Accept starting thresholds (most labels will read "insufficient data" at first: only 9 IG posts scored so far).
9. Engagement Lab in all 14 languages, or English like the rest of admin?
10. OK for read-only Composio probes (Metricool metric list) before building the metrics bot?
