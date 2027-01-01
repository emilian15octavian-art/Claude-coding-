# Velvet & Strings Studio 5.1 — Songwriting, Vocal & Live Readiness

Offline Android app for writing, studying, rehearsing and performing songs. Vanilla HTML/CSS/JS wrapped with Capacitor 7.

**Install:** copy `dist/velvet-and-strings-debug.apk` to an Android phone (Android 6.0+), open it, allow "Install unknown apps". It installs over earlier versions and migrates your songs (v3 section names become "Bridge / Breakdown" and "Final Chorus").

| Styles | Studio | Chord editor | Write | Learn | Library |
|---|---|---|---|---|---|
| ![](screenshots/styles.png) | ![](screenshots/studio.png) | ![](screenshots/chord-editor.png) | ![](screenshots/write.png) | ![](screenshots/learn.png) | ![](screenshots/library.png) |

## New in 5.1 — finishing tools & free resources
| Free resources | Finishing | Four elements | Catalog |
|---|---|---|---|
| ![](screenshots/resources.png) | ![](screenshots/finish.png) | ![](screenshots/elements.png) | ![](screenshots/catalog.png) |

- **Free-resources hub** (Learn ▸ Guide): songwriting educator Andrea Stolpe's free assessment, video course, guides and articles, linked (opens in the browser; some need an email signup). Her material is not copied into the app.
- Original tools inspired by ideas in her free articles, each credited with a link:
  - **Stuck? Find the element** — words, melody, chords or groove: a focused 10–15 minute drill that opens the right tool (e.g. loops the section at 75% tempo).
  - **What does "done" mean** per song (practice, live set, pitch, signature song, release, co-write), **Call it done**, **Let it be practice**, and a **Finish by** deadline.
  - **Gold & wood** — star the sections you love; the app nudges you to finish the rest good-enough.
  - **Read my catalog** (Library) — what repeats across your songs: keys, tempos, progressions, opening chords, favourite words, rhyme sounds, second-verse habits; plus **Take one back** (an older near-miss to fix one thing in).
  - **Where do your songs start?** — words, melody, chords or groove first, routed to the right tool.

## Added in 5.0 — mini-DAW & sound banks
![](screenshots/mixer.png)

- **16 sampled instruments** (offline, 5.9 MB): grand piano, electric piano, drawbar organ, nylon / steel / clean electric guitar, string ensemble, solo violin, cello, finger bass, choir aahs, warm pad, saw lead, brass section, harmonica, whistle — FluidR3 GM, CC BY 3.0.
- **New synths**: FM electric piano, supersaw pad, analog bass; **5 drum kits**: Classic, Acoustic, Brush, 808 Machine, Electro/909.
- **Mixer**: 6 tracks (Chords, Pad/Strings, Bass, Drums, Lead, Harmony) with instrument, volume, pan, reverb send, mute and solo; master 3-band EQ, compressor + limiter and Room / Plate / Hall / Cathedral spaces. Saved per song.
- **10 sound packs** in one tap (Orchestral Ballad, Acoustic Duo, Nylon Serenade, Gospel & Soul, Rock Ballad, Synthwave Night, Dark Electro, Blues Room, Jazz Club, Classic Synth). New songs pick a pack that suits their style; older songs keep the classic sound.
- **WAV bounce** of the song or a section, faster than real time (OfflineAudioContext); solo a track to export a stem. MIDI export now uses the mixer's General MIDI instruments.
- **Tuner** upgraded to the pitchy (McLeod) detector with noise rejection.
- See [RESOURCES.md](RESOURCES.md) for the open-source projects and MCP servers researched for the app.

## Added in 4.0 — Live tab
| Readiness | Groove | Song map | Foldable split view |
|---|---|---|---|
| ![](screenshots/live-readiness.png) | ![](screenshots/live-groove.png) | ![](screenshots/live-song-map.png) | ![](screenshots/fold-live.png) |

- **Readiness checklist**: 3 categories / 6 checks with sublines, overall `x / 6 Ready` bar, per-category counts, hide-completed filter, Reset All with confirmation. Stored under `velvet_readiness_v4` (old or corrupt data is ignored, never crashes).
- **Chromatic & vocal tuner**: autocorrelation pitch detection (down to C1 for 6-string bass), note/octave/Hz/cents needle, pitch trail, A4 reference 432 / 440 / 442 Hz (retunes the whole synth). Reference plucker presets: Drop C1 (6-string bass), Standard D, Standard B, Drop D, Standard E, with repeat pluck.
- **12-minute zero-strain warm-up**: 4 × 3-minute phases (Lip Trills / Straw SOVT, Forward Mask Hum "NG-AH", Octave Bridge Glide with synthesized glide tone, Open Vowel Peak Placement); finishing ticks readiness check 4.
- **Groove & vocal coordination engine**: sample-accurate lookahead scheduler, BPM 40–240, 4/4 3/4 5/4 6/8 7/8, tap tempo, beat LEDs with beat-1 accent, Heavy Rock/Metal, Half-Time Breakdown and Precision Woodblock kits, **Mute-Bar Trainer** (3 + 1, 2 + 2).
- **Harmony & chorus-lift builder**: root + Natural Minor/Aeolian, Phrygian, Phrygian Dominant, Dorian, Harmonic Minor, Major/Ionian; scale degrees, diatonic triads/7ths with playable voicings, lift and arrangement guidance; send the signature loop to a section.
- **Song map**: section types incl. Bridge / Breakdown and Final Chorus, bar counts, ↑/↓, live total bars + duration (mm:ss) synced to the groove BPM/meter, 6 genre presets, JSON session export.
- **Lyric syllable & peak-vowel analyzer**: syllables per line, open AH/OH/EH vs closed EE/OO end vowels with modification tips (also as coloured dots beside lyrics in Write).
- **Room & mix spectrum**: real-time FFT with live dB for Low End (40–250 Hz), Vocal Mids (800 Hz–3.5 kHz) and Air/Edge (4–12 kHz) plus balance hints.
- **Awake: ON/OFF** screen wake-lock toggle; high-contrast stage palette (`#0b090e` / `#14111a` / `#eab95c` / `#38d3ad` / `#e04f5f`); single column under 600 px and an automatic two-column workspace on unfolded foldables and tablets (pure CSS — audio and timers keep running).

## Compose
- **Editable chords for every section**: palette of in-key chords, sevenths, borrowed colour and secondary dominants; any root × 21 qualities, slash bass, ½–4 bar lengths; undo for everything.
- **Progression library**: 24 named patterns (pop axis, doo-wop, Andalusian, 12-bar blues, ii–V–I, line cliché, Canon…) with example song titles (no lyrics).
- **Song forms**: pop, ballad build, 32-bar AABA, 12-bar blues, folk strophic, quick sketch. Per-section key changes (truck-driver lift), repeats ×1–4, intensity.
- **Melody generator** per section (seeded, chord-tone aware, call-and-response phrasing) sung by the lead voice, with harmony/choir under it; solos play a generated guitar line.
- **Twists**: heartbreak iv, Dorian IV, relative swap, secondary dominants.
- **Sound**: Karplus-Strong plucked/strummed guitar, 6 grooves (arpeggio, strum, pad, 6/8, boom-chicka, blues shuffle), 5 drum styles, swing, count-in, click, tap tempo.
- **26 artist archetypes** in 6 categories; open one to start a new song or apply its sound.

## Write
Lyrics per section with **syllable counts and live rhyme-scheme letters**, section-specific tips, rhyme bank (18 families), imagery prompts per category, Stage view (big text, auto-scroll, keep-awake).

## Learn
- **Path**: 8 guitar levels from first chords to jazz voicings; tasks complete themselves (drill scores, 4-loop play-alongs, fretboard quiz, voicing exploration, scales).
- **Fretboard**: chord tones or 10 scales across 15 frets, note/interval labels, left-handed view, note-naming quiz.
- **Trainer**: one-minute chord changes with best scores, speed trainer (auto tempo ramp), practice log.
- **Ear training**: intervals, chord qualities, progressions. **Quiz**: generated theory questions + music-history trivia.
- **Guide**: 8-chapter composing guide, 13 lyric-writing craft tips, section roles, daily 20-minute workout.

## Library
Weekly song goal (1–100) with streaks, ⚡ Quick Sketch (complete song skeleton in one tap), 🎲 Challenges (constraints auto-applied), statuses (Sketch/Demo/Finished/Practice), tags & search, voice-memo idea inbox (record over a loop), exports: `.txt`, ChordPro, **MIDI**, audio memos, JSON backup/restore, whole songbook as ChordPro.

## Phone
Mic tuner (autocorrelation) + reference tones, guitar & ukulele with tunings/capo, Android back button, haptics, keep-awake, edge-to-edge, durable song mirror in app storage.

## Code
`www/js/theory.js` (chords, Roman numerals, voicing generator, melody, lyrics + peak-vowel helpers) · `live.js` (v4 Live tab) · `www/sounds/` sample bank · `www/vendor/` (pitchy) · `composer.js` (section generators, song → event timeline) · `export.js` (MIDI/ChordPro) · `audio.js` (synth, scheduler, tuner, recorder) · `data.js` (content) · `store.js` · `app.js` · `learn.js`.

## Build & test
Needs Node 18+, JDK 17+, Android SDK platform 35 (`ANDROID_HOME`).
```bash
npm install
npm test                 # unit tests + end-to-end browser test (Playwright/Chromium)
npx cap sync android
cd android && ./gradlew assembleDebug   # -> android/app/build/outputs/apk/debug/app-debug.apk
```
