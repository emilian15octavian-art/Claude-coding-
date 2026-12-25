# Supervisor STATE (keep < 40 lines; read first, update after every subtask or tool error)

- **Objective:** launch-ready site + fan app by 10 Dec 2026, free tiers only. Top: T00 cross-platform posting.
- **Live:** main = 9d49e3e (24 Dec, released by the peer session with DIP's OK; post-deploy clean). Work branch ahead: Z7 games f75afb4 (26/26 + sim, waits for DIP's OK in the peer chat), autoCompactWindow, agent-skills.
- **Step in progress:** SITE slice 1 (humaniser gate, Curator bot, updates panel, blog by 3) gated 23/23 on 6aeafbb; waiting for DIP release OK. VID waits for the Resolve plugin folder (re-check 10 Dec 14:00Z).
- **Half-wired:** none in the main checkout. REFS.md being written by an agent (T19).
- **Blockers:** band decisions T17/T18 plans; band keys T05-T09; deploy needs band OK.
- **Cooldown resume:** 5-hour limits hit agents twice on 2 Dec; resume them with SendMessage after the reset
  (see .claude/bus/health.json); never start a duplicate agent.
- **Next command:** implement AI discovery (drafts in the session scratchpad), `npm run check:jsonld`, then `npm run check` + `npm run hive:sim`, push the work branch. Never push `main` without the owner's OK.

## Where things live
- Tasks: TASKS.json · rules + past bugs: DECISIONS.md · history: SESSION_LOG.md · plans: docs/plans/
- Media inspector: .claude/tools/inspect-media.sh (band media full; other creators metadata only).

<!-- AUTO-SNAPSHOT -->
## Pre-compact snapshot (auto)
- at: 2026-12-25T12:52:30Z (auto)
- diff:  4 files changed, 133 insertions(+), 4 deletions(-)
- dirty (6): claude/library/INDEX.md, package.json, scripts/checks/run-all.mjs, scripts/tools/doctor.mjs, .claude/agents/search-guard.md, scripts/checks/search-rules.mjs
<!-- /AUTO-SNAPSHOT -->
