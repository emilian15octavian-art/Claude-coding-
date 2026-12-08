---
name: tool-registry
description: Registry of vetted, smoke-tested tools, MCP connectors and skills installed by autonomous-core. Check here before searching for or installing a new tool.
---

# Tool Registry

| Date | Name | Type | Source / License | Usage command | Notes |
|------|------|------|------------------|---------------|-------|
| 2026-11-26 | fetch | MCP (Tier 1, no credentials) | https://github.com/modelcontextprotocol/servers/tree/main/src/fetch (MIT) | `claude mcp add --scope project fetch -- uvx mcp-server-fetch` | Smoke-tested: `uvx mcp-server-fetch --help` OK. Project scope in `.mcp.json`. |
| 2026-11-26 | playwright | MCP (Tier 1, no credentials) | https://github.com/microsoft/playwright-mcp (Apache-2.0) | `claude mcp add --scope project playwright -- npx -y @playwright/mcp@latest` | Smoke-tested `--help` OK. Uses preinstalled Chromium here; on PC run `npx playwright install chromium` once |
| 2026-11-26 | yt-dlp | CLI (Tier 1) | https://github.com/yt-dlp/yt-dlp (Unlicense) | `uv tool install yt-dlp` | v2026.11.23. YouTube blocked from cloud (proxy 403 + bot check); on PC use `YTDLP_COOKIES_BROWSER=chrome` |
| 2026-11-26 | python-pptx, pymupdf | Python libs (Tier 1) | https://github.com/scanny/python-pptx (MIT) · https://github.com/pymupdf/PyMuPDF (AGPL-3.0) | `uv pip install --system python-pptx pymupdf` | Tested via ingest.py on generated PPTX (bullets, table, notes) + PDF. Use `import pymupdf`, not `fitz` |
| 2026-11-26 | faster-whisper | Python lib (Tier 1) | https://github.com/SYSTRAN/faster-whisper (MIT) | `uv pip install --system faster-whisper` (library, not a `uv tool`) | Installed; model download blocked here (Hugging Face hosts). Transcribe on Kaggle/Colab/PC |
| 2026-11-26 | ingest.py | Script (own) | `.claude/library/scripts/python/ingest.py` | `python3 .claude/library/scripts/python/ingest.py <file\|url> -o notes.md` | PPTX/PDF verified; URL + Whisper paths fail with a clear message when network blocks |
| 2026-11-26 | academy.py | Script (own) | `.claude/library/scripts/python/academy.py` | `python3 .claude/library/scripts/python/academy.py catalog` · `fetch <slug>` | Read 29-course catalog live; fetched 67 lessons of 8 courses into staging/; skips quiz/assessment pages (tested) |
| 2026-11-26 | verify-work/check.sh | Script (own) | `.claude/skills/verify-work/scripts/check.sh` | `bash .claude/skills/verify-work/scripts/check.sh [BASE]` | 5 scenarios tested: clean PASS, failing test, skip-hidden bug, deleted assertion, deleted tests |
| 2026-11-26 | mcp (Python SDK v1) | Python lib (Tier 1) | https://github.com/modelcontextprotocol/python-sdk (MIT) | `uv pip install "mcp[cli]<2"` | 1.30.0; FastMCP template + in-memory test pass. v2 renames FastMCP → MCPServer |
| 2026-12-02 | photon (portel-dev) | CLI + MCP builder (Tier 2, audited) | https://github.com/portel-dev/photon (MIT) | `npm i -g @portel/photon@1.38.1` then `photon mcp <name>` · `photon mcp install <name>` | Turns one TypeScript file into a CLI tool, an MCP server and a web UI. Audited: no install scripts, launcher only execs node/bun on dist/cli.js; `photon --help` OK. Pinned version |
| 2026-12-04 | skill-hunter | Script (own) | `.claude/skill-hunter/hunt.mjs` + `sources.json` | `node .claude/skill-hunter/hunt.mjs [--seed\|--dry-run\|--self-test]` | 17 self-tests pass; seeded 25 skills + 2 auto-picks from 3 MIT repos; 54 repos queued for review |
| 2026-12-04 | mother.mjs | Script (own) | `.claude/mother/mother.mjs` | `router` · `session-start` · `bb get/add` · `--self-test` | 11 self-tests; SessionStart hook prints the sync summary |
| 2026-12-04 | hone-skills.mjs | Script (own) | `.claude/tools/hone-skills.mjs` | `--add '<json>'` · `--import grades.json` · `--self-test` | 9 self-tests; fix needs a source, patterns need n≥2; idempotent block |
| 2026-12-04 | api-scout.mjs + api-clients.mjs | Script (own) | `.claude/tools/` | `node .claude/tools/api-scout.mjs` · `node .claude/tools/api-clients.mjs musicbrainz "<q>"` | 13 curated APIs probed + 442 listed from public-apis (MIT); keys checked by presence only |
| 2026-12-04 | reclaim-space.mjs + space-pooler.mjs | Script (own) | `scripts/storage/` | `node scripts/storage/reclaim-space.mjs [--apply --dedupe --variants --staging]` · `node scripts/storage/space-pooler.mjs --status\|--scout\|--archive f` | Self-tests pass; dry run found 236.6 MB; archive verified end to end with rclone (sha256) |
| 2026-12-04 | rclone | CLI (Tier 1, official, MIT) | https://rclone.org | `apt-get install rclone` (or rclone.org/install) | v1.60.1 here; remotes configured by the owner only |
| 2026-12-08 | skill-finder | Skill (owner-supplied, audited) | `.claude/skills/skill-finder/` | `/skill-finder` · `python3 .claude/skills/skill-finder/scripts/finder.py run --job "..." --out-dir DIR` | Full read: stdlib only, hosts skills.sh/GitHub only, installs on --approved with SHA-256 pinning. 4 local optimisations (BD316 change comments) |
| 2026-12-09 | session-memory + canary | Skill + script | `.claude/skills/session-memory/`, `scripts/memory/canary.mjs` | `node scripts/memory/canary.mjs [--rotate]` | Shared Git memory for all chats; canary proves it loaded |
| 2026-12-09 | filesystem-assets | MCP (Tier 1, official, no credentials) | https://github.com/modelcontextprotocol/servers (server-filesystem 2.4.2) | `.mcp.json` project scope, roots ./public ./src/assets | Smoke-tested over stdio: 14 tools incl. write_file/edit_file, confined to the two roots |
| 2026-12-09 | cloudflare-docs | MCP (Tier 1, official, no auth) | https://docs.mcp.cloudflare.com/mcp | `.mcp.json` project scope (HTTP) | Blocked in the Default cloud env; works on the PC |
