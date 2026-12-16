#!/usr/bin/env python3
"""Word-level lyrics/speech timing with faster-whisper. MIT. Optional: pip install faster-whisper.
Run it on the vocal stem for lyrics. Usage: transcribe.py audio.wav [--model small] [--lang ro]
Prints JSON {"language":..., "segments":[{"start","end","text","words":[{"word","start","end"}]}]}"""
import json, sys, argparse
from faster_whisper import WhisperModel
ap = argparse.ArgumentParser(); ap.add_argument('audio'); ap.add_argument('--model', default='small'); ap.add_argument('--lang', default=None)
a = ap.parse_args()
m = WhisperModel(a.model, device='auto', compute_type='auto')
segs, info = m.transcribe(a.audio, word_timestamps=True, vad_filter=True, language=a.lang)
out = {'language': info.language, 'segments': []}
for s in segs:
    out['segments'].append({'start': s.start, 'end': s.end, 'text': s.text.strip(), 'words': [{'word': w.word, 'start': w.start, 'end': w.end} for w in (s.words or [])]})
json.dump(out, sys.stdout)
