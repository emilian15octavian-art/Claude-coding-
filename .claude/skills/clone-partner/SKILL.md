---
name: clone-partner
description: Pair or triple up on hard work - x2 couple (Alpha builds, Beta adversarially verifies) or x3 triad (+ Gamma harvests data/heavy jobs) in isolated git worktrees, max 3 critique rounds, merge only green code; Omega (top-to-bottom supervisor) must PASS every non-trivial task before it is reported done. Use for tasks touching >3 files, architecture, a bug that failed twice, social swarm research, course ingestion, or when the band says "partner", "clone", "pair up", "triad".
---

# Clone partners (band protocol, 26 Nov 2026)

## When
- **x2 couple (default for non-trivial):** >3 files, architecture/design, a bug that failed twice, security/API audit,
  a content calendar or virality plan that will be posted.
- **x3 triad:** multi-repo or multi-platform work, full video/course ingestion, research + build + verify in parallel.
- Trivial edits stay solo (spawning costs tokens and time).

## Who (this project's agents)
- **Alpha** = the main session (builds the deliverable).
- **Beta** = `reviewer` (read-only adversarial review) and/or `test-partner` (writes break-tests, time-shifted and
  real-browser runs). Beta checks primary sources and proposes a simpler alternative.
- **Gamma** = `general-purpose` or a domain partner (`media-pipeline-builder`, `social-campaign-builder`, `worker-partner`,
  `frontend-partner`) for data harvesting, transcription, repo/web search. Heavy jobs go to a free node in
  `.claude/library/cloud-nodes.md` when one is set up; otherwise they run here in the background.
- First `ListAgents`: recruit an idle peer session with `SendMessage` before spawning a new one.
- Every partner prompt includes the graphify rule (query the graph before grep/reading) and the band rules.

## Isolation
- Disjoint file ownership, or a worktree each: `isolation: "worktree"` on the Agent call, or
  `git worktree add <scratchpad>/wt-beta -b clone/beta` (never inside the repo; remove with `git worktree remove`).
- Partners never push, deploy, post or write live data; they hand results back.

## Converge (max 3 rounds)
1. **Parallel attack:** Alpha drafts; Beta builds an independent reproduction/test and lists failure modes.
2. **Cross-critique:** Beta returns concrete traces with file:line (no raw dumps); Alpha patches and reruns tests.
3. **Merge:** only when the tests pass (exit 0): merge Beta's verified changes, remove worktrees, update
   `.claude/library/INDEX.md` (automatic on Write/Edit), commit to the work branch.
After round 3, decide on the test/benchmark evidence; no endless debate. Deploys still follow CLAUDE.md approvals.

## Omega: mandatory final gate (veto)
Before reporting any non-trivial task as done, run **Omega** = a fresh `reviewer` agent (clean context, read-only) on
every created/modified file, top to bottom:
1. **Requirements:** every explicit and implied part of the band's request done; no placeholders, TODO stubs, skipped cases.
2. **Control flow:** inputs → branches → loops → async boundaries → returns; off-by-one, races, swallowed errors,
   null/empty states.
3. **Security:** no secrets in code/logs/commits, safe subprocess and shell quoting, path-traversal guards, the band's
   e-mail never in output.
4. **Performance/economy:** no N+1 loops, unbounded growth, network calls without timeouts; CLAUDE.md < 200 lines (band
   override of 80: project rules live there), skills < 250 lines.
5. **Proof:** Omega reruns the relevant checks itself (`npm run check:<name>`, the full `npm run check` + `hive:sim`
   before a deploy, `node .claude/hooks/test-hooks.mjs` for hooks) and confirms INDEX.md, worktree cleanup and commits.
- **FAIL:** Omega returns a numbered DEFECT REPORT (`file:line | severity | flaw | required fix`); Alpha/Beta fix, then
  Omega re-audits from the top. Repeat until **0 defects**.
- A defect that needs a band decision (cost, approval, taste) is reported to the band instead of looping.
- **PASS:** only then report completion, listing what Omega verified and what it could not (and why).
