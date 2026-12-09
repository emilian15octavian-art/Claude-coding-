# Supervisor STATE (keep < 40 lines; read first, update after every subtask or tool error)

- **Objective:** launch-ready site + fan app by 10 Dec 2026, free tiers only. Top: T00 cross-platform posting.
- **Live:** main = 4c6d9ad (Promoter daily fix, 2 Dec). **Branch head:** 2b59491 (+ Phase A 63b4efd, viral gate, Lab, ledger).
- **Step in progress:** Phase A Omega fixes (agent worktree agent-a4f3ebdfc7f162db4) -> merge -> full check -> ask band to deploy (T04).
- **Half-wired:** none in the main checkout. REFS.md being written by an agent (T19).
- **Blockers:** band decisions T17/T18 plans; band keys T05-T09; deploy needs band OK.
- **Cooldown resume:** 5-hour limits hit agents twice on 2 Dec; resume them with SendMessage after the reset
  (see .claude/bus/health.json); never start a duplicate agent.
- **Next command:** after Phase A fixes merge: `npm run check` (background) + `npm run hive:sim`, then ask to deploy.

## Where things live
- Tasks: TASKS.json · rules + past bugs: DECISIONS.md · history: SESSION_LOG.md · plans: docs/plans/
- Media inspector: .claude/tools/inspect-media.sh (band media full; other creators metadata only).

<!-- AUTO-SNAPSHOT -->
## Pre-compact snapshot (auto)
- at: 2026-12-09T11:02:13Z (auto)
- diff:  3 files changed, 176 insertions(+), 170 deletions(-)
- dirty (4): claude/library/INDEX.md, .claude/supervisor/STATE.md, package.json, scripts/tools/doctor.mjs
<!-- /AUTO-SNAPSHOT -->
