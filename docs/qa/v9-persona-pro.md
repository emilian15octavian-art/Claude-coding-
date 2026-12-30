# BD316 Studio v8.0.0: pro editor persona QA (for v9)

Status: **INTERIM**. Playback/export, AI Director, colour/audio and phone-size runs are still going. This file will be updated.

Build tested: `studio/public/build/cut.js` from 30 Dec 01:47 (the v8.0.0 build), sha256 `a0da54c5…89901e1`. It is frozen into a scratch snapshot so v9 work-in-progress rebuilds cannot change it mid-test.
Rig: headless Chromium (Playwright) with SwiftShader GL on a 4-core Linux container, so speed numbers are pessimistic next to a real phone or PC GPU. I drove the app with real mouse and keyboard input and read `window.__bd316` only to check results.
Fixtures (ffmpeg): `framecode.mp4` (1080p30, the frame index is coded in the picture brightness), `perf.mp4` (2-minute 1080p30 performance take with a one-frame flash and a 1 kHz beep every second, for A/V sync), `song.mp3` (180 s at 120 BPM; sections at 16/48/80/112/144/160 s), `logflat.mp4` (flat, log-looking picture), `interview.mp4` (espeak-ng speech) and 8 B-roll clips at 1080p.

## Findings so far (measured)

| # | Sev | Finding | Repro | Measured | Pro equivalent |
|---|---|---|---|---|---|
| 1 | major | Trim is not frame-accurate: clip edge drags give sub-frame in/out points | Select a clip, zoom in to the maximum (400 px/s), drag the `.trim.out` handle by 1/3/7/13/5 px | out-points landed at frames 36.925, 36.7, 36.35, 36.025, 36.775 (0 of 5 on the frame grid); in-trim at 60 px/s gave frame 2.29999 | Premiere/Resolve/CapCut all snap edits to whole frames |
| 2 | major | Trim result is not proportional to the drag | Same as #1 | a 13 px drag at 400 px/s should move 32.5 ms; it moved 10.8 ms | 1 px = a known fraction of a frame |
| 3 | major | Almost no NLE keyboard shortcuts | PC, editor focused: press J K L I O Q W Ctrl+K Ctrl+B Home End Up Down M = - Ctrl+C/V Ctrl+S Shift+Del | all 34 keys tested: **no effect**. Only Space, S (split), Delete, Ctrl+Z/Y/Shift+Z, Ctrl+D, and the arrows (Shift+arrow = 1 s) work | JKL shuttle, I/O marks, Q/W ripple trim, Up/Down to the next edit, M marker, Home/End |
| 4 | major | Timecode shows tenths of a second, not frames | Step 7 frames with the right arrow | `#tc` reads `00:00.2` at 0.2333 s | HH:MM:SS:FF |
| 5 | major | Blocking import analysis | New project with 10 x 1080p clips (one 2 min long) | **185 s** before the editor opens; 5 files took 46 s. Each clip runs "Finding faces and people" (6 to 11 s each, blocking) | Media is usable at once; analysis runs in the background |
| 6 | minor | A new project defaults to 9:16 even when all footage is 16:9 | Import 16:9 clips | aspect `9:16`; I had to fix it under Ratio | the sequence follows the first clip's settings |
| 7 | minor | Undo depth is capped at 80 steps (`History(limit=80)`); each undo is about 97 ms | 49 splits, then Ctrl+Z | all 49 were undone; average 97 ms per undo for a 223 KB project (whole-project JSON snapshots) | Premiere 32 to 1000 steps (configurable), Resolve unlimited per session |
| 8 | minor | Ctrl+A selects all page UI text (blue highlight over the whole app) | Press Ctrl+A in the editor | see `shots/t2_trim.png` | select all clips |
| 9 | minor | PC layout is the phone layout stretched: no media bin, no source monitor, one viewer; the clip toolbar overflows sideways at 1440 px | Open the editor at 1440x900 | `shots/pc_editor.png` | bin, source/record monitors, docked inspector |
| 10 | polish | The minimum zoom is 8 px/s, so a 3-minute timeline does not fit at 1440 px without scrolling; the maximum is 400 px/s (13 px per frame, which is fine) | press + and − repeatedly | fit = 34.6 px/s; min 8; max 400 | |
| 11 | major | Import of a single 2-minute 1080p take blocks for 134 s ("Finding faces and people") | New project with `perf.mp4` only | 134 s; 5 files 46 s; 10 files 185 s | Premiere/Resolve: instant; analysis is optional and runs in the background |
| 12 | major | Export audio is Opus in MP4 | Export 1080p30 High | ffprobe: `h264 High 1920x1080 30/1 yuvj420p 6.1 Mb/s` + `opus 48 kHz stereo 108 kb/s` | AAC-LC is the MP4 delivery standard (Premiere and many players do not handle Opus-in-MP4) |
| 13 | minor | Full-range `yuvj420p` export flagged bt709 | same | pix_fmt yuvj420p | broadcast-legal limited range (yuv420p tv) |
| 14 | minor | Export speed on this rig | 120 s 1080p30 | 545 s (0.22x realtime, SwiftShader, no GPU) | — |
| ok | — | Export A/V sync is perfect over 2 minutes | 1 kHz beep + one-frame flash every second, compared in the export | 120/120 pairs; mean offset 0.1 ms, max 7 ms (first second only), drift −0.17 ms/min | yes |
| ok | — | Export loudness hits its target | -14 LUFS preset | export I = −14.0 LUFS (source −16.2), true peak −2.5 dBTP; WAV mix −14.2 LUFS / −1.0 dBTP | Premiere's Loudness Normalization |
| ok | — | Auto-ducking works | Audio → Auto-ducking (30%), WAV export with it off and on | song low band during speech: −21.8 → −29.6 dB (−7.8 dB, about −9.6 dB net after loudness normalisation) | Premiere/Resolve auto-duck |
| 15 | **major** | OTIO export drops the dialogue track | Extract audio from the interview clip (the clip is muted, the sound goes to a "voice" track), then Export → .otio | the OTIO has Video, Music and SFX tracks only; the voice item is missing, so in Resolve the dialogue is gone | every audio track is kept |
| 16 | major | EDL is video-only | Export → .edl | V events only, no A/A2 events; music is not carried | CMX3600 with audio channels |
| 17 | minor | OTIO times are not frame-aligned | same | e.g. RationalTime value 553.773 at rate 30 | integer frames |
| ok | — | OTIO/EDL open in OpenTimelineIO 0.18.1 | read with otio_json + cmx_3600; converted to fcpx_xml/fcp_xml | all parse; durations 28.459 / 28.467 s | — |
| 18 | major | No FCPXML / Premiere XML / AAF export | Export sheet buttons | only `.otio` and `.edl` | FCPXML / XML / AAF |
| 19 | major | No scopes (waveform/parade/vectorscope/histogram), no colour wheels or curves | Adjust panel | 12 sliders + 22 presets; no scope | Resolve: scopes + wheels + curves + nodes |
| 20 | minor | "＋ Add text" opens with placeholder `YOUR TEXT` unselected, so typing appends | Text → ＋ Add text → type | text became `YOUR TEXTLOWER THIRD` | placeholder is selected |
| 21 | major | Keyframes: one key holds every property; no per-property lanes and no ease or bezier choice per key; clips cannot be keyframed (only text and stickers) | Text → Keyframe → Add keyframe ×2, drag | keys = {t,x,y,scale,rot,opacity,size} all together; the panel has no ease controls | per-property keyframes with bezier/ease (Premiere, Resolve, CapCut) |
| 22 | minor | No audio meters anywhere | Audio panel, editor | no dBFS/LUFS display | track meters + loudness meter |
| ok | — | Auto-enhance on the flat clip raises contrast | Clip → Auto-enhance | preview luma std 19.3 → 30.8, range 102–164 → 73–172 | — |
| ok | — | Split with S at the playhead is frame-exact | 37 right-arrow presses, then S | split at exactly 37/30 s | yes |
| ok | — | Main-track delete ripples (magnetic) | Delete clip 2 | duration 40.37 → 31.61 s, no gap | CapCut-like |
| ok | — | Save and reload integrity | Edit, reload the page, reopen the draft | **0 field differences** across a 223 KB project | yes |
