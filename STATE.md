# STATE (checkpoint for the next session or model switch)

Updated: 2026-11-26 14:10 UTC · branch `ccr-31f08bec-3on9cf` · live `main` = 4bdcece

## Model chain
- This cloud session: main model for architecture/verification; cheap subagents (`model: haiku`) for bulk scans.
- No free-model API keys here (OPENROUTER/GEMINI/GROQ unset). On the band's machine: `tools/claude-stack/install.sh`,
  then `claude-auto` (Claude → OpenRouter :free → Gemini free → Ollama; failover on 429/5xx/network, back to Claude
  on the next request).

## Done today
- Lyrics: band sheets in `content-lyrics/` (+ Google Drive "Lyrics - official"); hooks timed in `content-lyrics/hooks.json`.
- Hook reels in the official-video style (`lyric-reel.mjs`, `public/tools/clipper/looks.js`); admin 🎬 Hook Reel studio
  (branch only, df22d8b).
- Killer Maze hook reel queued 16:35 UTC on 6 platforms.
- Fixer bot (repairs broken bot posts, keeps schedule): LIVE (2f960b0).
- Courier ordering fix (partly-posted retries no longer take the wake-up): a747146, full check running, deploy needs OK.
- graphify, rtk, claude-code-router stack, Replica skills: installed/audited (SECURITY_AUDIT.md).

## Next actions
1. After the 16:37 UTC wake-up: confirm reel 1 posted (Courier fix a747146 live), then Killer Maze hook + evening posts.
2. Hook Reel studio + easier bosses LIVE (4bdcece); live admin loads clean at phone width. Real-phone render not yet tried.
3. Lyric timing for Gray Gatz Be after 1:13 and the insurREXtion ending (vocal separation first).
4. Pixabay search caching (429s); Pexels/NASA/Internet Archive sources.

## Lessons
- Read EVERY attachment the band sends (missed the Killer Maze PDF once).
- FIXED 26 Nov: cooldown hook fired on "may be rate-limited" next to a 403; guard matched installs inside heredoc prose (tests: .claude/hooks/test-hooks.mjs).
- A partly-posted retry must never outrank a fresh post (Courier ordering, regression test in check:worker).
- Don't commit a coding partner's unfinished files to a branch that is about to be deployed.
