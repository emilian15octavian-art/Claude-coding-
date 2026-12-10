---
name: bd316-stylekit
description: Apply the BD316 look (DIP's Four Editors DaVinci Resolve pack - LUTs, overlays, transitions, sound effects) to any video, photo or audio before it is posted or used, and keep the licensed files private. Use for every reel, lyric video, music video, photo post, game trailer or audio clip the band publishes, when DIP asks for colour grading, LUTs, transitions, overlays, film looks, sound effects or "the plugins", and before any content goes into the hive studio.
---

# BD316 Style Kit

DIP bought the Four Editors pack (10 Dec 2026): 5,510 usable files in his Drive folder
`da vinci plugins/DaVinciResolvePlugins`. 2,274 LUTs, 614 overlays, 518 video transitions, 317 film textures,
1,872 sound effects, plus 5 Resolve `.drfx` bundles (933 macros, Resolve only).

## Licence (read in full, never break it)
Use and change the files inside **our own finished work** and publish that anywhere. **Never** commit them to git,
serve them from the site or the public Clipper, offer them for download, send them to a third-party AI or upload
service, or give them to anyone. Finished media only. Files live in DIP's Drive, his PC, or a session scratchpad.

## Files
- `.claude/library/stylekit/catalog.json`: every file (pack, folder, title, ext, bytes, Drive id). Names only.
- `.claude/library/stylekit/looks.json`: the BD316 looks. `red-room` is the default (LUT "The Batman": keeps band
  red #e5383b hot and blacks true; tested 10 Dec). Others: `nolan-grit`, `vhs-memory`, `cyber-glitch`,
  `church-light`, `mono-steel`. Pick by content: live/lyric reels red-room, story/long-form nolan-grit, POV/behind
  the scenes vhs-memory, games/tech cyber-glitch, faith/Psalm church-light, announcements/photos mono-steel.
- `scripts/tools/stylekit.mjs`: the tool (ffmpeg).

## Steps in a cloud chat
1. `node scripts/tools/stylekit.mjs need <look>`: prints 4 Drive ids (lut, overlay, transition, sfx).
2. Fetch each with Composio `GOOGLEDRIVE_DOWNLOAD_FILE` (`file_id`), all 4 in one `COMPOSIO_MULTI_EXECUTE_TOOL`
   call. Each result gives a private `s3url` valid 1 hour. `curl -s -o <kit>/<driveId>.<ext> "<s3url>"` into
   `<scratchpad>/kit/`. Never print or store those URLs elsewhere.
3. `node scripts/tools/stylekit.mjs apply --look <look> --in <media> --out <scratchpad>/<name> --kit <scratchpad>/kit`
   (`--strength 0.6` for a lighter touch). Video: LUT, overlay (blend mode per look), transition flash on the intro,
   SFX hit, loudness -14 LUFS. Photo: LUT + overlay. Audio: SFX layer + loudness.
4. Look at a frame before posting (`ffmpeg -ss 1 -i out.mp4 -frames:v 1 f.png`, then view it). If the red went dull
   or blacks went grey, lower `--strength` or switch look.
5. Upload only the finished file (Drive reels folder or the hive studio as usual). Delete nothing from DIP's Drive.

## On DIP's PC
- Resolve: double-click the 5 `.drfx` (Resolve 18.5+); copy the LUT folders into Resolve's LUT folder; install the
  fonts from `REQUIRED FONTS.txt` (only Bebas Neue and Open Sans are open licence; the rest stay on his PC).
- Light private mirror (23.7 GB → about 3 GB): `node scripts/tools/stylekit.mjs compress --in "<synced Drive
  folder>/DaVinciResolvePlugins" --out "<PC folder>/BD316-kit"`. LUTs kept, wav → opus 128k, video → 1080p
  H.264 CRF 22, 10 s max. Then `apply --kit` can point at the mirror after renaming files to `<driveId>.<ext>`
  (or fetch by id as above).

## Checks
- `node scripts/tools/stylekit.mjs selftest` runs the whole pipeline with generated stand-ins (no licensed files).
- New look or new pick: add it to `looks.json` with a `tested` note after viewing a before/after frame.
