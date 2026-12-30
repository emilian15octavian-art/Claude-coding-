"""Do the lips match the voice? SyncNet (MIT, joonson/syncnet_python) on a plain CPU.
usage: syncscore.py SYNCNET_DIR syncnet_v2.model DWPOSE.onnx video[@start@seconds] ...
offset = frames (25 fps) between lips and voice, 0 is right. conf: higher is better; compare with her own kit clips."""
import sys, os, subprocess, tempfile, numpy as np, torch, cv2
D,W,P,*V=sys.argv[1:]; sys.path[:0]=[D,os.path.dirname(os.path.abspath(__file__))]
from SyncNetModel import S; from faceland import read,landmarks,smooth; import python_speech_features as psf
torch.set_grad_enabled(False); torch.set_num_threads(4)
net=S(num_layers_in_fc_layers=1024); net.load_state_dict(torch.load(W,map_location='cpu',weights_only=True)); net.eval()
for a in V:
    v,*q=a.split('@'); st=float(q[0]) if q else 0; F,fps=read(v,st,round(float(q[1])*24) if len(q)>1 else None)
    # frames are read as 25 fps and the voice is sped up by the same amount, so no frame is doubled
    w=subprocess.run(['ffmpeg','-v','error','-ss',str(st),'-i',v,'-t',str(len(F)/fps),'-af',f'atempo={25/fps}','-ac','1','-ar','16000','-f','s16le','-'],capture_output=True).stdout
    w=np.frombuffer(w,np.int16); L=smooth(landmarks(F,P)[0],2)
    x0,x1=L[:,:,0].min(1),L[:,:,0].max(1); y1=L[:,:,1].max(1); y0=y1-(y1-L[:,17:27,1].min(1))*1.28
    bs=np.maximum(x1-x0,y1-y0)/2; cy=(y0+y1)/2; cx=(x0+x1)/2; I=[]
    for f,b,x,y in zip(F,smooth(bs,3),smooth(cx,2),smooth(cy,2)):
        s=224/(2*b*1.4); I.append(cv2.warpAffine(f,np.float32([[s,0,112-x*s],[0,s,-(y-b)*s]]),(224,224),flags=cv2.INTER_AREA,borderValue=(110,)*3))
    im=torch.from_numpy(np.stack(I)).permute(3,0,1,2)[None].float(); m=torch.from_numpy(psf.mfcc(w,16000).T.copy())[None,None].float()
    n=min(len(I),len(w)//640)-5; vf=[];af=[]
    for i in range(0,n,16):
        r=range(i,min(n,i+16)); vf.append(net.forward_lip(torch.cat([im[:,:,j:j+5] for j in r]))); af.append(net.forward_aud(torch.cat([m[...,j*4:j*4+20] for j in r])))
    vf,af=torch.cat(vf),torch.cat(af); pd=torch.nn.functional.pad(af,(0,0,15,15)); d=torch.stack([torch.nn.functional.pairwise_distance(vf[[i]].repeat(31,1),pd[i:i+31]) for i in range(n)],1).mean(1)
    k=int(d.argmin()); print(f'{os.path.basename(v)[-34:]:34s}@{st:<5} n={n:4d} offset {15-k:+d} conf {float(d.median()-d[k]):.2f} dist {float(d[k]):.2f} | conf at 0: {float(d.median()-d[15]):.2f}',flush=True)
