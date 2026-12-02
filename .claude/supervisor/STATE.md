# Supervisor STATE (keep < 40 lines; read first, update after every subtask or tool error)

- **Objective:** launch-ready site + fan app by 10 Dec 2026, free tiers only. Top: T00 cross-platform connections (ea6b3ee, deploy needs band OK).
- **Step in progress:** T03 hive-supervisor Playwright suite (`npm run test:supervisor`, separate agent); ledger + bus just added (T10).
- **Branch:** `ccr-31f08bec-3on9cf` · live `main` = 99d5211 (27 Nov) · branch head ea6b3ee (Promoter daily fix), not deployed.
- **Half-wired files:** Lab hi-res AI fixes pending (T02: `useAi` target check, 6-tile seam test); new `.claude/supervisor`,
  `.claude/bus`, `.claude/router`, `.claude/agents/{scout,builder}.md` uncommitted.
- **Blockers:** deploy to `main` needs band OK (T04); band-side keys/permissions T05-T09 (Threads, X, FB video, IG comments).
- **Cooldown resume:** if a model/CLI is cooling, see `.claude/bus/health.json` (`cooldown_until`) and
  `.claude/runtime/cooldowns.json`; work on a task whose CLI is free, or queue it: `bash .claude/bus/runner.sh --once`.
  Never retry a cooling provider before `cooldown_until`.
- **Next command:** `npm run check` (background, ~8 min) then `npm run hive:sim`, before asking the band to deploy T04.

## Where things live
- Tasks: `TASKS.json` (pending|in_progress|blocked|verified) · rules + past bugs: `DECISIONS.md` · history: `SESSION_LOG.md`
- Old root checkpoint (26-27 Nov, verbatim): `archive/STATE-root-2026-11-27.md`
- Cheap tiers: `.claude/agents/scout.md` (haiku), `builder.md` (sonnet); failover bus `.claude/bus/`; router `npm run claude:routed`.

<!-- AUTO-SNAPSHOT -->
## Pre-compact snapshot (auto)
- at: 2026-12-02T12:57:18Z (compact)
- diff:  12 files changed, 214 insertions(+), 143 deletions(-)
- dirty (18): claude/library/INDEX.md, .claude/settings.json, .claude/skills/autonomous-growth/SKILL.md, .claude/skills/hive-evolution/SKILL.md, CLAUDE.md, STATE.md, package-lock.json, package.json, …
<!-- /AUTO-SNAPSHOT -->
