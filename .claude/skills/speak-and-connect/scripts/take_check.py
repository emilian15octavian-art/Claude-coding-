# /// script
# requires-python = ">=3.10"
# dependencies = ["faster-whisper==1.2.1", "av<17", "numpy"]
# ///
"""Numbers for a spoken take: words a minute, pauses, fillers, loudness range. Runs here, sends nothing anywhere."""
import re
import subprocess
import sys

import numpy as np

SR = 16000
FILLERS = {"um", "uh", "uhm", "erm", "er", "hmm", "ăă", "îî"}


def report(words, audio):
    """words: [(text, start, end)]; audio: mono float samples."""
    if not words:
        return ["No speech found."]
    span = max(words[-1][2] - words[0][1], 0.1)
    gaps = [(a[2], b[1] - a[2]) for a, b in zip(words, words[1:]) if b[1] - a[2] >= 0.5]
    fill = [w for w, *_ in words if re.sub(r"\W", "", w.lower()) in FILLERS]
    n = SR // 2
    rms = [float(np.sqrt(np.mean(audio[i:i + n] ** 2))) for i in range(0, max(len(audio) - n, 1), n)]
    db = [20 * np.log10(r) for r in rms if r > 1e-3]
    rng = np.percentile(db, 90) - np.percentile(db, 10) if db else 0
    return [f"Length: {span:.0f} s, {len(words)} words",
            f"Pace: {len(words) / span * 60:.0f} words a minute (home is about 150)",
            f"Pauses of half a second or more: {len(gaps)}" + (f", longest {max(g for _, g in gaps):.1f} s" if gaps else " (add one before the line that matters)"),
            f"Fillers heard: {len(fill)} (the transcriber can drop some, so listen too)",
            f"Loudness range: {rng:.0f} dB" + (" (quite flat)" if rng < 6 else "")]


def self_test():
    w = [("It", 0, .2), ("um,", .3, .5), ("matters.", 2.0, 2.5)]
    out = "\n".join(report(w, np.ones(SR * 3) * .1))
    assert "Pace: 72" in out and "more: 1, longest 1.5" in out and "heard: 1" in out and "flat" in out, out
    assert report([], np.zeros(SR)) == ["No speech found."]
    print("self-test ok")


if __name__ == "__main__":
    if sys.argv[1:] == ["--self-test"]:
        self_test()
        sys.exit()
    if len(sys.argv) != 2:
        sys.exit("use: take_check.py <video or sound file>")
    p = subprocess.run(["ffmpeg", "-nostdin", "-v", "error", "-i", sys.argv[1], "-ac", "1", "-ar", str(SR), "-f", "f32le", "-"], capture_output=True)
    if p.returncode:
        sys.exit("No readable sound in this file.")
    audio = np.frombuffer(p.stdout, np.float32)
    from faster_whisper import WhisperModel
    segs, _ = WhisperModel("base", compute_type="int8").transcribe(audio, word_timestamps=True)
    print("\n".join(report([(w.word.strip(), w.start, w.end) for s in segs for w in s.words], audio)))
