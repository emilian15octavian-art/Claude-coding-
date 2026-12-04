# Root-cause protocol (every bug, build error, rate limit, API quirk or hard design problem)

1. **Reproduce and isolate.** Capture the exact error and the smallest failing command/test before touching main code. Read `git log -n 10 --oneline` and search `.agent-core/FAILURES.md` + `KNOWLEDGE.json` first: it may already be solved.
2. **Three hypotheses, one of them a workaround.** Write them down, ranked by probability × risk. Always include a simpler deterministic fallback next to the full fix.
3. **Falsify, don't guess.** Run the cheapest check that rules a hypothesis out (targeted test, 5-line script, `gh search code`, official docs, issue threads). Never edit files at random.
4. **Minimal root-cause fix + guardrail.** Smallest clean diff at the cause, plus a test/check/hook that fails if it comes back. Verify with `node .claude/supervisor/verify-gate.mjs --strict` (and the project's build/tests).
5. **Record it.** `node scripts/deterministic/knowledge.mjs failure ...` (4 parts: symptom, root cause, fix/workaround, guardrail) and `... fact ...` for verified quirks. Log the anti-pattern to the blackboard if it could recur.

**Research before adding anything new:** search GitHub/docs → vet real code (activity, license, runnable scripts) → compare 2–3 options incl. a no-dependency script → prototype in isolation (`.claude/staging/`) → record the winner in `KNOWLEDGE.json`.

**High-stakes work:** angle 1 = existing code, docs and open-source examples; angle 2 = edge cases, security, missing secrets, empty/error states, phone + desktop; then a skeptic pass (`skeptic-reviewer` agent) on the diff before finishing.
