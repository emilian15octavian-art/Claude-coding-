# Plan: deterministic-first, model-agnostic core + triple-thinking gate (locked 4 Dec 2026)

Band request (4 Dec): routine pipelines run with zero LLM tokens; LLMs only maintain the tools; no vendor lock-in;
every non-trivial deliverable passes execute → skeptic review → deterministic gate before `[x]` and commit.

## Already deterministic (audit, 4 Dec)
- `scripts/checks/*.mjs` (23 checks: build, html, links, i18n, spelling, a11y, security, rules, worker sim, palace,
  play…), `npm run check`, `npm run hive:sim`, `scripts/tools/live-audit.mjs`, `npm run maintain`,
  `.claude/tools/integrity-check.sh` (anti-sabotage + matching checks), `release-gate.sh`, `post-deploy.sh`.
- Model routing exists in two places: `worker/airouter.js` (worker AI switchboard, free tiers first) and
  `.claude/router/` (claude-code-router tiers) + `claude-auto` on the band's PC. No code-host CI (banned).

## Build (DET tasks)
- **DET-1 `scripts/deterministic/` runner suite** (Node, zero LLM calls, JSON to stdout, exit 0 ok / 1 finding /
  2 broken input; each < 1 s on cached input):
  - `scan.mjs` — snapshot + diff of local assets (path, size, sha256, media duration via existing metadata),
    feeds (band YouTube channel RSS, release JSON) and repos (GitLab/Codeberg branch SHAs through HG-5 data);
    stores `.agent-core/snapshots/*.json`; only real changes are reported.
  - `lint.mjs` — naming rules, brand-signature config present + referenced, SEO/metadata completeness on dist/,
    secret-leak patterns, anti-sabotage patterns (reuses the integrity-check regexes from one shared rules file).
  - `probe.mjs` — HTTP status, JSON shape (small built-in schema checker, no new dependency) and latency budget for
    key routes (`/`, `/?source=app`, `/admin/`, `/palace/`, `/version.json`, `/health.json`, `/api/...` public ones).
  - `run.mjs` — runs all, writes `reports/deterministic.json`; on failure writes an incident
    `.agent-core/incidents/<date>-<tool>.json` (stderr, input sample, rule) — the only point where an LLM is invited:
    a Claude session (or `claude-auto`) patches the script and re-runs its test (self-healing maintainer loop).
  - Wired: `npm run det`, `npm run det:<tool>`; release gate runs `det` first; the worker cron already probes
    routes (Medic) — `probe.mjs` is the local/PC twin. Tests: `scripts/deterministic/test.mjs` (timing < 1 s,
    a planted TODO caught, a schema mismatch caught, an unchanged snapshot reports no change).
- **DET-2 `.agent-core/` portable brain** (plain Markdown/JSON in git, readable by any CLI/model):
  `README.md` (map), `AGENTS.md` at repo root (open AGENTS.md convention, points to CLAUDE.md rules — Codex, Gemini
  CLI, others read it), `KNOWLEDGE.json` (verified facts with source + date, e.g. band facts from `src/content`, live
  routes, platform decisions), `index.json` listing skills (`.claude/skills/*/SKILL.md`), plans, TASKS — referenced,
  not duplicated. Test: `det:lint` validates KNOWLEDGE.json entries all carry a source.
- **DET-3 `scripts/model-router.mjs`** — `runAgentTask({ role, prompt, schema, preferLocal })`: providers from env
  (Ollama local, Gemini free, OpenRouter `:free`, Workers AI via the worker, then Anthropic/OpenAI/xAI only if their
  keys exist — paid providers last, adding keys = band approval); failover on 429/5xx/timeout, one retry per
  provider max (CLAUDE.md tiers rule), strict JSON-schema validation with one repair attempt then next provider.
  Tests with a mocked fetch: 429 → next provider, invalid JSON → repair → next, all down → clear error.
- **DET-4 Triple-thinking gate** `scripts/deterministic/triple-gate.mjs`: pass 1 record (task id, worktree/branch,
  scope), pass 2 skeptic verdict file `.agent-core/reviews/<sha>.json` required for non-trivial diffs (> 80 changed
  lines or touching worker/admin/hooks) — written by an independent reviewer agent, must say PASS with zero open
  defects; pass 3 = `integrity-check.sh` + `det`. Exit 2 with the exact reason. Test: a deliberately flawed change
  (planted `as any` + no review) is blocked; a clean reviewed change passes.
- Each task: integrity gate → tick with hash → commit + push.
