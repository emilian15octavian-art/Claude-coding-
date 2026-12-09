# BD316 timeline schema v1 (VID core; owner: site session)

The edit is stored as a timeline document, and every editing surface reads and writes this one format:
- the admin Studio UI;
- the automatic music-video cutter;
- prompt editing;
- VID-STORY;
- the Resolve exporter.

It is a strict subset of OpenTimelineIO (OTIO) JSON, so it can be turned into a real `.otio` file and from there
into EDL/FCPXML for Resolve Free without any guessing. Anything the subset cannot express goes in `metadata.bd316`,
which OTIO carries unchanged.

## Shape

```jsonc
{
  "OTIO_SCHEMA": "Timeline.1",
  "name": "killer-maze-mv-v3",
  "global_start_time": { "OTIO_SCHEMA": "RationalTime.1", "rate": 25, "value": 0 },
  "metadata": { "bd316": {
    "schema": 1,
    "song": "killer-maze",              // key into content-lyrics/ (the only valid lyrics)
    "master": { "drive": "<fileId>", "duration": 214.3 },
    "style": "bd316-v1",                // style sheet id (VID-STYLE)
    "template": "performance-cut",      // one of the 11 template recipes (admin UI), optional
    "canvas": { "w": 1350, "h": 1080, "fps": 25 },
    "beats": [0.41, 0.82],              // seconds, from beat_this or librosa (cache, never edited)
    "sections": [{ "name": "verse1", "start": 12.0, "end": 41.5 }],
    "credits": []                       // stock clips: { source, id, author, licence, url }
  } },
  "tracks": { "OTIO_SCHEMA": "Stack.1", "children": [
    { "OTIO_SCHEMA": "Track.1", "kind": "Video", "name": "V1 performance", "children": [
      { "OTIO_SCHEMA": "Clip.1", "name": "take3-wide",
        "source_range": { "OTIO_SCHEMA": "TimeRange.1",
          "start_time": { "OTIO_SCHEMA": "RationalTime.1", "rate": 25, "value": 312 },
          "duration":   { "OTIO_SCHEMA": "RationalTime.1", "rate": 25, "value": 50 } },
        "media_reference": { "OTIO_SCHEMA": "ExternalReference.1", "target_url": "drive://<fileId>",
          "metadata": { "bd316": { "kind": "raw|broll|ai|still|title", "syncOffset": 1.284 } } },
        "metadata": { "bd316": { "lut": "bd316-magenta-night.cube", "resolvePreset": "<plugin preset name>",
          "speed": 1, "fx": [] } } },
      { "OTIO_SCHEMA": "Gap.1", "source_range": { "...": "..." } },
      { "OTIO_SCHEMA": "Transition.1", "transition_type": "SMPTE_Dissolve",
        "in_offset": { "...": "..." }, "out_offset": { "...": "..." } }
    ] },
    { "OTIO_SCHEMA": "Track.1", "kind": "Video", "name": "V2 b-roll", "children": [] },
    { "OTIO_SCHEMA": "Track.1", "kind": "Video", "name": "T1 lyrics", "children": [] },
    { "OTIO_SCHEMA": "Track.1", "kind": "Audio", "name": "A1 master", "children": [] }
  ] }
}
```

## Rules

- **Allowed OTIO types only:**
  - `Timeline.1`, `Stack.1` and `Track.1` (kind `Video` or `Audio`);
  - `Clip.1`, `Gap.1` and `Transition.1` (`SMPTE_Dissolve` only, because EDL carries nothing else);
  - `ExternalReference.1`, `RationalTime.1` and `TimeRange.1`.
- **Timing:** every time is a `RationalTime` at the canvas fps. Seconds appear only in the `metadata.bd316` caches
  (beats, sections, syncOffset).
- **Media references:**
  - `drive://<fileId>` for the band's Drive;
  - `stock://<source>/<id>` for b-roll, which must have a matching entry in `credits`;
  - `local://<relative path>` for files on the band's PC. The Resolve exporter maps these to DIP's media folder.
- **Lip sync:** `syncOffset` is the offset of the take's scratch audio against the master, in seconds. It is
  measured by cross-correlation and then refined on word timestamps. A performance clip must not be saved without
  one.
- **Lyric track (`T1`):** clips with `media_reference` kind `title`, carrying `metadata.bd316.text`. The text is
  taken verbatim from `content-lyrics/<song>`, never typed freely. The style decides the font and placement (yellow
  italic, bottom centre).
- **Track names:** `V1` is the performance base, `V2` and up are overlays and b-roll, `T*` is text, `A1` is the
  master audio (exactly one master).
- **Validation:** `worker/timeline.js` will have `validate(doc)`, called by every writer, and a check in
  `scripts/checks/worker.mjs` tests it. Nobody writes without validating.
- **Versioning:** a breaking change bumps `metadata.bd316.schema`. Readers refuse unknown major versions.
