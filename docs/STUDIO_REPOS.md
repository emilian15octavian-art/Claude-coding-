# BD316 Studio: open-source repos used or reviewed

Checked 16 December 2026 against the PyPI / npm registry metadata (licence field and latest version).
All of them run locally on Dip's PC; none needs a paid API. "Used" means wired into `studio/` with a
fallback when it is missing.

| Project | Version | Licence | Status | Used for |
|---|---|---|---|---|
| FFmpeg | 6.x+ | LGPL/GPL (system binary) | Used | Every render: lut3d, loudnorm, sidechaincompress, ass, zoompan, overlay |
| libass (inside FFmpeg) | — | ISC | Used | All text layers: kinetic lyrics, hooks, titles |
| faster-whisper | 1.2.1 | MIT | Used (optional) | Word-timed lyrics / captions (`py/transcribe.py`) |
| stable-ts | 2.19.1 | MIT | Used (optional) | Align a plain lyric sheet to the song (`py/align.py`) |
| audio-separator | 0.49.1 | MIT | Used (optional) | Stems with htdemucs_ft (`py/stems.py`) |
| demucs | 4.1.0 | MIT | Used (fallback) | Stems when audio-separator is missing |
| beat-this | 1.1.0 | MIT | Used (optional) | Neural beats + downbeats (`py/beats.py`) |
| rembg | 2.0.93 | MIT | Used (optional) | Background removal for picture layers (`py/cutout.py`) |
| opencv-python-headless | 4.x (<5) | Apache-2.0 | Used (optional) | Subject tracking for auto-reframe (`py/track.py`); 5.x dropped CascadeClassifier |
| yt-dlp | current | Unlicense | Used (optional) | Download a reference video for template reverse-engineering |
| Capacitor | 8.7.1 | MIT | Used | Android wrapper (9.x needs Node 24; 8.7.1 is the newest that builds here) |
| Nunito font | — | OFL-1.1 | Used | Brand font (static instances in `studio/brand/`) |
| OpenTimelineIO | 0.18.1 | Apache-2.0 | Format only | `.otio` export written in JS; the library is not needed |
| whisperX | 3.8.6 | BSD-2 | Reviewed | Alternative aligner; stable-ts chosen (lighter, no diarisation deps) |
| auto-editor | 31.12.0 | Unlicense | Reviewed | Silence-cut ideas; the built-in silencedetect path covers it |
| PySceneDetect | 0.7.4 | BSD-3 | Reviewed | FFmpeg scene select is used instead (no extra install) |
| MediaPipe | 1.4.0 | Apache-2.0 | Used (phone) | Face + person tracking in the app since v2.2 (OpenCV stays on the PC worker) |
| librosa | 1.1.0 | ISC | Reviewed | The JS onset / tempo / beat tracker replaces it |
| allin1 | — | none listed | Rejected | No licence: cannot be reused |
| Remotion | — | Company licence for teams | Not used | Licence terms; libass + FFmpeg do the motion text |
| Essentia.js | — | AGPL-3.0 | Not used | AGPL would bind the whole app |

Rules applied: permissive licence (MIT / BSD / Apache / ISC / Unlicense / OFL), runs offline, optional
with a working fallback, and installed from the official registry (never `curl | sh`).

## v2.0.0 on-device editor (17 December 2026)

Bundled into the app by `studio/scripts/build-web.mjs` (git-ignored output in `public/build/`);
licence texts ship next to each part.

| Project | Version | Licence | Used for |
|---|---|---|---|
| Mediabunny | 1.66.8 | MPL-2.0 | Frame-exact decode and MP4 (H.264/AAC) encode on the phone via WebCodecs |
| gl-transitions | 3.7.0 | MIT | All 482 GLSL transitions in preview and export |
| @mediapipe/tasks-vision | 1.4.0 | Apache-2.0 | Face tracking for auto-reframe, selfie segmentation for cut-outs |
| miniPaint | git 586e070 | MIT | Photoshop-style photo editor (layers, filters, text) inside the app |
| @fontsource (12 Google Fonts) | 5.x | OFL-1.1 | Text styles (Anton, Bebas Neue, Oswald, Montserrat, ...) |
| @capacitor/filesystem, @capacitor/share | 8.x | MIT | Save exports to Documents, share to Instagram / TikTok / YouTube |
| esbuild | 0.25.12 | MIT | Bundles the editor |
| @capawesome/capacitor-file-picker | 8.1.1 | MIT | v2.1: opens the Android Photo Picker (Gallery) for clips/photos and the audio picker for songs |
| nspell | 2.1.5 | MIT | v2.1: QA army spell-check (Hunspell-compatible, runs in the phone) |
| dictionary-en (wooorm/dictionaries) | 4.0.0 | MIT AND BSD | v2.1: en_US Hunspell word list for the spell-check bot (dictionary-ro is GPL/LGPL/MPL: not bundled) |

Reviewed, not bundled: ffmpeg.wasm (too slow and memory-hungry on phones next to WebCodecs),
Remotion (needs a Node render server, licence limits for companies), Essentia.js (AGPL-3.0).

## v2.2.0: Dip's repo list, one engine per layer (17 December 2026)

Licences read from each project's own LICENSE file on GitHub (raw.githubusercontent.com) on 17 Dec 2026.
Rule: pick the single best engine per layer; GPL/AGPL code is never linked into the app (it would bind
the whole app), but a GPL program may run as a separate tool on the PC.

| Layer | Repo (licence) | Decision | Where it lives in the app |
|---|---|---|---|
| Phone decode/encode | Mediabunny (MPL-2.0) | **Engine** (since v2.0) | Frame-exact preview + MP4 export on the phone (WebCodecs) |
| Phone decode/encode | ffmpeg.wasm (MIT) | Not used | Software encoding, much slower than the hardware WebCodecs path on a phone, and memory-hungry |
| PC render | FFmpeg (LGPL/GPL binary) | **Engine** (since v1) | PC worker: lut3d, loudnorm, ass lyrics, stream copy |
| Timeline model | OmniClip (MIT), OpenCut (MIT) | Reverse-engineered, not bundled | Same idea as our JSON edit graph (tracks of clips with in/out/speed, effects as layers); our own model is smaller and already tested |
| Timeline model | Kdenlive (GPL-3), MLT (LGPL-2.1), Shotcut (GPL-3), libopenshot (LGPL-3) | Interop, not linked | Kdenlive/Shotcut/Resolve/Premiere open our **.otio / .edl** export (v2.2) |
| Desktop handoff | OpenTimelineIO (Apache-2.0) | **Format** | v2.2: Export → "DaVinci / Premiere (.otio)" and "Any editor (.edl)" from the phone; both files validated with the official OTIO library and its CMX3600 adapter |
| Cutting | LosslessCut (GPL-2) | Idea only | Its stream-copy trim = FFmpeg `-c copy` on the PC worker; no code copied |
| Motion text | Remotion (Remotion License: free for individuals and companies of up to 3 people) | Not used | Needs a headless-Chrome render server; the on-phone canvas text engine + libass on the PC already do kinetic lyrics |
| Motion text | Motion Canvas (MIT) | Not used | Code-first animation tool, not an editor runtime; nothing it adds that the phone engine lacks |
| Photo / layers | miniPaint (MIT) | **Engine** (since v2.0) | "Photoshop" tab: layers, filters, text, thumbnails |
| Photo / layers | Fabric.js (MIT), Konva (MIT) | Not used | Our canvas overlay layer already has move/rotate/scale/pinch handles; a second canvas engine would double the bundle |
| Colour | WebGL `.cube` LUTs (own code) | **Engine** | Live LUT preview + export on the phone; FFmpeg lut3d on the PC |
| Colour | darktable (GPL-3), G'MIC (CeCILL) | Not linked | Copyleft; their ideas (filmic curve, grain) are in our own shaders |
| Shot detection | PySceneDetect (BSD-3) | Reverse-engineered | v2.2: on-phone colour-grid cut detector (same content-detector idea, calibrated on Dip's dark stage footage); FFmpeg `scene` on the PC |
| Silence cut | auto-editor (Unlicense) | Idea only | FFmpeg silencedetect on the PC; beat/energy cutting on the phone |
| Auto shorts | ShortGPT (MIT), MoneyPrinterTurbo (MIT) | Reference only | Script → B-roll → captions pipeline = our Auto-Director + B-roll bot; both depend on paid TTS/LLM APIs we do not use |
| Faces / people | MediaPipe (Apache-2.0) | **Engine** | v2.2: face + person tracking at import; keep-in-frame on every frame in every ratio |
| Masks | SAM 2 (Apache-2.0) | Later, PC only | Models are 150 MB-900 MB, too heavy for the phone; candidate for a PC-worker "rotoscope" job |
| Masks | RobustVideoMatting (GPL-3) | Not used | GPL-3; MediaPipe selfie segmentation does cut-outs on the phone, rembg (MIT) on the PC |
| Stems | audio-separator (MIT) + Demucs (MIT) | **Engine** (PC, since v1) | Vocals/drums stems for lyric sync and kick/snare cuts |
| Lyrics | faster-whisper (MIT) + stable-ts (MIT) | **Engine** (PC, since v1) | Word-timed lyrics; stable-ts aligns a lyric sheet |
| Lyrics | WhisperX (BSD-2) | Reviewed | Same job as stable-ts with heavier dependencies |
| Beats | own JS tracker (phone) + beat-this (MIT, PC) | **Engine** | Beat/downbeat cuts; librosa (ISC) not needed |
| Beats | Essentia.js (AGPL-3.0) | Not used | AGPL would bind the app |
| Mastering | own limiter + FFmpeg loudnorm | **Engine** | -14 LUFS with a look-ahead peak limiter (phone) and loudnorm true-peak (PC) |
| Mastering | Pedalboard (GPL-3) | Optional later | Could run as a separate PC process for EQ/compression; never linked into the app |
| Local AI | Ollama (MIT) | **Engine** (PC, since v1) | Prompt-to-edit + AI team when the phone is on the PC |
| References | yt-dlp (Unlicense) | **Engine** (PC, since v1) | Fetch a reference video for the template reverse-engineer |
| Lip-sync / take sync | own JS (onset cross-correlation) + MediaPipe FaceLandmarker (Apache-2.0) | **Engine** (phone, v3) | Each take is placed where it sits in the song: by its own sound, else mouth (jawOpen) against the vocal energy, else body movement |
| Singing map | YAMNet via @mediapipe/tasks-audio 1.4.0 (Apache-2.0, AudioSet-trained) | **Engine** (phone, v3) | Where the song has singing: performance shots there, B-roll in instrumental parts |
| Clipper | ideas from auto-editor (Unlicense) + PySceneDetect (BSD-3) | Reverse-engineered (v3) | Long video → best 15/30/60 s shorts from loudness, speech, movement and faces; starts/ends on pauses |
| Free footage | Wikimedia Commons API, Openverse API (WordPress), Internet Archive API; Pexels / Pixabay with the user's free key | **Engine** (phone, v3) | Lyric Studio B-roll from the lyric words; every item keeps its licence and creator, credited in the caption |
| Review panel | awesome-llm-apps "LLM Panel Agent Team" (Apache-2.0, github.com/Shubhamsaboo/awesome-llm-apps) | Pattern (v3) | 5 critics review blind, then UPHOLD/REJECT each other's findings anonymously; contested points first. Offline rule critics or the app's AI |
| Agent playbooks | awesome-llm-apps (Apache-2.0): multimodal design agent team, trust-gated team, multimodal video agent | Reference | Specialist-critic roles and independent first round; the rest (Streamlit, paid APIs) not used |

## v4.0.0: DaVinci packs, Template Lab, long format (17 December 2026)

| Project / source | Version | Licence | Status | Used for |
|---|---|---|---|---|
| fflate | 0.8.2 | MIT (read from its LICENSE file) | Used (phone) | Opens the Drive pack zips on the phone, nested `.zip` and DaVinci `.drfx` included |
| DaVinci Resolve Fusion `.setting` format | — | Dip's own purchased packs | Read, not copied | `fusion.js` reads which properties a title animates (BezierSpline names, keyframes, PolyPath direction) and maps them to app motions; the pack files never enter the repo |
| FFmpeg `ebur128` | — | LGPL (system binary) | Used in tests | Measures every long export (integrated LUFS + true peak) |
| libass drawing + `\t` / `\clip` tags | — | ISC | Used (PC) | PC render of Pro Title motions and accent bars |

Not added: theatre.js and Lottie were considered for keyframes; the built-in keyframe engine (smoothstep
easing, about 40 lines) covers position, size, rotation and opacity without a new dependency.

## v5.0.0: lyrics on the phone, Drive, editing grammar (18 December 2026)

| Project | Version | Licence | How it is used |
| :--- | :--- | :--- | :--- |
| transformers.js (`@huggingface/transformers`) | 4.3.2 | Apache-2.0 | Bundled into `build/asr.js`. Runs Whisper on the phone with word timestamps |
| ONNX Runtime Web | 1.31.0-dev (via transformers.js) | MIT | WASM backend for Whisper (`build/ort/`, NOTICE written by the build) |
| Whisper models (`onnx-community/whisper-{tiny,base,small}_timestamped`) | — | MIT (OpenAI Whisper weights) | Downloaded once from Hugging Face on first use, then cached on the phone |
| Google Drive API v3 | — | Google API terms | Lists shared folders and downloads files, with the user's own free key. Private files go through Android's picker |

Built from known techniques, no code copied:
- **Needleman–Wunsch sequence alignment** matches the lyric sheet to the heard words.
- **Shot-size grammar and retention rules** come from editing craft; sources are in `docs/STUDIO_EDITING_GRAMMAR.md`.

## v6.0.0: layers, masks, chroma key, sound FX, colour AI (23 December 2026)

v6 adds no new third-party code. Every feature is built on web platform standards that ship in Android System WebView and Chrome:

| Feature | Built on | Licence |
| :--- | :--- | :--- |
| Chroma key | Our WebGL2 shader (YCbCr chroma distance, the standard broadcast keying method) | Our code |
| Blend modes, masks, feather | Canvas 2D `globalCompositeOperation` + path clipping + `filter: blur` (W3C Compositing and Blending) | Web standard |
| Sound FX, EQ, ducking | Web Audio API nodes (Biquad, DynamicsCompressor, Convolver with a generated impulse, Delay, WaveShaper); the same graph renders in OfflineAudioContext for export | Web standard |
| Auto-enhance, shot match | Our solver: matches luma mean and spread plus the colour cast to the compositor's own exposure/contrast/temperature maths | Our code |
| Viral moments | Our scorer over the existing beat analysis (energy, first-3-second hit, sections, onsets, repetition) | Our code |
