# Creator suite: architecture plan

This plan maps the four briefs (creator suite, Claude harness, API router, orchestrator) onto what the site already
has. The decisions from 25 Nov 2026:
- "Hive" means the band's bot team, not the Hive blockchain.
- Heavy tools run on the band's own PC.
- Everything stays free.

## The one rule that shapes everything

The live site and its bots run on Cloudflare's free plan, 24/7. The PC is only on sometimes. So:

- **Nothing the fans or the daily posting depend on may need the PC.** The Cloudflare hive keeps working when the PC
  is off. It uses its current free AI switchboard (`worker/airouter.js`) and its current posting routes.
- **The PC is a studio that takes jobs.** It pulls work from the site (outbound only, so no ports are opened at home).
  It runs the heavy jobs and sends the results back. When it's off, those jobs wait and the hive carries on.

```
 Fans ──► Cloudflare Worker (site, API, KV/D1, Workers AI, cron hive) ──► Instagram / FB / TikTok / YouTube / Bluesky
              ▲   │  admin-only job list (/api/fans/admin/jobs)
              │   ▼
          Band's PC (docker compose, only when on)
            agent ─ pulls a job, runs it, uploads the result, marks it done
            ollama + litellm (free LLM, unlimited) · redis + bullmq (lanes, cooldowns, checkpoints)
            whisperX / librosa / audio-separator / ffmpeg · comfyui (GPU only) · postiz (optional scheduler)
```

## What already exists (reuse, don't rebuild)

| Brief asks for | Already in the repo |
|---|---|
| Hook / caption / campaign copy generator | Promoter + Hook Lab + Playbook + the 9 retention techniques (`worker/bots.js`, `fans.js`), editor gate (`meta.js`) |
| LLM failover with cooldowns | `worker/airouter.js`: free providers first, paid last, fallbacks |
| Priority + cooldowns per bot | `TEAM` (cooldown hours, request cost) + `BUDGET` per shift; the Healer retries temporary failures next shift |
| Self-healing / barrier | Healer bot, barrier per platform, `verifyLive`, `public/heal.js` |
| Hook clipper, captions, lyric sync | Clipper (`public/tools/clipper`): ffmpeg.wasm, WebGPU whisper, repeat-aware moment scoring, lyrics alignment |
| Reels with the band's songs | `scripts/tools/make-reels.mjs --songs`, `make-clips.mjs` |
| Audio check | `scripts/tools/listen.py` (AudioSet tagger, faster-whisper, LUFS) |
| Motion templates | motlab / Remotion (`video/launch-teaser`, `.claude/skills/motlab`) |
| CC0 sound bank | `.claude/skills/video-sound-effects/bank` (sha256 per entry) |
| Multi-platform scheduling | Composio (IG/FB), Metricool (TikTok/YouTube), Bluesky direct, X/Threads share buttons |

## What is new

### On Cloudflare (always on, free)
1. **Job list** (admin-only, in KV). It has 4 lanes, matching the orchestrator brief's weights: P0 100, P1 75, P2 50,
   P3 25. Each job holds its type, input files, the steps already done (checkpoints) and a `notBefore` time for
   cooldowns. The PC claims a job with a lease (5 min), so a crashed run comes back to the queue at its last finished
   step.
2. **Agents panel** in admin: active agents (Cloudflare bots and the PC), queue depth per lane, provider cooldown
   timers, a "boost" button (moves a job up a lane) and "PC last seen".
3. **Provider health in KV.** The PC and the airouter both record `cooldown:{provider}` with the `Retry-After` time.
   A job whose provider is cooling gets a `notBefore`. The worker then simply takes the next job, so it is never blocked.

### On the PC (`services/pc-studio/`, Docker Compose, started by the band)
| Service | What it does | Needs |
|---|---|---|
| `agent` (Node) | Pulls jobs, runs steps, uploads results. BullMQ lanes, opossum breakers, dry-run by default | CPU |
| `redis` | Queue state, token buckets, cooldown TTLs | CPU |
| `ollama` | qwen2.5 (copy/hooks), llama3.x (reasoning). Free and unlimited, as fast as the PC allows | 8–16 GB RAM, GPU optional |
| `litellm` | One OpenAI-compatible endpoint. Free cloud tiers (Groq, Google AI Studio, OpenRouter free, if keys are in `.env`) then Ollama. `num_retries: 2`, `cooldown_time: 30`, honours `Retry-After`; 400/401 are not retried | CPU |
| `studio-py` | librosa (BPM/key/hooks), whisperX (word timing), audio-separator (stems), pedalboard (normalise/fade), ffmpeg | CPU, faster with GPU |
| `comfyui` (profile `gpu`) | FLUX.1-schnell covers, Wan2.1 / LTX loops, then VTracer for SVG logos | NVIDIA GPU, 8–12 GB+ VRAM |
| `postiz` + postgres (profile `social`) | Optional extra scheduler. The site still runs the editor gate and duplicate checks first | 2 GB RAM |

Secrets go in `services/pc-studio/.env` (gitignored). `.env.example` lists names only. The admin key the PC uses is a
separate, revocable "PC key" that can only claim and finish jobs. It is not the main admin key.

### In Claude's harness (done, this commit)
- `.claude/settings.json` has the model fallback chain `sonnet → haiku`, plus the hooks:
  - **guard**: blocks `.env` reads and commits, private keys in files, and package installs not in SECURITY_AUDIT.md;
  - **cooldown**: logs rate limits to `.claude/runtime/cooldowns.json` and tells Claude to switch to other work;
  - **progress**: writes a log; it respects `stop_hook_active`.
- Subagents in `.claude/agents/`: security-auditor, hive-bot-builder (bot hive, not blockchain), media-pipeline-builder,
  social-campaign-builder.
- Not done on purpose:
  - Pointing Claude Code itself at LiteLLM/Ollama. In this cloud session the model is managed, and a local model
    cannot stand in for Claude on code work. On the PC it can be tried with a personal `.claude/settings.local.json`
    (`ANTHROPIC_BASE_URL=http://localhost:4000`), at your own choice.
  - Hooks that rewrite TASK_QUEUE.md on every stop. That would leave the repo permanently "changed".

## Order of work (each phase: code + tests + `.env.example` + docs, then the next)

1. **Phase A (no PC needed):**
   - job list, Agents panel and provider-health KV on Cloudflare, with tests in `check:worker`;
   - a PC "agent" that runs locally against a fake job in dry-run.
2. **Phase B:** `services/pc-studio` with redis + agent + ollama + litellm. The airouter gains "PC LLM" as an optional
   last free route, used only when the PC reports healthy.
3. **Phase C:** the studio-py jobs:
   - hook finder;
   - lyric timing;
   - stems;
   - BPM/key;
   - the sound-bank packager (Freesound CC0 only, with license and attribution in the manifest).
4. **Phase D:** ComfyUI (if there's a GPU) and Postiz (optional).

### Later briefs (25 Nov 2026), on the same PC stack
- **Growth brain** (`services/growth-brain`):
  - Crawl4AI reads an allow-list of trusted sources (Instagram/Meta creator pages, YouTube Creators/Official blog,
    TikTok Newsroom, verified GitHub releases). Every 12 h it writes dated findings. Each finding keeps its source link
    and a confidence score; nothing is invented.
  - A daily open-source radar lists new MIT/Apache tools in `DISCOVERED_TOOLS.md`. The security-auditor checks each
    one; integrating stays a one-click choice by the band.
  - The blind-spot advisor compares our settings with the findings and shows suggestions on the admin page. It builds
    on the existing Learner, Strategist and knowledge base.
  - Mem0 + Qdrant (self-hosted) store "hook style + tempo + format + keywords → result". The results come from real
    metrics the platforms give us (Instagram insights through Composio, Metricool analytics). Nothing is guessed.
- **Viral factory** (`services/viral-factory`):
  - 3–5 variants per song: pattern interrupt, POV/meme loop, lyric breakdown. Built from make-reels, the Clipper's
    scoring and motlab, with librosa beat grids for zooms and cuts.
  - Memes use our own satori/sharp templates; MemePy was rejected as too small.
  - 1080×1920 at 30 fps: 60 fps doubles file size with no gain for slideshow-style reels.
  - Only the band's own footage, so there are no watermarks to strip.
  - Split tests stagger variants over days, not all at once: identical-looking posts can be flagged as duplicates.
    After 24–48 h of real metrics, the winner gets cross-posted. Promotion to new platforms needs the band's approval
    the first time.
- **RE lab** (`services/re-lab`): Ghidra headless, radare2, binwalk and Kaitai in a container with
  `network_mode: none`, a non-root user, a read-only root, all capabilities dropped and no `.env` mounted. It is only
  for open-source plugins, open formats and the band's own files, to write parsers for open preset and soundbank
  formats. It is not for cracking or bypassing licenses of commercial plugins or apps. Lowest priority.

Things the briefs ask for that we won't do, and why:
- Hive blockchain bots and RPC rotation: not used.
- Spotify pitches: band rule.
- Auto-upvoting and auto-replies that pose as fans: fake engagement.
- FLUX.1-dev: non-commercial license.
- Copyrighted footage clips: takedowns and strikes on the band's accounts.
- Hive blockchain cross-posting: not used.
- Reverse-engineering closed commercial apps or plugins to copy or bypass them: license and legal risk.
