# The Sonic Alchemist: full QA of v2.0 and the v2.1 upgrade

Date: 23 December 2026 · Build tested: v2.0.0 (commit 23ee1b7) · Upgrade shipped: v2.1.0

## 1. How it was tested

Five review roles, each with its own pass:

| Role | What they did | Tool |
|---|---|---|
| QA engineer | Pressed, typed into and changed every control on every screen, 3 rounds in a different random order each round, on 6 screen sizes (Galaxy Fold cover 280 px, iPhone SE, Pixel 7, phone landscape, tablet, desktop) and all 3 themes | `scripts/qa-full.cjs` |
| Music teacher | Known-answer checks: chord qualities and Roman numerals in 8 scales × 12 keys, note spelling, every voicing, every tuning label, song-map maths, syllable and vowel analysis | `scripts/music-audit.cjs` |
| Audio engineer | Metronome timing on a phone-speed CPU, timer stalls, output level of every instrument, clipping, tuner accuracy from bass B0 (30.9 Hz) to soprano C6 (1046 Hz), using fake microphones | `scripts/music-audit.cjs` |
| Mobile engineer | Android back button, share sheet, keep-awake, sideways scrolling, controls hidden under the fixed bars, touch-target sizes, memory after use, start-up speed at 6× CPU slowdown | `scripts/qa-full.cjs`, `scripts/perf-test.cjs` |
| Working musician | Used it as a rehearsal tool and listed what a gigging player reaches for that was missing | review below |

## 2. What the tests found in v2.0

Final numbers for v2.1: 19,497 actions on 432 screen visits, 0 findings; 40 of 40 music checks passed; speed budget passed.

| # | Severity | Finding in v2.0 | How it was found | v2.1 fix |
|---|---|---|---|---|
| 1 | Crash | Importing a backup with an unknown scale, root or tuning name crashed the Keys and Fretboard screens | Hostile-import flow, QA round 1 | Every table-based value is checked on load and import (`sanitizeState`) |
| 2 | Wrong music | 17 of 84 keys were spelled wrong: Eb minor showed B instead of Cb, F# major showed F instead of E# | Spelling check, one letter per degree | Letter-based spelling, octave follows the letter (Cb4 is the B3 key) |
| 3 | Wrong music | Spread voicing went above the keyboard (up to F6) | Range check on 2,016 voicings | Whole right hand moves down an octave; inversions stay intact |
| 4 | Wrong answers | Syllable counter was right on only 68% of tricky song words ("beautiful" = 4, "idea" = 2) | 60-word known-answer list | CMU Pronouncing Dictionary (122,000 words) in a worker: 100% on the list (words with two common pronunciations accept either). Better fallback rules for unknown words (89% on the full dictionary) |
| 5 | Audio glitch | After a timer stall (busy screen, app switch) the groove fired a burst of stale hits | Simulated 1.2 s stall | Scheduler re-anchors just ahead of now: 0 stale hits |
| 6 | Mix | Instruments differed by 10 dB: guitar and bass plucks were much quieter than the electric piano | Level meter on the master bus | Per-instrument gain: chords and plucks now within 3.5 dB, nothing clips |
| 7 | Layout | One very long word or pasted link in the lyrics stretched the page 25,000 px sideways | Random text input | Lyric lines wrap anywhere |
| 8 | Phone | A text box left focused on the previous screen swallowed the next Android back press | Back-button flow | Switching screens clears stale focus |
| 9 | Layout | Song Map timeline labels overlapped ("ChcChorus") and section times wrapped | Screenshot review | Short labels on narrow sections (V1, Pre, C1), times don't wrap |
| 10 | Layout | Play-bar info shrank to an 8 px target on the 280 px Fold cover screen | Touch-target check | Hidden below 330 px wide |
| 11 | Clarity | The tuner named notes in the key you were working in (B could show as Cb) | Spelling review | Tuner and reference buttons always use neutral names |

What was already right: the tuner read every test note to within 0 cents, including detuned A4 (+23 and −12 cents); the metronome scheduled every hit ahead of time at 180 BPM sixteenths on a slow CPU; chord qualities, Roman numerals, tunings and runtime maths were all correct; memory stayed flat at about 3 MB across all rounds.

## 3. The review team's questions and answers

**Q: What does a gigging musician open an app like this for most?** A metronome, a tuner, a way to hear themselves, and the setlist. v2.0 had the tuner; the groove was not a real metronome (4/4 only, no accents, no speed trainer); there was no recorder and only one song at a time. All four are in v2.1.

**Q: Why not just extend the drum sequencer into the metronome?** A drummer's groove and a practice click do different jobs. The metronome needs any meter (2/4 to 12/8, 5/4, 7/8), per-beat accents including silent beats, subdivisions and a speed trainer. It shares the tempo and the audio engine with the groove; starting one stops the other.

**Q: Where do recordings live, and do they leave the phone?** In the app's own database (IndexedDB) on the device. Nothing is uploaded. Share sends a single take through the Android share sheet.

**Q: Ear training: which drills first?** Intervals (with the song-reference trick in the Trap → Fix box) and chord qualities, three levels each, scored with a streak. That covers what a band musician needs for hearing changes and singing harmonies.

**Q: How big did the app get?** The web page grew from 218 KB to 269 KB. The pronouncing dictionary (1 MB, about 390 KB compressed) loads only when the lyric analyser is used, in a background worker. Start-up stays inside the 800 ms budget at 6× CPU slowdown.

**Q: Licences?** CMU Pronouncing Dictionary: BSD-style, notice included. A popular word-frequency list was rejected because its licence does not allow redistribution.

## 4. What v2.1 adds (Studio, 4 new tools)

- **Metronome:** 8 meter presets and any 1–12 beats in /4 or /8; tap any beat to cycle accent → normal → soft → silent; subdivisions; three click sounds; 1-bar count-in; Speed Trainer (start, target, +BPM every N bars, live status); beat-1 flash and optional beat-1 vibration.
- **Recorder:** one big record button, live input meter, optional groove and count-in, waveform for every take (tap to jump), rename, share or download, delete. Takes survive restarts.
- **Ear Trainer:** intervals (up, down or together) and chord qualities at 3 levels, instant feedback, streak and best streak, accuracy shown on Progress.
- **My Songs & Setlist:** save the whole song (tempo, key, progression, groove, song map, lyrics, voicing, tuning, metronome), load, overwrite, reorder, delete. **Stage mode:** big type for the gig, key, tempo, length and section list, previous/next song, count-in, screen kept awake.

## 5. Next (v2.2 backlog, ranked by the team)

1. Romanian lesson text (menus are already translated).
2. Chord diagrams for guitar and bass on top of the fretboard.
3. Loop a section of a recording and slow it down without changing pitch.
4. MIDI and WAV export of a progression with the groove.
5. Capacitor 8/9 upgrade (Android framework).
