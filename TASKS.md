# Tasks (research/brain repo)

One unchecked item per unattended run (`node scripts/run-autonomous.mjs`). Each run: do it → `node .claude/supervisor/verify-gate.mjs --strict` → mark `[x]` → one commit.
Blocked? Append ` — BLOCKED: <reason>` to the line instead. Site work belongs on GitLab (see CLAUDE.md); this repo never deploys.

- [ ] T1 Security review of `reverse-engineer-marketing` (coreyhaines31/marketingskills, has `scripts/teardown.mjs`): read the script in a scratch dir, record a verdict with reasons in `docs/SKILLS_CANDIDATES.md`; if clean, add it to the seed list in `.claude/skill-hunter/sources.json` and run the hunter with `--seed`.
- [ ] T2 Draft the band membership offer in `.claude/library/revenue/membership-draft.md`: 3 tiers, perks, 3-month essay calendar (theology/history/psychology behind the songs), page copy. Use the `copywriting`, `community-management` and `marketing-psychology` skills. Drafts only, no prices without the owner.
- [ ] T3 Distributor comparison in `.claude/library/revenue/distribution.md`: free and low-cost distributors available in Romania, fees/splits, Content ID, payout rules, each figure with source URL and date; recommend one with reasons.
- [ ] T4 Generalize the "Claude Code Autopilot Kit" (ledger product): copy `verify-work`, `claude-code-automation`, `skill-authoring`, `mcp-server-python`, `claude-api-tool-use` into `products/autopilot-kit/` without brain-specific paths, add README + quick start, keep their tests passing; listing draft in the ledger (no publishing).
- [ ] T5 Review the top 10 repos in `docs/SKILLS_CANDIDATES.md` (read their SKILL.md files in a scratch dir): mark each trust/skip with a reason; add trusted ones to `sources.json` `trusted` with `autoNew: false` and a seed list.
