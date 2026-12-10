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

### 1c. DIP's plugin pack arrived (10 Dec 15:00 UTC): what it is and what works
Drive folder "da vinci plugins" / DaVinciResolvePlugins: 5,678 files, 23.7 GB, all from Four Editors. Read in this session:
the licence (6 copies, identical), the fonts list, all 5 `.drfx` bundles (every macro scanned), a sample LUT tested with ffmpeg.

**Licence (Four Editors):** use, change and put into our own videos, published anywhere, royalty free. Never sell,
redistribute, give away, put in a product, or pass the raw files to anyone (no transfer to third parties over networks).
So: nothing from this pack goes into the repo, the public site, the Clipper or any download. Finished videos only.
Files stay in DIP's Drive and on his PC; cloud sessions read them into the session scratchpad only, never commit them.

| Part | Count | Format | Free Resolve | Hive (ffmpeg / Remotion) |
|---|---|---|---|---|
| Exclusive Transitions Bundle | 532 macros | `.drfx` Fusion (Edit/Transitions) | 422 work fully; 110 use ResolveFX (Mosaic/Radial/Zoom/Directional blur, Film Damage, Light Rays, Scanlines, Color Compressor...): if one is Studio-only, free Resolve shows a watermark. DIP checks on his PC | No (Fusion only). Hive uses its own transitions or the pack's video transitions below |
| Plugin Titles / Cinematic Titles / Callouts | 47 + 16 + 27 | `.drfx` titles | Yes (a few use ResolveFX: Lightray, PrismBlur, ChromaticAdaptation, FlickerAddition) | No |
| Ultimate Lower Thirds | 311 | `.drfx`, 16:9, 1:1, 9:16 | Yes | No |
| IMDB Movie Titles | 1 | `.drp` project | Yes | No |
| LUT packs (11: Nolan looks, IMDB movie, Cinematic, Urban Moody, Ultra Cyber, Retro, Vintage log, Thermal...) | 2,274 | `.cube` 3D LUT (16 to 33 points) | Yes | **Yes**: ffmpeg `lut3d` tested OK on a band reel still. Best match for our dark red/black look: Urban Moody, Ultra Cyber, Nolan looks |
| Video transitions (Film Burn, Analog Light, Cyber Strokes, Granular, Paint Swipes...) | 438 + 80 | mp4 (4K, HD, square, vertical, story) | Yes (drop on timeline, Screen/Add blend) | **Yes**: ffmpeg overlay/blend; vertical versions fit reels |
| Overlays (CRT, light leaks, 16mm grain, lightning, glitch...) | 614 | mp4/mov/png | Yes | **Yes**: ffmpeg blend (screen/overlay) |
| Film textures (35mm, Super 8, analog frames, fisheye, grunge) | 317 | mp4/mov/png | Yes | **Yes** |
| Sound effects (Hollywood essentials, cinematic, risers, impacts, drones...) | 1,872 | wav/mp3 | Yes | **Yes**: ffmpeg amix; also feeds earshot-style SFX picks |
| Fonts | listed only | links to dafont etc. | DIP installs | Licences differ per font; Bebas Neue, Open Sans are open (OFL); others stay on DIP's PC |

Safety: no macro runs scripts (0 hits for os.execute, io.open, require, loadstring in 933 macros); 113 use plain
Fusion expressions. Nothing to install in the cloud.

**How the hive uses it (plan):** a private "style kit" manifest (pack names + chosen LUT/overlay/SFX per BD316 look,
no files) in the repo; the media itself stays in Drive. On DIP's PC the render script pulls the chosen files from his
Drive folder, grades with the LUT, cuts with transitions/overlays and mixes SFX, then uploads only the finished video.
In Resolve, DIP installs the 5 `.drfx` by double-click (Resolve 18.5+) and the LUT folders into Resolve's LUT folder.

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

## 1b. DIP's answers and the house style (9 Dec 2026, later)

- **Setup:** DaVinci Resolve **Free** and a **16 GB** graphics card. Consequences:
  - Resolve is reached through file doors only: the hive writes EDL/FCPXML plus media and LUTs, and DIP imports
    them with one click. Free Resolve has no external scripting.
  - DIP's plugins are applied inside Resolve, from the presets the hive names in each project sheet.
  - AI video runs locally on the 16 GB card with quantised open models (CogVideoX or Wan TI2V-5B class, licences
    checked first; HunyuanVideo is out because its licence excludes the EU). It is used for b-roll and inserts, not
    whole videos.
- **What DIP wants:** he hands over raw footage and photos plus the song. The hive cuts a finished music video in the
  Bleeding Debts 316 style, with performance takes lip-synced to the track.
- **Lip sync:**
  - Performance takes are aligned to the master audio by audio cross-correlation (the scratch audio from the take
    against the master), then fine-tuned on word timestamps (faster-whisper / `scripts/tools/lyric-align.py`).
  - The lyrics come only from `content-lyrics/`.
  - AI lip-sync models are a fallback for photos and stills only, and only where the licence allows it.
- **The Bleeding Debts 316 style template (a skill, `.claude/skills/bd316-video-style`):**
  - learnt from the band's own videos on the site:
    - colour grade (measured: average LUT and contrast curve);
    - cut rate per song section;
    - shot sizes and camera angles;
    - effects;
    - b-roll themes;
    - text and lyric styling;
  - plus editing techniques documented from the top 10 most acclaimed music video editors and directors. Only the
    techniques are taken (pacing, match cuts, speed ramps, colour language). Never their footage, names or brand.
  - Output: a style sheet (JSON) that every automatic or prompt edit follows, and a scoring check that compares a
    new cut against it.
- **Simulation and training:** a "style lab" that re-cuts the band's existing videos from their own source parts
  and scores the result against the original, so the cutter learns the house rhythm. It never invents data.

## 4. Site curator bot team (SITE, DIP 9 Dec)

**What DIP asked.** A website administrator team that:
- keeps checking and mentioning news;
- removes clutter from the site;
- keeps the blog, the about page and the home page announcements fresh and engaging;
- writes like a person, never in plain AI style, with no AI tell-tale characters such as dashes used as pauses;
- makes the site feel alive, organically organised and tailored for the best experience.

**Plan.**
- New hive bots in `worker/bots.js` TEAM, each with a cooldown of at least 8 h and inside the shift request budget:
  - **Curator:** finds stale or duplicate sections, expired announcements and dead links, and proposes declutter
    changes on the Claude desk.
  - **Herald:** writes a home page "what's new" line and a blog draft from real events: releases, shows, site
    updates and the git log.
  - **Humaniser gate:** every text the hive writes passes it before it shows:
    - it strips em and en dashes used as pauses and invisible watermark characters;
    - it rejects AI slop phrases (patterns from the `ig-human` skill);
    - it scores against the band's own voice.
- **Rules kept:** news comes only from real events (no fake engagement or invented news); blog posts go through the
  existing editor gate; the band can see and undo everything in the admin.
- **Site-wide sweep:** one pass over all i18n text and blog posts with the humaniser rules. Changes are reviewed
  before shipping, because 14 languages are affected.
- **Tests:**
  - worker simulations: Herald only writes from real events;
  - the humaniser gate blocks dashes, slop and watermark characters;
  - Curator proposals never delete anything without approval.

**Style input already measured** (peer session, brain repo 8ab69a7: `research/video-study/BD316-STYLE.md` + per-video
JSON):
- Format: 1350x1080 (5:4) at 24-25 fps.
- Cut rate: 16-50 cuts a minute, median shot about 2 s. Only 32-45 % of cuts land on a beat, so the cutter must not
  snap every cut to the grid.
- Grade: one bold grade per song.
- Text: yellow italic lyric subtitles, bottom centre. Lowercase title card "bleeding debts316 / <title>" in yellow or
  lime.

VID-STYLE starts from these numbers instead of measuring again.

## 5. Site team built into the hive (SITE, DIP 9 Dec, later): what ships first

DIP: the site improvement bot team must live in the hive and keep refining UX/UI, features, decluttering, posts
arranged well, blog texts as a fading panel with at most 3 updates at a time, plus quality-of-life fixes.

Slice 1 (this commit series, one release):
1. `worker/humaniser.js`: `humanise(text)` turns pause dashes (em/en dash, or " - " between words) into a comma or a
   full stop and strips invisible watermark characters; hyphens inside words (nu-metal) stay. `slopFindings(text)`
   lists stock AI phrases. The viral exam's safe-fix step runs `humanise` on hive-written captions (never on posts
   the band approved).
2. **Curator** bot (TEAM `curator`, 24 h, 2 requests, no outside sites): every day it reads the blog posts and the
   home, about and blog pages and reports clutter on the Claude desk: AI dashes, slop phrases, hidden characters,
   duplicate titles, an empty or stale blog (no post in 14 days), announcements past their date. It never deletes or
   edits anything itself; the report is stored in KV `curator` for the admin. Joins the existing Improver (one page
   idea a day), Sweeper and Janitor as the Site team.
3. **Updates panel** (`src/components/UpdatesPanel.astro`) on the home page replaces the corner blog pop-up (less
   clutter): the 3 newest blog posts as cards that fade in, title + date + two lines, each linking to its post.
4. **Blog page** shows 3 posts at a time with Newer/Older buttons that cross-fade between pages; a `#post-<id>` link
   opens the page holding that post. Reduced motion: instant swap, same buttons.
5. Tests: worker check (humaniser, curator never writes posts, desk card), interactive check (panel shows max 3,
   pager, deep link, phone and desktop), i18n strings in all 14 languages.
