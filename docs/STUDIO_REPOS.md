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
| Capacitor | 9.2.0 | MIT | Used | Android wrapper for the PWA |
| Nunito font | — | OFL-1.1 | Used | Brand font (static instances in `studio/brand/`) |
| OpenTimelineIO | 0.18.1 | Apache-2.0 | Format only | `.otio` export written in JS; the library is not needed |
| whisperX | 3.8.6 | BSD-2 | Reviewed | Alternative aligner; stable-ts chosen (lighter, no diarisation deps) |
| auto-editor | 31.12.0 | Unlicense | Reviewed | Silence-cut ideas; the built-in silencedetect path covers it |
| PySceneDetect | 0.7.4 | BSD-3 | Reviewed | FFmpeg scene select is used instead (no extra install) |
| MediaPipe | 1.4.0 | Apache-2.0 | Reviewed | Heavier than OpenCV for the same reframe job |
| librosa | 1.1.0 | ISC | Reviewed | The JS onset / tempo / beat tracker replaces it |
| allin1 | — | none listed | Rejected | No licence: cannot be reused |
| Remotion | — | Company licence for teams | Not used | Licence terms; libass + FFmpeg do the motion text |
| Essentia.js | — | AGPL-3.0 | Not used | AGPL would bind the whole app |

Rules applied: permissive licence (MIT / BSD / Apache / ISC / Unlicense / OFL), runs offline, optional
with a working fallback, and installed from the official registry (never `curl | sh`).
