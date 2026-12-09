# DIP requests, 9 Dec 2026: video studio overhaul, games that keep growing, token economy

Status: plan committed before code (CLAUDE.md task ledger rule 0). Tasks: `TASKS.md` VID-*, GAME-*, TOK-*.

## 1. Video studio overhaul with DaVinci Resolve compatibility (VID)

**What DIP asked.** The hive edits video end to end, long-form included, especially music videos: drop raw footage,
find b-roll from free stock banks, and edit three ways (manual, automatic, by prompt), plus generation. DIP bought
DaVinci Resolve plugins and uploads them to Google Drive within about 13 hours of 9 Dec 2026 12:30 UTC. They must
be compatible and tested.

**Ground rules (from CLAUDE.md, and they decide the design).**
- No reverse engineering of Resolve or plugin binaries (clean-room rule). Compatibility goes through Resolve's
  documented doors instead:
  - the official scripting API (Python/Lua, shipped in Resolve's `Developer/Scripting` folder);
  - the timeline interchange formats Resolve imports (FCPXML, EDL, OpenTimelineIO);
  - open look formats (`.cube` LUTs, DCTL text shaders).
- Purchased plugins are licensed to DIP. They stay in his private Drive and on his PC. They never go into the
  public repo, the site or the hive's public storage. Only their names, settings and presets are referenced.
- Free tiers only. Generation services with paid credits (for example the Higgsfield connector) are used only
  per job, with DIP's OK.
- Heavy rendering (long-form, 4K, OFX effects) cannot run in a browser or a Cloudflare Worker. It runs on DIP's
  PC (Resolve plus ffmpeg) or a free cloud node from `.claude/library/cloud-nodes.md`. The hive plans; the node
  renders.

**Architecture.**
1. **Ingest:** a "raw footage" Drive folder that the hive indexes, using the existing Drive route. For each clip it
   records duration, fps, resolution and audio, a faster-whisper transcript (`scripts/tools/listen.py`), scene cuts
   (PySceneDetect), and beat and section markers from the song (librosa, already used for hook finding).
2. **Edit decision list as the source of truth:** an OpenTimelineIO (OTIO) timeline per project, in KV/D1. Every
   editing mode reads and writes this same timeline:
   - **Manual:** an admin timeline editor (trim, reorder, transitions, text, LUT per clip). It extends the existing
     Clipper and the Hook Reel studio, so there is no second editor.
   - **Automatic:** a music-video cutter that cuts on beats and sections, matches performance takes to lyric lines
     (the lyrics come only from `content-lyrics/`), and puts b-roll on instrumental bars.
   - **By prompt:** text-based editing ("cut the second verse to the drum take, add rain b-roll on the bridge")
     turned into OTIO operations by the AI switchboard (free tiers).
3. **Resolve bridge:**
   - export the OTIO as FCPXML or EDL that Resolve imports, with media paths mapped to DIP's PC;
   - a Python script for Resolve's scripting API that imports the timeline, applies the plugin presets DIP
     names, and renders with a chosen preset;
   - round trip: a timeline edited in Resolve is exported back to OTIO.
4. **Plugin compatibility (when DIP's Drive folder arrives):**
   - read every file and doc in it, in full;
   - sort what is there: OFX bundles, DCTL, `.cube` LUTs, Fusion macros (`.setting`), Resolve presets
     (`.drfx`), and their licences;
   - for each plugin, write a compatibility entry: where it runs (Resolve only, ffmpeg, or browser preview) and
     how the hive drives it;
   - test each one through the Resolve scripting API on DIP's PC; record the result.
   - `.cube` LUTs also get an ffmpeg `lut3d` preview path, so the browser and Worker previews look close to the
     Resolve render.
5. **B-roll banks (free):** Pexels and Pixabay video (Pixabay is already used), Mixkit and Coverr, with licence
   metadata stored per clip. Pexels needs a free API key from DIP, saved through the secure credential form.
   Search by lyric theme and mood. Never use a clip without a licence line.
6. **Generation:** the existing Remotion and Manim templates and the lyric reel tool, plus AI image-to-video only
   on free tiers or with DIP's per-job OK.
7. **Long-form:** chunked processing (per scene, then concatenation), proxies for preview, and a render queue on
   the node. Coverage goal: a 10-minute music video and a 60-minute live session.

**Research before building** (proven open source, read-only clones in the scratchpad, audited in
`SECURITY_AUDIT.md`):
- OpenTimelineIO and its FCPXML/EDL adapters;
- PySceneDetect;
- auto-editor;
- the Resolve scripting API docs;
- MCP servers for Resolve and ffmpeg (check each one's maintenance and licence);
- Remotion;
- ffmpeg.wasm limits.

**Done means:**
- a music video built from raw footage plus b-roll by each of the three modes;
- the same timeline opened in Resolve with DIP's plugins applied;
- tests for OTIO round trips, beat cutting, b-roll licence lines and plugin entries;
- the admin flow checked in a real browser at phone and desktop widths.

## 2. Games that keep growing (GAME)

**What DIP asked.** Constant updates, improvements, features, new levels and gimmicks, with themes for the
seasons and holidays of the year. Full-screen support in every browser, and better phone controls.

**Plan.**
- **Season engine:** one date-based calendar in `public/play/` that switches palette, sprites, music sting and one
  gimmick per season:
  - Advent and Christmas;
  - New Year;
  - Orthodox and Western Easter, computed every year;
  - spring, summer, harvest and autumn;
  - the band's launch anniversary on 10 December.
  - Original art only: no characters, names or art from existing games.
- **Steady new content:** a hive bot (cooldown at least 168 h, within the shift request budget) proposes the next
  level or gimmick from play data (where players quit, high scores). Content ships through the normal release gate,
  never straight to live. Puzzle library levels can also be added as data-only.
- **Full screen:**
  - the Fullscreen API with the webkit prefix;
  - on iPhone, which has no element full screen, a "Add to Home Screen" hint plus a viewport fit using
    `100dvh` and safe areas;
  - landscape lock where the browser allows it;
  - a full-screen button in every game.
- **Phone controls:**
  - pointer events with a dead zone;
  - larger thumb zones, at least 44 px, adjustable left or right handed;
  - haptics (`navigator.vibrate`) where available;
  - Gamepad API support;
  - controls are never covered by notifications (this is already tested).
- **Tests:** extend `check:play` with each season's look forced by date, full-screen button presence, and a touch
  control layout at 320 px and 390 px.

## 3. Token economy (TOK)

**What DIP asked.** AI resources that compact context and save tokens.

**Plan.**
- **Audit what is already there:**
  - graphify, used for codebase questions instead of grep;
  - the RTK command-output compactor hook;
  - claude-auto with free model failover;
  - the token-cheap release scripts.
- **Measure:** tokens per typical task, from session usage.
- **Scout at most 2 proven tools per round** (`autonomous-growth` rules: audit, smoke-test, register in
  `tool-registry`):
  - prompt caching for the hive's own AI calls;
  - output compressors for long logs;
  - subagent routing to cheaper models for bulk reads.
- **Keep only what measurably cuts tokens** without hiding errors (integrity rule: failures must stay visible).
