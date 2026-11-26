#!/usr/bin/env python3
"""
🎯 Lyric aligner: the band's REAL lyrics + the song → word-by-word timings that follow the singing.
faster-whisper (MIT, already used by listen.py) listens to the song section with the lyrics given as a prompt, so it
expects the band's words; then the lyric words are matched to what it heard (sequence alignment). Words it heard get
their real time; words it missed are spaced evenly between their heard neighbours. Nothing is invented: the text is
always the band's lyrics, only the timing comes from the audio.

  .venv/bin/python scripts/tools/lyric-align.py --audio song.flac --from 139 --to 175 --lyrics lyrics.txt \
      --out-words words.json --out-lines lines.txt [--offset 139.6]

lyrics.txt: the lyric lines of that section, one per row, in order.
Outputs: words.json ([{word,start,end,heard}], song seconds) and lines.txt ("seconds_from_offset | line") for
scripts/tools/lyric-reel.mjs (--words / --lyrics, with --at = offset).
"""
import argparse, difflib, json, re, subprocess
import numpy as np

ap = argparse.ArgumentParser()
ap.add_argument('--audio', required=True); ap.add_argument('--from', dest='t0', type=float, required=True)
ap.add_argument('--to', dest='t1', type=float, required=True); ap.add_argument('--lyrics', required=True)
ap.add_argument('--out-words', required=True); ap.add_argument('--out-lines', required=True)
ap.add_argument('--offset', type=float, default=None); ap.add_argument('--model', default='small')
a = ap.parse_args()
off = a.t0 if a.offset is None else a.offset

lines = [l.strip() for l in open(a.lyrics, encoding='utf8') if l.strip() and not l.startswith('#')]
norm = lambda w: re.sub(r"[^a-z0-9ăâîșțşţ']", '', w.lower())
lyr = [(li, w) for li, l in enumerate(lines) for w in l.split()]

raw = subprocess.run(['ffmpeg', '-v', 'error', '-ss', str(a.t0), '-t', str(a.t1 - a.t0), '-i', a.audio, '-ac', '1', '-ar', '16000', '-f', 'f32le', '-'], capture_output=True, check=True).stdout
audio = np.frombuffer(raw, dtype=np.float32)
from faster_whisper import WhisperModel
model = WhisperModel(a.model, device='cpu', compute_type='int8')
segs, _ = model.transcribe(audio, language='en', word_timestamps=True, vad_filter=False, beam_size=5,
                           initial_prompt=' '.join(lines)[:800], condition_on_previous_text=False)
heard = [(norm(w.word), w.start + a.t0, w.end + a.t0) for s in segs for w in (s.words or []) if norm(w.word)]

# align lyric words to heard words
sm = difflib.SequenceMatcher(a=[norm(w) for _, w in lyr], b=[h[0] for h in heard], autojunk=False)
times = [None] * len(lyr)
for blk in sm.get_matching_blocks():
    for k in range(blk.size): times[blk.a + k] = (heard[blk.b + k][1], heard[blk.b + k][2])
# fuzzy pass for near-misses (e.g. "bewitching" heard as "be waiting")
for i, t in enumerate(times):
    if t is None:
        lo = max([j for j in range(i) if times[j]] or [-1]); hi = min([j for j in range(i + 1, len(times)) if times[j]] or [len(times)])
        t_lo = times[lo][1] if lo >= 0 else a.t0; t_hi = times[hi][0] if hi < len(times) else a.t1
        cand = [h for h in heard if t_lo - 0.05 <= h[1] <= t_hi and difflib.SequenceMatcher(None, norm(lyr[i][1]), h[0]).ratio() >= 0.6]
        if cand: times[i] = (cand[0][1], cand[0][2])
# fill the rest evenly between heard neighbours
i = 0
while i < len(times):
    if times[i] is None:
        j = i
        while j < len(times) and times[j] is None: j += 1
        t_lo = times[i - 1][1] if i > 0 else a.t0; t_hi = times[j][0] if j < len(times) else min(a.t1, t_lo + 0.45 * (j - i + 1))
        step = max(0.12, (t_hi - t_lo) / (j - i + 1))
        for k in range(i, j): times[k] = (t_lo + step * (k - i + 1) - step * 0.9, t_lo + step * (k - i + 1))
        i = j
    else: i += 1

words = [{'word': w, 'start': round(t[0], 2), 'end': round(t[1], 2), 'line': li} for (li, w), t in zip(lyr, times)]
matched = sum(1 for k in range(len(lyr)) if any(blk.a <= k < blk.a + blk.size for blk in sm.get_matching_blocks()))
json.dump([{k: v for k, v in w.items() if k != 'line'} for w in words], open(a.out_words, 'w'), indent=1)
with open(a.out_lines, 'w') as f:
    for li, l in enumerate(lines):
        st = min(w['start'] for w in words if w['line'] == li)
        f.write(f"{round(st - off, 2)} | {l}\n")
print(f"aligned {len(words)} lyric words: {matched} heard exactly, the rest placed between heard words; offset {off}s")
for li, l in enumerate(lines):
    ws = [w for w in words if w['line'] == li]
    print(f"  {ws[0]['start']:7.2f}s  {l}")
