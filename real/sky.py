"""Sky of a drive in all directions: only what was filmed is real; the rest continues it (mirrored to the sides, softer towards the top)."""
import math, numpy as np, cv2
from scipy.ndimage import gaussian_filter
from common import *
def seen_sky(c,z):
    """1 where the film saw sky (512 x 2048, all directions)"""
    D=WORK+c+'/'; seen=np.zeros((512,2048),np.float32); f=z['K'][0,0]
    for i in range(0,len(z['keys']),4):
        d=np.load(f"{D}depth/{z['keys'][i]:05d}.npz")['sky']; h,w=d.shape; v,u=np.mgrid[0:h:3,0:w:3]; ok=d[v,u]>.98; r=np.c_[(u[ok]+.5)*W/w-W/2,(v[ok]+.5)*H/h-H/2,np.full(ok.sum(),f)]@z['R'][i]; r/=np.linalg.norm(r,axis=1,keepdims=True); a=((np.arctan2(r[:,0],r[:,1])/math.pi+1)/2*2048).astype(int)%2048; b=np.clip((1-np.arcsin(np.clip(r[:,2],-1,1))/(math.pi/2))/2*512,0,511).astype(int); seen[b,a]=1
    seen=cv2.morphologyEx(seen,cv2.MORPH_CLOSE,np.ones((9,9)))
    return seen
back=lambda k,n: k%(2*n) if k%(2*n)<n else 2*n-1-k%(2*n)   # to and fro through the filmed part, so that no edge appears where it has to be used twice
def fill(sky,seen):
    im=sky[0].permute(1,2,0).clamp(0,1).numpy().astype(np.float32); h,w=seen.shape; blur=lambda x,s: np.stack([gaussian_filter(x[...,q],(s,s*2),mode=('nearest','wrap')) for q in range(x.shape[2])],-1)
    # what may be repeated elsewhere: sky without the dark line of trees at the horizon
    lum=im.mean(2); usual=(gaussian_filter(lum*seen,(6,30),mode=('nearest','wrap'))/np.maximum(gaussian_filter(seen,(6,30),mode=('nearest','wrap')),1e-4)); copy=seen*(lum>usual-.10); copy=cv2.erode(copy,np.ones((3,5)))
    # the widest gap in the ring: continue mirrored from both ends, softly mixed in the middle
    cols=np.flatnonzero(seen[150:256].sum(0)>20); gap=np.diff(np.r_[cols,cols[0]+w]); e=int(np.argmax(gap)); lo,hi=cols[e]+1,cols[e]+gap[e]; L=hi-lo; n=max(1,len(cols)-1); src,conf=im*copy[...,None],copy.copy()
    for k in range(L):
        x=(lo+k)%w; i,j=(lo-1-back(k,n))%w,(hi+back(L-1-k,n))%w; m=1/(1+math.exp((k/max(1,L-1)-.5)*10)); src[:,x]=im[:,i]*copy[:,i,None]*m+im[:,j]*copy[:,j,None]*(1-m); conf[:,x]=copy[:,i]*m+copy[:,j]*(1-m)
    # from coarse to fine, every step fades in where it knows enough
    out=np.broadcast_to(src.sum((0,1))/max(1,conf.sum()),im.shape).astype(np.float32)
    for s in (160,80,40,20,10,5,2.5): c=gaussian_filter(conf,(s,s*2),mode=('nearest','wrap')); a=np.clip(c/.45,0,1)**1.5; out=out*(1-a[...,None])+blur(src,s)/np.maximum(c,1e-4)[...,None]*a[...,None]
    a=gaussian_filter(cv2.erode(seen,np.ones((5,9))),(1.5,4),mode=('nearest','wrap'))[...,None]; return out*(1-a)+im*a
def filled(sky,c,z): s=seen_sky(c,z); return fill(sky,s),s
