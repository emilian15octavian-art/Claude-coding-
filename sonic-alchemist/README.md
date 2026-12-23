# The Sonic Alchemist — Master Teacher's 0-to-Hero Composing & Performance Companion

Offline Android app (and an offline web app) that teaches composing and performing in 8 chapters, wrapped with Capacitor 7 like Velvet & Strings. **Version 2.1.0.**

**Install on a phone (Android 6.0+):** download `dist/sonic-alchemist-v2.1.0.apk`, open it and allow "Install unknown apps". Every version is signed with the same key, so it installs **as an update** over v1 or v2.0 and keeps your progress (v1 saves are moved into v2 on first launch). Play Protect may say "unknown app" because the app isn't on the Play Store: tap "Install anyway".

Release signing certificate SHA-256: `a82526841711bfea7289b6380b5da4d3551c2e577fefb6e18aa402865198c84a`

**Use in a browser:** serve `www/` from any local web server (for example `npx http-server www`) so the instrument samples can load. Opening `www/index.html` as a file also works, with synth sounds instead of samples.

![Today screen](screenshots/phone-today.png)

## What's new in v2.1
Tested like a professional QA team first (19,497 actions on 6 screen sizes, 40 music checks, tuner accuracy from B0 to C6): full report in [`docs/plans/sonic-alchemist-v2.1-qa.md`](../docs/plans/sonic-alchemist-v2.1-qa.md).
- **Four new Studio tools:** Metronome (any meter, per-beat accents and silent beats, subdivisions, count-in, Speed Trainer), Recorder (takes with waveforms, groove and count-in, share), Ear Trainer (intervals and chord qualities, 3 levels, streaks), My Songs & Setlist with **Stage mode** for gigs.
- **Correct note spelling in every key** (Eb minor has Cb, F# major has E#), voicings kept on the keyboard, tuner names always neutral.
- **Lyrics:** syllables and vowels from the CMU Pronouncing Dictionary (122,000 words), loaded in a background worker.
- **Fixes:** hostile or old backups can no longer break a screen, no burst of stale drum hits after the phone stalls, instruments balanced within 3.5 dB, long words no longer stretch the page, Android back always works after typing.

## What's new in v2
- **Five tabs at the bottom (side rail on tablets):** Today, Learn, Studio, Tune, Progress.
- **Today:** a guided 10/20/30-minute session built from your setup (warm-up, tuning, Mute-Bar drill, next lesson, a "make" task for your stage), plus streak, minutes today/this week and a 7-day chart.
- **First-run setup:** what you play, your level, voice range (sets the warm-up glide), goal and daily minutes.
- **Learn:** the 8 chapters as a path. Trap → Fix boxes are a tap-to-reveal quiz, and each chapter has a "finished" button.
- **Studio:** every tool full-screen (Groove, Harmony, Keys, Fretboard, Lyrics, Song Map, Genre Recipes). A **play bar** stays docked above the tabs: play/stop, BPM −/+, tap tempo, beat lights, bar counter.
- **Phone layouts:** the drum grid turns into vertical lanes with big cells, the keyboard shows one octave with octave buttons, the fretboard shows a 6-fret window you swipe or slide. Turn the phone sideways for the full instruments. Left-handed fretboard option.
- **Real instrument sound:** sampled grand piano, electric piano, warm pad, acoustic steel and clean electric guitar, finger bass (FluidR3 GM, CC BY 3.0). They load in the background after the first tap, and the synth covers until they're ready.
- **Tuner:** pitch detection runs in a background worker (pitchy, McLeod method), with a pitch trail graph and a vibration when you hold a note in tune.
- **Progress:** measured practice (minutes by skill, streaks, silent bars survived, notes held in tune, warm-ups finished), the 0-to-Hero gate and settings.
- **Settings:** English / Română (menus, Today and Progress; lesson text is still English), Studio dark / Stage (big type, pure black) / Daylight themes, guitar sound, haptics, beat-1 vibration, keep screen on, export/import.
- **Storage:** IndexedDB, with a localStorage copy saved whenever the app closes.

## Chapters
1. **Ear, Body & Brain:** tension/release demos, verse vs. chorus lift, a band frequency map you can tap to hear, the authenticity filter.
2. **Pulse, Pocket & Drums Lab:** 16-step, 6-lane sequencer, 5 genre grooves, swing, 8ths/16ths/triplets, 40–260 BPM, tap tempo, Mute-Bar Trainer (3+1, 2+2), arrangement lift demo.
3. **Harmonic Map:** 12 roots × 8 scales/modes, chord deck with Roman numerals and functions, 4–8 bar progression looped over the groove, send to the Song Map.
4. **Piano & Keys Studio:** C2–B4 keyboard with glissando and sustain, 4 sounds, 6 voicings with left/right-hand notes, anti-mud check.
5. **Guitar & Bass Fretboard Lab:** frets 0–15, 6 standard tunings plus 4 extended/heavy ones, note names or scale degrees, sing-and-play coach.
6. **Vocals:** microphone tuner (A4 = 440/432/442), reference plucks, 12-minute warm-up with a glide tone, lyric syllable and vowel analyzer.
7. **Recipes & Song Map:** 5 five-instrument genre recipes ("Load Recipe into Studio"), song map with total bars, runtime and first-chorus time.
8. **0-to-Hero Gate:** 6 stages with PASS/FAIL rubrics, the 6-point readiness gate, progress bar, reset.

## Source layout
The app is edited in `src/` and built into `www/index.html` (one offline file) by `scripts/build.mjs` (esbuild):
- `src/index.html`: markup, with `/*@CSS*/` and `/*@JS*/` markers.
- `src/css/*.css`: base styles, the v2 shell, themes (joined in file-name order).
- `src/js/*.js`: core + audio engine, i18n, sampler, one file per chapter, the shell (router, Today, Progress, onboarding, play bar), boot. These run as one script in file-name order.
- `src/workers/pitch.js`: the tuner worker (inlines `src/vendor/pitchy.min.js`). `src/workers/words.js`: pronouncing-dictionary lookups.
- `src/js/92-kit.js` + `src/css/40-kit.css`: Metronome, Recorder, Ear Trainer, My Songs and Stage mode (v2.1).
- `www/data/words.txt`: built from the CMU Pronouncing Dictionary by `scripts/build-dict.mjs`.
- `www/sounds/`: sample bank (`manifest.json` + MP3s). `www/THIRD_PARTY_NOTICES.txt`: licences.

## Build & test
Needs Node 18+, JDK 17+ and Android SDK platform 35 (`ANDROID_HOME`).
```bash
npm install
npm test                 # build + smoke test (desktop + phone, fake native bridge, fake 440 Hz mic, v1 migration) + Kit test
npm run perf             # performance budgets on a Pixel 7 with the CPU slowed 6x
npm run audit            # music correctness: theory, spelling, voicings, tunings, syllables, timing, levels, tuner B0-C6
npm run qa               # 3-round sweep of every control on 6 screen sizes and 3 themes (about 4 minutes)
npm run build:apk        # debug APK
SONIC_KEYSTORE_PROPERTIES=/path/to/keystore.properties npm run build:release   # signed release
```
Updates must be signed with the same release key (`sonic-alchemist-release.jks`, kept by the owner, never committed). Raise `versionCode` in `android/app/build.gradle` for every release (v2.0.0 = 2, v2.1.0 = 3).

## Performance (Pixel 7 emulation, CPU 6× slower)
| | v1.0.0 | v2.0.0 | v2.1.0 |
|---|---|---|---|
| Start to interactive | 1232 ms load, freezes up to 297 ms | 537 ms, longest task 90 ms | 680–750 ms, longest task 120–150 ms (budget 800 / 250) |
| Tuner running | 55–77 ms freezes several times a second | no long tasks | no long tasks |
| Ticking a curriculum box | 175 ms | 19 ms | 30 ms |
| Lyric analysis | 164 ms | 18 ms | 29 ms |
| First open of a tool | (all built at start) | 79 ms worst | 121 ms worst |

Timings vary with the machine running the test: on the machine used for the v2.1 run, v2.0.0 started in 676 ms, so the four new tools cost up to about 70 ms at start.

## Phone compatibility
- Android 6.0 (API 23) to Android 15 (API 35). v1 + v2 APK signatures, 16 KB page aligned, no native libraries, not debuggable.
- No sideways page scrolling on any screen at phone width (checked by the smoke test on a Pixel 7; v1 was also checked at 280–1280 px).
- Dark status and navigation bars. Audio, drums and the tuner stop when the app goes to the background.
- The bottom bars hide while you type, so the on-screen keyboard has room.
