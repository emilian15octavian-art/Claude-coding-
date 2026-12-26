# Bleeding Debts 316 website: operating rules for Claude

Band site + fan app for a Romanian Christian metal duo (Mr. D.I.P. and RUSH). Free to run; launch 10 December 2026.
Live: https://claude-coding.bleedingdebts316.workers.dev · admin: `/admin/` · live commit: `/version.json`.
Longer docs: [MAINTENANCE.md](MAINTENANCE.md) (checks, bots, publishing), [RECOVERY.md](RECOVERY.md) (rebuild/move
everything), [LAUNCH-CHECKLIST.md](LAUNCH-CHECKLIST.md). Skills: `.claude/skills/ship-site` (release steps),
`.claude/skills/hive-desk` (Claude desk + admin API).

## Owner, canary and the one hive (DIP, 8 Dec 2026)
The owner is **DIP**: address him as DIP in every reply. This is the canary: if a reply stops saying DIP, these
instructions fell out of context; re-read this file and `.claude/supervisor/STATE.md` (the Stop gate enforces it, and
every prompt re-injects the memory). All Claude Code chats + the site hive work as one hive: map, roles and bridges in
`.claude/supervisor/HIVE.md`; shared memory + canary token in the brain repo (`.claude/memory/`, `session-memory` skill).

## Architecture
- **Static site:** Astro, 14 locales (`src/pages`, `src/views`, `src/components`, `src/content/` with i18n JSON in
  `src/content/i18n/*.json`, localized slugs in `src/i18n/routes.ts`). `scripts/postbuild.mjs` adds CSP hashes,
  cache-busting, `version.json`, the press zip.
- **Hand-written pages in `public/`:** `play/` (8 games: `games.js`, `games2.js`, `sprites.js`, `chip.js`), `fan/`,
  `tools/clipper/`, `admin/`, plus `heal.js` (self-healing safeguard on every page).
- **Worker** `worker/index.js` (Cloudflare Workers, `wrangler.jsonc`): `/api/*`, KV `WALL`, D1 `DB`, Workers AI.
  `worker/bots.js` = the **hive** (`TEAM` = source of truth for bots, cooldowns, request cost; `BUDGET` per shift),
  run by the cron `37 2,8,11,16,18,20 * * *`. Other modules: `wall.js` (fan wall, admin gate), `fans.js` (admin API),
  `games.js`, `survey.js`, `heal.js`, `desk.js` (Claude desk), `airouter.js` (AI switchboard), `meta.js` (posting).
- **Deploy:** push to GitLab `main` → Cloudflare Workers Builds deploys (observed 5–25 min). Codeberg is a mirror.
  Remotes are `gitlab` and `codeberg` (there is no `origin`): the work branch goes to `git push -u gitlab ccr-31f08bec-3on9cf`.
  Whether Cloudflare's build command is `npm run check:deploy` (as MAINTENANCE.md says) is set in the Cloudflare
  dashboard and is NOT verifiable from here; `wrangler.jsonc` itself only says `npm run build`.

## Commands (verified)
- Install `npm ci` · dev `npm run dev` · build `npm run build`
- **Full check (required before any push): `npm run check`** — 23 checks incl. real-browser ones (Playwright
  Chromium is preinstalled); ~8 min, run it in the background. One check: `npm run check:<name>` (names = files in
  `scripts/checks/`, e.g. `worker`, `play`, `dom`, `a11y`, `security`, `lint`). Lint is ESLint via `check:lint`;
  there is no separate type-check step (TypeScript is checked by the Astro build).
- **Hive simulation (required before push): `npm run hive:sim`** (Guard squad on the built `dist/`).
- **Maintenance round: `npm run maintain`** (dependency review, external + ticket links, live smoke test of key
  routes; read-only, writes `reports/maintenance.md`).
  No code-host CI by design (`check:rules` forbids it): Cloudflare's build gate and the hive are the automation.
- **Token-cheap release (use these):** `bash .claude/tools/release-gate.sh [commit]` = full check + hive:sim on a clean
  copy, prints only the verdict (run in background); `bash .claude/tools/post-deploy.sh <short>` = waits for the live
  version, then merge watcher + route smoke + live audit in one short report.
- After a deploy: compare `/version.json` with `git rev-parse --short HEAD`; run the Merge watcher
  (`POST /api/fans/admin/merge-watch`, see hive-desk skill) and `node scripts/tools/live-audit.mjs`.
- This cloud machine's proxy injects the real admin key into requests to the live site; never print or store it.

## Critical journeys (each has automated coverage; keep it that way)
Home (hero photo loop, Explore drawer, newsletter, faith, support, songs/videos) · Music + song pages ·
Blog with fan-wall reactions/comments · Play (8 games, leaderboard, puzzle library, specials, phone controls) ·
Today widget (clock, weather/altitude, compass, what's new) · Fan pass + survey · Press zip · Mr. D.O.M. chat ·
Contact/collaborate forms · Admin (key login, Claude desk, Studio, bot team).

## Skills portfolio (DIP, 23 Dec 2026: "use them, all from portfolio for current tasks always")
Before any task, pick the matching skills and invoke them: game work (`public/play/`, levels, controls, juice,
seasonal events, playtests) starts with the `gd-*`/`egd-*` skills; anything else checks `skill-finder` and
`.claude/library/skills-catalog.md` (716 skills from the repos DIP sent, read on demand) before building from scratch.
No site skill fits, or a tool is missing: `node .claude/tools/brain.mjs find <words>` (skill `brain-toolbelt`).

## Design constraints
Nunito, black/white/band red `#e5383b`, gold `#ffd166`; phone first; touch targets ≥ 44 px; every UI string in all
14 i18n files (or `_allowed-identical.json`); CSP is hash-based (no inline `style=""` built from strings in JS);
honour reduced motion with a gentler version, not by hiding features. Bots: cooldown ≥ 8 h, ≤ 40 requests/shift
(`npm run check:rules` enforces). AI must stay on free tiers (`airouter.js` lists paid providers last; adding keys
or reordering = approval).

## Band rules (non-negotiable)
**Priority, always:** read EVERYTHING the band sends, in full, before acting: every attachment (PDF pages, all images,
files, links), not just the first one or the screenshots. Their lyric sheets in `content-lyrics/` are the only
correct lyrics; captions, transcriptions or older Drive notes are unfinished drafts and are never used instead.
No Spotify links · no fake engagement or bots posing as fans · no automatic cold e-mails or AI voice calls (drafts
only) · stay free · don't copy existing games' names/characters/art · user's e-mail and secrets never in output,
commits or third-party requests · no model identifiers in commits or pushed files · commit trailers as instructed
by the session.

## Autonomy (band, 2 Dec 2026: "no more questions", "this is your to do list, so pls do")
- Work through `TASKS.md` end to end without asking "should I proceed?": decide, implement, verify, commit, next task.
- Ask ONLY when a secret/credential is missing or an action would destroy production data. Everything else
  (plan decisions with the recommended default, connectors the band installed, branch commits, desk replies) goes ahead.
- Production deploy = push to GitLab/Codeberg `main`: do it after 23/23 + hive:sim + review; if a safety system refuses
  it, leave `T04` blocked in TASKS.md with the ready commit and tell the band. Never work around a refusal.
- Still never: paid services, new keys/secrets in files, contacting real people, fake engagement, destructive git.

## Definition of done
`npm run check` 23/23 + `npm run hive:sim` all clear; the changed journey exercised in a real browser (phone and
desktop width); a separate read-only review for nontrivial changes; report what was verified, what was not and why,
and the rollback (revert the commit on `main` → Cloudflare redeploys the previous version).

## Working style (band's orchestrator + hub prompts, 26 Nov 2026)
- **Tiers:** bulk work (code scans, log/doc summaries, boilerplate, first drafts) goes to cheap subagents (`model: haiku`)
  or, on the band's machine, to free models via `claude-auto` (tools/claude-stack: OpenRouter `:free` → Gemini free →
  Ollama, failover on 429/5xx). Keep the main model for architecture, multi-file debugging, final verification.
  Never retry a rate-limited model more than once: move to the next.
- **Checkpoint:** after each finished subtask update the supervisor ledger (see below) so work resumes after a reset or
  model switch.
- **Self-improvement:** log repeated mistakes and missing tools in `.claude/supervisor/DECISIONS.md`; propose a skill/hook change
  with the evidence; reversible, approval where the rules above require it.
- **Clean-room rebuilds:** `.claude/skills/replica-*` (recon → architect → design → build → test → brand sweep): map flows
  and tokens from public behaviour only; no decompiling, no copied code, names, logos or media.
- **Notebooks & media:** transcripts with faster-whisper (`scripts/tools/listen.py`, `lyric-align.py`); notebooks in Open
  Notebook on the band's PC; motion with Remotion (social) and Manim (explainers); lyric reels with
  `scripts/tools/lyric-reel.mjs` or the admin 🎬 Hook Reel studio.

## Task ledger (git-tracked, 2 Dec 2026)
0. **If it isn't committed in `docs/plans/` and `TASKS.md`, it doesn't exist.** Commit the plan before any code; commit
   (and push the branch) after every atomic subtask; never keep plans or WIP only in chat, container memory or `/tmp/`.
   Agent worktree branches are local: merge them into the work branch and push after each finished subtask.
1. **Start of every session/resume:** `git status`, `git log -n 10 --oneline`, then read `TASKS.md` (root, single source
   of truth) and `.claude/supervisor/STATE.md`; the SessionStart hook prints a brief. Never ask what we were working on.
2. **Atomic slices:** one task → `bash .claude/tools/integrity-check.sh` passes → tick `[x]` with the commit hash in
   `TASKS.md` → commit immediately. On a rate limit or error mid-task: mark `[!]`/`[~]` with the exact blocker and line,
   commit the WIP on the branch. Check `.claude/supervisor/DECISIONS.md` before editing admin, bot or hook files.
3. **Integrity (hard rules):** no TODO/stub code, no fake data posing as live results, no empty `catch {}`, no
   `.skip`/`.only`, no loosened assertions, no `@ts-ignore`/`as any`/`eslint-disable` to get green: fix the root cause.
   Keep `/admin`, `?source=app`, audio/media routes and every `/api` endpoint working.
4. **Stuck?** Research proven open-source code first: `git clone --depth 1 <repo>` into the scratchpad (read, never run
   it), raw.githubusercontent.com, `gh api`, `.claude/supervisor/REFS.md`. Adopt patterns, never copy code or brand.

## Execution contract (band, 26 Nov 2026)
- **Proof before "can't":** never call an action, URL, file or node inaccessible without a live probe and its exit code;
  a missing tool gets audited and installed (SECURITY_AUDIT.md), not given up on.
- **4 gates:** (1) Recall: `.claude/library/INDEX.md`, past chats (`hive-evolution`), `ListAgents`; (2) Offload: heavy
  jobs to a node in `.claude/library/cloud-nodes.md` (background here until the band sets one up); (3) Verify: tests,
  linters or smoke checks after every edit until exit 0, official doc URLs for external APIs; (4) Bookkeep: skills
  < 150 lines in `.claude/skills/`, scripts in `.claude/library/scripts/` or `scripts/tools/`, commit, tell peers.
- **Squad:** non-trivial work uses `clone-partner` (Alpha/Beta/Gamma) and ends with the **Omega** supervisor audit
  (veto until 0 defects). Domain skills: `social-swarm`, `course-ingest`, `hive-evolution`, `autonomous-growth`.
- **Phone:** in Remote Control sessions keep updates short, with clickable paths/links.

## graphify

This project has a knowledge graph at graphify-out/ with god nodes, community structure, and cross-file relationships.

Rules:
- When graphify-out/graph.json exists, run `graphify query "<question>"` before your first grep, search or source-file read for a codebase question, and put this rule in every subagent prompt that explores code. Read raw files only for lines the graph or an earlier read already located. Use `graphify path "<A>" "<B>"` for relationships and `graphify explain "<concept>"` for focused concepts. When the answer is under a Markdown heading, `graphify section "<heading>"` prints that section's text, so the .md need not be opened. These return a scoped subgraph, usually much smaller than GRAPH_REPORT.md or raw grep output.
- If graphify-out/wiki/index.md exists, use it for broad navigation instead of raw source browsing.
- Read graphify-out/GRAPH_REPORT.md only for broad architecture review or when query/path/explain do not surface enough context.
- After modifying code, run `graphify update .` to keep the graph current (AST-only, no API cost).
- A committed graphify-out/graph.json is rewritten whole on every build, so a large diff to it in a pull request is expected. Do not flag it as churn or suggest skipping the graph rebuild or its hooks.
