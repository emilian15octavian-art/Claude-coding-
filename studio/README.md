# BD316 Studio v2.0.0: local AI video, photo and music-video editor

**v2: the app edits on its own.** Open the Android app (or `index.html` in any browser), tap
**AI Director**, pick clips + photos + one song: it edits, previews and exports on the device
(CapCut-style timeline, 482 transitions, 24 looks, 19 text styles, 24 SFX, 10 AI helpers,
templates learned from the official BD316 videos). Source: `public/cut/`; bundle with
`npm run build:web` (writes the git-ignored `public/build/`).

The PC worker below is optional: it adds the Drive LUT/SFX packs, the 100 viral formats, the local
LLM (Ollama), Whisper lyrics, stems and the v1 "PC Pro" editor (`pro.html`). No subscriptions:
FFmpeg + Node 22, optional Python plugins, optional Ollama.

## Start it (PC)

```bash
node studio/server.mjs --assets "G:/My Drive/da vinci plugins"
```

It prints `open on phone: http://<pc-ip>:8316/#t=<token>`. Open that link on the phone once; the token
is remembered. Then "Add to Home screen" (PWA) or use the Android app and enter the same address in the
**PC** tab. With Tailscale, use the PC's Tailscale IP: the phone works from anywhere.

| Setting | Flag / variable | Default |
|---|---|---|
| Data folder (uploads, projects, renders) | `--data` / `STUDIO_DATA` | `~/bd316-studio-data` |
| Port, host | `--port`, `--host` | `8316`, `0.0.0.0` |
| Asset folders (LUTs, titles, SFX), `;`-separated | `--assets` / `STUDIO_ASSETS` | none |
| Hardware encoder (`h264_nvenc`, `h264_qsv`, `h264_amf`) | `STUDIO_VENC` | `libx264` |
| Ollama | `OLLAMA_URL`, `OLLAMA_MODEL` | `http://127.0.0.1:11434`, `qwen3:8b` |
| Extra fonts folder for titles | `STUDIO_FONTS` | `studio/brand` |

Google Drive: install **Google Drive for desktop**, keep the `da vinci plugins` folder available offline,
and point `--assets` at it. **Looks & SFX → Sync** indexes every `.cube` LUT (with a fingerprint
and thumbnail), every WAV/MP3 SFX (by category, with peak metadata), and the title zip, `.setting` files
and fonts list.

## Optional plugins (all open source, all local)

```bash
pip install -r studio/py/requirements.txt
```

The **PC** tab shows which ones it finds. Each one is optional: without it the studio falls back to the
built-in JS path.

| Plugin | What it adds |
|---|---|
| audio-separator / Demucs | Stems (vocals, drums, bass, other); lyrics and ducking use the vocal stem |
| faster-whisper | Word-timed lyrics / captions from the vocal stem or dialogue |
| stable-ts | Aligns a plain `.txt` lyric sheet you drop in to the song, word by word |
| beat-this | Neural beat / downbeat tracker (the JS tracker is used without it) |
| OpenCV | Subject tracking for 16:9 → 9:16 / 1:1 auto-reframe |
| rembg | "Remove background (AI)" on picture layers / photos |
| yt-dlp | Reverse-engineer a template from a public link |

Licences and vetting notes: [docs/STUDIO_REPOS.md](../docs/STUDIO_REPOS.md).

## Using it

1. **New**: drop clips, photos, a song (and optionally lyrics `.lrc`/`.srt`/`.txt`), pick outputs
   (9:16, 16:9, 1:1, 4:5 or any `WxH` such as `2160x3840`), then tap **Auto-Direct**. It picks
   short / long / music-video mode, cuts on beats, grades with a LUT from your packs, adds SFX on cuts,
   the site hook, logo, lyric style and end card.
2. **Edit**:
   - **✋ Move & edit**: every hook, caption, title, CTA, the lyric block, the logo and any picture is a box on the
     preview. Drag it, pull the corner to resize, use the top dot to rotate, or pinch with two fingers. Tap
     it to change text, font, size, colour, box, outline, opacity, rotation, animation and timing. Edit mode
     plays a text-free copy of the preview, so you only see the live boxes.
   - **+ Text** / **+ Picture**: add a new layer at the playhead.
   - **Prompt bar** (Ollama, with a rule engine fallback), for example: `flash the chorus with Ultra Cyber LUT`,
     `hook "Turn it up" at the top for 3s`, `make the hook gold and bigger with a black box`,
     `logo at 20% 90% smaller`, `rotate the title 10 degrees`, `export 4k vertical and 1080p`.
   - Timeline: tap a shot for speed, ramp, flash, zoom punch, shake and per-shot LUT. **Undo** keeps 20 steps.
3. **Render**: **Preview render** is fast and half size. **Final render** is full size with -14 LUFS loudness.
4. **Export & share**: MP4 per format, FCPXML / EDL / OTIO for DaVinci Resolve, SRT, hook + caption ideas,
   and **Send to site hive** (drafts only; posting stays with the hive).

## Tests

```bash
cd studio && npm test        # 30 unit tests (no media needed)
cd studio && npm run build:web && npm run sim  # 12 videos + 1 song through the AI Director on Fold 4 folded/unfolded + PC, export checked
cd studio && npm run e2e     # full pipeline: synthetic song + clips → server → renders → loudness check
cd studio && npm run ui      # phone UI in Chromium (Playwright): Fold 4 sizes, layers, render, APK path
```

## Android app

Install: `studio/dist/bd316-studio-v1.0.0-android.zip` (signed APK + INSTALL.txt). Release builds:
`node studio/scripts/release.mjs` (see `studio/android-app/README.md`). What changed: [CHANGELOG.md](CHANGELOG.md).
