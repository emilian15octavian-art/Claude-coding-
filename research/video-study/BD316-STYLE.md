# Bleeding Debts 316: video style fingerprint (measured 9 Dec 2026 from the 4 official videos)

Source: DIP's Drive masters (Cornucopium, Killer Maze, Gray Gats Be, InsurREXtion (MANIA)), all 1350×1080 (5:4),
24-25 fps. Measured with `scripts/video/study-videos.sh` (ffmpeg scene detection at 0.2 + librosa beat tracking);
looked at with crv contact sheets. Frames and audio stay local (git-ignored); only these notes and the JSON stats are kept.

## Numbers
| Video | Length | Tempo | Cuts/min (scene 0.2) | Cuts @0.3 | Median shot | Cuts on beat |
|---|---|---|---|---|---|---|
| Cornucopium | 2:05 | ~99 BPM | 16.3 | 25 total | 2.1 s | 38 % |
| Killer Maze | 3:09 | ~162 BPM | 20.6 | 53 total | 2.1 s | 45 % |
| Gray Gats Be | 4:02 | ~86 BPM | 24.6 | 79 total | 0.9 s | 32 % |
| InsurREXtion (MANIA) | 4:22 | ~118 BPM | 50.4 | 126 total | 0.5 s | 39 % |
Tempo is librosa's estimate (can double/halve on metal). Cut counts depend on the threshold; both are given.

## What is on screen (contact sheets)
- **Performance-led:** D.I.P. alone, handheld, lip-sync with a mic; close-ups and mid shots; gloves, shades, cap/bandana.
- **Grade per song (the strongest signature):** Cornucopium = night street, magenta/purple low-key, posterised "photocopy"
  threshold effect and big motion-blur/zoom smears; Killer Maze = rooftop of Romanian apartment blocks, cold teal/cyan
  with orange accents, shallow focus, a torn black flag silhouette as a symbolic cutaway; Gray Gats Be = night, harsh
  on-camera light, white graffiti wall, red-and-white barrier, deep blacks; InsurREXtion = low angles against trees and
  sky, colour-cycling grades (teal / magenta-yellow / maroon) that switch with the cuts, black flash frames.
- **Type:** lyric subtitles in small yellow italic sans, bottom centre; title card lowercase "bleeding debts316 / <title>"
  in yellow or lime, right side. Note: the Cornucopium card reads "cornocopium" (site and release say Cornucopium).
- **Places:** Romanian city at night, apartment-block rooftops, graffiti walls, park trees: real, local, unpolished.

## Rules for new BD316 videos (keep the identity, fix the gaps)
1. One bold grade per song, switched hard on the hook (InsurREXtion style); keep blacks deep.
2. Cut rhythm by section: verses ~2 s shots, hook ~0.5 s shots; lock **≥ 60 %** of hook cuts to the beat (today 32-45 %:
   the biggest measurable upgrade).
3. Keep the yellow italic lyric subtitles and the lowercase title card (consistent with the brand; check spelling).
4. One symbolic cutaway per chorus (the torn flag = the template), from the bd316-storytelling references (Hurt, Formation).
5. Story/faceless videos use the same grades on the game sprites, so the animated and live worlds match.
