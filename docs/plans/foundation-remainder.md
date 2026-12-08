# Plan: foundation remainder (owner brief, 2026-12-04)

Already built: verify gate (exit 2, cap 5), unattended runner + workflow, mother system, skill hunter, storage tools, `.agent-core/` (protocol, failures, knowledge, brand, profiles).

## Remaining, in order (each = one TASKS.md item, one commit)
1. **Agents.** Rename `planner` → `strategist-planner` (writes `docs/plans/*.md` + TASKS items), `red-team` → `skeptic-reviewer`; add `holy-ghost` (security + prompt-injection quarantine + triple-check, absorbs `verifier`), `builder-implementer`, `viral-content-architect` (reads `.agent-core/BRAND.md`, hook-writer/caption-writer skills), `scout-hunter` (uses `hunt.mjs` + `api-scout.mjs`, routes candidates through holy-ghost). Update CLAUDE.md and mother session-start text. Check: agents appear in a fresh session's agent list.
2. **MCP.** Add `filesystem-assets` (official `@modelcontextprotocol/server-filesystem`, scoped to `public/` and `src/assets/`) and `cloudflare-docs` (Cloudflare's hosted docs MCP, no key); `github` MCP needs a token (owner decision; `gh` already works). Check: `claude mcp list`.
3. **Shield hook.** `PreToolUse` on `Bash|Write|Edit`: block destructive commands and `.env`/secret writes, quarantine prompt-injection payloads to `.claude/shield/quarantine/`; self-tests. Complements the settings deny list.
4. **Social tools** in `scripts/deterministic/social-tools/`: `hook-scorer.mjs` (0–100, transparent rules), `beat-timer.mjs` (3-second beat sheet from BPM), `post-linter.mjs` (aspect ratio, caption length per platform, logo placement rule from BRAND.md); self-tests; no invented engagement numbers.
5. **Installers** `scripts/install-holy-ghost.{sh,ps1}`: copy agents to `~/.claude/agents/` without overwriting changed user files.
6. **Admin visibility** (Agents, Connectors, Shield quarantine, Storage Radar): spec to the site session; site code lives on GitLab.
