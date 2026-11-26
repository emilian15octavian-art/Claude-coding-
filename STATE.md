# STATE (checkpoint for the next session or model switch)

Updated: 2026-11-26 13:40 UTC · branch `ccr-31f08bec-3on9cf` · live `main` = 2f960b0 (Fixer)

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
1. Deploy the Courier fix before 16:37 UTC (wake-up) once checks are green and the band approves.
2. Deploy the Hook Reel studio (df22d8b) after its own full check + approval; smoke-test /admin/ live (ffmpeg.wasm CSP).
3. Lyric timing for Gray Gatz Be after 1:13 and the insurREXtion ending (vocal separation first).
4. Pixabay search caching (429s); Pexels/NASA/Internet Archive sources.

## Lessons
- Read EVERY attachment the band sends (missed the Killer Maze PDF once).
- The cooldown hook can fire on words like "rate-limited" in tool output that is not a real limit (GitHub API 403).
- The install guard matches "pip install <x>" inside prose: avoid that phrase in notes.
- Don't commit a coding partner's unfinished files to a branch that is about to be deployed.
