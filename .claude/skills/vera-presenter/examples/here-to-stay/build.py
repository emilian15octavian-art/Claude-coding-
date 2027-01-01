# usage: build.py OUTDIR [--stand-in]   pictures -> clean.mp4 (no text) and captioned.mp4
import json,subprocess as sp,sys,os
S='--stand-in' in sys.argv; F='/workspace/gl-site/public/film/'; G,I,C,T=[F+x+'.mp4' for x in('gray-gatz-be','insurrexion-mania','cornucopium','two')]
V=[('v1',0,49,0),('v2',76,473,20.85),('v3',557,751,30.0),('v4',846,984,.05),('v5',1069,1421,22.4)]
D=[(49,76,G,0),(473,528,C,0),(528,557,G,6.79),(751,775,I,.3),(775,795,C,2.7),(795,846,I,3.0),(984,1017,C,5.45),(1017,1036,G,2.98),(1036,1069,T,.6)]
segs=sorted([(a,b,'v',n,s) for n,a,b,s in V]+[(a,b,'d',f,s) for a,b,f,s in D]); assert segs[0][0]==0 and all(x[1]==y[0] for x,y in zip(segs,segs[1:]))
enc=['-c:v','libx264','-crf','15','-preset','fast','-pix_fmt','yuv420p','-r','24']
ins=[];fc=[]
for i,(a,b,k,f,s) in enumerate(segs):
    n=b-a
    if k=='v':
        src='master/clean.mp4' if S else f'lips/{f}.mp4'; ins+=(['-ss',str(s)] if S else [])+['-i',src]; fc.append(f'[{i}:v]trim=end_frame={n},setpts=N/24/TB,setsar=1,format=yuv420p[s{i}]')
    else:
        x='(iw-ow)/2' if f!=T else '(iw-ow)*0.45'
        ins+=['-ss',str(s),'-i',f]
        fc.append(f"[{i}:v]trim=end_frame={n},setpts=N/24/TB,crop=626:742:{x}:0,scale=1080:1280:flags=lanczos,unsharp=5:5:0.4,pad=1080:1920:0:0:black,setsar=1,format=yuv420p[a{i}];color=black:s=1080x260:r=24:d={n/24+.2},format=yuva420p,geq=lum=16:cb=128:cr=128:a='255*Y/H'[g{i}];[a{i}][g{i}]overlay=0:1020:shortest=1,trim=end_frame={n},setpts=N/24/TB[s{i}]")
N=segs[-1][1]; i=len(segs); ins+=['-i','voice/final48.wav']
fc.append(''.join(f'[s{j}]' for j in range(i))+f'concat=n={i}:v=1[v]'); fc.append(f'[{i}:a]loudnorm=I=-15:TP=-1.5:LRA=7,aresample=48000,atrim=end={N/24}[o]')
o=sys.argv[1]; os.makedirs(o,exist_ok=True)
sp.run(['ffmpeg','-v','error','-y',*ins,'-filter_complex',';'.join(fc),'-map','[v]','-map','[o]',*enc,'-c:a','aac','-b:a','192k','-movflags','+faststart',o+'/clean.mp4'],check=True)
W=json.load(open('cut/words.json')); t=0
CH=[('Mr. D.I.P. gave his hardest job',8),('to someone who does not exist.',6),('Hello, darling.',2),('I am Miss Vera Vexx.',5),('His personal assistant,',3),('and his one official spokeswoman.',5),('And yes, I am AI.',6),('Why me?',2),('Because today, making something',4),('is only half the work.',5),('The other half is shouting about it.',7),('Every. Single. Day.',3),('So he created me to do the shouting.',8),('His projects.',2),('His business.',2),('His merch, coming soon.',4),('I announce it all,',4),('here on his page.',4),('And only here.',3),('Now, the important part.',4),('The ideas, the songs, the stories?',6),('All human.',2),('I am the only one here who is not.',9),('I do not sleep.',4),('I do not get shy.',5),('And I am here to stay.',6),('So tell me.',3),('What should I ask him first?',6)]
assert sum(n for _,n in CH)==len(W),(sum(n for _,n in CH),len(W),[w[0] for w in W])
R=[]
for x,n in CH: R.append([W[t][1],W[t+n-1][2],x]); t+=n
ts=lambda s:f'{int(s//3600)}:{int(s%3600//60):02d}:{s%60:05.2f}'
H='[Script Info]\nPlayResX: 1080\nPlayResY: 1920\nWrapStyle: 0\n[V4+ Styles]\nFormat: Name,Fontname,Fontsize,PrimaryColour,OutlineColour,BackColour,Bold,BorderStyle,Outline,Shadow,Alignment,MarginL,MarginR,MarginV\nStyle: A,Inter,72,&H00FFFFFF,&H00000000,&H00000000,1,1,4,0,8,110,110,1310\n[Events]\nFormat: Layer,Start,End,Style,Text\n'
for j,(a,b,x) in enumerate(R):
    e=min(b+.35,R[j+1][0]-.06) if j+1<len(R) else N/24
    H+=f'Dialogue: 0,{ts(max(0,a-.05))},{ts(e-.0)},A,{x}\n'
open(o+'/cap.ass','w').write(H)
sp.run(['ffmpeg','-v','error','-y','-i',o+'/clean.mp4','-vf',f'ass={o}/cap.ass',*enc[:3],'17',*enc[4:],'-c:a','copy','-movflags','+faststart',o+'/captioned.mp4'],check=True)
print('ok',N/24,'s')
