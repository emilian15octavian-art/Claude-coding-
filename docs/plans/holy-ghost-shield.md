# Plan: "Holy Ghost" defensive shield, local installers, hook coverage (locked 4 Dec 2026)

Band request (4 Dec, "Dream Agent ecosystem"). Audit of what already exists, what gets built, what is declined and why.

## Already in place (audited 4 Dec)
- Zero-loss git persistence (B1): `docs/plans/` + `TASKS.md` committed before code, worktree agents, atomic commits,
  SessionStart brief (`.claude/supervisor/hooks/on-session-start.sh`), PreCompact snapshot, Stop ledger gate,
  TaskCompleted progress, cooldown hooks, `guard.mjs` (destructive commands, unaudited installs, secrets).
- Part C (10/10 overhaul, senses, factory + grade coach, 6-wave scheduler, hunters, merch): plans
  `docs/plans/content-factory.md` + `docs/plans/ten-out-of-ten-hive.md`, builders running (CF-1..3, TT-1..5).

## Build (HG tasks)
- **HG-1 Shield scanner:** `.claude/shield/scan-threat.mjs` — scans files/text (external scripts, skills, MCP/Skool
  payloads, downloaded repos) for indirect prompt injection ("ignore previous instructions", hidden unicode, role
  hijacks), `curl|sh`/`iwr|iex`, credential exfiltration (env dumps to network, base64 of secrets), destructive
  commands; moves hits to `.claude/shield/quarantine/` with a JSON report; exit 2 on a threat. Patterns from OWASP
  Top 10 for Agentic Applications 2026, trailofbits/claude-code-config, disler hooks-mastery (read-only refs).
  Tests: `.claude/shield/test-shield.mjs` (malicious samples quarantined, benign samples pass).
- **HG-2 Agent + installers:** `.claude/agents/holy-ghost.md` (defensive reviewer: runs the shield, never offensive);
  `scripts/install-holy-ghost.sh` and `scripts/install-holy-ghost.ps1` — idempotent, copy agent + shield into
  `~/.claude/` and a project's `.claude/`, merge (never overwrite) settings with a Node merge script, print what
  changed; `--dry-run`. Tests: run the bash installer into a temp HOME twice → identical result, existing keys kept.
- **HG-3 Hook coverage (additions only, cheap):** PostToolUse `Edit|Write` anti-sabotage check on the changed file
  (TODO/FIXME, ts-ignore, as any, .skip/.only, empty catch) → exit 2 with the line; PreToolUse adds the shield on
  skill/script files being written or executed from downloads; SessionStart already injects the ledger (add
  `.claude/mother/BLACKBOARD.json` only if it exists — it does not today; not invented); PostCompact re-injects the
  snapshot; TeammateIdle points idle teammates at the next unchecked `TASKS.md` item. **Stop stays cheap** (band
  decision in DECISIONS.md: no browser suites on Stop — anti-burn): static + integrity gate only, max 6 retries.
  The heavy "Triple-Check" (static/security → typecheck/build/routes → viewport/regression) runs as
  `bash .claude/tools/release-gate.sh` before every release, which it already does.
  Settings edits go through the user's harness; if the safety system refuses a self-edit, HG-3 is marked blocked
  with the ready diff for the band to apply locally (never worked around).
- **HG-4 Admin "Holy Ghost & Shield" panel** (with TT-6): copy-install commands (PowerShell/Bash), script download,
  last release-gate verdict, quarantine log, connector readiness (names + configured yes/no, never values).

## HG-5 Git-host mesh without code-host CI (band, 4 Dec: "build alternatives with GitLab, Codeberg")
No `.gitlab-ci.yml`, Woodpecker or Forgejo workflows (all banned by `check:rules`). Instead the worker is the hub:
- **Drift watch (cron, read-only):** compares GitLab `main`, Codeberg `main` and live `/version.json` through the
  public APIs (GitLab v4 `repository/branches/main`, Forgejo `api/v1/repos/.../branches/main`), no tokens needed for
  public repos; alerts the desk when the mirror lags or live ≠ main for > 40 min (deploy stuck). 2 requests per run,
  inside the hive budget; persisted 3-state circuit breaker per host (closed → open after 3 failures → half-open
  after 1 h) so a host outage never burns the budget.
- **Push webhooks → worker** (`POST /api/mesh/hook/{gitlab|codeberg}`): GitLab `X-Gitlab-Token` (constant-time compare),
  Forgejo/Codeberg `X-Forgejo-Signature` / `X-Gitea-Signature` = HMAC-SHA256 of the raw body; plus replay guard
  (delivery id / nonce cached 24 h, timestamp ±300 s where the host sends one), `x-supervisor-hop` ≤ 2 anti-loop.
  On a push to `main` it schedules the merge watcher + live audit once the new version is live. Secrets live only in
  Cloudflare secrets (`MESH_GITLAB_TOKEN`, `MESH_CODEBERG_SECRET`); without them the endpoint answers 503 "not
  configured" — the band adds them and the webhook in each host's settings (steps in MAINTENANCE.md).
- **Storage adapter:** D1 → KV → memory fallback for nonce cache, breaker state and drift history.
- **Admin:** mesh status row (hosts, last SHA each, drift, breaker state, last webhook) in the Hive Command view.
- Verify: `npm run check:worker` (valid/invalid signatures, replay rejected, hop limit, breaker transitions, drift
  alert, 503 without secrets) + `npm run check:rules` (no CI files, budget).

## Declined, with reasons
- **B2 GitHub Actions supervisor mesh:** `check:rules` forbids code-host automation; the band's original code-host
  account was suspended in Nov 2026 for automation volume. Deploys come from GitLab → Cloudflare. The equivalent
  that stays inside the rules: the worker's cron hive + scheduled Claude sessions (TT-7) talking through the
  admin-gated desk API. An HMAC replay-proof signature for those desk calls is a candidate follow-up (HG-5) if the
  desk ever accepts calls without the admin key.
- **X** stays out (no free cross-posting). **`/admitere`** does not exist in this codebase.
- Skool MCP (`louiewoof2026/skool-mcp`): only after a security audit row; it needs the band's Skool login.

## HG-3 settings snippet
Scripts are built and tested (`node .claude/hooks/test-hooks.mjs`); `.claude/settings.json` was NOT edited. Add these entries
(merge into the existing `hooks` object: `PostToolUse` already has a `Write|Edit` entry, add this one next to it; `SessionStart`
already has entries, add the third one; `TeammateIdle` is a new key). `post-compact.mjs` goes under `SessionStart` with matcher
`compact` because the hooks reference adds plain stdout as context only on SessionStart-type events (a `PostCompact` hook only
shows output to the user). `TEAMMATE_IDLE_NUDGE=1` makes the idle hook exit 2 so the teammate keeps working; default is a
pointer only (anti-burn).

```json
{
  "hooks": {
    "PostToolUse": [
      {
        "matcher": "Edit|Write|MultiEdit",
        "hooks": [
          { "type": "command", "command": "node \"$CLAUDE_PROJECT_DIR/.claude/hooks/anti-sabotage.mjs\"", "timeout": 10 }
        ]
      }
    ],
    "TeammateIdle": [
      {
        "hooks": [
          { "type": "command", "command": "node \"$CLAUDE_PROJECT_DIR/.claude/hooks/teammate-idle.mjs\"", "timeout": 10 }
        ]
      }
    ],
    "SessionStart": [
      {
        "matcher": "compact",
        "hooks": [
          { "type": "command", "command": "node \"$CLAUDE_PROJECT_DIR/.claude/hooks/post-compact.mjs\"", "timeout": 10 }
        ]
      }
    ]
  }
}
```
