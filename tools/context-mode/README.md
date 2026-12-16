# context-mode: smaller context for long Claude Code sessions (DIP's PC)

Source: https://github.com/mksglu/context-mode (DIP link, 16 Dec 2026). Vetted by session_017gMmfEYS8ZwasbREmFsZfm.

## What it does
An MCP server + Claude Code plugin: big tool outputs (logs, test runs, page dumps) run in a sandbox and are indexed in a
local SQLite (FTS5) database; Claude gets the relevant part instead of the whole output, so long sessions use less
context (the project claims up to 98 %; that is its own number, not measured by us). Also session memory/search.

## Vetting (npm context-mode 2.2.4, 25 Nov 2026)
- Licence **Elastic-2.0** (source-available): fine for our own use; we may not resell it as a hosted service.
- One maintainer (mksglu), very active (290 versions; a new one almost daily) → **pin a version ≥ 2 weeks old**.
- **No dependencies, no install scripts.** Network: only an npm "latest version?" check and links to contextmode.ai
  in its help text; no telemetry sending our data (read in server.mjs).
- It runs commands by design (that is the sandbox) → same trust level as Claude Code's own Bash tool.
- **Needs Node ≥ 24.15.** Our cloud containers have Node 22, where only its `ctx_doctor` loads (doctor: "D2 node FAIL").
  → Not enabled in cloud sessions until the environment ships Node 24.
- The full plugin turns on hooks in **enforcement mode (deny-reason)**: it blocks some plain Bash/Read calls and
  redirects them to its sandbox. That changes how hive scripts and our Stop/canary hooks see tool output, so on the
  hive's own repos use the **MCP-only** install (no hooks). The plugin is fine in a separate folder (e.g. SWBF3-PC).

## Install on the PC
1. Node 24 LTS: https://nodejs.org (or `nvm install 24`), check `node --version` ≥ 24.15.
2. MCP only, pinned (recommended for the hive repos):
   `claude mcp add context-mode -- npx -y context-mode@2.2.4 --agent claude-code`
3. Full plugin (hooks + skills), for big solo projects like the SWBF3 loop:
   `claude plugin marketplace add mksglu/context-mode` → `claude plugin install context-mode@context-mode`
   (installs from the project's release branch, not pinned: check `ctx_doctor` after each update).
4. Check: in Claude Code run the `ctx_doctor` tool; every line should be PASS.
5. Remove: `claude mcp remove context-mode` or `claude plugin marketplace remove context-mode`.

## With FCC (tools/free-claude-code)
Works together: FCC changes which model answers, context-mode reduces how much each answer has to read.
