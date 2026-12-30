# /// script
# requires-python = ">=3.12,<3.13"
# dependencies = ["faster-whisper==1.2.1", "mediapipe==0.10.21", "opencv-python-headless<4.12", "numpy<2", "scipy"]
# [tool.uv]
# exclude-newer = "2026-12-15T00:00:00Z"
# ///
"""Machine check of a talking Vera video: face, stuck frames, frame rate, lips, words, sound. Exit 1 = a check failed."""
import argparse, difflib, re, subprocess, sys
import cv2, mediapipe as mp, numpy as np
from scipy.signal import butter, sosfiltfilt

a = argparse.ArgumentParser(); a.add_argument('video'); a.add_argument('--script'); a.add_argument('--sheet'); a = a.parse_args()
bad = []; CHIN, OPEN = .57, .14
def say(ok, name, detail):
    print(('✅ ' if ok else '❌ ') + name + ': ' + detail)
    if not ok: bad.append(name)

# picture
c = cv2.VideoCapture(a.video); fps = c.get(cv2.CAP_PROP_FPS); mesh = mp.solutions.face_mesh.FaceMesh(refine_landmarks=True)
mouth, face, still, noface, prev, tiles, n = [], [], 0, [], None, [], 0
while True:
    ok, x = c.read()
    if not ok: break
    h, w = x.shape[:2]; g = cv2.cvtColor(cv2.resize(x, (360, 360 * h // w)), cv2.COLOR_BGR2GRAY).astype(int)
    if prev is not None and np.abs(g - prev).mean() < .05: still += 1
    prev = g; r = mesh.process(cv2.cvtColor(x, cv2.COLOR_BGR2RGB)).multi_face_landmarks
    if r:
        p = lambda i: np.array([r[0].landmark[i].x * w, r[0].landmark[i].y * h])
        mouth.append(np.linalg.norm(p(13) - p(14)) / np.linalg.norm(p(10) - p(152)))
        u = p(2) - p(168); u = u / (u @ u)  # brow to nose base: the part of a face that talking does not move
        face.append((n, np.linalg.norm(p(13) - p(14)) * np.linalg.norm(u), (p(152) - p(2)) @ u))
    else: mouth.append(np.nan); noface.append(round(n / fps, 1))
    if n % max(1, int(fps * 2)) == 0: tiles.append(cv2.resize(x, (180, 180 * h // w)))
    n += 1
if not n: sys.exit('cannot read ' + a.video)
say(abs(fps - 24) < .1, 'frame rate', f'{fps:.2f} (24 wanted)')
say(len(noface) <= n * .01, 'face in picture', f'missing in {len(noface)} of {n} frames {sorted(set(noface))[:8]}')
say(still <= 2, 'stuck frames', str(still))
if a.sheet:
    while len(tiles) % 6: tiles.append(np.zeros_like(tiles[0]))
    cv2.imwrite(a.sheet, np.vstack([np.hstack(tiles[i:i + 6]) for i in range(0, len(tiles), 6)]))

# chin: a mouth that talks while the chin says something else looks wrong at once (Mr. D.I.P., 30 Dec 2026)
F = np.array(face); parts = [q for q in np.split(F, np.where(np.diff(F[:, 0]) > 1)[0] + 1) if len(q) >= 48] if len(F) else []
if parts:
    r = [np.corrcoef(q[:, 1], q[:, 2])[0, 1] for q in parts]; size = [len(q) for q in parts]
    say(np.average(r, weights=size) >= CHIN, 'chin follows the mouth', f'{np.average(r, weights=size):.2f} ({CHIN} or more; her originals 0.59 to 0.86) in parts ' + ' '.join(f'{x:.2f}' for x in r))
    o = np.average([q[:, 1].mean() for q in parts], weights=size)
    say(o >= OPEN, 'mouth opens like hers', f'{o:.3f} ({OPEN} or more; her originals 0.179 to 0.213)')

# sound
SR = 16000
raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', a.video, '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
y = np.frombuffer(raw, np.float32).copy()
log = subprocess.run(['ffmpeg', '-hide_banner', '-nostats', '-i', a.video, '-af', 'ebur128=peak=true', '-vn', '-f', 'null', '-'], capture_output=True, text=True).stderr
lufs = float(re.findall(r'I:\s+(-?[\d.]+) LUFS', log)[-1]); peak = float(re.findall(r'Peak:\s+(-?[\d.]+) dBFS', log)[-1])
say(-17 <= lufs <= -13, 'loudness', f'{lufs} LUFS (-17 to -13)'); say(peak <= -1, 'loudest point', f'{peak} dBFS (-1 or lower)')
say(abs(len(y) / SR - n / fps) < .3, 'sound and picture length', f'{len(y)/SR:.2f} s and {n/fps:.2f} s')

# words
from faster_whisper import WhisperModel
segs, _ = WhisperModel('small.en', device='cpu', compute_type='int8', cpu_threads=4).transcribe(y, word_timestamps=True, beam_size=5, condition_on_previous_text=False)
W = [(q.word.strip(), q.start, q.end) for s in segs for q in s.words]
digits = dict(zip('0123456789', 'zero one two three four five six seven eight nine'.split()))
def norm(t):
    t = re.sub(r'\d', lambda m: ' ' + digits[m[0]] + ' ', t.lower().replace('.com', ' dot com').replace("'", '').replace('’', ''))
    return re.findall(r'[a-z]+', re.sub(r'\b(\w)\.(?=\w\b)', r'\1', t))
rep = [(W[i][0], round(W[i][1], 1)) for i in range(1, len(W)) if norm(W[i][0]) and norm(W[i][0]) == norm(W[i - 1][0]) and W[i][1] - W[i - 1][2] < .4]
say(not rep, 'word said twice', str(rep))
if a.script:
    t = re.sub(r'<[^>]+>', '', open(a.script, encoding='utf-8').read())
    if t.startswith('WEBVTT'): t = ' '.join(l for l in t.splitlines()[1:] if '-->' not in l and not l.strip().isdigit() and not l.startswith('NOTE'))
    A, B = norm(t), norm(' '.join(q[0] for q in W)); m = difflib.SequenceMatcher(None, A, B, autojunk=False)
    near = difflib.SequenceMatcher(None, ''.join(A), ''.join(B), autojunk=False).ratio()  # by letters: song titles are never in the recogniser's dictionary
    say(near >= .93, 'words match the script', f'{near:.0%}; listen to: ' + ('; '.join(f"{' '.join(A[i:j]) or '-'} → {' '.join(B[k:l]) or '-'}" for o, i, j, k, l in m.get_opcodes() if o != 'equal') or 'nothing'))

# lips: m, b and p need closed lips
M = np.array(mouth); M = np.where(np.isnan(M), np.nanmedian(M) if (~np.isnan(M)).any() else 1, M); shut = lambda i: M[max(0, i - 3):i + 4].min() < .02
L = [(t, s) for t, s, _ in W if t.lower()[:1] in 'mbp' and int(s * fps) < n]; hit = [shut(int(s * fps)) for _, s in L]; chance = np.mean([shut(i) for i in range(n)])
if len(L) >= 5: say(np.mean(hit) >= .8 and np.mean(hit) - chance > .15, 'lips close on m, b, p', f'{sum(hit)} of {len(L)} (by chance {chance:.0%})' + ''.join(f' · open at {t} {s:.1f}s' for (t, s), k in zip(L, hit) if not k))
else: print('➖ lips: too few m, b, p words to judge')
print('PASSED the machine part. Now look and listen.' if not bad else 'FAILED: ' + ', '.join(bad)); sys.exit(bool(bad))
