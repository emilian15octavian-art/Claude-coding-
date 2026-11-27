# Security audit: external code (Rule 0)

Every outside repository, package, model or Docker image is checked here **before** it is installed or run.
The `PreToolUse` guard (`.claude/hooks/guard.mjs`) blocks `npm install <pkg>` / `pip install <pkg>` for names that are
not in the table **Approved** below. Add a row (with the checks) first, then install.

How each row was checked (25 Nov 2026): GitHub metadata through the GitHub search API (owner type, stars, last push,
archived flag, license as GitHub detects it). "Lockfile" = `npm audit` / `pip-audit` on what we actually install.
Code was **not** read line by line unless the row says so. Re-check before upgrading a major version.

Site dependencies today: `npm audit` → **0 vulnerabilities** (all and production-only, 25 Nov 2026).

## Approved

| Name | Official source | Owner | Stars | Last push | License | Use here | Status |
|---|---|---|---|---|---|---|---|
| ollama | github.com/ollama/ollama | org | 188k | 2026-11-24 | MIT | Local LLM on the band's PC (copy, hooks) | ✅ approved, PC only, official image `ollama/ollama` |
| LiteLLM | github.com/BerriAI/litellm | org | 64k | 2026-11-25 | MIT core (enterprise folder has its own license: do not use it) | OpenAI-compatible router on the PC, falls back to Ollama | ✅ approved, core only, official image `ghcr.io/berriai/litellm` pinned by digest |
| ioredis | github.com/redis/ioredis | org | 15k | 2026-11-25 | MIT | Redis client for the PC queue | ✅ approved |
| opossum | github.com/nodeshift/opossum | org (Red Hat nodeshift) | 1.7k | 2026-08-21 | Apache-2.0 | Circuit breaker on the PC | ✅ approved |
| bullmq | npm `bullmq` (taskforcesh) | org | (check on install) | | MIT | Priority queue on the PC | ⏳ check stars/advisories on install |
| tenacity | github.com/jd/tenacity | user (long-time maintainer) | 8.8k | 2026-11-01 | Apache-2.0 | Python retries | ✅ approved |
| Postiz | github.com/gitroomhq/postiz-app | org | 42k | 2026-11-24 | AGPL-3.0 | Self-hosted scheduler on the PC (Docker) | ✅ approved, unmodified, PC only (AGPL: share changes if we modify and expose it) |
| whisperX | github.com/m-bain/whisperX | user | 26k | 2026-11-21 | BSD-2-Clause | Word-level lyric timing on the PC | ✅ approved (pulls PyTorch + pyannote models: pin versions, pip-audit) |
| faster-whisper | github.com/SYSTRAN/faster-whisper | org | 27k | 2026-11-23 | MIT | Already used by `scripts/tools/listen.py` | ✅ in use |
| whisper.cpp | github.com/ggml-org/whisper.cpp | org | 56k | 2026-11-25 | MIT | CPU fallback for captions | ✅ approved |
| librosa | github.com/librosa/librosa | org | 9.2k | 2026-11-24 | ISC | BPM, key, onset/energy for hook finding | ✅ approved |
| pedalboard | github.com/spotify/pedalboard | org (Spotify) | 6.5k | 2026-11-09 | GPL-3.0 | Normalise/EQ/fade for sample packs (local tool only) | ✅ approved, local only (GPL; not linked into the site) |
| python-audio-separator | github.com/nomadkaraoke/python-audio-separator | org | 1.5k | 2026-10-29 | MIT | Stem separation (replaces archived Demucs repo; runs Demucs/MDX models) | ✅ approved |
| ComfyUI | github.com/Comfy-Org/ComfyUI | org | 149k | 2026-11-25 | GPL-3.0 | Image/video workflows on the PC (needs a GPU) | ✅ approved; **no custom nodes** unless each is audited here |
| Wan2.1 | github.com/Wan-Video/Wan2.1 | org | 17k | 2026-03-05 | Apache-2.0 | Looping video backgrounds (GPU) | ✅ approved |
| LTX-Video | github.com/Lightricks/LTX-Video | org | 11k | 2026-11-02 | Apache-2.0 (code) | Faster video model (GPU) | ✅ approved; check the weights' own license before use |
| FLUX.1-schnell | github.com/black-forest-labs/flux | org | 26k | 2025-07-31 | Apache-2.0 (schnell weights) | Cover art | ✅ **schnell only** |
| VTracer | github.com/visioncortex/vtracer | org | 7.6k | 2026-11-23 | MIT | Bitmap → SVG logos | ✅ approved |
| Remotion | github.com/remotion-dev/remotion | org | 76k | 2026-11-25 | Remotion License (free for individuals and companies of up to 3 people) | Motion templates (motlab already uses it) | ✅ approved: the band is 2 people; re-check if that changes |
| lottie-web / dotlottie-web | github.com/airbnb/lottie-web, github.com/LottieFiles/dotlottie-web | org | 33k / 1k | 2025-09-01 / 2026-11-21 | MIT | Animated "Out now" cards | ✅ approved (lottie-web is quiet: prefer dotlottie-web) |
| Crawl4AI | github.com/unclecode/crawl4ai | user | 88k | 2026-11-23 | Apache-2.0 | Growth brain: reads trusted pages on the PC | ✅ approved, PC only, allow-listed domains, honours robots.txt |
| Playwright | github.com/microsoft/playwright | org (Microsoft) | 101k | 2026-11-25 | Apache-2.0 | Already preinstalled; browser checks | ✅ in use |
| Mem0 | github.com/mem0ai/mem0 | org | 69k | 2026-11-25 | Apache-2.0 | Growth memory (format → result), self-hosted, local LLM + local embeddings | ✅ approved, self-hosted only (no Mem0 cloud) |
| Qdrant | github.com/qdrant/qdrant | org | 36k | 2026-11-25 | Apache-2.0 | Vector store for Mem0 on the PC | ✅ approved, official image `qdrant/qdrant` |
| Ghidra | github.com/NationalSecurityAgency/ghidra | org (NSA) | 101k | 2026-11-25 | Apache-2.0 | RE lab, headless, offline container | ✅ approved, isolated container only |
| radare2 + r2pipe | github.com/radareorg/radare2 | org | 26k / 0.5k | 2026-11-25 | LGPL-3.0 (GitHub shows NOASSERTION; r2pipe MIT per its own files: verify on install) | RE lab | ✅ approved, isolated container only |
| binwalk | github.com/ReFirmLabs/binwalk | org | 15k | 2026-08-11 | MIT | Find structure in preset/sample files | ✅ approved, isolated container only |
| Kaitai Struct | github.com/kaitai-io/kaitai_struct | org | 4.7k | 2026-11-23 | GPL-3.0 compiler / MIT runtimes (GitHub shows none: verify on install) | Parsers for open preset formats | ✅ approved, isolated container only |
| Frida | github.com/frida/frida | org | 23k | 2026-11-23 | wxWindows Library Licence (GitHub NOASSERTION) | Dynamic analysis | ⏳ allowed only inside the offline lab container, only on open-source or the band's own files |
| cross-platform-llm-client | github.com/orailnoor/cross-platform-llm-client | user (personal account) | 2.7k | 2026-11-04 | MIT | A desktop/phone chat app for local or cloud AI models, for the band's own devices (private brainstorming, captions offline) | ⏳ allowed as a personal app on the band's devices only, not part of the site or the bots; check the release download matches the repo before installing |
| OpenCut | github.com/OpenCut-app/OpenCut | org | 99k | 2026-09-24 | MIT | CapCut-style editor: code and patterns for the admin timeline editor | ✅ approved (MIT: reuse with licence notice) |
| OpenReel | github.com/Augani/openreel-video | user | 6.5k | 2026-11-25 | MIT | Browser video editor ideas for the Clipper/editor | ✅ approved |
| Open-Sora | github.com/hpcaitech/Open-Sora | org | 30k | 2026-04-09 | Apache-2.0 | Higgsfield-style video generation on the PC GPU | ✅ approved, PC only |
| YuE | github.com/multimodal-art-projection/YuE | org | 14k | 2026-11-01 | Apache-2.0 | Suno-style song generation (PC GPU); for intros/stingers, never instead of the band's songs | ✅ approved, PC only |
| ACE-Step (+ ace-step-ui) | github.com/ace-step/ACE-Step | org | 5k | 2026-02-15 | Apache-2.0 (ui: no licence file: do not copy its code) | Fast music/sound generation on the PC GPU | ✅ core approved, PC only |
| stable-audio-tools | github.com/Stability-AI/stable-audio-tools | org | 3.9k | 2026-11-01 | MIT (code; model weights under Stability's community licence, free under $1M revenue) | Sound effects / risers | ✅ approved, PC only |
| Fooocus | github.com/lllyasviel/Fooocus | user | 54k | 2025-12-01 | GPL-3.0 | Nano-Banana-style image generation on the PC (FLUX/SDXL) | ✅ approved, PC only, run unmodified |
| awesome-oss-alternatives / open-source-alternatives | github.com/RunaCapital/awesome-oss-alternatives, github.com/piotrkulpinski/open-source-alternatives | org / user | 20k / 7k | 2025-09 / 2026-11 | MIT / CC0 | Lists to find open-source rebuilds of paid apps (research only) | ✅ reference |
| graphify (PyPI `graphifyy`, double y) | github.com/Graphify-Labs/graphify | org | 153k | 2026-11-25 | Apache-2.0 | Claude Code skill: turns this repo (code, docs, configs) into a queryable knowledge graph so sessions find code faster (band request 26 Nov 2026) | ✅ approved: installed with `uv tool` (isolated, outside the repo), skill project-scoped; **soft hooks only, never `--strict`**; no API key (no Gemini key set, so nothing leaves the machine); `graphify-out/` gitignored. Checked: README, skill.md (824 lines, no hidden commands), dependencies (networkx, numpy, rapidfuzz, pyyaml, tree-sitter grammars), network code only for URLs the user asks for. Other `graphify*` PyPI packages are NOT the official one. |
| rtk | github.com/rtk-ai/rtk | org | 88k | 2026-11-25 | Apache-2.0 | Claude Code hook that compresses shell output (git, tests, builds) before it enters context; token savings (band request 26 Nov 2026) | ✅ approved: official install.sh (verifies the release binary against checksums.txt; read before running); telemetry is off by default and stays off (never run `rtk telemetry enable`); another crate named "rtk" exists on crates.io: not that one |
| claude-code-router (npm `@musistudio/claude-code-router`) | github.com/musistudio/claude-code-router | user (long-time maintainer, 38k stars) | 38k | 2026-11-21 | MIT | Local gateway for Claude Code: ordered fallback providers on 429/5xx, cheaper models for subagents (band request 26 Nov 2026) | ✅ approved: npm global install, no install scripts of its own; dependencies `@the-next-ai/*` are by the same maintainer; `better-sqlite3` builds/downloads a native binary; gateway bound to 127.0.0.1 only; backup providers must be free tiers or local unless the band approves a paid one |
| replica-skill (11 skills) | github.com/Jakeschincariol/replica-skill | user | 10.7k | 2026-10-03 | MIT | Clean-room rebuilds of app workflows/UI (band goal: open-source rebuilds of CapCut, Higgsfield, Suno, Publer…) | ✅ approved: every file read (stdlib-only Python, no network or shell calls); its own rules forbid decompiling, network-call copying, other people's accounts and copied brand assets; copied to `.claude/skills/replica-*` (licence kept). Deploy/launch steps still follow the band's approval rules |
| Open Notebook | github.com/lfnovo/open-notebook | user | 42k | 2026-11-18 | MIT | Self-hosted NotebookLM-style notebooks (sources, cited notes, podcasts) | ✅ approved, band's PC only (Docker); local or free-tier models only |
| Manim Community (PyPI package manim) | github.com/ManimCommunity/manim | org | 43k | 2026-11-26 | MIT | Explainer/conceptual animations (with Remotion for social motion) | ✅ approved, set up on demand (needs the cairo/pango system libraries) |
| awesome-agent-skills | github.com/VoltAgent/awesome-agent-skills | org | 38k | 2026-11-15 | MIT | Directory of agent skills to mine for patterns | ✅ reference only: each skill taken from it is audited on its own (read every file) |
| yt-dlp | github.com/yt-dlp/yt-dlp | org | 140k+ | active | Unlicense | Download the band's OWN uploads (YouTube channels, Drive links) for reels and transcripts (band request 26 Nov 2026) | ✅ limited: installed with `uv tool`; only the band's own videos or footage they have rights to; never other creators' clips to repost or copy |
| python-pptx | github.com/scanny/python-pptx | user (long-time maintainer) | 3k | active | MIT | Read .pptx slides and speaker notes (course/deck ingestion) | ✅ approved, project .venv |
| PyMuPDF (pymupdf) | github.com/pymupdf/PyMuPDF | org (Artifex) | 7k | active | AGPL-3.0 | Read PDFs (lyric sheets, decks, courses) | ✅ approved, local tool only (AGPL: not linked into the site or worker) |
| opencv-python-headless | github.com/opencv/opencv-python | org | 5k | active | Apache-2.0 (MIT wrapper) | Scene-cut / visual hook timing in the band's own reels | ✅ approved, project .venv |
| mcp-server-fetch (uvx) | github.com/modelcontextprotocol/servers (fetch) | org (MCP reference servers) | 75k+ | active | MIT | Fetch web pages as markdown for research | ✅ approved, project MCP (.mcp.json), pinned `mcp-server-fetch==2026.11.18` (re-check before bumping) |
| @playwright/mcp | github.com/microsoft/playwright-mcp | org (Microsoft) | 20k+ | active | Apache-2.0 | Browser automation for checks and research | ✅ approved, project MCP; uses the preinstalled Chromium (no second browser download); pinned `@playwright/mcp@0.0.86` (re-check before bumping); `--no-sandbox` only because the cloud container runs as root (drop it on the band's machine); never logs into the band's social accounts |
| cinematic-skill | github.com/Moh4696/cinematic-skill | user | 1k | 2026-11-09 | MIT | Prompt/skill text for cinematic shots | ⏳ allowed **after** reading every file (it is instructions for an agent: check for hidden commands) |

Already in use before this audit (kept): every package in `package-lock.json` (npm audit clean), and for the
listener `onnxruntime`, `transformers`, `huggingface_hub`, `librosa`, `pyloudnorm`, `soundfile`, `numpy`.

## Rejected or limited

| Name | Why |
|---|---|
| FLUX.1-dev weights | Non-commercial license: the band promotes itself commercially. Use schnell. |
| facebookresearch/demucs | Repository archived (last push 2024-04): use python-audio-separator. |
| UseSuno/UseSunoMVStudio | 6 stars, no track record: not enough trust to run. Revisit if it grows. |
| trypostit/trypost | AGPL-3.0, 1.5k stars, young: Postiz chosen instead (larger, longer track record). |
| MTG/essentia | AGPL-3.0 and heavy: librosa covers what we need. |
| julianbrandt/MemePy | 18 stars, last push 2025-06: too small to trust. Memes use our own satori/sharp templates (already used for cards and comics). |
| AnimateDiff | Last push 2024-07, stale: use Wan2.1 / LTX-Video instead. |
| BerriAI/self-improving-agent | 41 stars, little track record: the hive's Improver/Healer + session STATE.md cover it. |
| smallnest/notex | 245 stars, young: Open Notebook chosen instead. |
| run-llama/notebookllama | Needs LlamaCloud (paid service): band rule stay free. |
| opencode-ai/opencode | Archived: reference only. |
| ScrapeCreators/social-media-research-skills | ⏸ on hold: every skill needs SCRAPECREATORS_API_KEY, a PAID scraping service for TikTok/Instagram/YouTube data (band rule: paid services need approval; platform terms). Methods (outlier = 3-10x the account's baseline, comment mining) are reused with official APIs instead. |
| 9j/claude-code-mux | Archived (last push 2025-11): use claude-code-router instead. |
| youtube-dl / yt-dlp for other people's videos | Downloading others' clips to repost breaks platform terms and copyright. Only the band's own uploads. |
| Hive blockchain SDKs (dhive, beem, wax), Hive RPC nodes | Not needed: "Hive" on this site is the band's bot team, not the Hive blockchain (decided 25 Nov 2026). |
| Spotify playlist pitch templates | Band rule: no Spotify. Pitches target SoundCloud/Bandcamp/YouTube curators, radio and blogs (drafts only). |
| Panniantong/Agent-Reach (v1.6.1, commit 8d9ecc1) | ❌ **rejected, no partial install** (audited 27 Nov 2026, band request). Identity: personal account, 115k stars, MIT, pushed 2026-11-24, not archived. Install is `uv tool install …/releases/latest/download/agent-reach.zip` (unpinned "latest"); the PyPI package `agent-reach` is a DIFFERENT project (jgalea): never `pip install agent-reach`. Why rejected: (1) X, Instagram, Facebook, LinkedIn, Reddit, Xiaohongshu, Xueqiu, BOSS are reached by scraping through login sessions in an automated browser (OpenCLI npm + its Chrome extension) running **CloakBrowser**, an anti-detection Chromium whose binary is not open source (own BINARY-LICENSE); README promises "when a platform changes its anti-bot rules, I'll find a way around it" and itself warns platforms may restrict accounts: breaks the "don't evade platform terms / don't scrape other creators' accounts" rules; (2) it copies a site's login cookies from the user's Chrome (via the OpenCLI bridge) into its own profile; (3) `add` downloads Node, OpenCLI, Chrome/CloakBrowser binaries, ffmpeg and an extension at runtime; (4) `setup` writes its skill into `~/.claude/skills` and other agents' folders globally; (5) sponsors are residential-proxy/anti-bot-unlocker vendors, and a proxy setting is built in. The compliant default channels (YouTube via yt-dlp, GitHub via `gh`, web read via Jina Reader/Exa MCP, Bilibili, V2EX) add nothing over tools already approved (yt-dlp limited, `gh`, mcp-server-fetch, @playwright/mcp) and cannot be installed without the rest (one package, the skill steers the agent to `add` login channels). Checked: pyproject (deps requests, loguru, pyyaml, yt-dlp pinned; no install hooks, hatchling build), tools.py installer list, cloak/opencli backends, session_reuse/browser cookie code, every channel's backend, update check (only on explicit `update --check`, GitHub API), grep of all package code for base64/exec/eval/telemetry/uploads (none hidden; audio goes to Groq/OpenAI only when a user key is set), SKILL.md/SKILL_en.md/references/llms.txt (no hidden commands; tells the agent never to ask for passwords or print cookies). Not checked: GitHub security advisories and open security issues (repo API blocked in this session, only the search route works), that the release zip matches the tagged source, the OpenCLI/CloakBrowser/bili-cli/boss-agent-cli code, `pip-audit` (nothing installed). |

## Keys and secrets

- Real keys live in Cloudflare Worker secrets (site) or a gitignored `.env` on the PC; never in the repo, chat or logs.
- `.env.example` files list names only. The guard hook blocks reading `.env` files and committing them.
- Social posting always goes through the site's editor gate and barrier; PC services start in dry-run mode.
