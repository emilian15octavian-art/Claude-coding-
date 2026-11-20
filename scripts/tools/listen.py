#!/usr/bin/env python3
"""
👂 Listener: open-source models "listen" to sounds and reels so a human isn't the only check.
  - AudioSet tagger (AST, MIT/Google AudioSet labels, ONNX on the CPU) names what is in a sound (527 classes)
  - faster-whisper (MIT, CPU) writes down any words ("bruh", "huh", "oof")
  - pyloudnorm / numpy measure loudness (LUFS), true peak and how much each effect stands out in a reel

Setup once:  python3 -m venv .venv && .venv/bin/pip install onnxruntime transformers faster-whisper librosa pyloudnorm soundfile huggingface_hub
Run:         .venv/bin/python scripts/tools/listen.py bank            # check the meme/comedy hits in the sound bank
             .venv/bin/python scripts/tools/listen.py reels           # check every reel in public/reels
Writes reports/listen.md. It is a machine check: a person still listens once on a phone before a new sound goes out.
"""
import json, os, subprocess, sys, tempfile
import numpy as np

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
BANK = os.path.join(ROOT, '.claude/skills/video-sound-effects/bank')
SR = 16000

def load(path, sr=SR, mono=True):
    """Decode any audio/video file with ffmpeg to float32 PCM."""
    ch = 1 if mono else 2
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-vn', '-ac', str(ch), '-ar', str(sr), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
    a = np.frombuffer(raw, dtype=np.float32)
    return a if mono else a.reshape(-1, 2)

_tagger = None
def tagger():
    global _tagger
    if _tagger is None:
        import onnxruntime as ort
        from huggingface_hub import hf_hub_download
        repo = 'Xenova/ast-finetuned-audioset-10-10-0.4593'
        model = hf_hub_download(repo, 'onnx/model_quantized.onnx')
        labels = json.load(open(hf_hub_download(repo, 'config.json')))['id2label']
        fe = None  # features computed by kaldi_fbank below (no PyTorch needed)
        sess = ort.InferenceSession(model, providers=['CPUExecutionProvider'])
        _tagger = (fe, sess, labels)
    return _tagger

def tags(audio, k=5):
    fe, sess, labels = tagger()
    x = kaldi_fbank(audio)[None].astype(np.float32)
    logits = sess.run(None, {sess.get_inputs()[0].name: x})[0][0]
    p = 1 / (1 + np.exp(-logits))
    top = np.argsort(-p)[:k]
    return [(labels[str(i)], float(p[i])) for i in top]

def kaldi_fbank(a, n_mels=128, frames=1024, mean=-4.2677393, std=4.5689974):
    """The Kaldi log-mel filterbank AST was trained on (25 ms Hann window, 10 ms hop, 128 mels, pre-emphasis 0.97),
    padded to 1024 frames and normalised like the model card says. Pure numpy, so no PyTorch."""
    a = np.asarray(a, dtype=np.float64)  # raw float samples, as transformers' ASTFeatureExtractor feeds kaldi
    N, hop, nfft = 400, 160, 512
    n = 1 + max(0, (len(a) - N) // hop)
    idx = np.arange(N)[None, :] + hop * np.arange(n)[:, None]
    fr = a[idx] if len(a) >= N else np.zeros((1, N))
    fr = fr - fr.mean(axis=1, keepdims=True)
    fr = np.concatenate([fr[:, :1] * (1 - 0.97), fr[:, 1:] - 0.97 * fr[:, :-1]], axis=1)
    win = 0.5 - 0.5 * np.cos(2 * np.pi * np.arange(N) / (N - 1))  # window_type='hanning'
    spec = np.abs(np.fft.rfft(fr * win, nfft)) ** 2  # (n, 257)
    mel = lambda f: 1127.0 * np.log(1 + f / 700.0)
    lo, hi = mel(20.0), mel(SR / 2)
    d = (hi - lo) / (n_mels + 1)
    fm = mel(np.arange(nfft // 2) * SR / nfft)
    bank = np.zeros((n_mels, nfft // 2 + 1))
    for m in range(n_mels):
        l, c, r = lo + m * d, lo + (m + 1) * d, lo + (m + 2) * d
        up, down = (fm - l) / (c - l), (r - fm) / (r - c)
        bank[m, :nfft // 2] = np.maximum(0, np.minimum(up, down))
    fb = np.log(np.maximum(spec @ bank.T, np.finfo(np.float32).eps))
    fb = fb[:frames] if len(fb) >= frames else np.pad(fb, ((0, frames - len(fb)), (0, 0)))
    return (fb - mean) / (std * 2)

_whisper = None
def words(audio):
    global _whisper
    if _whisper is None:
        from faster_whisper import WhisperModel
        _whisper = WhisperModel('base', device='cpu', compute_type='int8')
    segs, _ = _whisper.transcribe(audio, language='en', beam_size=1, vad_filter=False)
    return ' '.join(s.text.strip() for s in segs).strip()

# What each bank hit should sound like: any of these AudioSet labels in its top 5 (case-insensitive substring match)
EXPECT = {
    300: ['boom', 'explosion', 'thump', 'bass drum', 'rumble', 'drum machine'],
    301: ['scratch'], 302: ['air horn', 'horn', 'vehicle horn'], 303: ['cricket', 'insect'],
    304: ['trombone', 'brass'], 305: ['music', 'orchestra', 'brass', 'timpani', 'singing'], 306: ['crowd', 'roar', 'cheer'],
    307: ['cheer', 'crowd', 'applause'], 308: ['gong', 'bell'], 309: ['music', 'scratch', 'sound effect', 'whoosh'],
    310: ['laugh'], 311: ['speech'], 312: ['boom', 'explosion', 'thump', 'bass'], 313: ['speech', 'grunt'],
    314: ['speech', 'gasp'], 315: ['speech'], 316: ['thump', 'bonk', 'knock', 'wood', 'boing', 'sound effect'],
    317: ['drum roll', 'snare', 'drum'], 319: ['boing'], 320: ['whistle', 'slide', 'sine wave', 'chirp'], 321: ['cash register', 'coin', 'jingle', 'bell'],
    322: ['heart'], 323: ['thunder'], 324: ['buzzer', 'alarm', 'beep'], 325: ['ding', 'chime', 'bell', 'beep'], 326: ['tick'],
}
SAYS = {311: 'bruh', 313: 'oof', 314: 'wow', 315: 'huh'}

def check_bank(out):
    bank = json.load(open(os.path.join(BANK, 'bank.json')))['entries']
    bad = 0
    out.append('## Sound bank (meme and comedy hits)\n\n| # | Sound | Heard (AudioSet top 3) | Words | Verdict |\n|---|---|---|---|---|')
    for e in sorted(bank, key=lambda x: x['n']):
        if e['n'] < 300: continue
        a = load(os.path.join(BANK, e['file']))
        t = tags(a)
        want = EXPECT.get(e['n'], [])
        hit = any(w in lab.lower() for lab, _ in t for w in want)
        said = words(a) if e['n'] in SAYS else ''
        if e['n'] in SAYS: hit = hit or SAYS[e['n']] in said.lower()  # a voice hit passes if it sounds like speech or Whisper hears the word
        verdict = 'OK' if hit else 'CHECK'
        bad += verdict != 'OK'
        out.append(f"| {e['n']} | {e['name']} | {', '.join(f'{l} {p:.2f}' for l, p in t[:3])} | {said or ''} | {verdict} |")
        print(e['n'], e['name'], verdict, t[:2], said)
    out.append(f'\n{bad} sound(s) to check by ear.\n')
    return bad

def lufs(a, sr):
    import pyloudnorm as pyln
    return pyln.Meter(sr).integrated_loudness(a) if len(a) > sr * 0.5 else float('-inf')

def short_term(a, sr, t, win=0.4):
    i0, i1 = int(max(0, t) * sr), int(min(len(a) / sr, t + win) * sr)
    seg = a[i0:i1]
    return 20 * np.log10(np.sqrt(np.mean(seg ** 2)) + 1e-9) if len(seg) else -120

def check_reels(out):
    rdir = os.path.join(ROOT, 'public/reels')
    out.append('## Reels\n\n| Reel | Loudness | True peak | Silent track | What it hears | Verdict |\n|---|---|---|---|---|---|')
    bad = 0
    for f in sorted(os.listdir(rdir)):
        if not f.endswith('.mp4'): continue
        p = os.path.join(rdir, f)
        st = load(p, 48000, mono=False)
        mono = st.mean(axis=1)
        silent = float(np.max(np.abs(mono))) < 1e-4
        L = lufs(st, 48000) if not silent else float('-inf')
        peak = 20 * np.log10(float(np.max(np.abs(st))) + 1e-9)
        heard = '' if silent else ', '.join(l for l, _ in tags(load(p))[:3])
        problems = []
        if not silent and not (-16.5 <= L <= -12.5): problems.append('loudness off target')
        if peak > -0.5: problems.append('near clipping')
        if f.startswith('song-') and not f[5:6].isdigit() and silent: problems.append('song missing')  # song clips (not the silent 'song' carousel reel)
        verdict = 'OK' if not problems else 'CHECK: ' + ', '.join(problems)
        bad += bool(problems)
        out.append(f"| {f} | {'silent' if silent else f'{L:.1f} LUFS'} | {peak:.1f} dBFS | {'yes' if silent else 'no'} | {heard} | {verdict} |")
        print(f, verdict, heard)
    out.append(f'\n{bad} reel(s) to check.\n')
    return bad

if __name__ == '__main__':
    what = sys.argv[1:] or ['bank', 'reels']
    out = ['# 👂 Listener report\n', 'Machine listening (AudioSet tagger + Whisper + loudness). A person still listens once on a phone.\n']
    bad = 0
    if 'bank' in what: bad += check_bank(out)
    if 'reels' in what: bad += check_reels(out)
    os.makedirs(os.path.join(ROOT, 'reports'), exist_ok=True)
    open(os.path.join(ROOT, 'reports/listen.md'), 'w').write('\n'.join(out) + '\n')
    print(f'Report: reports/listen.md ({bad} to check)')
