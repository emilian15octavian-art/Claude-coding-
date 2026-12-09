# Admin editing overhaul: CapCut-style studio, Lyric Studio, gallery, 11 music templates (DIP, 9 Dec 2026)

Owner: session_017gMmfEYS8ZwasbREmFsZfm (admin UI). Engine owner: site session (VID core,
`docs/plans/timeline-schema.md`). DIP's decisions (9 Dec): **rebuild in place** on `/admin/` (no separate page) and
**templates first**. Every editing surface reads/writes the timeline-schema document; nothing invents fields without
asking the VID owner.

## Baseline (measured 9 Dec, `node scripts/tools/admin-shots.mjs`, real worker on simulated storage)
Phone 390×844: page 20,448 px tall, 175 of 350 controls under 44 px, no sideways overflow. Desktop 1440×900: 15,228 px.
Editors today: Hook Reel studio (`reel.js`, ffmpeg.wasm, even cuts, lyric lines by hand-typed seconds), Photo & Video Lab
(`lab.js`, grade + LUT + upscale), Clipper (`/tools/clipper`, moments + word captions), brand stamp (`brand.js`).
Media store: KV via `/api/fans/admin/studio-media` (R2 needs a binding + DIP's OK).

## Hard rules
Free only (ffmpeg.wasm, WebCodecs/Mediabunny, WebAudio; no paid editors) · hash-based CSP (no inline style strings)
· lyrics only from `content-lyrics/` · brand signature logo stays on every export (band rule; "watermark-free" = no
third-party watermark) · posting only through the site hive Studio queue after DIP has seen the item · personalities
below are pacing/energy references, never likeness, voice or footage · touch targets ≥ 44 px, no sideways scroll at
375 px · every slice: `npm run check` 23/23 + `npm run hive:sim` before push.

## Slices (templates first)
- **AS-0** Benchmarks: `scripts/tools/admin-shots.mjs` reports page height, small targets, overflow per viewport
  (375×812, 390×844, 1440×900); export-time benchmark per template once AS-3 lands. Before/after in this file.
- **AS-1** Phone-first shell in place: every admin control ≥ 44 px; editor sections become collapsible cards with a
  sticky bottom studio dock on phones (Gallery · Templates · Reel · Lyrics · Lab · Export), safe-area aware; target
  0 small targets in editor sections, phone page height −40 %.
- **AS-2** Gallery manager (`public/admin/gallery.js`): local library in IndexedDB (nothing uploaded until export or
  queue): multi-select, albums/tags, pin reusable assets (stems, performance clips, covers, promo photos), instant
  preview, aspect grid check (9:16 / 1:1 / 4:5 / 16:9 safe zones); hands a selection to Templates / Reel / Lab.
- **AS-3** Template engine (`public/admin/templates.js` + pure `templates-core.mjs` with node tests): 11 recipes
  (below) → timeline-schema document (`metadata.bd316.template`) → preview → render through the Reel engine →
  Download / Studio queue. A/B generator = same audio, 3 treatments. Uses BD316-STYLE.md: ~2 s verse shots,
  ~0.5 s hook shots, ≥ 60 % of hook cuts on the beat, one grade per song, yellow italic lyric subs.
- **AS-4** Lyric Studio (in the Reel section): waveform from WebAudio peaks, play + tap-to-time per line/word,
  ±50 ms nudge, karaoke wipe / bounce / pop / typewriter kinetics, `.lrc` / `.srt` import + export, burned-in render.
- **AS-5** Timeline + pro polish: multi-track edit over the document (V1/V2/T1/A1), speed ramps, beat-synced
  zoom/shake/flash, LUT looks (Lab's lut3d), ducking + −14 LUFS, smart reframe with safe-zone guides.
- **AS-6** Merge Clipper/Lab entry points into the studio flow; A-UX2 nav regroup; SB shorts batch studio.
- **AS-7** End-to-end: Playwright at 375×812 / 390×844 / 1440×900, gallery batches, long lyric tracks, every template
  to an exported MP4; memory/media cleanup; before/after benchmarks.

## The 11 templates (slots: hook start, lyrics, beats, cover, gallery clips)
1 Hook-first riff/chorus drop (0:00 hook, zoom/cut on beat) · 2 Kinetic lyric spotlight · 3 Studio/practice raw cut
(session notes, timecode) · 4 Story → drop teaser · 5 Split-screen vocal/instrument · 6 Lyric card carousel + square
cover promo (images) · 7 Open-verse/duet/jam prompt · 8 Live clip & crowd energy · 9 Multi-angle A/B variant generator
· 10 Release countdown/drop announcement · 11 Riff/bass groove breakdown (timecode markers).

## Personality references (pacing and craft only)
Stage command (Dickinson, Halford, Axl Rose, Ann Wilson, Led Zeppelin, Aerosmith) → hold the wide shot on the big note,
cut on the drum fill. Raw alternative (Cobain, Staley, Vedder, Buckley) → longer unpolished takes, grain, fewer effects.
Hook architecture (Michael Jackson, Madonna, Elvis, Orbison, Chris Isaak, The Beatles) → hook in the first second,
clean silhouette framing, one strong visual idea per section.
