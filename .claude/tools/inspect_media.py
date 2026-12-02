"""Audio profile for inspect-media.sh: BPM, onsets/drops, RMS loudness curve as compact JSON (<= ~15 lines).
Usage: python inspect_media.py <audio.wav> <out.json>"""
import json
import sys

import librosa
import numpy as np

path, out = sys.argv[1], sys.argv[2]
y, sr = librosa.load(path, sr=22050, mono=True)
dur = len(y) / sr
tempo, beats = librosa.beat.beat_track(y=y, sr=sr)
onset_env = librosa.onset.onset_strength(y=y, sr=sr)
onsets = librosa.onset.onset_detect(onset_envelope=onset_env, sr=sr, units="time")
rms = librosa.feature.rms(y=y)[0]
times = librosa.times_like(rms, sr=sr)
# loudness curve: 20 buckets in dB
buckets = np.array_split(rms, 20)
curve = [round(float(20 * np.log10(max(b.mean(), 1e-6))), 1) for b in buckets if len(b)]
# drops: biggest positive jumps of the smoothed RMS (energy suddenly rises)
smooth = np.convolve(rms, np.ones(20) / 20, mode="same")
jumps = np.diff(smooth)
idx = np.argsort(jumps)[::-1]
drops = []
for i in idx:
    t = float(times[i])
    if all(abs(t - d) > 4 for d in drops):
        drops.append(round(t, 2))
    if len(drops) == 5:
        break
peak = float(times[int(np.argmax(smooth))])
summary = {
    "duration_s": round(dur, 2),
    "bpm": round(float(np.atleast_1d(tempo)[0]), 1),
    "beats": int(len(beats)),
    "onsets": int(len(onsets)),
    "first_onsets_s": [round(float(t), 2) for t in onsets[:8]],
    "energy_peak_s": round(peak, 2),
    "drops_s": sorted(drops),
    "loudness_curve_db_20_buckets": curve,
}
with open(out, "w") as f:
    json.dump(summary, f, indent=1)
print(json.dumps(summary))
