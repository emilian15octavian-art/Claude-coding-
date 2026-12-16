#!/usr/bin/env python3
"""Align the band's OWN lyric sheet (plain text, correct words) to the vocals with stable-ts (MIT,
github.com/jianfch/stable-ts). Better than transcription: the words are right, only timing is found.
Optional: pip install stable-ts. Usage: align.py vocals.wav lyrics.txt [--model small] [--lang ro]
Prints the same JSON shape as transcribe.py."""
import json, sys, argparse
import stable_whisper
ap = argparse.ArgumentParser(); ap.add_argument('audio'); ap.add_argument('lyrics'); ap.add_argument('--model', default='small'); ap.add_argument('--lang', default=None)
a = ap.parse_args()
text = open(a.lyrics, encoding='utf-8').read()
model = stable_whisper.load_model(a.model)
res = model.align(a.audio, text, language=a.lang or 'en')
out = {'language': a.lang, 'segments': []}
for s in res.segments:
    out['segments'].append({'start': s.start, 'end': s.end, 'text': s.text.strip(), 'words': [{'word': w.word, 'start': w.start, 'end': w.end} for w in s.words]})
json.dump(out, sys.stdout)
