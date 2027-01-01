---
name: ecc-first
description: Use at the start of every real task (writing, posts, video, SEO, research, mail, code, bugs, site, translation, product plans). Picks the one or two best-fitting skills from everything-claude-code (ECC), which DIP wants used for all tasks.
---

# ECC first (DIP, 1 Jan 2027: "Use this git for all tasks")

1. Find the task below and pick **one id, two at most**.
2. `node scripts/agents/library.mjs get <id>` prints a file path. Read that file and follow its method.
3. Nothing fits? `node scripts/agents/library.mjs find <words>` and take an `ecc-` id. Still nothing: use our own skills and go on.
4. Small talk, one-line answers and yes/no questions need no ECC skill.

| Task | ids |
|---|---|
| Article, Substack, newsletter | `ecc-article-writing`, `ecc-brand-voice` |
| Posts, campaign | `ecc-content-engine`, `ecc-marketing-campaign` |
| Short video, editing | `ecc-short-video-distribution`, `ecc-video-editing` |
| Found on Google | `ecc-seo`, `ecc-seo-specialist` |
| Market, rivals | `ecc-market-research`, `ecc-competitive-platform-analysis` |
| Research, fresh facts | `ecc-deep-research`, `ecc-research-ops` |
| PhD, papers | `ecc-scientific-thinking-literature-review` |
| Mail | `ecc-email-ops` |
| Before building anything | `ecc-search-first`, `ecc-product-lens` |
| Plan, build, test | `ecc-planner`, `ecc-tdd-workflow` |
| Bug | `ecc-orch-fix-defect`, `ecc-silent-failure-hunter` |
| Review, security | `ecc-code-reviewer`, `ecc-security-reviewer` |
| Before saying "done" | `ecc-verification-loop` |
| Site buttons, pages | `ecc-browser-qa`, `ecc-click-path-audit` |
| Site look, motion, access | `ecc-make-interfaces-feel-better`, `ecc-frontend-design-direction`, `ecc-motion-foundations`, `ecc-frontend-a11y` |
| 14 languages | `ecc-i18n-sync` |
| Python, Rust, MCP | `ecc-python-patterns`, `ecc-rust-patterns`, `ecc-mcp-server-patterns` |
| Saving tokens | `ecc-token-budget-advisor` |

## Our rules win
- ECC gives the **method**. Voice, facts and limits come from DIP's rules (`.claude/memory/OWNER.md`) and our own skills (`music-marketing`, `target-audience`, `translate-meaning`, `form-filler`).
- Stay free: where a file names Exa, Firecrawl, fal.ai, ElevenLabs or another paid key, use the free search and tools we have.
- Where a file says publish, send, commit or push, our approval rules still decide.
- React examples are ideas only; the site is Astro.
- Never run ECC's installer or hooks. Left out on purpose: its paid part, `agent-payment-x402`, `roundhouse-x402`, `connections-optimizer`, `configure-ecc`, `continuous-learning-v2`.
