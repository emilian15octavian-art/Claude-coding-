---
name: git-hunt
description: Hunts GitHub for a ready-made repo or tool for the task at hand. Use when a task is slow, costly, blocked or repeated, and for token saving or turning a site's traffic into an API client.
---

# git-hunt

1. **Own shelf first (free):** `node scripts/skills/library.mjs find <words>` and `pc-brain/CATALOG.md`.
2. **Then GitHub (one call):** `node scripts/skills/git-hunt.mjs <words>` or `--topic tokens|api|jobs|study|video|music|seo|security`. It shows only repos with an open licence and work in the last 6 months.
3. **Pick at most 2.** Read the README only. Stars can be bought: check age, real issues and who runs it.
4. **Vet before use:** give the clone to agent `holy-ghost` (quarantine and scan), pin the commit, install without scripts.
5. **Prove it on one real task.** It stays only if it beats what we have ("better skill wins").

## Two standing hunts

- **Tokens:** measure with `node scripts/economy/usage.mjs 3` before and after. No measured gain, no install. Cost is steps x context, so a tool that only shortens output saves little (see `token-economy`).
- **Reverse API:** first `reverse-api-engineer`, inside its limits: own site or terms that allow it, never social platforms, never around a login or a paywall.

Installs always follow DIP's rules: nothing paid, no account connected and no secret given without their yes.

Subject lists: `node scripts/lists/find.mjs <words>` (awesome lists, public data, trading, remote jobs, side income). Leads, not facts.
