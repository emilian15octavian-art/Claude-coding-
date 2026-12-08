# Tasks (research/brain repo)

One unchecked item per unattended run (`node scripts/run-autonomous.mjs`). Each run: do it → `node .claude/supervisor/verify-gate.mjs --strict` → mark `[x]` → one commit.
Blocked? Append ` — BLOCKED: <reason>` to the line instead. Site work belongs on GitLab (see CLAUDE.md); this repo never deploys.

- [ ] T1 Security review of `reverse-engineer-marketing` (coreyhaines31/marketingskills, has `scripts/teardown.mjs`): read the script in a scratch dir, record a verdict with reasons in `docs/SKILLS_CANDIDATES.md`; if clean, add it to the seed list in `.claude/skill-hunter/sources.json` and run the hunter with `--seed`.
- [ ] T2 Draft the band membership offer in `.claude/library/revenue/membership-draft.md`: 3 tiers, perks, 3-month essay calendar (theology/history/psychology behind the songs), page copy. Use the `copywriting`, `community-management` and `marketing-psychology` skills. Drafts only, no prices without the owner.
- [ ] T3 Distributor comparison in `.claude/library/revenue/distribution.md`: free and low-cost distributors available in Romania, fees/splits, Content ID, payout rules, each figure with source URL and date; recommend one with reasons.
- [ ] T4 Generalize the "Claude Code Autopilot Kit" (ledger product): copy `verify-work`, `claude-code-automation`, `skill-authoring`, `mcp-server-python`, `claude-api-tool-use` into `products/autopilot-kit/` without brain-specific paths, add README + quick start, keep their tests passing; listing draft in the ledger (no publishing).
- [ ] T5 Review the top 10 repos in `docs/SKILLS_CANDIDATES.md` (read their SKILL.md files in a scratch dir): mark each trust/skip with a reason; add trusted ones to `sources.json` `trusted` with `autoNew: false` and a seed list.
- [ ] T6 Agents: rename planner → strategist-planner, red-team → skeptic-reviewer; add holy-ghost, builder-implementer, viral-content-architect, scout-hunter (plan: docs/plans/foundation-remainder.md step 1).
- [ ] T7 MCP: add filesystem-assets and cloudflare-docs to .mcp.json, verify with `claude mcp list` (plan step 2; github MCP needs the owner's token decision).
- [ ] T8 Shield PreToolUse hook with quarantine + self-tests (plan step 3).
- [ ] T9 Social tools: hook-scorer, beat-timer, post-linter with self-tests (plan step 4).
- [ ] T10 Finance lab step 1+2: walkforward.mjs (9/10 gate) and prop-rules.mjs, pure functions + self-tests on labelled synthetic series (docs/plans/finance-lab.md).
- [ ] T11 Medic watchdog with --simulate-drop drill (docs/plans/finance-lab.md step 4).
