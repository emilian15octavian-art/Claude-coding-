"""Speak a script in Vera's own voice, phrase by phrase, with her pauses.
usage: python -I say.py MODEL_DIR HER_SAMPLE.wav LINES.json OUT.wav [SPEAKER_MODEL.onnx] [--takes 3]
LINES.json: [["Well... hello there, darling.", 0.8, 0.7], ...]  text, pause after it in seconds, expression 0.4 to 0.9
With a speaker model (sherpa-onnx) the take closest to her sample is kept. Only for Vera: never copy a real person's voice."""
import sys, json, torch, numpy as np, librosa, soundfile as sf
sys.modules['kernels'] = None; torch.version.cuda = '13.0'  # version check of torchaudio, CPU is still used
from chatterbox.tts import ChatterboxTTS
a = sys.argv[1:]; takes = 3
if '--takes' in a: i = a.index('--takes'); takes = int(a[i+1]); del a[i:i+2]
model, ref, lines, out = a[:4]; judge = None; SR = 24000
if len(a) > 4:
    import sherpa_onnx as s
    ex = s.SpeakerEmbeddingExtractor(s.SpeakerEmbeddingExtractorConfig(model=a[4], num_threads=4))
    def emb(x):
        t = ex.create_stream(); t.accept_waveform(16000, librosa.resample(x, orig_sr=SR, target_sr=16000)); t.input_finished()
        v = np.array(ex.compute(t)); return v / np.linalg.norm(v)
    R = emb(librosa.load(ref, sr=SR)[0]); judge = lambda x: float(emb(x) @ R)
else: takes = 1
P = json.load(open(lines)); m = ChatterboxTTS.from_local(model, 'cpu'); m.prepare_conditionals(ref); L = []
for i, (text, pause, feel) in enumerate(P):
    best = None
    for k in range(takes):
        torch.manual_seed(10*i + k)
        w = m.generate(text, exaggeration=feel, cfg_weight=.3, temperature=.7).squeeze().numpy()
        w = librosa.effects.trim(w, top_db=38)[0].copy(); q = judge(w) if judge else 0
        if best is None or q > best[0]: best = (q, w)
    q, w = best; f = 240; w[:f] *= np.linspace(0, 1, f); w[-f:] *= np.linspace(1, 0, f)
    print(f'{q:.2f} {len(w)/SR:.1f}s {text[:50]}'); L += [w, np.zeros(int(pause*SR), 'float32')]
x = np.concatenate(L); sf.write(out, x, SR)
print('whole', f'{judge(x):.2f}' if judge else '-', 'likeness,', round(sum(len(p[0].split()) for p in P)/(len(x)/SR*1)*60), 'words a minute')
