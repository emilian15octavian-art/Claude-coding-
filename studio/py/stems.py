#!/usr/bin/env python3
"""Stem separation. MIT. Prefers python-audio-separator (MIT, UVR models, github.com/nomadkaraoke/python-audio-separator),
falls back to Demucs (MIT). Optional: pip install "audio-separator[cpu]" (or [gpu]) or pip install demucs.
Usage: stems.py song.wav outdir -> JSON {"vocals": path, "drums": ..., "bass": ..., "other": ...}"""
import json, sys, subprocess, pathlib
song, out = sys.argv[1], pathlib.Path(sys.argv[2]); out.mkdir(parents=True, exist_ok=True)
try:
    from audio_separator.separator import Separator
    sep = Separator(output_dir=str(out))
    sep.load_model(model_filename='htdemucs_ft.yaml')  # 4 stems
    files = sep.separate(song)
    res = {}
    for f in files:
        p = out / f if not pathlib.Path(f).is_absolute() else pathlib.Path(f)
        for k in ('vocals', 'drums', 'bass', 'other'):
            if f'({k})' in p.name.lower() or f'_{k}' in p.name.lower(): res[k] = str(p)
    json.dump(res, sys.stdout)
except ImportError:
    subprocess.run([sys.executable, '-m', 'demucs', '-n', 'htdemucs', '-o', str(out), song], check=True, stdout=subprocess.DEVNULL)
    d = out / 'htdemucs' / pathlib.Path(song).stem
    json.dump({k: str(d / f'{k}.wav') for k in ('vocals', 'drums', 'bass', 'other') if (d / f'{k}.wav').exists()}, sys.stdout)
