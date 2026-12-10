# The Sonic Alchemist — v2 upgrade plan

Status: proposal for DIP · 10 Dec 2026 · current release v1.0.0 (`sonic-alchemist/`)

## 1. Where v1 stands (measured, not guessed)

Measured in Chromium emulating a Pixel 7 with the CPU slowed 6× (a budget Android phone):

| Area | v1 result | Why |
|---|---|---|
| Cold start | 1.2 s to load, long tasks of **175 ms and 297 ms** | All 8 chapters are built at launch: 1,489 elements, 335 buttons |
| Chapter switch | 234 ms, one 52 ms long task | Re-render on show, no caching |
| Tuner running | Long task of **55–77 ms every few frames** | Pitch detection (autocorrelation) runs on the main thread |
| First note per string | 112 ms delay | Karplus-Strong buffer computed on the main thread on demand |
| Typing lyrics | 164 ms freeze | Whole analyzer re-runs and re-renders on every keystroke |
| Ticking a curriculum box | 175 ms | All six stages re-render |
| Core tools on a 412 px phone | Drum grid needs 560 px, keyboard 760 px, fretboard 880 px | Desktop layouts squeezed into a horizontal scroller |
| Sound | Thin synth tones | No sampled instruments |

UX problems a student hits in the first five minutes:
- **It reads like a book, not an app.** Long text pages; the interactive tools sit below the fold.
- **No "what do I do today?".** No onboarding, no daily session, no next step. The curriculum lives in Chapter 8, at the end.
- **Navigation is desktop-shaped.** Eight text tabs at the top, outside thumb reach; the important tools (groove, tuner) are buried in chapters.
- **Tools fight the phone.** Sideways scrolling in the drum grid, keyboard and fretboard; no landscape mode; no haptics; transport controls scroll away.
- **Progress is self-reported.** Ticking boxes, no measured practice (time-on-task, mute-bar accuracy, tuner accuracy).

## 2. Design direction (UI/UX first)

**App shell: five bottom tabs** (thumb zone, 56–64 px tall), replacing the eight top tabs:

| Tab | What lives there |
|---|---|
| **Today** | 10/20/30-minute guided session built from your level: warm-up → groove drill → today's lesson card → song task. Streak and minutes at a glance. |
| **Learn** | The 8 chapters as a path of short lesson cards (one idea per card, "Try it" button inline, 2–3 min each), unlocking stage by stage. The Trap → Fix boxes become quick quizzes. |
| **Studio** | The tools as full-screen workspaces: Groove, Harmony, Keys, Fretboard, Song Map, Lyrics. A persistent **mini transport bar** (play/stop, BPM, bar counter) stays docked above the tabs everywhere. |
| **Tune** | Tuner + reference tones + warm-up, one tap from anywhere (also a quick-action on the app icon). |
| **Progress** | Measured stats (minutes, streak, mute-bar accuracy, cents accuracy), the 0-to-Hero gate, export/import, settings. |

**Phone-native tool layouts**
- **Groove:** vertical lanes on phones (steps run down the screen, 48 px cells), or 8-step pages with swipe; big pulsing beat LED and haptic tick on beat 1; BPM wheel with tap tempo.
- **Keys:** one or two octaves that fill the width, with octave shift buttons and swipe; landscape shows all three. Chord-tone colours kept.
- **Fretboard:** 5-fret window that pans by swipe (pinch to zoom out), position markers, left-handed mirror; landscape shows 0–15.
- **Tuner:** full-screen needle, colour-coded, with a pitch trail graph (tuning by eye over time) and per-string auto-detect.
- **Lyrics:** inline colour marking while typing (no separate result list), syllable count in the margin, tap a red word to see vowel alternatives.

**Feel & polish**
- Motion: 150–250 ms transitions, shared-element card → full-screen tool, respects reduced-motion.
- Haptics on taps, beat 1, tuner "in tune", PASS moments.
- Onboarding in four screens: instrument(s), level, voice range (sets the glide range), goal (write / perform / both).
- Themes: current Studio Dark + a high-contrast **Stage** mode (bigger type) + a light theme for daylight.
- Accessibility: Android font-scale up to 200% without breaking layouts, screen-reader labels on every control, 4.5:1 contrast, no colour-only signals (shapes/labels on root/chord/scale tones).
- Languages: English + Romanian first (DIP's audience), string table ready for more.

## 3. Performance architecture

Targets for a budget phone (6× throttle): **cold start < 800 ms to interactive, no main-thread task > 50 ms during audio, tuner at 30+ fps with zero long tasks, APK < 15 MB.**

1. **Split the single file into modules with a build step** (Vite + esbuild); output stays a fully offline `www/` folder, no CDN.
2. **Render on demand:** only the active screen is in the DOM; tools mount when opened and keep their state in a store.
3. **Lightweight UI layer:** Preact + htm (3 kB, no JSX compile needed) or Lit web components. Avoid a heavy UI kit.
4. **Audio off the main thread:**
   - Tuner: pitchy (McLeod pitch method, MIT, already used in Velvet & Strings) running inside an AudioWorklet or a Web Worker via Comlink.
   - Plucked strings: Karplus-Strong inside an AudioWorklet (no buffer build delay).
   - Scheduler: keep the lookahead scheduler (cwilso pattern), drive the visuals from `requestAnimationFrame` only.
5. **Sampled instruments, lazy-loaded:** reuse Velvet & Strings' offline FluidR3 bank (piano, e-piano, guitars, bass, strings, pad; CC BY 3.0, already in this repo), or smplr. Load an instrument only when it's first used.
6. **Storage:** move from localStorage to IndexedDB (idb-keyval) so recordings, many songs and practice history fit; keep JSON export.
7. **Performance tests in CI:** Playwright with CPU throttling and a long-task observer, failing the build on regressions (extends the current smoke test).

## 4. Feature-by-feature upgrade map (with the open-source projects to use)

Checked 10 Dec 2026 via GitHub search and npm (stars, licence, last push). Only permissive licences are recommended for an app we ship.

| Feature | v2 upgrade | Use | Licence · activity | Notes |
|---|---|---|---|---|
| Music theory (scales, chords, Roman numerals, spelling) | Replace hand-rolled theory with a tested library; adds 100+ scales, chord detection, proper enharmonic spelling | [tonaljs/tonal](https://github.com/tonaljs/tonal) (4.3k★) | MIT · active Dec 2026 | Tree-shakeable modules |
| Instrument sound | Real piano, guitars, bass, strings, pad | Velvet & Strings FluidR3 bank (in repo) or [danigb/smplr](https://github.com/danigb/smplr) | CC BY 3.0 / MIT · active | Bank adds ~6 MB; credit FluidR3 |
| Transport / scheduling (optional) | Sample-accurate transport, swing, loops, automation | [Tonejs/Tone.js](https://github.com/Tonejs/Tone.js) (15k★) | MIT · active | Only if we outgrow our scheduler; adds weight |
| Tuner | Accurate, noise-tolerant, off main thread | [ianprime0509/pitchy](https://github.com/ianprime0509/pitchy) | MIT (npm) · active | Already vendored in Velvet & Strings |
| Notation & tab (new) | Show melodies, riffs, drum patterns as notation/tab | [paulrosen/abcjs](https://github.com/paulrosen/abcjs) (2.4k★) or [0xfe/vexflow](https://github.com/0xfe/vexflow) (4.4k★) | MIT · active | abcjs also plays back and is simpler |
| Chord diagrams (new) | Guitar/bass chord boxes beside the fretboard | [omnibrain/svguitar](https://github.com/omnibrain/svguitar) (0.8k★) | MIT · active | SVG, small |
| Fretboard | Swipeable, zoomable, left-handed | Own SVG renderer, ideas from [moonwave99/fretboard.js](https://github.com/moonwave99/fretboard.js) | no licence file → reference only | [cheap-glitch/fretboarder](https://github.com/cheap-glitch/fretboarder) is MPL-2.0: study, don't copy |
| Syllables & vowels | Accurate syllable counts and real vowel sounds | [words/syllable](https://github.com/words/syllable) + [words/cmu-pronouncing-dictionary](https://github.com/words/cmu-pronouncing-dictionary) | MIT / ISC | CMU dict gives true EE/OO/AH phonemes instead of spelling guesses (lazy-load, ~3 MB) |
| Drum kit sounds | Punchier sampled kits alongside synth | Velvet & Strings kits; [vincentriemer/io-808](https://github.com/vincentriemer/io-808) for 808 synthesis ideas | MIT | |
| Ear training (new) | Intervals, chord quality, progression dictation | Own module (Velvet & Strings has one to reuse) | — | [birdears/birdears](https://github.com/birdears/birdears) is AGPL: ideas only |
| Recording (new) | Record yourself over a loop, compare takes, waveform | MediaRecorder + [naomiaro/waveform-playlist](https://github.com/naomiaro/waveform-playlist) | MIT · active | Huge for the sing-and-play stage |
| Animation | Smooth transitions | [motiondivision/motion](https://github.com/motiondivision/motion) (36k★) | MIT · active | Or plain CSS/View Transitions to stay smaller |
| Gestures | Swipe fretboard/keys, pinch zoom | Pointer events; [pmndrs/use-gesture](https://github.com/pmndrs/use-gesture) vanilla build | MIT | |
| Icons | Clear, consistent icons | [lucide-icons/lucide](https://github.com/lucide-icons/lucide) | ISC | Import only used SVGs |
| Storage | Songs, takes, history | [jakearchibald/idb-keyval](https://github.com/jakearchibald/idb-keyval) or [dexie/Dexie.js](https://github.com/dexie/Dexie.js) | Apache-2.0 | idb-keyval is 600 bytes |
| Workers | Tuner/analyzer off main thread | [GoogleChromeLabs/comlink](https://github.com/GoogleChromeLabs/comlink) | Apache-2.0 | |
| Web build offline | Installable web version too | [vite-pwa/vite-plugin-pwa](https://github.com/vite-pwa/vite-plugin-pwa) + [GoogleChrome/workbox](https://github.com/GoogleChrome/workbox) | MIT | Same code as the APK |
| Accessibility tests | Automated checks in CI | [dequelabs/axe-core](https://github.com/dequelabs/axe-core) | MPL-2.0 (dev tool only) | Not shipped in the app |
| Languages | EN + RO | [i18next/i18next](https://github.com/i18next/i18next) or a tiny own string table | MIT | |
| Native phone features | Haptics, status bar, splash, low-latency taps | `@capacitor/haptics`, `status-bar`, `splash-screen`; [capacitor-community/native-audio](https://github.com/capacitor-community/native-audio) for click/drum one-shots | MIT | |
| Pro low-latency audio (later) | Sub-20 ms drums/metronome on Android | [google/oboe](https://github.com/google/oboe) via a small custom Capacitor plugin | Apache-2.0 · active | Only if WebView latency proves too high on real phones |

**Avoid:** [surikov/webaudiofont](https://github.com/surikov/webaudiofont) (GPL-3.0), gruvw/frettle and birdears (AGPL-3.0), essentia.js (AGPL), [danigb/soundfont-player](https://github.com/danigb/soundfont-player) and shoelace (archived), heavy UI kits (Ionic/Framework7) unless we decide to rebuild the whole app on them.

**Platform:** Capacitor 9.1 is out (we ship 7.6); plugins are now on v9. Upgrade 7 → 8 → 9 as part of v2, following the official guides (https://capacitorjs.com/docs/updating/8-0 and the 9.0 guide), and re-check the new minimum Android version against DIP's phone.

## 5. Roadmap

**v2.0 — "Feels like an app" (shell, speed, sound)**
- Five-tab shell, onboarding, Today screen, mini transport bar, themes, haptics.
- Module build (Vite), render-on-demand, pitchy tuner in a worklet/worker, KS in a worklet.
- Sampled piano/guitar/bass from the Velvet & Strings bank, lazy-loaded.
- Phone-native Groove, Keys and Fretboard layouts plus landscape modes.
- IndexedDB storage with automatic migration of v1 saves.
- Acceptance: all section 3 targets hit in the throttled CI test; no sideways scrolling at 280–1280 px; v1 data migrates; release APK signed with the existing v1 key (installs as an update).

**v2.1 — "Measured practice"**
- Practice engine: timed sessions, streaks, minutes per skill.
- Auto-scored Mute-Bar test (tap or mic onset detection), tuner accuracy score, warm-up completion.
- Curriculum PASS from measured results, not self-ticks alone.
- tonal-based theory, CMU-dictionary vowels, EN/RO strings.

**v2.2 — "Make & perform"**
- Record over a loop with waveform + take compare; notation/tab view (abcjs); chord diagrams (svguitar); ear training; MIDI/WAV export (port from Velvet & Strings).
- Optional: Oboe native plugin if real-phone latency tests demand it.

## 6. Decisions for DIP
1. **Rebuild vs. evolve:** recommended: evolve into modules on Preact + htm (keeps all v1 logic, much faster). The alternative is to merge into Velvet & Strings as one app.
2. **App size:** OK to add ~6 MB of sampled instruments (APK ~11–12 MB)?
3. **Languages:** English + Romanian for v2.0?
4. **Distribution:** stay with direct APK downloads, or prepare for Google Play (needs an AAB build, privacy policy, store listing)?
