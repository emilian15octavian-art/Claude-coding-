# Changelog

## v8.0.0 (30 December 2026): checked like a release, typing fixed, a studio for any artist

**The bug you hit is fixed.** Text typed in "Edit text" was only kept when you pressed the red
Done button; ✓, tapping outside or going back lost it. Now every text box (captions, hooks, lyric
lines, the post caption after export) saves as you type, one Undo step per typing session, and the
draft is saved a moment after you stop.

**Editing like CapCut.**
- Double-tap a text on the video to type in it; ✎ on its box does the same; "＋ Add text" opens the
  keyboard straight away. The AI prompt bar runs on Enter.
- ✂ Split on texts, stickers and effects (not only clips).
- A just-added sticker or text can be grabbed at once (it used to be 0 px wide during its
  in-animation). The selected item is shown at rest while you edit it.
- Tap around the video to deselect; tap a draft's name to open it.
- Fixed: ✕ on a selected text/sticker did nothing (the tap went to the video behind it).
- Fixed: the clip's right trim handle sat under the transition button and could not be dragged.
- Fixed: trimming stopped after the first finger move, and a block dragged to another row could
  drop the finger (the timeline re-drew under it). Drags now follow the finger to the end.
- Fixed: a short selected effect or sound was all trim handle and could not be moved.
- The QA army never rewrites words you typed yourself (it suggests instead).

**Videos with people talking in them** (your report).
- Fixed: a clip's own sound (speech, live sound) only played the first time you pressed play; after
  a pause it went silent in the preview. The export always had it; now the preview does too.
- 💬 Auto captions (speech) in Text: listens to what people say in the clips (and voice tracks,
  never the song), puts word-timed caption lines on the video, and you fix any misheard word by
  double-tapping the line. "Detect lyrics" with no song now does the same instead of stopping.
- Checked with real talking clips: play twice, volume, split, extract the voice to its own track,
  undo, captions, fixing a caption by typing, adding a song over it, export with the speech in it
  (`npm run speech`, 13 checks).

**Brand kit: a studio for any artist** (Settings → Brand kit).
- 🩸 Bleeding Debts 316, 🎤 My own artist (name, link line, hashtags, one-line bio, logo image)
  or ⚪ No brand.
- Templates, hooks, captions, titles, the Caption/Hook bots and the QA army follow the chosen
  brand; with "No brand" nothing adds a band name, a link line or a logo.
- Logo on/off as the default and per video; the QA army no longer puts a logo back after you
  switched it off.

**Tested before release: 100 numbered checks done the way a person uses the app** (keyboard
typing, taps, drags, scrolls, reloads, export), now a permanent gate (`npm run release100`), plus
the full regression. The checks found 9 real bugs, all fixed above.

## v7.0.0 (24 December 2026): drag anything anywhere, Director gives you choices, your DaVinci packs inside the app

**Timeline, rebuilt for fingers and mouse.**
- Every track has rows. Overlapping texts, overlays, effects and sounds each get their own row, and there is always an empty ＋ row underneath.
- Hold an item for a moment, then drag it left or right in time and up or down to any row of its track. A quick swipe still scrolls.
- Drag a clip down off the main track to turn it into an overlay. Drag an overlay onto the main track to make it a clip.
- New buttons above the timeline: ✂ split, 🗑 delete, 🧲 snapping on/off, ⤢ fit the whole edit. Split works on clips, texts, overlays, effects and sounds.
- The timeline scrolls in both directions and auto-scrolls when you drag past its edge. Drag its top edge to make it taller or shorter (remembered).
- On PC: S split, Delete, Ctrl+D duplicate, Ctrl+Z / Ctrl+Y, Space play, arrow keys.
- Fixed a bug, found by the new test, where the timeline lost its row and item tags. Moving items between rows could not work before.

**AI Director gives you choices.**
- Step 1: Short (Reels/TikTok/Shorts: 9:16, 4:5, 1:1) or Long (full song: 16:9, 9:16, 1:1). The app suggests one from the song length.
- Step 2: it makes 4 different versions, each in another director style, with a score and stats (cuts, effects, look).
- Play any version in the picker before choosing. "↻ 4 more ideas" makes 4 new ones. "Keep all" saves every version as a draft.

**Banks.**
- Filters: 118 looks in 16 categories, plus 20 one-tap colour corrections in Adjust.
- Effects: 64 in 10 categories, including kaleidoscope, split screen, VHS rewind, CRT, light leaks, duotone, cinema bars and earthquake.
- Sounds: 105 built-in sounds in 14 categories.
- Text: 54 in/out/loop animations, 17 of them letter-by-letter (wave, scramble, cascade, neon-on, scatter...), and 36 text templates.

**Your DaVinci Resolve packs, compressed and inside the app (works offline).**
- All 2,054 LUTs from "All LUT Packs in one Download", 11 packs, in 7.5 MB. Your Drive copy is 461 MB. Each LUT matches your original exactly at every checked point.
- All 1,739 sounds from "All Sound Effects In One Download", in 49 MB. Your Drive copy is 8 GB of WAV.
- Filters → ★ My packs: one chip per pack, with thumbnails. Sounds → DaVinci packs: search, one chip per pack, tap to listen, ＋ Use.
- The Director and the SFX Director use your pack LUTs (by song section) and your pack sounds (risers, impacts, whooshes) automatically.
- The packs are bought, so they are never put in Git. They go only into the APK sent to Dip.

**Tests.**
- New `test/v7ui.mjs`: Director short and long, 4 versions, play, more ideas, keep all. Timeline row drags, split, delete, keyboard, clip ↔ overlay, snap, fit, resize. Every bank. The packs in the app. Then 400 random taps, drags and scrolls ("monkey test").
- New `test/banks.test.mjs`: every effect changes the picture, and the LUT decoder is exact.

## v6.0.0 (23 December 2026): A-to-Z audit, then CapCut-level layers, clip, text, sound and lyric tools

First, every tool and panel was audited on the folded Fold 4 and PC screen sizes (`test/audit.mjs`). The full
findings and the "how do we beat the market" answers are in `docs/STUDIO_AUDIT_V6.md`.

**Overlays (picture-in-picture).** Root toolbar → ⧉ Overlay.
- Put any video or photo on top of the main track: second angle, reaction, green-screen shot, light leak.
- 🎚 **Blend:** 15 modes (Screen and Lighten drop black backgrounds, Multiply drops white) plus opacity.
- ⬭ **Mask:** circle, rectangle, rounded, heart, star, linear, mirror band, film strip; size, feather, rotate, invert, border.
- 🟩 **Chroma key:** green / blue / black / white or 🎯 auto-detect; strength, edge softness, spill removal.
- **Per layer:** filters/LUTs, adjust, volume, speed and start point, flip, hide, keyframes, animation.
- ⤓ **To main track** moves a layer down to the main track.
- The preview and the export render overlays the same way.

**Clip tools.**
- ❄ Freeze frame (1.5 s hold, trim to any length), ⏪ Reverse, 🎵 Extract audio (to its own track, clip muted).
- 📋 Copy look / 📌 Paste look / Paste to all: filter, adjust, effects, animation, transition.
- ✨ **Auto-enhance:** exposure, contrast, white balance, saturation, written as normal Adjust values you can tweak.
  Also in Adjust → "Auto-enhance all clips".
- 🎯 **Match colour:** grade this clip to look like another, or match ALL clips to one (like Resolve's Shot Match).
- 🎯 **Framing:** follow the subject on/off, plus a composition: Keep as shot, Centre, Rule of thirds, Close-up on
  face (zooms in up to 2.6x with headroom). No option ever moves the subject out of frame. Project default in Ratio.

**Text.**
- ✨ 20 **text templates** (text + style + in/out/loop animation + place in one tap).
- **Animation duration** sliders (0.1–2.5 s) for in and out. "Apply to all texts / lyric lines / layers".
- ⚖ **Balance lines** (even 2–3 line breaks) and Aa ↔ AA in the text editor.
- 📐 **Guides:** safe zone, rule of thirds, and where TikTok / Reels / Shorts buttons cover the video (never exported).
- **Fixed:** stickers and photos showed 35 animation choices but only 4 worked. All 18 in, 8 out and 9 loop styles now work.

**Sound.**
- 🎛 **Sound FX** on any sound: voice enhance, clean-up (hum + hiss), bass boost, bright, warm, radio, phone,
  lo-fi, next room, megaphone, echo, cathedral hall, stadium; plus a 3-band EQ.
- 🔉 **Auto-ducking:** the song dips under voices, clip sound and overlay sound (depth slider). Audio panel.
- ✂ **Split** a sound at the playhead.
- 🔥 **Viral moments:** the parts of any track most likely to be replayed (7 / 15 / 30 / 60 s), scored on the first
  3-second hit, chorus/drop, energy, rhythm and repetition; ▶ Hear and ✓ Use this part.

**Lyrics.**
- Sync offset for the whole song (±2 s).
- 🎯 **Tap to sync:** the song plays; tap as each line starts. Exact, no AI needed.
- 🧲 Snap lines to vocal attacks, ⧓ close small gaps (no flicker), ⚖ balance long lines.

**Export.** 25 fps; 🖼 cover image of the current frame at full resolution; 🎚 mastered audio-only WAV.

**Prompt bar.** Now understands "remove the green screen", "circle mask with soft edge", "screen blend",
"enhance the voice", "cathedral reverb", "duck the music", "close up on the singer", "rule of thirds", "freeze",
"reverse", "safe zone", "fix the colour".

**Tests.** New `test/v6.test.mjs` (6 unit tests) and `test/v6ui.mjs` (browser test: every new tool, chroma key
verified on real pixels, MP4 + WAV + cover export). All earlier tests re-run.

## v5.0.0 (18 December 2026): Drive from the phone, lyrics detected on the phone, editing grammar, retention engine

**Google Drive from the phone alone (no PC).** Home → ☁ Drive.
- **Your own Drive:** "Browse Drive" opens Android's picker; tap ☰ → Drive and pick clips, songs, packs or lyric files.
- **Paste links:** files or shared folders, one or many. Folders are listed with all their subfolders; you tick
  what you want and it downloads straight to the phone (big videos never go through app memory).
- **Shared folders** need a free Google API key (Settings → Google Drive). It stays on the phone.
- **Files go to the right place:** clips, photos and songs → library; LUT/title/SFX packs → pack import;
  `.txt`/`.lrc`/`.srt` → the lyric sheet.

**Lyrics detected on the phone (Whisper), with an editor for mistakes.** Lyric Studio → 🎤 Detect lyrics.
- **How it works:**
  - Whisper (transformers.js + ONNX Runtime Web) listens to the song's vocals in 30-second windows and times every word.
  - Choose English, Română or Auto, and the Tiny, Base or Small model.
  - The model downloads once (about 40–250 MB), then works offline.
- **Paste your lyrics first** (or bring them from Drive) and the app keeps *your* words. It only takes the timing
  from the song. A misheard word is replaced, and an unsure match is flagged instead.
- **✎ Edit lyrics:** each line has ▶ play, its text, start/end nudges (±0.1 s), "start here", ✂ split, ⊕ merge,
  🗑 delete and ✓ checked. Lines marked red have words the AI was not sure about.
- **Karaoke timing:** words light up at their real sung time.

**Editing grammar for long form: 10 Director styles.** Templates → Director styles.
- **The styles:** Performance Classic, Story Intercut, One-Take Feel, Rhythm Montage, Cinematic Slow Burn,
  Live Concert Film, Lyric-Led, Metal Energy, Found Footage VHS and Epic Build.
- **What the grammar does:**
  - Mixes shot sizes (wide/medium/close, measured from faces).
  - Cuts on action and avoids jump cuts.
  - Opens each section wide, goes close on the vocal and B-roll in the instrumentals.
  - Holds longer at section starts and speeds up the final chorus.
- **What it is:** rules from editing craft (see `docs/STUDIO_EDITING_GRAMMAR.md`), not copies of any video.
  In tests, same-size cuts dropped from 63 to 14.

**Retention engine for shorts** (on by default; Settings → Brand defaults).
- Hook on screen by 1 s.
- Something changes at least every 3.2 s; dead stretches get a zoom punch or flash on the beat.
- An open loop ("wait for it ↓") pays off on the drop.
- Text stays up long enough to read.
- **Loop seam:** the last shot ends on the frames just before the first, so replays look continuous.
- **New templates:** Retention Loop 9 s, Curiosity Gap 20 s, Lyric Hook Short.
- **New QA bots:** 🧲 Retention and 🎬 Editing grammar.

**Fixes.** Closing the editor while a project was still loading caused an error; it no longer does.

**Tests.** New: `test/v5.test.mjs` (Drive links and folders, lyric alignment, grammar, retention) and
`test/v5ui.mjs` (Drive import through a mocked Drive API, lyric detection with a stand-in Whisper, the lyric
editor, the offline model message, Director styles). Real Whisper could not run in the build sandbox (the model
host is blocked there), so the Fold 4 is the first real test of detection speed.

## v4.0.0 (17 December 2026): your DaVinci packs used creatively, Template Lab, keyframes, long format, logo by choice

**Your DaVinci plugin packs, used everywhere (phone and PC).**
- **Pack import on the phone:** Settings → Your packs → Import (or Filters / Text / Sounds → Import). Pick the
  Drive zip as it downloads: LUT folders, `Plugin Titles.zip` (with the `.drfx` inside) and the sound folders
  are opened in one go, nested zips included. Tested with the real packs: 9 LUT packs, 47 Fusion titles, sounds.
- **Pro Titles from your Fusion titles:** each DaVinci `.setting` is read for what it animates (wipe, type-on,
  letter spread, 3D flip, rotate, slide, glitch, ring/frame/bar, blink, glow) and redrawn as an editable,
  movable title. 47 titles give 23 different motions; 20 ready-made Pro Titles are built in. The PC render
  draws the same motions (libass), and the PC Director opens long videos on one of your titles.
- **Look Arc:** the grade follows the song. Each section gets a mood (intro moody, verse cinema, chorus hype,
  break memory...) and takes a LUT of that mood from your packs (Ultra Cyber for choruses, Urban Moody /
  IMDB for intros, Retro for breaks...). Drops get a one-beat thermal flash. Log LUTs only go on log footage.
  Very dark stage shots get a lighter grade so they don't go black. 5 arcs: BD316 Signature, Film, Cyber,
  Clean, Throwback. Phone and PC.
- **SFX Director:** every sound gets a job: risers end on each chorus/drop, an impact on the downbeat, reverse
  swells into new parts, whooshes on moving transitions, shutter clicks on photos, glitches on glitch cuts, a
  drone under long intros. Uses your pack sounds by category, with a density cap (Subtle / Normal / Heavy).

**Template Lab.** Templates → 🧪 Template Lab invents new templates from pacing × transitions × effects × LUT
arc × Pro title × SFX × hook idea. 🎲 Surprise me, ♻ More like this (variations), ★ Save to For you,
🎬 Long-form ideas, plus a bank of 20 hook ideas.

**Long format (5-10 min).** New templates: Full music video, Live set, Documentary / vlog, Lyric video, plus
Cyber drop and Film trailer arcs. Long edits get chapters (on-video cards + a YouTube chapter list in the
caption). Tested on a 6:10 song with real footage and the real packs: 179 cuts, 5 graded sections, 38 sounds
placed, exported at -14 LUFS.

**Keyframes.** Text, stickers and the logo: ◆ Keyframe → add keys at the playhead, then drag / pinch / rotate;
the app eases between them (position, size, rotation, opacity).

**Logo by choice.** 🩸 BD316 logo panel: on/off, corner, size, opacity per video. Settings → Brand defaults sets
it for every new edit (plus the default Look Arc and SFX Director level).

**Fixes found by the new tests.**
- The QA "Look match" bot undid the Look Arc (it read section grades as a mistake). It now leaves planned and
  hand-picked grades alone.
- Phone export loudness landed ~1 dB under -14 LUFS (the limiter pulled it down); mastering now measures again
  and tops up: the 6-minute export measured -14.0 LUFS.
- The PC asset scanner did not open DaVinci `.drfx` bundles, so it found 0 titles; it now opens nested zips
  and `.drfx` and finds all 47.
- Closing the editor while an edit was finishing threw an error; saved templates did not appear until you left
  the screen.

**Tests added:** `test/v4.test.mjs` (14 unit), `test/v4ui.mjs` (Template Lab, Pro Titles, keyframes, logo,
Look Arc, SFX Director, Settings on the folded Fold 4 and PC), `test/long.mjs` (5-7 min music video with the
real Drive packs: import, 4 long templates, playback, logo choice, full export + loudness).

## v3.0.0 (17 December 2026): Lip-sync, Clipper, Lyric Studio, review panel, timeline you can grab

**Timeline: move, trim and reorder anything.** Every lane (music, sound effects, text, stickers, effects) can
be dragged to move, and trimmed from either edge; video clips are held and dragged to change their order.
Items snap to the playhead, beats, clip edges and each other. Trimming the start of a sound keeps the sound
where it was. Fixes "can't move the audio left/right".

**Lip-sync and movement sync (short and long videos).** When a song is added, every take is matched to it:
- by its own sound (a phone filming the band playing the song hears the song): found to within one frame;
- if it has no usable sound, by the singer's mouth (MediaPipe face landmarks, jaw open) against the song's vocals;
- otherwise by body movement against the song's hits.
Synced takes play the exact part of the song they were filmed on, so lips stay on the words. Clip → 🎤 Lip-sync
does one take; Audio → ⇋ Sync to video lines a separate recording up with a video.

**Trained music model.** YAMNet (Google, trained on AudioSet, Apache-2.0) maps where the song has singing:
performance shots go there, B-roll goes in the instrumental parts.

**Clipper.** Home → ✂ Clipper: one long video (talk, live set, rehearsal) → the best 15/30/60 s moments
(loud, talking or singing, movement, faces), each starting and ending on a pause, saved as vertical drafts
with their own sound. Streams the sound, so a one-hour video does not fill the phone's memory.

**Lyric Studio.** Home → ✎ Lyric Studio: lyrics + song → lyric video with your clips, free footage, or both.
In the editor, Lyric Studio places lines on the beat or lets you **tap along** to time every line exactly.
Lyric lines are never auto-corrected by the QA bots (they are your words).

**Free footage.** 🎞 Free footage searches Wikimedia Commons, Openverse and the Internet Archive (no key),
plus Pexels and Pixabay with your own free keys (Settings). Every item keeps its licence and creator and is
credited in the project caption.

**Review panel (new AI bot).** Five critics (hook, visual, sound, brand, first-time viewer) review the edit
without seeing each other, then uphold or reject each other's points anonymously; contested points come first.
Pattern from awesome-llm-apps' LLM Panel Agent Team (Apache-2.0). Works offline or with the app's AI.

**14 new templates:** Lip-sync (Performance, One take, Chorus cut), CapCut-style (Velocity, Smooth slow-mo,
3D zoom pop, Flash warning, Glitch pop, Photo dump, B&W red, Lyric typewriter, Album teaser) and Clipper/talk.

**Fixes found by the new tests:** a crash when closing the editor while a frame was loading; lyric lines in
some styles could be spell-"fixed"; one template used an unknown zoom.

**Tested:** unit tests (lip-sync engine, clipper, free-footage parsers, review panel, every template in every
format); the A-to-Z test (every timeline drag on every lane, every tool and panel button, folded and PC
screens); the v3 browser test (a take found at 12.3 s in the song, lip-synced frames exact, Clipper finds the
loud minute in a 3-minute video, Lyric Studio with free footage and tap-to-time); the 12-clips + song
simulation; edge cases; the PC pipeline.

**Size:** the APK grows by about 13 MB (face landmarks, YAMNet and the audio engine are inside, so it all works offline).

**Still not checked on a real phone:** speed of lip-sync and Clipper on the Fold 4; downloads from the free
banks inside the Android app (the app retries through Android's own network if the browser blocks one).

## v2.2.0 (17 December 2026): Faces stay in frame, text stays off faces, desktop handoff

**Keep in frame, on every frame, in every ratio.** Every clip and photo is scanned at import for faces and
people (MediaPipe face detector + EfficientDet person detector, Apache-2.0, on the phone). A keep-in-frame
engine (`public/cut/framing.js`) then places each frame so the whole subject fits with safe margins; if it
can't fit, the zoom pulls back; if it still can't, the face is kept. It works with every option: any template,
9:16 / 16:9 / 1:1 / 4:5, your own zoom and position, Fit or Fill, speed ramps, photos and video.
- Ratio → "🎯 Keep faces and people in frame" (on by default) and "Scan older clips".
- Clip → "🎯 Follow subject" turns it off for one clip, so a position you set by hand is kept.
- Dark stage footage: shadows are lifted on a copy before detection, and weak face hits count only inside
  a detected person (no more boxes on hands, lights or teeth).
- Clips cut from a finished video contain several shots: a colour-based cut detector (calibrated on the
  band's dark videos) splits them, and a position is never carried across a cut.

**Text stays off faces.** The QA army is now 31 bots. New bot "Face clear" moves a hook or caption that covers the singer's face
to the free part of the frame. The AI Director now runs the QA army on the fresh edit straight away, not
only before export. Text and logos you drag by hand are marked as placed and the bots never move them.
Also: the logo sits bottom-right in 16:9 and top-right in vertical, and moves if text sits on it
("Logo clash"); a song file named "song" or "VID_2026…" is no longer printed as the title.

**All your footage is used.** Found by the phone simulation before release: with 12 clips the Director
used only 9, because clips with more motion won slot after slot. Now every clip of a role (performance or
B-roll) appears before any of them repeats, and the same file never fills two shots in a row (no jump cuts).
12 of 12 clips are used on every template that has 12 or more cuts.

**Desktop handoff from the phone.** Export → "DaVinci / Premiere (.otio)" and "Any editor (.edl)".
Both were checked with the official OpenTimelineIO library and its CMX3600 adapter: 44 of 44 EDLs
(22 templates x 2 ratios) load, with cuts, dissolves and speed changes.

**Tested before release (as an app tester).**
- 41 unit tests, including a keep-in-frame matrix: every template x 4 ratios x synthetic subjects
  (far left/right, a duo, a close-up, a walking subject, vertical video, a photo) on every frame.
- Real footage (`npm run test:footage <folder>`): 4 clips from the Cornucopium video, 52,826 frames over
  22 templates x 4 ratios: 0 frames with the subject out of frame; contact sheets checked by eye.
- Edge cases (`test/edge.mjs`): rotated portrait phone video, 1080x1920 60 fps, variable frame rate,
  a 0.4 s clip, a 1-frame clip, a broken file, an empty file, an 8000 px photo, a transparent PNG,
  MP3 and WAV songs. HEVC: a clear message on devices without an HEVC decoder.
- The phone simulation, the UI test and the PC pipeline test (see below).

Repo list reviewed (one engine per layer, licences read from each LICENSE file): see `docs/STUDIO_REPOS.md`.

## v2.1.0 (17 December 2026): Gallery picker, QA army, every template tested in every format

**Gallery only.** On the phone app, clips and photos open the Android Photo Picker (your Gallery), not
the file manager: @capawesome/capacitor-file-picker (MIT) `pickMedia`. The song is its own step after
the gallery: pick it from the phone's music, reuse one from the library, or skip it.

**QA army: 26 bots check and auto-fix the edit** (`public/cut/qa.js`), in the AI team panel and silently
before every export (Settings → QA army to turn off; Undo reverts it).
- Colour: exposure match, white balance (warm/cold and green/magenta casts, measured per clip at import),
  look consistency, over-grading, black first frame.
- Text: spelling (nspell MIT + en_US Hunspell dictionary-en MIT AND BSD; Romanian lyrics are left alone,
  lyric lines are flagged and never rewritten), grammar and punctuation, brand spelling
  (Bleeding Debts 316, BD316, bleedingdebts316.com), capitals, empty boxes, reading time, text past the end,
  TikTok/Reels safe zone, overlapping texts, legibility (outline/shadow).
- Edit: flash frames, transitions longer than their clips or into nothing, repeated shots, clips pointing
  outside their source.
- Audio: music shorter than the video, fades, clip sound under the song, loudness.
- Brand + viral: logo (stays off if you removed it), hook in the first 1.5 s, pacing, length per platform,
  caption site line, 3-8 hashtags, question, "Made with AI" label.

**Templates optimised per format.** Vertical, square and 4:5 versions now open on a 2-second shot (slow
8-beat intros are cut to 4 beats outside 16:9); 5 templates that had no opening hook now have one; hooks
stay on screen long enough to read; a transition-length bug that let some edits run past the song is fixed.

**Mastering.** Export now brings quiet mixes up to -14 LUFS (up to +12 dB) as well as loud ones down, with
a look-ahead limiter at -1 dBFS instead of turning the whole song down. Photos are analysed on a small
copy (a 50 MP photo no longer risks running the phone out of memory), and gallery videos stream into app
storage instead of memory, so 12 long phone videos import without running out of RAM.

**Tests.** `test/matrix.test.mjs`: 22 templates × 4 formats × 4 footage sets (352 edits) must come out
clean after the QA army, plus unit tests for every bot and the mastering chain. `test/sim.mjs`: the gallery
step and the song step, the QA army's Auto-fix in the app, and 88 rendered previews (22 templates × 4
formats) checked for GL errors and black frames, and the native app path with a mocked Android Photo Picker.

## v2.0.0 (17 December 2026): standalone CapCut-style editor

v1 needed the PC worker for every edit, so dropping 12 videos and a song on the phone alone failed.
v2 edits, previews and exports entirely on the phone (or in any PC browser); the PC worker is optional.

**New on-device editor** (`public/cut/`, bundled to `public/build/` by `scripts/build-web.mjs`)
- CapCut-style app: home with New project / AI Director / AutoCut / Templates / Photo editor / Sounds /
  Library, drafts, multi-track timeline (clips with thumbnails, music waveform, SFX, text, stickers,
  effects), trim handles, split, speed curves, pinch-zoom timeline, bottom tool bar with context tools,
  bottom sheets on the folded phone and a docked side panel on the unfolded Fold 4 and PC.
- Templates usable by default: **BD316 Signature Music Video** and **BD316 Launch Reel**, learned from
  Dip's own videos on Drive (cornucopium official video and the launch reels), plus 12 edit templates
  and 6 viral formats (from the Drive "100 viral formats"; the PC worker imports the rest from the
  .docx files via `/api/formats`).
- Edits in phases: per song section (intro, verse, chorus, drop, break, outro) a cut rate, footage
  role (performance or B-roll), transitions and effects. Clips are B-roll by name ("broll",
  "cutaway"), by photo, by the B-roll bot, or by hand (clip menu → B-roll).
- GPU compositor (WebGL2): 482 gl-transitions, 24 colour looks including BD316 Night and BD316 Teal
  Duo, your .cube LUTs, adjustments, 16 effects including the BD316 solarize hit, blur background.
- Text: 19 styles (BD316 title card, yellow lyric line, launch hook, scrolling site line, ...),
  13 fonts, animations, drag / pinch / rotate on the preview; stickers, emoji, logo, AI cut-out.
- Sound: 24 built-in SFX (synthesised, licence-free), your music, PC SFX packs; export mastered to
  -14 LUFS (or -9 / keep), true BS.1770 loudness meter.
- Export on the device: H.264/AAC MP4 at 720p-4K, 24/30/60 fps, frame-exact (WebCodecs via Mediabunny),
  saved to Documents/BD316 Studio and shareable to Instagram / TikTok / YouTube.
- AI team (10 bots): Director, Hook writer, Lyrics, Colour, Sound design, B-roll, Reframe (MediaPipe
  face tracking), Viral check, Caption, Publish. Offline rules by default; the PC's Ollama or any
  OpenAI-compatible service (Settings) when connected.
- Photo editor: miniPaint (layers, filters, text, brushes) with "Use in video".

**Checks**: 30 unit tests; `test/sim.mjs` drops 12 videos + 1 song into the AI Director on the folded
Fold 4, the unfolded Fold 4 and a PC window, plays, runs every bot, edits text and exports an MP4
(checked with ffprobe and EBU R128); the v1 PC Pro tests (`e2e`, `ui`) still pass.

## v1.0.0 (16 December 2026): first official release

**Downloads** (in `studio/dist/`)
- `bd316-studio-v1.0.0-android.zip`: release-signed APK + `INSTALL.txt` + checksums
- `bd316-studio-v1.0.0.aab`: Android App Bundle (for a Play Store listing)
- `SHA256SUMS-v1.0.0.txt`
- Signer: `CN=Bleeding Debts 316, O=Bleeding Debts 316, C=RO`, certificate SHA-256
  `908d511d131160df6b292570694c579bc5c8c69f9847afcf9762ba41d5e97298`

**Editor**
- Auto-Director: short / long / full music-video modes, beat- and section-aware cutting, speed ramps,
  zoom punches, flashes, lyric-matched B-roll, multi-format output (9:16, 16:9, 1:1, 4:5, any WxH).
- Look: `.cube` LUT engine with your Drive packs, LUT recommendation, grain, glow, vignette;
  live LUT preview on the phone (WebGL2).
- Sound: -14 LUFS / -1 dBTP mastering, music ducking under dialogue, SFX auto-placed on cuts.
- Text: kinetic lyrics (karaoke, word pop, heavy, clean), hooks, captions, descriptions, CTAs,
  Fusion-style titles, brand end card; Bleeding Debts 316 kit (Nunito, red/gold, site logo) by default.
- Layer editor: drag, resize, rotate, pinch and restyle every text, the lyric block, the logo and picture
  layers at any time; AI background removal for pictures; edit mode plays a text-free preview.
- Prompt-to-edit with local Ollama plus a deterministic rule engine.
- Exports: MP4 per format, FCPXML / EDL / OTIO for DaVinci Resolve, SRT; template reverse-engineering;
  hook and caption ideas; drafts to the site hive.

**Release hardening (since the preview builds)**
- Uploads no longer time out after 5 minutes (large phone videos over Wi-Fi); interrupted uploads are cleaned up.
- Edits are saved before every render, prompt, undo, new layer and when the app goes to the background,
  so a fast drag is never lost.
- Correct UTF-8 for Romanian diacritics in lyrics and titles; invalid JSON returns 400.
- Security headers: Content-Security-Policy, `Referrer-Policy: no-referrer` (media links carry the token),
  stricter static-file path check; the public health check no longer shows the PC's folder layout.
- Android: release signing, backup disabled (the worker token never goes to cloud backups), band splash
  screen and icon, no service worker inside the app (no stale code after updates).
- Faster previews: preview segments use a fast encoder preset; final segments keep extra quality.
- Segment cache pruned after 14 days unused.
- Lyric colour tags fixed (gold/red active words and custom text colours now always render).
- Beat tracking refined to 0.1 BPM (120.2 on the 120 BPM reference track).
- App and PC worker show their versions in the PC tab and warn when they differ.

**Quality gates**
- `npm test`: 18 unit tests
- `npm run e2e`: full pipeline on synthetic media, loudness within ±1.5 LU of -14
- `npm run ui`: Playwright on the Fold 4 cover and unfolded sizes, layer editing, render, APK-style
  cross-origin connection, no console / CSP errors, 40 px+ touch targets; also run on the minified app bundle

**Known limits**
- Ollama, Demucs / Whisper / stable-ts / beat-this / rembg / OpenCV run on the PC and are optional.
- The phone preview wraps very long text slightly differently from the final render (positions and sizes match).
- The release APK was verified by inspection and signature checks plus browser tests of the same bundle;
  no Android emulator was available in the build environment.
