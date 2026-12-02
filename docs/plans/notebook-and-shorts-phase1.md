# Phase 1 plan: (A) Transcription notebook, (B) Shorts batch studio (2 Dec 2026, read-only audit)

## First, for both: missing audit rows
transformers.js (Clipper loads it from jsDelivr, not hash-pinned), the Whisper models, ffmpeg.wasm and mediabunny are
already shipping without SECURITY_AUDIT.md rows. Add them before building on them (task 0).

## (A) Transcription & smart notebook
- **Reuse:** link reader (`worker/linkreader.js`), Knowledge store, Clipper's in-browser Whisper + audio decode,
  faster-whisper on the band's PC, AI usage accounting.
- **Three engines, one notebook:** cloud (Workers AI `whisper-large-v3-turbo`, good Romanian, ~200 audio min/day free
  shared with the hive), device (in-browser Whisper: offline, no quota, weak Romanian on phones), band PC
  (faster-whisper large-v3, unlimited; new `scripts/tools/transcribe.py` + import).
- Language auto-detect + manual override; Romanian diacritics normalised (ş/ţ → ș/ț); segments with timestamps;
  translation/summary stored separately, verbatim never changed.
- Explicit statuses, never a fake transcript: unreachable, private host, robots blocked, social refused, login
  required, unsupported type, too large, no speech, quota exhausted, engine failed.
- **Data:** D1 `nb_notes` + `nb_artifacts`; media stays on the device; no R2 (would need a payment method).
- **Page:** `/tools/notebook/` (works with today's security rules), admin card next to Clipper.
- **Tasks A0–A9**, 1–3 files each, each with its check command.
- **Your decisions:** neuron reserve kept for the hive (suggest 4,000/day); `/tools/notebook/` vs vendored under
  `/admin/`; PC importer automatic or manual; ever store audio server-side (R2); translation target languages.

## (B) Shorts batch studio (own design; nothing copied from Flowstage)
- **Reuse:** Hook Reel studio renderer (split into a reusable engine), `hooks.json` lyric hooks from the band's sheets,
  looks, Clipper zip + Studio upload, Pixabay free-licence B-roll, Studio queue (viral exam, editor gate, Barrier).
- Waveform scrub with section markers and beat-snapped cuts; lyrics only from the band's sheets (no typing lyrics);
  libraries for clips, text hooks, styles, pacing; saved presets; seeded generator for N variations; per-variation
  overrides; one-at-a-time batch render; zip download and/or queue as "proposed"; "Approve all" in the Studio (each post
  still passes the viral exam and editor gate).
- **Data:** KV `shorts-lib` (presets, hooks, styles), device storage for clips; no D1/R2.
- **Limits:** browser rendering ~1–3 min per 15 s reel; big batches belong on the PC (`lyric-reel.mjs --spec`).
- **Tasks B0–B10.**
- **Your decisions:** batch size (suggest 6, max 20) and proposed vs queued; which song sections to time next; Pixabay
  for B-roll; hook pool seeds from the research templates (rewritten by the band); page name.
