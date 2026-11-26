#!/usr/bin/env python3
"""
🔬 Hook deconstructor (social-swarm skill): what happens in a reel's first seconds and where it cuts.
For the band's OWN reels and footage they have rights to (never other creators' downloaded clips).
  .venv/bin/python scripts/tools/hook-analyze.py reel.mp4 [--hook 3] [--json out.json]
Reports: duration, scene cuts (OpenCV frame difference), audio energy peaks (librosa onset strength), cuts and peaks
inside the 0-3 s hook, words spoken in the hook (faster-whisper, small model), and a pacing verdict.
"""
import argparse, json, subprocess, tempfile, os
import numpy as np

ap = argparse.ArgumentParser(); ap.add_argument('video'); ap.add_argument('--hook', type=float, default=3.0)
ap.add_argument('--json'); ap.add_argument('--no-words', action='store_true'); a = ap.parse_args()

import cv2
cap = cv2.VideoCapture(a.video); fps = cap.get(cv2.CAP_PROP_FPS) or 30; frames = int(cap.get(cv2.CAP_PROP_FRAME_COUNT)); dur = frames / fps
cuts, prev, i, step = [], None, 0, max(1, int(round(fps / 10)))  # 10 samples a second
while True:
    ok = cap.grab()
    if not ok: break
    if i % step == 0:
        _, f = cap.retrieve(); g = cv2.resize(cv2.cvtColor(f, cv2.COLOR_BGR2GRAY), (96, 170)); h = cv2.calcHist([g], [0], None, [32], [0, 256]); cv2.normalize(h, h)
        if prev is not None and cv2.compareHist(prev, h, cv2.HISTCMP_BHATTACHARYYA) > 0.35 and (not cuts or i / fps - cuts[-1] > 0.25): cuts.append(round(i / fps, 2))
        prev = h
    i += 1
cap.release()

with tempfile.TemporaryDirectory() as td:
    wav = os.path.join(td, 'a.wav')
    try:
        has_audio = subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', a.video, '-vn', '-ac', '1', '-ar', '16000', wav], timeout=300).returncode == 0 and os.path.getsize(wav) > 1000
    except FileNotFoundError:
        raise SystemExit('ffmpeg is not installed')
    except subprocess.TimeoutExpired:
        raise SystemExit('ffmpeg took longer than 5 minutes extracting audio: stopped')
    peaks, words = [], []
    if has_audio:
        import librosa
        y, sr = librosa.load(wav, sr=16000)
        env = librosa.onset.onset_strength(y=y, sr=sr)
        fr = librosa.util.peak_pick(env, pre_max=8, post_max=8, pre_avg=20, post_avg=20, delta=float(np.std(env)), wait=8)
        peaks = [round(float(t), 2) for t in librosa.frames_to_time(fr, sr=sr)][:60]
        if not a.no_words:
            from faster_whisper import WhisperModel
            segs, _ = WhisperModel('small', device='cpu', compute_type='int8').transcribe(y[: int(sr * a.hook)], word_timestamps=True, vad_filter=False)
            words = [w.word.strip() for s in segs for w in (s.words or [])]

in_hook = lambda xs: [x for x in xs if x <= a.hook]
cps = len(cuts) / dur if dur else 0
report = {
    'video': os.path.basename(a.video), 'duration_s': round(dur, 2), 'scene_cuts': cuts, 'cuts_per_second': round(cps, 2),
    'audio': has_audio, 'energy_peaks': peaks, 'hook_window_s': a.hook,
    'hook': {'cuts': in_hook(cuts), 'energy_peaks': in_hook(peaks), 'spoken_words': words},
    'verdict': [
        'hook has motion (a cut or a beat in the first 3 s)' if in_hook(cuts) or in_hook(peaks) else 'nothing changes in the first 3 s: add a cut, a hit or on-screen text at 0 s',
        'pacing fast (cut every <2 s)' if cps >= 0.5 else 'pacing slow: consider cuts on the energy peaks',
        'loops cleanly if the last cut lands near the end' if cuts and dur - cuts[-1] < 2 else 'add a final cut/beat in the last 2 s so the loop feels intentional',
    ],
}
print(json.dumps(report, indent=1))
if a.json: json.dump(report, open(a.json, 'w'), indent=1)
