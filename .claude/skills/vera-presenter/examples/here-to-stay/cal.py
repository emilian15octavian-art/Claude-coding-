import glob,librosa,numpy as np,sherpa_onnx as s
for m in sorted(glob.glob('spk/*.onnx')):
    ex=s.SpeakerEmbeddingExtractor(s.SpeakerEmbeddingExtractorConfig(model=m,num_threads=4))
    def e(f):
        x=librosa.load(f,sr=16000)[0]; t=ex.create_stream(); t.accept_waveform(16000,x); t.input_finished(); v=np.array(ex.compute(t)); return v/np.linalg.norm(v)
    R=e('her.wav'); print(m[4:45],{f[4:-4].replace('vera-','')[:18]:round(float(e(f)@R),2) for f in sorted(glob.glob('cal-*.wav'))})
