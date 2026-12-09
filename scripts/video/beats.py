#!/usr/bin/env python3
"""Beat + cut rhythm for one video. usage: beats.py <cuts.txt> <audio.wav>
cuts.txt = one cut time (s) per line from ffmpeg scene detection (NOT crv's frames.json: crv also keeps a
one-frame-per-second density floor, which is not a cut). Prints JSON: tempo, beats, cuts, cuts per minute, median shot
length, share of cuts landing on a beat (±80 ms)."""
import json, statistics, sys
import librosa

cuts_file, audio = sys.argv[1], sys.argv[2]
cuts = sorted(float(x) for x in open(cuts_file, encoding="utf-8").read().split() if float(x) > 0.05)
y, sr = librosa.load(audio, sr=22050, mono=True)
dur = len(y) / sr
tempo, beat_frames = librosa.beat.beat_track(y=y, sr=sr)
beats = librosa.frames_to_time(beat_frames, sr=sr).tolist()
on_beat = sum(1 for c in cuts if beats and min(abs(c - b) for b in beats) <= 0.08)
shots = [b - a for a, b in zip([0.0] + cuts, cuts + [dur])]
print(json.dumps({
    "duration_sec": round(dur, 2),
    "tempo_bpm": round(float(tempo[0] if hasattr(tempo, "__len__") else tempo), 1),
    "beats": len(beats),
    "cuts": len(cuts),
    "cuts_per_min": round(len(cuts) / (dur / 60), 1) if dur else 0,
    "median_shot_sec": round(statistics.median(shots), 2) if shots else None,
    "cuts_on_beat_pct": round(100 * on_beat / len(cuts), 1) if cuts else None,
    "cut_times": [round(c, 2) for c in cuts],
}, indent=1))
