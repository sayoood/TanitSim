"""Puts new recordings of single scenes into a finished film, without the recordings of all other scenes: pictures and music of the rest stay as they are.
python film119-patch.py <shots.py> <folder with the new recordings> <old film.mp4> <new film.mp4> <shot | shot:tile,tile> ...
  shot        the whole shot is made again (clip, split, ...); its recordings must lie in the folder
  shot:0,4    only these tiles of a grid"""
import sys, subprocess, runpy, math, numpy as np, cv2, os
argv=sys.argv; sys.argv=[argv[0],argv[1],argv[2],'-','-']; import film119 as F; sys.argv=argv
from film119 import W, H, FPS, Clip, tags, over, shot
SHOTS=runpy.run_path(argv[1])['SHOTS']; rec,old,new=argv[2:5]; FADE=8; at={}; t=0
for s in SHOTS: n=int(round(s['seconds']*FPS)); at[s['name']]=(t,n,s); t+=n-FADE
total=t+FADE; pipe=lambda out,crf,extra=[],maps=[]: subprocess.Popen(['ffmpeg','-y','-loglevel','error','-f','rawvideo','-pix_fmt','bgr24','-s',f'{W}x{H}','-r',str(FPS),'-i','-',*extra,'-c:v','libx264','-preset','slow' if crf>12 else 'veryfast','-crf',str(crf),'-pix_fmt','yuv420p',*maps,'-movflags','+faststart',out],stdin=subprocess.PIPE)
class Tiles:
    """new tiles, drawn over the old grid"""
    def __init__(s,q,which):
        s.c=int(math.ceil(math.sqrt(len(q['a'])))); s.w,s.h=(W-4*(s.c-1))//s.c,(H-4*(s.c-1))//s.c; s.j=which; s.q=[Clip(q['a'][j],q.get('start',0)) for j in which]
        s.t=tags(tuple((l,(j%s.c)*(s.w+4)+16,(j//s.c)*(s.h+4)+14,False,20) for j,l in enumerate(q.get('labels',[])) if l))
    def frame(s,i,im):
        a=np.zeros_like(im); out=im.copy()
        for j,q in zip(s.j,s.q): r,o=divmod(j,s.c); y,x=r*(s.h+4),o*(s.w+4); a[y:y+s.h,x:x+s.w]=cv2.resize(q.frame(i),(s.w,s.h),interpolation=cv2.INTER_AREA)
        a=over(a,s.t)
        for j in s.j: r,o=divmod(j,s.c); y,x=r*(s.h+4),o*(s.w+4); out[y:y+s.h,x:x+s.w]=a[y:y+s.h,x:x+s.w]
        return out
class Whole:
    def __init__(s,name): s.f=f'{rec}/new-{name}.mp4'; p=pipe(s.f,8); shot(at[name][2],lambda im: p.stdin.write(im.tobytes())); p.stdin.close(); p.wait(); s.q=Clip(f'new-{name}')
    def frame(s,i,im): return s.q.frame(i)
jobs=[]
for a in argv[5:]: name,_,k=a.partition(':'); jobs.append((*at[name][:2],Tiles(at[name][2],[int(x) for x in k.split(',')]) if k else Whole(name))); print(a,'at',round(at[name][0]/FPS,2),'s',flush=True)
rd=subprocess.Popen(['ffmpeg','-loglevel','error','-i',old,'-f','rawvideo','-pix_fmt','bgr24','-'],stdout=subprocess.PIPE,bufsize=W*H*3*4); wr=pipe(new,17,['-i',old],['-map','0:v','-map','1:a','-c:a','copy']); i=0
while True:
    b=rd.stdout.read(W*H*3)
    if len(b)<W*H*3: break
    im=np.frombuffer(b,np.uint8).reshape(H,W,3)
    for t0,n,j in jobs:
        k=i-t0
        if 0<=k<n: q=j.frame(k,im); u=min(1,(k+1)/(FADE+1),(n-k)/(FADE+1)); im=q if u>=1 else cv2.addWeighted(q,u,im,1-u,0)
    wr.stdin.write(im.tobytes()); i+=1
wr.stdin.close(); wr.wait(); print('pictures',i,'of',total); assert i==total,'the shots do not fit the old film'
