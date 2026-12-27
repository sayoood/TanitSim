"""Colours of the film for any surface: every spot takes the picture that saw it best (near, not at a flat angle, nothing in front), without the reflections of the windscreen and in the steady tone of the world."""
import os, math, numpy as np, cv2
from concurrent.futures import ThreadPoolExecutor
from common import *
from dots import undot
from pattern import moves
class Film:
    def __init__(s,c,B):
        s.c=c; s.D=D=WORK+c+'/'; z=np.load(D+'scene.npz'); ps=np.load(D+'pose.npz') if os.path.exists(D+'pose.npz') else z; s.R,s.C,s.K,s.keys=ps['R'],ps['C'],z['K'],z['keys']; s.n=len(s.keys); T=np.load(B+'/tone.npz'); s.look=T['look']; s.glass=T['glass'].astype(np.float32); s.dark=T['dark'].astype(np.float32); s.dots=np.load(D+'dots.npy',mmap_mode='r'); s.PT=np.load(D+'pattern.npy').astype(np.float32)/255 if os.path.exists(D+'pattern-at.npz') else None; s.MV=moves(D,s.n) if s.PT is not None else None; s.hood=cv2.dilate((cv2.imread(D+'uhood.png',0)>0).astype(np.uint8),np.ones((15,15)))>0; s.kept={}
    def clean(s,i):
        """film picture i, RGB 0-1, in the neutral tone"""
        if i in s.kept: return s.kept[i]
        I=undot(cv2.imread(f'{s.D}u/{s.keys[i]:05d}.jpg')[...,::-1].astype(np.float32),s.dots[i])/255; m=cv2.warpAffine(s.PT,np.float32([[1,0,s.MV[i,0]],[0,1,s.MV[i,1]]]),(W,H),borderMode=cv2.BORDER_REPLICATE)*float(s.MV[i,2]) if s.PT is not None else 0; I=(((I-s.glass)/s.dark-m-s.look[i,3:])/np.exp(s.look[i,:3])).astype(np.float32)
        if len(s.kept)>24: s.kept.pop(next(iter(s.kept)),None)
        s.kept[i]=I; return I
    def far(s,i):
        m=np.fromfile(f'{s.D}plates/{i:04d}.map',np.uint8).reshape(216,384,2); f=.5*np.exp((m[...,0].astype(np.float32)-1)/254*math.log(400)); f[m[...,0]==0]=0; return f
    def bake(s,X,N,reach=34.,front=.93,sharp=24,ahead=1.,flat=False):
        """X (h,w,3) places, N turn of the surface (3 numbers or per place) -> colour (h,w,3), alpha: 255 seen freely, 90 something stood in front, 0 never in a picture"""
        X=X.astype(np.float32); N=np.broadcast_to(np.asarray(N,np.float32),X.shape); mid=X.reshape(-1,3).mean(0); size=np.linalg.norm(X.reshape(-1,3)-mid,axis=1).max(); cand=[i for i in range(s.n) if np.linalg.norm(s.C[i]-mid)<reach+size]
        def one(i):
            q=(X-s.C[i].astype(np.float32))@s.R[i].T.astype(np.float32); d=q[...,2]; a=np.where(d>ahead,q[...,0]/np.maximum(d,.1)*s.K[0,0]+s.K[0,2],-9e3).astype(np.float32); b=np.where(d>ahead,q[...,1]/np.maximum(d,.1)*s.K[1,1]+s.K[1,2],-9e3).astype(np.float32); ok=(a>4)&(a<W-5)&(b>4)&(b<H-5)
            if ok.mean()<.004: return None
            fm=cv2.remap(cv2.resize(s.far(i),(W,H),interpolation=cv2.INTER_NEAREST),a,b,cv2.INTER_NEAREST); lab=cv2.dilate((label(s.c,s.keys[i])>0).astype(np.uint8),np.ones((13,13)))|s.hood; ok&=cv2.remap(lab.astype(np.uint8),a,b,cv2.INTER_NEAREST)==0
            view=X-s.C[i].astype(np.float32); dist=np.linalg.norm(view,axis=-1); face=(view*N).sum(-1)/dist; res=np.abs(face)/np.maximum(dist,2.)*(dist<reach); free=ok&(fm>d*front-.3); im=s.clean(i)
            t=np.concatenate([cv2.remap(im,a[:,j:j+30000],b[:,j:j+30000],cv2.INTER_CUBIC) for j in range(0,a.shape[1],30000)],1); return t,np.where(free,res,0).astype(np.float32),np.where(ok,res,0).astype(np.float32)
        with ThreadPoolExecutor(6) as p: S=[r for r in p.map(one,cand) if r is not None]
        if not S: return None
        def blend(j):
            top=np.zeros(X.shape[:2],np.float32); soft=[]
            for r in S: w=cv2.GaussianBlur(r[j],(0,0),6)*(r[j]>0); soft.append(w); top=np.maximum(top,w)
            a=np.zeros_like(X); n=np.zeros(X.shape[:2],np.float32)
            for r,w in zip(S,soft): q=(w/np.maximum(top,1e-9))**sharp*(r[j]>0); a+=r[0]*q[...,None]; n+=q
            return a/np.maximum(n,1e-9)[...,None],top
        a,fa=blend(1); b,fb=blend(2); seen=fa>.002; return np.clip(np.where(seen[...,None],a,b),0,1),np.where(seen,255,np.where(fb>.002,90,0)).astype(np.uint8)
