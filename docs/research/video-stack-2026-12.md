# Video editing stack research, December 2026

Scope: open-source and free-tier options for the band hive (Worker + admin + Windows PC with DaVinci Resolve).
Method and limits: web search and page fetch only. `gh api` was refused (GitHub not enabled for the session), so stars and
licences come from github.com / pypi.org pages. Dates are shown only where a page printed them; "n/s" = not shown.
Blocked hosts (not reachable here): pexels.com, digitalproduction.com, pugetsystems.com. Items marked (unverified) rest on
search snippets or prior knowledge and must be re-checked before building on them.

## 1. OpenTimelineIO (OTIO)
| Item | Facts |
|---|---|
| OpenTimelineIO https://github.com/AcademySoftwareFoundation/OpenTimelineIO | PyPI page fetched shows 0.18.1 (9 Nov 2025, possibly a stale cache; check for a newer 0.18.x/0.19 before pinning). 2.2k stars, Apache-2.0, ASWF project, 895 commits. Maintained. Python >=3.9. |
| FCPXML adapter (otio-fcpx-xml-adapter, contrib) | Writes FCPXML 1.8 per a GitHub discussion (old; FCP now 1.9/1.10). Community alternative `otio-fcpx-xml-lite-adapter` had releases Apr-Jun 2025. (unverified) |
| EDL (cmx_3600) adapter | Bundled with core. Safest door for plain cut lists. |
| AAF adapter | Separate plugin, depends on pyaaf2; patchy; skip unless needed. |
| Resolve quirks | Resolve has no native .otio import in what I found. Use FCPXML or EDL. An Adobe-beta thread reports `file://` target_url problems on Resolve 20.2 Windows: write plain absolute Windows paths, test one clip round trip first. The old third-party resolve-otio plugin was tested on 17.4 only, export only. (all unverified) |
Verdict: use OTIO as the neutral timeline model, export EDL for cuts and FCPXML for multitrack, test import on the real Resolve before trusting.

## 2. DaVinci Resolve scripting API
- Docs: ship with Resolve at `Developer/Scripting/README.txt` (Help > Documentation > Developer on Windows); the Resolve Club mirror https://davinciresolveclub.com/davinci-resolve-scripting-api/ is a readable index. (location from prior knowledge, unverified here)
- Python: 3.6+ historically; community MCP states 3.10+ and recommends 3.10-3.12, 3.13/3.14 fail on some builds.
- **Free vs Studio (important):** Blackmagic's "About DaVinci Resolve 21" notes say advanced scripting needs Studio. Puget Systems (via search snippet) says Free 21.1 removed scripting entirely; Free 21.0 still worked through an in-app bridge. Reports conflict on console-based Lua/Python in Free 21.1. Plan: external scripting = **Studio only**; on Free use file-based doors (FCPXML, EDL, OTIO, LUTs). Do not rely on Free scripting.
- Render queue: `AddRenderJob`, `StartRendering`, `GetRenderJobStatus`, presets via `LoadRenderPreset` are in the API (Studio, external script with External scripting = Local). (prior knowledge)
- Resolve 21.1 reportedly adds native MCP support (Digital Production headline; page unreachable, unverified). Re-check in the 21.1 manual.
- Official doors for the rest: FCPXML/EDL/OTIO-via-FCPXML import, `.cube` LUTs (Resolve LUT folder), DCTL (Studio/Free both load DCTL; Free limits some GPU features).

## 3. MCP servers
| Name / URL | Version | Stars | Licence | Status | Tools / notes |
|---|---|---|---|---|---|
| samuelgursky/davinci-resolve-mcp https://github.com/samuelgursky/davinci-resolve-mcp | 5.14.35 badge, no GitHub releases | 4.7k | MIT | Very active (1,533 commits) | Compound server 37 tools (136 guarded actions), `--full` 390 tools, optional Node "advanced" server edits .drp/.drt/.drx offline. Needs Resolve 18.5+, Studio for external scripting; free-edition bridge is "supported-until-it-is-not". FLAG: `npx davinci-resolve-mcp setup` / `install.py` run an installer that makes a venv, writes configs for ~12 MCP clients, installs Node deps, and has opt-in auto-update; read before running. Offline .drp editing touches undocumented formats: outside our "official doors only" rule, leave disabled. |
| resolve-mcp (PyPI) https://pypi.org/project/resolve-mcp/ | n/s | n/s | n/s | n/s | 215+ tools for API v20.3, `uvx resolve-mcp`. Unvetted. |
| Tooflex/davinci-resolve-mcp https://github.com/tooflex/davinci-resolve-mcp | n/s | small | n/s | n/s | 32 tools + 6 resources. |
| kyanitelabs/mcp-video (Kinocut) https://github.com/kyanitelabs/mcp-video | 2.2.0 (25 Nov 2026) | 305 | Apache-2.0 | Active (2,050 commits) | FFmpeg-based, 18 default tools, 206-208 with `KINOCUT_TOOLS=all`, 19 profiles, 178 CLI commands. Needs ffmpeg + Python 3.11. Install via `uvx`. FLAG: unsigned .mcpb build. Best ffmpeg MCP found. |
| PedroMarianoAlmeida/ffmpeg-mcp-server (npm) | n/s | n/s | n/s | n/s | Cut, convert, silence removal, raw ffmpeg command pass-through (arbitrary command risk). |
| Kush36Agrawal/Video_Editor_MCP, conneroisu/vfx-mcp | n/s | n/s | n/s | n/s | Small ffmpeg wrappers. |
| video-dev/ffmpeg-mcp-comp | n/s | n/s | n/s | explicitly "exploration only" | Do not use. |

## 4. Auto-editing and beat detection
| Name | Version | Stars | Licence | Verdict |
|---|---|---|---|---|
| auto-editor https://github.com/WyattBlue/auto-editor | 31.12.0 (7 Dec 2026, PyPI) | 6.4k | Unlicense | Active; Nim binary via pip. Silence/motion cuts, exports to Resolve/FCP/Premiere timelines (exports XML for NLEs). Best for raw-footage dead-air removal and long-form. |
| PySceneDetect https://github.com/Breakthrough/PySceneDetect | 0.7.4 (5 Dec 2026) | 5.8k | BSD-3 | Active; shot boundaries, split lists for ingest. |
| librosa https://github.com/librosa/librosa | 1.0.1 stable (12 Nov 2026); 1.1.0rc0 8 Dec | 9.8k | ISC | Default beat/onset tracker; easy, CPU only. |
| beat_this https://github.com/CPJKU/beat_this | 1.1.0 (14 Apr 2026) | 516 | MIT (some training files CC) | Better beat/downbeat accuracy, PyTorch, CPU ok for short songs. Prefer for downbeat cuts. |
| madmom https://github.com/CPJKU/madmom | no release shown | 1.8k | BSD code, **models CC BY-NC-SA 4.0** | Non-commercial model files; band may monetise: avoid. |
| Music-video cutters: scherroman/mugen (moviepy+librosa), Merserk/BeatSync-Engine (Gradio), leocodeio/synctest (librosa+PySceneDetect+MoviePy), eddsalkield/vibing-cat-synchroniser (emits ffmpeg script), emjjkk/beat-detection (writes EDL markers) | n/s | n/s | n/s | Small hobby projects, unvetted; read as patterns. Best pattern for us: beats -> OTIO/EDL (emjjkk idea), not direct render. Build our own, about 200 lines. |

## 5. Text / prompt-based editing
| Name | Stars | Licence | Verdict |
|---|---|---|---|
| Rescript https://github.com/wassgha/rescript | 1.2k | **PolyForm Noncommercial 1.0.0** (old releases MIT) | Closest Descript clone, but noncommercial: not for a band that sells. Avoid or use old MIT tag. |
| OpenChatCut https://github.com/0xsline/OpenChatCut | n/s | AGPL | Heavy full editor; AGPL obligations. |
| autoEdit 2 (OpenNewsLabs), Prune (SloPOS), vivideo (PyPI) | n/s | n/s | autoEdit likely dormant; vivideo is a CLI transcribe-edit-cut flow. (unverified) |
Verdict: do not adopt an app. Build it: faster-whisper word timestamps (already in repo, scripts/tools/listen.py) -> edit decisions -> OTIO/EDL -> Resolve. An LLM picks word ranges from a prompt.

## 6. Free stock video APIs
| Source | API / key | Limits | Terms |
|---|---|---|---|
| Pexels | Free key; api@pexels.com for more | 200 req/h, 20,000/month (help centre confirmed) | Attribution tied to raising limits; licence page not read (host blocked). Do not circumvent limits (key can be revoked). |
| Pixabay https://pixabay.com/api/docs/ | Free key required | 100 req/60 s, cache responses 24 h | Show users the source; no permanent hotlinking, download first; no mass downloads. Full-res needs approved account. |
| Coverr https://api.coverr.co/docs | Free key | 50 calls/h free | Free API if not resold; clickable Coverr logo required; **content may not be used for AI training**. |
| Mixkit | No public API found | n/a | Mixkit Free License (no attribution), but some video is "Restricted", non-commercial only: check per clip. Manual download only. |
Verdict: Pexels + Pixabay as sources; cache, store the clip id + author + URL in the project for credits; skip Mixkit automation; Coverr only if the logo is shown and clips never go to AI models.

## 7. AI video generation (free/local)
| Model | Licence | Hardware (as stated) |
|---|---|---|
| Wan 2.2 https://github.com/Wan-Video/Wan2.2 (19.5k stars) | Apache-2.0 | Official: A14B models need 80 GB VRAM; TI2V-5B needs 24 GB (RTX 4090). Quantised community builds run 8-12 GB, slowly. |
| LTX-2.5 (Lightricks LTX-2 repo; legacy LTX-Video 11.6k stars, no longer developed) | Code Apache-2.0; **weights under separate LTX Community licence** (read before commercial use) | Sources conflict: 12 GB (quantised) to 32 GB+; legacy 2B/13B distilled run on 8 GB cards. |
| HunyuanVideo 1.5 | Licence excludes EU, UK, South Korea (search report): **Romania is EU, so not usable** | 14 GB with offload to 24-80 GB. |
| CogVideoX-1.5-5B | not checked | 16-24 GB quantised. |
Verdict: clips are 5 s novelty b-roll only. No free cloud tier is verified. If the band PC has a 24 GB GPU, Wan 2.2 TI2V-5B; otherwise skip. Do not build around it.

## Flags
- Non-commercial/restricted: madmom models, Rescript, Hunyuan (EU), LTX weights, Coverr AI-training ban.
- Installer scripts that run code: davinci-resolve-mcp (`npx ... setup`, `install.py`), Kinocut .mcpb (unsigned). Review, pin versions, never run on the production worker.
- Raw-command MCPs (ffmpeg-mcp-server) allow arbitrary ffmpeg args; keep local, sandboxed.
- Free Resolve loses scripting in 21.1: file doors only unless Studio.
- Nothing found archived; maintenance dates mostly not visible on pages.

## Recommended stack (8 components)
1. ffmpeg + ffprobe (render, proxies, audio extraction), already on both machines.
2. faster-whisper (existing) for word-level transcripts.
3. PySceneDetect 0.7.4 for shot lists at ingest.
4. auto-editor 31.12.0 for silence/dead-air cuts on long-form.
5. beat_this 1.1.0 (librosa 1.0.1 fallback) for beats and downbeats.
6. OpenTimelineIO 0.18.x as the one timeline model; EDL (core) and FCPXML out, test on real Resolve.
7. Stock fetcher in the Worker or PC script: Pexels + Pixabay, cache, credits manifest.
8. Resolve bridge: if Studio, the scripting API (render queue) directly or via davinci-resolve-mcp pinned and reviewed (compound server only); if Free, drop-folder import of FCPXML/EDL + .cube LUTs.
Optional later: Kinocut for agent-driven ffmpeg; AI generation.

## Build order
1. Ingest: ffprobe metadata, proxies, whisper, scene list into a per-project JSON in the repo/D1 (no raw video in the Worker).
2. OTIO writer + EDL/FCPXML export; round-trip one test clip into Resolve (path and frame-rate quirks).
3. Beat-synced auto-cut: beats + scene list + clip scoring -> OTIO timeline.
4. Prompt/transcript editing: LLM picks word ranges -> OTIO.
5. auto-editor pass for long-form.
6. Stock b-roll fetcher with credits manifest.
7. Resolve scripting/render automation (only after the band confirms Studio) and admin UI hooks.
8. Optional AI clips.
