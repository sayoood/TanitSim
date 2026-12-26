"""Paints streets beyond the film with the film itself. The pieces of quilt.py know where they come from, so every pixel of a new view finds its place in the
real pictures and takes from there what the points do not have: fine structure of plaster, tiles, hedges, asphalt.
python photo.py <clip> <world>            film minus points for every key picture -> <work>/<clip>/miss/ (once per world, on the processor)
from photo import Photo; Photo(clip,world,points,[street]).view(M,X)"""
import sys, os, json, math, time, ctypes, numpy as np, cv2
from concurrent.futures import ThreadPoolExecutor
from common import *
from quilt import *
from film import CORNER
def rod(v): return cv2.Rodrigues(np.asarray(v,np.float64))[0]
def skies(c,z,sky,file):
    """the sky in all directions (sky.py goes on where the film did not look)"""
    if not os.path.exists(file): from sky import fill,seen_sky; np.save(file,fill(sky,seen_sky(c,z)).astype(np.float32))
    return np.load(file)
class Film:
    """the key pictures without glass reflection and with the brightness of the world"""
    def __init__(s,c,world):
        import torch; s.c,s.world=c,world; s.D=WORK+c+'/'; W_=torch.load(s.D+world+'/world.pt',map_location='cpu',weights_only=False,mmap=True); z=np.load(s.D+'scene.npz'); s.keys,s.K=z['keys'],z['K']; R,t=z['R'],z['t']; q=W_['pose'].numpy(); s.look=W_['look'].numpy(); s.sky=skies(c,z,W_['sky'],s.D+world+'/sky-all.npy')
        s.R=np.stack([rod(q[i,:3])@R[i] for i in range(len(R))]); s.t=np.stack([rod(q[i,:3])@t[i]+q[i,3:]*20 for i in range(len(R))]); s.X=np.stack([-r.T@t_ for r,t_ in zip(s.R,s.t)]); s.hood=cv2.dilate((cv2.imread(s.D+'uhood.png',0)>0).astype(np.uint8),np.ones((9,9))); cv2.fillPoly(s.hood,[np.array(CORNER,np.int32)],1); s.hood=s.hood>0; s.park=[q['id'] for q in json.load(open(s.D+'objects.json')) if q['still'] and q['kind']!='person']+list(REVIEW[c]['parked'])
        s.cams=np.stack([np.r_[s.R[i].ravel(),s.X[i],s.K[0,0],s.K[1,1],W/2,H/2,W,H] for i in range(len(R))]).astype(np.float32)
    def picture(s,i):
        """film picture without the reflection in the windscreen (film.py takes out what stands still in the picture while the street moves)"""
        if not hasattr(s,'g'): import film; s.g=film.Film(s.c,s.world,dev='cpu')
        return s.g.clean(i).permute(1,2,0).numpy()
    def still(s,i):
        """1 where nothing moves: no vehicle on its way, no shadow under it, no bonnet"""
        lab=label(s.c,s.keys[i]); lab[np.isin(lab,s.park)]=0; m=(lab>0).astype(np.uint8); m=cv2.dilate(m,np.ones((9,9),np.uint8))
        for q in np.unique(lab):
            y,x=np.nonzero(lab==q)
            if not q or len(y)<40: continue
            y1,hh=y.max(),y.max()-y.min(); a=int(max(3,.16*hh)); m[max(0,y1-int(.12*hh)):min(H,y1+a),max(0,x.min()-a//2):min(W,x.max()+a//2)]=1
        return (m==0)&~s.hood
    def above(s,M,w,h,f,cy):
        """sky seen by a camera"""
        y,x=np.mgrid[0:h,0:w].astype(np.float32); d=np.stack([(x+.5-w/2)/f,(y+.5-h*cy)/f,np.ones_like(x)],-1)@np.asarray(M,np.float32); d/=np.linalg.norm(d,axis=-1,keepdims=True); hh,ww=s.sky.shape[:2]; return cv2.remap(s.sky,(((np.arctan2(d[...,0],d[...,1])/math.pi+1)/2)*ww-.5).astype(np.float32),((1-np.arcsin(np.clip(d[...,2],-1,1))/(math.pi/2))/2*hh-.5).astype(np.float32),cv2.INTER_LINEAR,borderMode=cv2.BORDER_REPLICATE)
def fine(r,m,s=18):
    """only the fine structure: slow changes of brightness and colour differ from film picture to film picture and would show as patches. r: film minus points, m: where it counts"""
    q=cv2.resize(m.astype(np.float32),(W//2,H//2),interpolation=cv2.INTER_AREA); a=cv2.resize(r*m[...,None],(W//2,H//2),interpolation=cv2.INTER_AREA); b=cv2.GaussianBlur(q,(0,0),s/2); low=cv2.GaussianBlur(a,(0,0),s/2)/np.maximum(b,.02)[...,None]; h=r-cv2.resize(low,(W,H),interpolation=cv2.INTER_LINEAR); g=h.mean(2,keepdims=True); return (g+(h-g)*.5)*m[...,None]
def measure(c,world):
    F=Film(c,world); P=read(F.D+world+'.bin'); os.makedirs(F.D+'miss',exist_ok=True); n=len(F.keys); t=time.time(); M=np.lib.format.open_memmap(F.D+'miss/miss.npy','w+',np.int8,(n,H,W,3)); Z=np.lib.format.open_memmap(F.D+'miss/depth.npy','w+',np.uint16,(n,H//2,W//2)); P=np.ascontiguousarray(P,np.float32)
    F.picture(0); ex=ThreadPoolExecutor(5); film=[None]*n; ahead=lambda i: (F.picture(i),F.still(i))
    for i in range(min(8,n)): film[i]=ex.submit(ahead,i)
    e=[]
    for i in range(n):
        if i+8<n: film[i+8]=ex.submit(ahead,i+8)
        o=np.empty((H,W,6),np.float32); lib().street_draw(ptr(P),len(P),ptr(F.cams[i]),ptr(o)); I,m=film[i].result(); film[i]=None; a=o[...,4:5]; base=o[...,:3]+(1-a)*F.above(F.R[i],W,H,F.K[0,0],.5); r=I-base; z=o[...,3]/np.maximum(o[...,4],1e-3); m&=(o[...,4]>.6)&(z<300); M[i]=np.clip(np.rint(fine(r.astype(np.float32),m)*254),-127,127).astype(np.int8); s=m[::2,::2]&m[1::2,::2]&m[::2,1::2]&m[1::2,1::2]; Z[i]=np.where(s,np.clip(z[::2,::2]*100,1,65000),0).astype(np.uint16); e.append(float(np.sqrt((r[m]**2).mean())))
        if i%40==0: print(c,i,n,'left over',round(-20*math.log10(e[-1]),1),'dB',round(time.time()-t),'s',flush=True)
    print(c,'pictures',n,'median',round(-20*math.log10(float(np.median(e))),2),'dB',round(time.time()-t),'s')
class Photo:
    def __init__(s,c,world,points,streets):
        """points: the joined points (array or file), streets: names in the order they were joined"""
        s.F=Film(c,world); s.P=np.ascontiguousarray(read(points) if isinstance(points,str) else points,np.float32); s.M=np.load(s.F.D+'miss/miss.npy',mmap_mode='r'); s.Z=np.load(s.F.D+'miss/depth.npy',mmap_mode='r'); s.S={}
        for k,name in enumerate(streets):
            _,S_,N=plan(c,name); r=S_+[N]; nodes=np.concatenate([q['nodes'] for q in r]).astype(np.float32); a=np.cumsum([0]+[len(q['nodes']) for q in r]); s.S[name]=dict(N=N,tag=1000*(k+1)+1,roads=np.array([[a[i],len(q['nodes']),q['half']] for i,q in enumerate(r)],np.float32),nodes=nodes,map=read(s.F.D+name+'.bin.map').astype(np.float32).copy())
        n=len(s.M); s.pm=(ctypes.c_void_p*n)(*[s.M.ctypes.data+i*s.M[0].nbytes for i in range(n)]); s.pz=(ctypes.c_void_p*n)(*[s.Z.ctypes.data+i*s.Z[0].nbytes for i in range(n)])
    def view(s,street,M,X,w=1248,h=704,f=None,cy=.44,slack=.035,film=True):
        """picture, picture without film detail, distance, piece, how much came from the film"""
        f=f or VF; c=camera(M,X,w,h,f,cy); o=np.empty((h,w,6),np.float32); lib().street_draw(ptr(s.P),len(s.P),ptr(c),ptr(o)); a=o[...,4:5].copy(); sky=(1-a)*s.F.above(M,w,h,f,cy); base=o[...,:3]+sky; g=np.zeros((h,w),np.float32); S=s.S[street]
        if film: lib().street_film(ptr(c),ptr(o),ptr(g),ptr(S['roads']),len(S['roads']),ptr(S['nodes']),ptr(S['map']),len(S['map']),S['tag'],ptr(s.F.cams),s.pm,s.pz,len(s.M),ctypes.c_float(slack))
        return np.clip(o[...,:3]+sky,0,1),np.clip(base,0,1),o[...,3]/np.maximum(o[...,4],1e-3),o[...,5].astype(int),g
if __name__=='__main__': measure(*sys.argv[1:3])
