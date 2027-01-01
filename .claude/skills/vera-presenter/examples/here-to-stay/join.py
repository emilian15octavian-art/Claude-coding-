import json,sys,numpy as np,librosa,soundfile as sf
L=json.load(open('lines.json')); P=[int(c) for c in sys.argv[1]]; out=sys.argv[2]; SR=24000
rng=np.random.default_rng(3); seq=[]; t=0; marks=[]
for i,(l,k) in enumerate(zip(L,P)):
    x,_=librosa.load(f'takes/{i:02d}-{k}.wav',sr=SR); _,(a,b)=librosa.effects.trim(x,top_db=38)
    x=x[max(0,a-int(.03*SR)):min(len(x),b+int(.08*SR))].copy()
    r=np.sqrt(np.mean(x[np.abs(x)>.02]**2)); x*=min(.11/r,.92/np.abs(x).max())
    f=int(.012*SR); x[:f]*=np.linspace(0,1,f); x[-f:]*=np.linspace(1,0,f)
    marks.append([round(t/SR,3),round((t+len(x))/SR,3),l[0]]); p=np.zeros(int(l[1]*SR)); seq+=[x,p]; t+=len(x)+len(p)
y=np.concatenate(seq); y+=rng.normal(0,.00025,len(y)); sf.write(out,y,SR); json.dump(marks,open(out[:-4]+'.json','w'),indent=0)
print(out,round(len(y)/SR,2),'s'); [print(*m) for m in marks]
