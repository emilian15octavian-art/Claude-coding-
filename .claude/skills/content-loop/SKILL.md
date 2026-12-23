---
name: content-loop
description: DIP's standing rule for every Bleeding Debts 316 post - each new post must be better than the last because of what the last one's numbers said. Use before making, planning or reviewing any reel, story, carousel, caption, YouTube video or Short for the band, and for the Monday review.
---

# Content loop (DIP, 23 Dec 2026: "content that keeps on bettering itself with every post")

One post, one lesson, one change. No lesson written = the next post is not made.

1. **Read** the last posts' real numbers (24 h old or more): reach, average watch time, skip rate, sends, comments. Hive: `POST /api/fans/admin/promo` → `learn`; raw: Composio `INSTAGRAM_GET_IG_MEDIA_INSIGHTS`. Never likes ÷ reach, never our own caption score: neither has shown a link with reach (85 posts, 23 Dec).
2. **Compare** with the median of the last 10 of the same series (`yt-viral`: multiple over the own median). Above 1.5 = make another in that shape. Under 0.5 twice = change the opening. Under 0.5 five times = drop the series.
3. **Write the lesson** in `.claude/memory/CONTENT_LOG.md`: post, series, numbers, multiple, one lesson, the ONE thing the next post changes. One change at a time, or nothing is learned. Under 30 people reached is noise: say "too small to tell".
4. **Make** the next one with that change. Tools: `tools/shorts/` + `scripts/tools/make-shorts.mjs` in the site repo; hooks `yt-script`, `hook-writer`; watching curve `yt-retention`; clips from long videos `yt-shorts`; titles `yt-package`; story `bd316-storytelling`.
5. **Criticise** before queuing: a fresh reviewer who did not make it scores opening, clarity, feeling, reason to send, look. Fix or bin the weak ones. Facts true, lyrics word for word, song titles untouched, jokes on us and never on faith, at most 3 flashes a second, max 5 hashtags, max 3 posts a day over all chats.
6. **Post only through the site hive.** Never repost the same reel or caption within 30 days.
