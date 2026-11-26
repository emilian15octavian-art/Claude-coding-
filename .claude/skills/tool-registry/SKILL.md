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
| Hook tests | Guard/cooldown hooks regression tests | `node .claude/hooks/test-hooks.mjs` | repo |

Approved for the band's PC (not in the cloud container): Open Notebook, Postiz, Ollama, LiteLLM, ComfyUI, Manim.
