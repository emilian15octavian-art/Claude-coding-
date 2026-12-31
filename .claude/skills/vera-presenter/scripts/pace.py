# keep the free clone's own delivery, only slow it a little and let her breathe where her approved performance does
import subprocess,sys,re,numpy as np,soundfile as sf
from faster_whisper import WhisperModel
m=WhisperModel('small.en',compute_type='int8')
w=[x for s in m.transcribe('human-sample.wav',word_timestamps=True,language='en')[0] for x in s.words]
print(' '.join('%s@%.2f-%.2f'%(x.word.strip(),x.start,x.end) for x in w))
x,sr=sf.read('human-sample.wav'); x=x if x.ndim==1 else x.mean(1)
hop=int(sr*.01); e=np.array([np.sqrt(np.mean(x[i:i+hop]**2)) for i in range(0,len(x)-hop,hop)])
def quiet(a,b): # quietest 10 ms between two words
    a,b=int(a*100),max(int(b*100),int(a*100)+1); return (a+int(np.argmin(e[a:b])))*hop
P={'well':.42,'darling':.75,'vexx':.55,'dip':1.1,'oh':.30,'songs':.35,'good':.7,'yourself':.35,'morning':1.1,'so':.30,'me':.6,'you':1.2}
cuts=[];brand=None
for i,k in enumerate(w[:-1]):
    n=re.sub(r'\W','',k.word.lower())
    if n=='bleeding': brand=w[i].start; break
    end=k.word.strip()[-1] in '.,?!…'
    if n in P and end: cuts.append((quiet(k.end-.06,w[i+1].start+.08),P[n],n))
print(cuts, brand)
rng=np.random.default_rng(3); out=[]; a=0; bs=quiet(brand-.35,brand)
x=x*.8
def slow(y,r):
    sf.write('t.wav',y,sr); subprocess.run(['ffmpeg','-v','error','-y','-i','t.wav','-af','atempo=%.3f'%r,'-ar',str(sr),'t2.wav'],check=True); return sf.read('t2.wav')[0]
def trim(y):
    k=np.abs(y)>.006; i=np.flatnonzero(k)
    if not len(i): return y[:0]
    y=y[max(0,i[0]-int(.02*sr)):i[-1]+int(.07*sr)].copy(); f=int(.012*sr); y[:f]*=np.linspace(0,1,f); y[-f:]*=np.linspace(1,0,f); return y
for c,p,_ in [t for t in cuts if t[0]<bs-int(.1*sr)]+[(bs,1.2,'end')]:
    seg=trim(x[a:c]); a=c
    if len(seg)<.05*sr: continue
    out+=[slow(seg,.95),np.zeros(int(p*.9*sr))]
out.append(trim(x[bs:])); y=np.concatenate(out+[np.zeros(int(.3*sr))])
y+=np.convolve(rng.normal(0,1,len(y)+63),np.ones(64)/64,'valid')[:len(y)]*.0012
sf.write('human-v2.wav',y,sr); d=np.abs(np.diff(y))
print('len',round(len(y)/sr,1),'wpm',round(len(w)/(len(y)/sr)*60),'peak',round(20*np.log10(np.abs(y).max()),1),'biggest jump',round(d.max(),2))
print('hears:',' '.join(s.text.strip() for s in m.transcribe('human-v2.wav',language='en')[0]))
