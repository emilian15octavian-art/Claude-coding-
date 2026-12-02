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
- Photo Lab ✨ Hi-res (AI) (27 Nov, workspace only, not committed): Real-ESRGAN x4v3 on onnxruntime-web 1.31.1 (WASM),
  self-hosted in `public/admin/vendor/ort/`, worker `public/admin/sr-worker.js`, /admin/* CSP + 'wasm-unsafe-eval';
  hash check in check:security, real-browser AI test in check:admin. Next: optional WebGPU build (asyncify .wasm.gz 7.1 MB).

## Next actions
1. After the 16:37 UTC wake-up: confirm reel 1 posted (Courier fix a747146 live), then Killer Maze hook + evening posts.
2. Hook Reel studio + easier bosses LIVE (4bdcece); live admin loads clean at phone width. Real-phone render not yet tried.
3. Lyric timing for Gray Gatz Be after 1:13 and the insurREXtion ending (vocal separation first).
4. Pixabay search caching (429s); Pexels/NASA/Internet Archive sources.

## Done 26 Nov (late)
- Live 8b64c2b: PC hero flicker fix, Courier pre-schedule fix (Killer Maze reel posts at next shift), Growth bot, daily quotes + Today in 14 languages, new Mini Mr. D.I.P. avatar. Live audit clean; merge watcher OK.
- 27 Nov live 99d5211: admin Photo & Video Lab (+ review fixes) and merge-watcher title fix. Live audit clean, merge watcher 27/27.
- Agent-Reach rejected (SECURITY_AUDIT.md): stealth browser + reused login cookies.
- Next: Lab on real phones (4K memory, HEIC not accepted), Omega review of Growth bot (round 4 was cut off), native review of translations, Bulgarian public-domain Bible.

## Band to-do (27 Nov)
- X: x.com/bleedingdebts316 returns 404 to the site check and X shows disconnected: confirm the handle (site links in src/content/band/band.json + src/content/links/13-x.json).
- Facebook: videos fail with (#100) No permission to publish the video (Meta app needs video publishing permission for the Page).
- Threads: new user token (Support desk card).

## Lessons
- 27 Nov: Dom Lab failed 10 shifts because its questions all share one spam-guard key ('local', no CF-Connecting-IP) and got 429s; now waits and retries (askDom, regression test in check:worker). Internal calls to rate-limited routes must pace or retry.
- 26-27 Nov: the full check failed 3 times on things a 30 s single check catches (build type error, spelling, HTML). After content/markup edits run `npm run build` + check:spelling + check:html before the 8-min full run.
- Read EVERY attachment the band sends (missed the Killer Maze PDF once).
- FIXED 26 Nov: cooldown hook fired on "may be rate-limited" next to a 403; guard matched installs inside heredoc prose (tests: .claude/hooks/test-hooks.mjs).
- A partly-posted retry must never outrank a fresh post (Courier ordering, regression test in check:worker).
- Don't commit a coding partner's unfinished files to a branch that is about to be deployed.
- 26 Nov: `git push origin` fails here (remotes are `gitlab`/`codeberg`); rule now in CLAUDE.md → Deploy.
- 26 Nov: a subagent prompt went out with an unfilled placeholder (`LANGS`); reread a templated prompt before sending.
- 26 Nov: TS data files are read with plain node (strip `export`), not the unaudited tsx runner (the guard blocks it, even in prose inside a shell command; write such text with a script file).
- 26 Nov: Bible verses differ in numbering per translation (Russian Synodal = LXX psalms; fr/hu/nl/pl count psalm headings): check the text, not just the reference.
