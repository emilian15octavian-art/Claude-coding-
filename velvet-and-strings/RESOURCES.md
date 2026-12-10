# Open-source resources for Velvet & Strings Studio

Researched for v5 (licenses checked on the npm registry / project READMEs, December 2026).

## Bundled in the app

| Project | License | Used for |
|---|---|---|
| [gleitz/midi-js-soundfonts](https://github.com/gleitz/midi-js-soundfonts) — FluidR3_GM by Frank Wen | CC BY 3.0 | 16 sampled instruments in `www/sounds/` (every 3rd semitone, extracted by `scripts/extract-soundbank.py`). Attribution in About and `www/vendor/THIRD_PARTY_NOTICES.txt`. |
| [pitchy](https://github.com/ianprime0509/pitchy) (+ [fft.js](https://github.com/indutny/fft.js)) | MIT | McLeod pitch method with a clarity score for the tuners; bundled as `www/vendor/pitchy.min.js` with esbuild. |

## Good candidates for later

| Project | License | Why |
|---|---|---|
| MusyngKite / FatBoy soundfonts (same gleitz repo) | CC BY-SA 3.0 | Higher-quality samples; share-alike terms apply to the sound files. |
| [Tone.js](https://github.com/Tonejs/Tone.js) | MIT | Ready-made effects (chorus, phaser, ping-pong delay) and transport if the engine ever outgrows the custom scheduler. |
| [smplr](https://github.com/danigb/smplr) | MIT | Sampler + drum-machine loaders; reference design for velocity layers. |
| [tonal](https://github.com/tonaljs/tonal) / `@tonaljs/chord-detect` | MIT | Chord detection from note sets — basis for "detect the chord I'm playing". |
| [midi-writer-js](https://github.com/grimmdude/MidiWriterJS) | MIT | Alternative MIDI writer (the app has its own). |

## Checked and avoided (license would restrict the app)

| Project | License |
|---|---|
| WebAudioFont (surikov) | GPL-3.0-or-later |
| pitchfinder | GPL v3 |
| Essentia.js | AGPL-3.0 |

## MCP servers that help *develop* the app

MCP servers connect AI assistants to tools; they don't run inside the Android app itself.

- **GBOX Android MCP** — <https://theresanaiforthat.com/mcp/gbox-android/> — starts cloud or local Android devices, installs APKs, taps/swipes and takes screenshots. This would close the biggest testing gap (no emulator in the build environment). Needs a GBOX account and key; add it in your Claude connector settings if you want it.
- **Playwright MCP** — already available in this Claude environment; used for browser-based UI checks.
- **Sonar ASO MCP** — <https://theresanaiforthat.com/mcp/sonar-aso/> — Google Play keyword and competitor research, useful when publishing to the Play Store.

No music-specific MCP servers were found in the catalog.
