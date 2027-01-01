# scratch copy of say.py: cute mood (cfg 0.4), every take kept, run as part PART of 2
import sys,json,torch,numpy as np,librosa,soundfile as sf
sys.modules['kernels']=None; torch.version.cuda='13.0'; torch.set_num_threads(2)
from chatterbox.tts import ChatterboxTTS
import sherpa_onnx as s
part=int(sys.argv[2]); ex=s.SpeakerEmbeddingExtractor(s.SpeakerEmbeddingExtractorConfig(model='spk/wespeaker_en_voxceleb_resnet34_LM.onnx',num_threads=2)); SR=24000
def emb(x):
    t=ex.create_stream(); t.accept_waveform(16000,librosa.resample(x,orig_sr=SR,target_sr=16000)); t.input_finished(); v=np.array(ex.compute(t)); return v/np.linalg.norm(v)
R=emb(librosa.load('her.wav',sr=SR)[0]); P=json.load(open('lines.json')); m=ChatterboxTTS.from_local(sys.argv[1],'cpu'); m.prepare_conditionals('her.wav')
for k in range(3):
    for i,(text,_,feel) in enumerate(P):
        if i%2!=part: continue
        torch.manual_seed(100*i+k); w=m.generate(text,exaggeration=feel,cfg_weight=.4,temperature=.7).squeeze().numpy()
        w=librosa.effects.trim(w,top_db=38)[0]; sf.write(f'takes/{i:02d}-{k}.wav',w,SR); print(i,k,f'{float(emb(w)@R):.2f} {len(w)/SR:.1f}s',flush=True)
