"""68 face points per frame on a plain CPU (DWPose ONNX), smoothed. Shared by relip.py and syncscore.py."""
import cv2, numpy as np, onnxruntime as ort
def smooth(x,s=1.5):
    r=int(3*s)+1; k=np.exp(-.5*(np.arange(-r,r+1)/s)**2); k/=k.sum()
    p=np.pad(x,((r,r),)+((0,0),)*(x.ndim-1),mode='edge'); return np.apply_along_axis(lambda v:np.convolve(v,k,'valid'),0,p)
def read(path,start=0,n=None):
    c=cv2.VideoCapture(path); fps=c.get(5); c.set(1,round(start*fps)); F=[]
    while n is None or len(F)<n:
        ok,f=c.read()
        if not ok: break
        F.append(f)
    return F,fps
def landmarks(frames,onnx):
    H,W=frames[0].shape[:2]; S=ort.InferenceSession(onnx,providers=['CPUExecutionProvider']); name=S.get_inputs()[0].name
    mean=np.array([123.675,116.28,103.53],np.float32); std=np.array([58.395,57.12,57.375],np.float32)
    def pose(img,cx,cy,h):
        w=h*.75; M=np.float32([[288/w,0,144-cx*288/w],[0,384/h,192-cy*384/h]])
        x=((cv2.warpAffine(img,M,(288,384))-mean)/std).transpose(2,0,1)[None].astype(np.float32); sx,sy=S.run(None,{name:x})
        k=np.stack([sx[0].argmax(-1)/2*w/288+cx-w/2, sy[0].argmax(-1)/2*h/384+cy-h/2],-1)
        return k[23:91], float(np.minimum(sx[0].max(-1),sy[0].max(-1))[23:91].mean())
    L=[];C=[];c=None
    for f in frames:
        if c is None: l,_=pose(f,W/2,H/2,max(H,W/.75)); c=(l.mean(0),np.ptp(l,axis=0).max())
        l,s=pose(f,c[0][0],c[0][1]+c[1]*.4,c[1]*3.2); L.append(l);C.append(s); c=(l.mean(0),np.ptp(l,axis=0).max())
    return np.array(L),np.array(C)
