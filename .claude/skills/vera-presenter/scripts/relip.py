"""LatentSync 1.5 (code Apache-2.0, weights OpenRAIL++: AI must be disclosed) on a plain CPU.
Redraws the whole lower face, chin included, so nothing of the old words is left.
usage: relip.py LATENTSYNC_DIR unet.pt DWPOSE.onnx VAE_DIR WHISPER_DIR base.mp4 voice.wav out.mp4 [--start S] [--steps 10] [--cfg 1.5] [--from i --to j]"""
import argparse, os, sys, time, types, math, subprocess, yaml, cv2, numpy as np, torch, librosa
p=argparse.ArgumentParser(); [p.add_argument(x) for x in 'repo unet pose vae whisper base voice out'.split()]
p.add_argument('--start',type=float,default=0); p.add_argument('--steps',type=int,default=10); p.add_argument('--cfg',type=float,default=1.5); p.add_argument('--to',type=int); p.add_argument('--seed',type=int,default=1247)
A=p.parse_args(); sys.path[:0]=[A.repo,os.path.dirname(os.path.abspath(__file__))]
u=types.ModuleType('latentsync.utils.util'); u.zero_rank_log=lambda l,m:None; import latentsync.utils; sys.modules['latentsync.utils.util']=u
from latentsync.models.unet import UNet3DConditionModel; from diffusers import AutoencoderKL,DPMSolverMultistepScheduler; from transformers import WhisperModel,WhisperFeatureExtractor
from faceland import read,landmarks,smooth
torch.set_grad_enabled(False); torch.set_num_threads(4); T0=time.time(); BF=torch.bfloat16
def log(*x): print(f'{time.time()-T0:6.0f}s',*x,flush=True)
wav,_=librosa.load(A.voice,sr=16000); _,fps=read(A.base,0,1); n=math.floor(len(wav)/16000*fps); n=min(n,A.to or n)
F,_=read(A.base,A.start,n); assert len(F)==n,f'base too short: {len(F)} of {n}'; H,W=F[0].shape[:2]
L,C=landmarks(F,A.pose); L=smooth(L,1.2); log(n,'frames, landmark score min',C.min())
# --- align: brows + nose to the template the model was trained on (their 210x280 crop squeezed to 256x256)
tp=np.array([[17,20],[58,20],[37.5,40]])*2.8; pts=np.stack([L[:,17:22].mean(1),L[:,22:27].mean(1),L[:,[29,30,31,35]].mean(1)],1)
def mat(q):
    c,d=q.mean(0),tp.mean(0); a,b=(q-c)/(q-c).std(),(tp-d)/(tp-d).std(); s=(tp-d).std()/(q-c).std()
    U,_,Vt=np.linalg.svd(a.T@b); R=Vt.T@U.T
    if np.linalg.det(R)<0: Vt[-1]*=-1; R=Vt.T@U.T
    return np.float32(np.diag([256/210,256/280])@np.hstack([s*R,(d-s*R@c)[:,None]]))
M=[mat(q) for q in pts]
def crop(i):
    s=np.linalg.norm(M[i][0,:2]); g=cv2.GaussianBlur(F[i],(0,0),max(.01,.45/s-.45)) if s<.9 else F[i]
    return cv2.warpAffine(g,M[i],(256,256),flags=cv2.INTER_CUBIC,borderMode=cv2.BORDER_REPLICATE)
# --- voice features: every whisper layer, last one before its final norm (as in the original code)
fe=WhisperFeatureExtractor.from_pretrained(A.whisper); en=WhisperModel.from_pretrained(A.whisper).encoder.eval(); last=[]
en.layers[-1].register_forward_hook(lambda m,i,o:last.append(o[0] if isinstance(o,tuple) else o)); E=[]
for i in range(0,len(wav),480000):
    g=wav[i:i+480000]; h=list(en(fe(g,sampling_rate=16000,return_tensors='pt').input_features,output_hidden_states=True).hidden_states); h[-1]=last[-1].reshape(h[0].shape)
    E.append(torch.stack(h,2)[0,:math.ceil(len(g)/320)])
E=torch.cat(E); AU=torch.stack([E[torch.arange((c:=int(i*50/fps))-4,c+6).clamp(0,len(E)-1)].reshape(50,384) for i in range(n)]).to(BF)
cfg=yaml.safe_load(open(A.repo+'/configs/unet/stage2.yaml'))['model']; cfg['norm_eps']=float(cfg['norm_eps']); un=UNet3DConditionModel.from_config(cfg).to(BF).eval()
sd=torch.load(A.unet,map_location='cpu',weights_only=True,mmap=True); sd=sd.get('state_dict',sd); r=un.load_state_dict({k.removeprefix('module.'):v for k,v in sd.items()},strict=False); log('missing',len(r.missing_keys),'unexpected',len(r.unexpected_keys)); del sd
va=AutoencoderKL.from_pretrained(A.vae).eval().to(BF); sf=va.config.scaling_factor
sc=DPMSolverMultistepScheduler(beta_start=.00085,beta_end=.012,beta_schedule='scaled_linear',steps_offset=1,timestep_spacing='trailing') 
mk=cv2.resize(cv2.imread(A.repo+'/latentsync/utils/mask.png'),(256,256),interpolation=cv2.INTER_LANCZOS4)[...,0]/255.; mt=torch.from_numpy(mk)[None,None].float()
hole=cv2.GaussianBlur(cv2.erode((mk<.5).astype(np.float32),np.ones((13,13))),(0,0),4.5)
g=torch.Generator().manual_seed(A.seed); noise=torch.randn((1,4,1,32,32),generator=g).repeat(1,1,16,1,1)
ff=subprocess.Popen(['ffmpeg','-y','-v','error','-f','rawvideo','-pix_fmt','bgr24','-s',f'{W}x{H}','-r',str(fps),'-i','-','-i',A.voice,'-map','0:v','-map','1:a','-c:v','libx264','-crf','14','-preset','fast','-pix_fmt','yuv420p','-c:a','aac','-b:a','192k','-shortest',A.out],stdin=subprocess.PIPE)
enc=lambda x: torch.cat([va.encode(y.to(BF)).latent_dist.mean for y in x.split(8)])*sf
V=lambda z: z.permute(1,0,2,3)[None]
for s in range(0,n,16):
    ix=[min(i,n-1) for i in range(s,s+16)]; cr=np.stack([crop(i) for i in ix]); x=torch.from_numpy(cr[...,::-1].copy()).permute(0,3,1,2).float()/127.5-1
    ref=V(enc(x)); msk=V(enc(x*mt)); m=torch.nn.functional.interpolate(mt,size=(32,32)).to(BF).expand(16,1,32,32); m=V(m); au=AU[ix]
    sc.set_timesteps(A.steps); z=noise.clone()
    for t in sc.timesteps:
        q=torch.cat([z.to(BF),m,msk,ref],1)
        if A.cfg>1:
            o=un(torch.cat([q,q]),t,encoder_hidden_states=torch.cat([torch.zeros_like(au),au])).sample.float(); a0,a1=o.chunk(2); o=a0+A.cfg*(a1-a0)
        else: o=un(q,t,encoder_hidden_states=au).sample.float()
        z=sc.step(o,t,z).prev_sample
    y=torch.cat([va.decode(k.to(BF)/sf).sample for k in z[0].permute(1,0,2,3).split(8)]).float(); y=((y+1)*127.5).clamp(0,255).permute(0,2,3,1).numpy()[...,::-1]
    for k,i in enumerate(range(s,min(n,s+16))):
        fl=cv2.INTER_CUBIC|cv2.WARP_INVERSE_MAP; o=y[k].copy()
        ring=(mk>.5); d=(cr[k].astype(np.float32)-o); o+=(cv2.GaussianBlur(d*ring[...,None],(0,0),14)/(cv2.GaussianBlur(ring.astype(np.float32),(0,0),14)[...,None]+.05))  # carry the skin tone of the untouched part inwards
        big=cv2.warpAffine(o.astype(np.float32),M[i],(W,H),flags=fl,borderMode=cv2.BORDER_REPLICATE); al=np.clip(cv2.warpAffine(hole,M[i],(W,H),flags=cv2.INTER_LINEAR|cv2.WARP_INVERSE_MAP),0,1)[...,None]
        ff.stdin.write((F[i]*(1-al)+big*al).clip(0,255).round().astype(np.uint8).tobytes())
    log(min(n,s+16),'/',n)
ff.stdin.close(); ff.wait(); log('done',A.out,'face scale',float(np.mean([np.linalg.norm(m[0,:2]) for m in M])))
