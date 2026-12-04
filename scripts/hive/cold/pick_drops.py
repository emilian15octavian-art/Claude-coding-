#!/usr/bin/env python3
"""Find the strongest 'drop' moments in each full master, for Reel audio.

Usage: python3 pick_drops.py masters/*.flac  -> writes drops.json {file: [start_sec, ...]}
A drop = a big jump in loudness (last 1.5 s quiet vs next 3 s loud) that then stays loud for ~12 s.
The returned start is 0.4 s before the jump, so a Reel opens on a short build and hits within the first second.
Open source only: ffmpeg + NumPy.
"""
import json, subprocess, sys
import numpy as np

SR, HOP = 22050, 0.05  # 50 ms frames


def env(path):
    raw = subprocess.run(['ffmpeg', '-loglevel', 'error', '-i', path, '-ac', '1', '-ar', str(SR), '-f', 's16le', '-'],
                         capture_output=True, check=True).stdout
    x = np.frombuffer(raw, np.int16).astype(np.float32) / 32768
    n = int(SR * HOP); x = x[:len(x) // n * n].reshape(-1, n)
    return 20 * np.log10(np.sqrt((x ** 2).mean(1)) + 1e-6)


def drops(path, reel=12.0, keep=6):
    e = env(path); f = lambda s: int(s / HOP)
    cand = []
    for i in range(f(3), len(e) - f(reel)):
        before, hit, body = e[i - f(1.5):i].mean(), e[i:i + f(3)].mean(), e[i:i + f(reel)]
        score = (hit - before) * 1.0 + body.mean() * 0.35 - body.std() * 0.2  # big jump, stays loud and steady
        cand.append((score, i))
    cand.sort(reverse=True); picked = []
    for s, i in cand:  # keep distinct moments at least 15 s apart
        if all(abs(i - j) > f(15) for _, j in picked): picked.append((s, i))
        if len(picked) == keep: break
    return [round(max(0.0, i * HOP - 0.4), 2) for _, i in sorted(picked, key=lambda t: t[1])]


if __name__ == '__main__':
    out = {p: drops(p) for p in sys.argv[1:]}
    json.dump(out, open('drops.json', 'w'), indent=1); print(json.dumps(out, indent=1))
