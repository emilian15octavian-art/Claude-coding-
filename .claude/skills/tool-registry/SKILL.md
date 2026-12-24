---
name: tool-registry
description: Index of the tools, CLIs, MCP connectors and skills installed for this workspace, with how to invoke each and where it was audited. Check it before searching for or installing a new tool (avoid duplicates), and update it whenever one is added or removed.
---

# Tool registry (audits: `SECURITY_AUDIT.md`)

| Tool | What for | Invoke | Where |
|---|---|---|---|
| graphify | Code knowledge graph: find files/relations in few tokens | `graphify query "<q>"`, `explain`, `path`, `graphify update .` | `uv tool` (container); skill `.claude/skills/graphify` |
| rtk | Compresses shell output (git, tests, builds) before it reaches Claude | automatic via hook; `rtk gain` for savings | `~/.local/bin/rtk` (container) / `tools/claude-stack/install.sh` |
| claude-code-router | Local gateway: fallback providers on 429/5xx, cheap model for subagents | `claude-auto`, `claude-auto-status`, `claude-auto-sync` | `tools/claude-stack/` (band's machine) |
| Replica (11 skills) | Clean-room app rebuilds: recon → architect → design → build → test → brand → launch | `/replica-recon` … | `.claude/skills/replica-*` |
| faster-whisper | Transcripts, lyric word timing | `scripts/tools/listen.py`, `scripts/tools/lyric-align.py` | `.venv` |
| lyric-reel | Hook reels in the official-video style | `node scripts/tools/lyric-reel.mjs --look <song> …` | repo; admin 🎬 Hook Reel studio |
| ffmpeg / ffmpeg.wasm | Video/audio editing | Clipper (`public/tools/clipper`), reel tools | system / vendor |
| Playwright Chromium | Real-browser checks and screenshots | `npm run check:*`, scripts | preinstalled |
| Remotion | Motion templates (motlab) | remotion skills | npm |
| Composio | Instagram/Facebook/Drive/Metricool via Connect | worker `composio.js`; MCP `mcp__Composio__*` | Cloudflare secret |
| Google Drive MCP | Read/write the band's Drive (lyrics, reels) | `mcp__Google_Drive__*` (upload ≤ ~3 MB per call) | connector |
| earshot | Sound effects from a text description (offline, CPU, CC0 sources) | `EARSHOT_OFFLINE=1 .claude/tools/.venv/bin/earshot make "coin pickup chime" -o out.ogg` | `.claude/tools/.venv` (pinned 7a7f7c5; audit row in SECURITY_AUDIT.md) |
| cinematic-film | Narrated code-drawn documentary films (one camera over one designed world) | skill `/cinematic-film` | `.claude/skills/cinematic-film/` (MIT, pin bf43556; skia-python needs its own audit row before use) |
| BD316 Style Kit | DIP's Four Editors pack (LUTs, overlays, transitions, SFX) applied to any video/photo/audio; licence-safe | skill `/bd316-stylekit`; `node scripts/tools/stylekit.mjs need|apply|compress|selftest` | `.claude/library/stylekit/` (names + Drive ids only; files stay in DIP's Drive) |
| Skill finder | Any SkillsMP community skill on demand: search, fetch SKILL.md to staging, shield scan, adopt only if clean | skill `/skill-finder`; `npm run -s skills -- search|get|adopt` | repo |
| Hook tests | Guard/cooldown hooks regression tests | `node .claude/hooks/test-hooks.mjs` | repo |

Approved for the band's PC (not in the cloud container): Open Notebook, Postiz, Ollama, LiteLLM, ComfyUI, Manim, TokenEconomizer (see `docs/plans/token-and-video-tools-10dec.md`). Candidates for the PC after their own audit: VideoLingo, OpenMontage (AGPL: never in the site code), Serena.
- **codebase-memory-mcp** v0.13.0 (MIT, DIP 24 Dec; audit row in SECURITY_AUDIT.md): code map next to graphify, better for "who calls X" (found 20 callers of deskAdd where graphify found 1). New cloud sessions get it from the environment setup script (24 Dec); elsewhere install/refresh with `bash scripts/tools/codebase-memory.sh` (pinned, SHA-256 checked, indexes the repo; never run its own `install`). Ask it: `codebase-memory-mcp cli --quiet trace_path '{"project":"home-user-Claude-coding","function_name":"X","direction":"inbound"}'`, or `search_graph` with `query`. Weak on "why/when" questions.
- **security-audit** (.claude/skills/security-audit/, Cloudflare, MIT @ c1c8a8c): security guidance by default, full sandboxed source audit on request; findings written outside the repo.
- **frontend-design** (.claude/skills/frontend-design/, Anthropic, Apache-2.0 @ 6e83444): layout/hierarchy/polish guidance; band design constraints win.
- Reference only (2 Dec audit): google/elephant-goldfish-model, vercel-labs/agent-browser, GoogleChrome/modern-web-guidance-src (read its guides folder from a clone; never run its skill, it fetches unpinned code). Not useful here: meta/astryx, pingdotgg/t3code, vercel-labs/agent-desktop, NVIDIA/auto-ontology, ZhuLinsen/daily_stock_analysis.
