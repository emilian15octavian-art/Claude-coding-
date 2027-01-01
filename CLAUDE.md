# Read this first: this repository is NOT the live site

The live Bleeding Debts 316 website moved to **GitLab** on 6 November 2026:

- Live code: `gitlab.com/bleedingdebts316-group/bleedingdebts316-website` (private, branch `main`)
- Cloudflare builds and deploys the live site from that GitLab project on every push to `main`.
- This GitHub repository is an **outdated copy**. Changes made here never reach the live site.
  Its "Check and deploy" workflow fails at the live-site smoke test for that reason; that is expected.

## Owner's rule (14 November 2026)

- **Deploy only from GitLab.** Never deploy the site from GitHub, and do not add Cloudflare tokens or deploy steps here.
- **GitHub is for research only:** searching open-source projects that can help, then applying what is useful in the GitLab project.

## Before changing anything for the site

1. Work in the GitLab project, not here. From a cloud session without a GitLab checkout, GitLab is
   reachable through the Composio connector (GitLab toolkit).
2. Check the latest commits on GitLab `main` first: other Claude sessions work there too, and the
   site there is far ahead of this copy (14 languages, photo sessions in the gallery, more pages).
3. After a push to GitLab `main`, confirm the commit's Cloudflare pipeline finished with `success`.

## Gallery facts (GitLab)

- Photos: `src/assets/images/gallery/bd316-NN.jpg`, one entry each in `src/content/gallery/bd316-NN.json`.
- Each entry has `order` (integer) and `set` (`artisfree`, `wall`, `night`, `rooftop`); the gallery page groups by `set`.

## Skills portfolio
Marketing, viral, music-promo, community and UX skills live in `.claude/skills/`; catalog: [docs/SKILLS_PORTFOLIO.md](docs/SKILLS_PORTFOLIO.md).
`node .claude/skill-hunter/hunt.mjs` finds and vets new ones daily (security rules + license + relevance; capped at 2/day); review queue: `docs/SKILLS_CANDIDATES.md`.
No installed skill fits? `node scripts/skills/library.mjs find <words>`, then `get <name>` (2,766 open skills on the shelf, no tokens until used).
Need a specialist agent? `node scripts/agents/library.mjs find <words>`, then `get <id>` (1,178 agents and skills, same idea; give subagents the printed path).
**Every real task starts with skill `ecc-first`** (DIP, 1 Jan 2027): one or two everything-claude-code skills for the method, our own rules on top.
**Before building or automating anything** use `the-algorithm` (DIP, 1 Jan 2027): question it, delete, simplify, speed up, automate last. Our map: `automation-map/automation-map.md`.

## Economy (all chats)
All of DIP's chats share one 5-hour limit. Follow the `token-economy` skill: few steps, no waiting loops, save after every slice. Gauge: `node scripts/economy/usage.mjs 3`.

## Shared memory + canary (all sessions, from 9 Dec 2026)
Owner is **Dip**. At session start run `node scripts/memory/canary.mjs` and state the token in your first reply; read `.claude/memory/OWNER.md` and `SESSIONS.md`. Update your row/notes in `SESSIONS.md` and push before ending. Full method: `session-memory` skill. Posts go out only through the site hive (Postiz).

## Standing checks (30 Dec 2026)
DIP gave you a file, link or rule? Use it, then `node scripts/memory/inbox.mjs add "<what>" "<where>" "<good for>" "<who>"` and push (all chats read `.claude/memory/SHELF.md`). After a usage limit: skill `after-cooldown`.
"Is it installed?" → run `node scripts/toolbelt/installed.mjs <name or link>`, repair every ❌, then answer with proof. Before any post, script, pitch or page → skills `music-marketing` + `target-audience`.

## Mother system (shared brain for every session, subagent and CLI worker)
Start: the SessionStart hook prints a sync summary from `.claude/mother/` (skill router, blackboard, API registry).
Route tasks with `.claude/mother/SKILL_ROUTER.md`; log discoveries/mistakes with `node .claude/mother/mother.mjs bb add ...`.
Big tasks: council agents in `.claude/agents/` (strategist-planner → skeptic-reviewer → builder-implementer → holy-ghost; plus scout-hunter, viral-content-architect). Outcomes → `node .claude/tools/hone-skills.mjs --add '<json>'`.

## Unattended runs
`node scripts/run-autonomous.mjs [--dry-run|--max-tasks N|--push]` runs one `TASKS.md` item per fresh `claude -p`; the Stop/TaskCompleted hook and the runner both use `.claude/supervisor/verify-gate.mjs` (exit 2, max 5 retries). Cloud: `.github/workflows/autonomous-agent.yml` (secret `CLAUDE_CODE_OAUTH_TOKEN`). Logs: `.claude/logs/` (git-ignored).

## Engineering protocol
Bugs, quirks and hard problems follow `.agent-core/PROTOCOL.md` (reproduce → 3 hypotheses incl. a workaround → falsify → minimal fix + guardrail). Search `node scripts/deterministic/knowledge.mjs search <words>` first; record results in `.agent-core/FAILURES.md` / `KNOWLEDGE.json`. Brand facts: `.agent-core/BRAND.md`.
