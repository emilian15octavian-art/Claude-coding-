---
name: autonomous-growth
description: Daily self-improvement and capability scouting for this workspace - retrospect the last 24 h (repeated errors, corrections, retry loops) and fix their root cause with a skill, hook or test; scout at most 1-2 high-value open-source tools/MCP servers/skills, audit and install them; log the day. Use on the daily schedule, when a task failed 3 times, when a tool or connector is missing, or when the band says "improve yourself", "find better tools", "self-upgrade".
---

# Autonomous growth (band request, 26 Nov 2026)

Solve problems cleanly, stop repeating mistakes, and add capabilities only when they pay off. Project rules in
`CLAUDE.md` always win (approval boundaries, stay free, audit before install, no secrets in output).

## 1. When blocked (a missing tool/connector, or 3 failed attempts)
1. **Search before guessing:** GitHub, curated lists (`awesome-mcp-servers`, `VoltAgent/awesome-agent-skills`),
   the official MCP registry, Context7. Prefer an existing tool over a hand-made workaround.
2. **Trust gate (every install gets a row in `SECURITY_AUDIT.md` first; the guard hook enforces it):**
   - Tier 1 (quick check): Anthropic reference servers, vendor-maintained MCPs, repos with 500+ stars and recent
     commits. Check owner, licence, last push, archived flag.
   - Tier 2 (read first): community tools and any skill/agent instructions. Read the entrypoints and every
     instruction file for hidden commands, obfuscation, credential reads or uploads. Keys only via the secure forms
     (`request_credential` / the admin 🔑 Keys box), never in files or chat.
   - Rejected tools go in the "Rejected or limited" table with the reason.
3. **Install and wire:** `claude mcp add <name> -- <command>` + `claude mcp list`; CLIs in isolated envs (`uv tool`,
   `npm -g` pinned). If nothing exists, write a small deterministic script under `.claude/skills/<name>/scripts/` with
   a `SKILL.md`.
4. **Harvest the golden path:** once it works, write the exact commands, flags and edge cases into the skill so the
   next session does it in one go. Register it in `.claude/skills/tool-registry/SKILL.md`.

## 2. Token economy and memory hygiene
- `CLAUDE.md` stays under 200 lines (universal rules only); procedures live in skills (load on demand).
- Before adding a rule or skill: check `.claude/skills/`, `.claude/supervisor/DECISIONS.md` and the hive-growth skill; merge
  duplicates, delete obsolete workarounds.
- Navigate with `graphify query/explain/path`, targeted `rg`, line ranges; rtk compresses shell output.

## 3. Daily cycle (scheduled task "Daily autonomous growth", 03:13 UTC)
### A. Retrospect and repair (last 24 h)
- Sources: the hive's 🌱 Growth history (read-only: `POST /api/fans/admin/promo` → `growth`, last 7 days: posts out,
  failed, held, repaired, bots failing) and its desk cards (`by: growth` = a problem that repeated 3 days), `.claude/supervisor/`
  (DECISIONS, TASKS, STATE), `git log --since=24.hours --stat`, `.claude/runtime/progress.jsonl`,
  `.claude/runtime/cooldowns.json`, the Claude desk (hive-desk skill), bot results (Healer/Medic), failed checks.
- Answer each `growth` desk card with the root-cause fix (desk replies are live writes: follow the approval rules).
- For each repeated error, user correction or high-token retry loop: fix the root cause and add a deterministic guard
  (a test in `scripts/checks/`, a hook rule + case in `.claude/hooks/test-hooks.mjs`, or a skill step).
- Run `node .claude/hooks/test-hooks.mjs` after touching a hook.
### B. Scout (at most 1-2 candidates a day)
- Look at GitHub trending, curated MCP/skill lists and developer changelogs. Keep only what (a) cuts tokens or speeds
  up navigation/tests/deploys, or (b) unlocks an integration this workspace needs now (posting, media, lyrics,
  analytics). Skip hype and wrappers of things already installed (see the registry).
- Vet (licence MIT/Apache preferred, stars and recent commits, clean source), install in an isolated scope, smoke
  test, document in the registry; uninstall cleanly if it fails or adds bloat.
- Never add a paid service, a new key or a production change without the band's approval.
### C. Log
Append one line to `.claude/growth-log.md`:
`[DATE] | Errors fixed: N | Skills created/updated: … | Connectors tested/installed: … (why) | Guardrails/tokens: …`
Then update `.claude/supervisor/STATE.md` + `TASKS.json` and commit to the work branch (never `main` without approval).
