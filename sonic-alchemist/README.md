# The Sonic Alchemist — Master Teacher's 0-to-Hero Composing & Performance Companion

Offline Android app (and a single-file web app) that teaches composing and performing in 8 chapters, built like Velvet & Strings: vanilla HTML/CSS/JS wrapped with Capacitor 7.

**Install on a phone:** copy `dist/sonic-alchemist-debug.apk` to an Android phone (Android 6.0+), open it and allow "Install unknown apps". It's a debug build signed with a debug key, so Android may warn that it's from an unknown developer.

**Use in a browser:** open `www/index.html` directly. It's one file with no network access.

![Phone view](screenshots/phone-harmonic-map.png)

## Chapters
1. **Ear, Body & Brain:** tension/release demos, verse vs. chorus lift, a band frequency map you can tap to hear (mud-zone overlay), the authenticity filter.
2. **Pulse, Pocket & Drums Lab:** 16-step, 6-lane sequencer, 5 genre grooves, swing, 8ths/16ths/triplets, 40–260 BPM, tap tempo, Mute-Bar Trainer (3+1, 2+2), arrangement lift demo.
3. **Harmonic Map:** 12 roots × 8 scales/modes, chord deck with Roman numerals and functions, 4–8 bar progression looped over the groove, send to the Song Map.
4. **Piano & Keys Studio:** C2–B4 keyboard with glissando and sustain, 3 sounds, 6 voicings with left/right-hand notes, anti-mud check.
5. **Guitar & Bass Fretboard Lab:** frets 0–15, 6 standard tunings plus 4 extended/heavy ones, note names or scale degrees, sing-and-play coach.
6. **Vocals:** microphone tuner (A4 = 440/432/442), reference plucks, 12-minute warm-up with a glide tone, lyric syllable and vowel analyzer.
7. **Recipes & Song Map:** 5 five-instrument genre recipes ("Load Recipe into Studio"), song map with total bars, runtime and first-chorus time.
8. **0-to-Hero Gate:** 6 stages with PASS/FAIL rubrics, the 6-point readiness gate, progress bar, reset.

Every chapter has a "Common Student Trap → Instant Fix" box.

## Phone extras
Microphone permission for the tuner, native keep-awake (`@capacitor-community/keep-awake`), Export JSON through the Android share sheet, Android back button moves to the previous chapter, saves when the app goes to the background, edge-to-edge dark theme, generated icon and splash.

## Build & test
Needs Node 18+, JDK 17+ and Android SDK platform 35 (`ANDROID_HOME`).
```bash
npm install
npm test                 # Playwright smoke test (browser + phone with a fake native bridge)
npm run icons            # regenerate icons/splash from assets/
npx cap sync android
cd android && ./gradlew assembleDebug   # -> android/app/build/outputs/apk/debug/app-debug.apk
```
