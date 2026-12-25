"""Depth pictures follow the measured road: where a pixel shows the road surface, its distance is where the view ray meets the road; the correction fades out softly.
python settle.py <clip>   (after ground.py; changes depth/*.npz, once: a picture that was settled is marked)"""
import sys, math, numpy as np, cv2
from concurrent.futures import ThreadPoolExecutor
from scipy.spatial import cKDTree
from common import *
c=sys.argv[1]; D=WORK+c+'/'; z=np.load(D+'scene.npz'); g=np.load(D+'ground.npz'); K,R,C,k=z['keys'],z['R'],z['C'],z['K']; Hg=g['height']; S=float(g['step']); T=cKDTree(C[:,:2]); hood=cv2.imread(D+'uhood.png',0)>0
def gz(x,y): i=np.clip((x-g['x0'])/S,0,Hg.shape[1]-1.001); j=np.clip((y-g['y0'])/S,0,Hg.shape[0]-1.001); a,b=np.floor(i).astype(int),np.floor(j).astype(int); u,v=i-a,j-b; return Hg[b,a]*(1-u)*(1-v)+Hg[b,a+1]*u*(1-v)+Hg[b+1,a]*(1-u)*v+Hg[b+1,a+1]*u*v
def one(i):
    f=f'{D}depth/{K[i]:05d}.npz'; q=dict(np.load(f)); d=q['depth'].astype(np.float32); h,w=d.shape; lab=cv2.resize(cv2.dilate((label(c,K[i])>0).astype(np.uint8),np.ones((15,15))),(w,h),interpolation=cv2.INTER_NEAREST); ho=cv2.resize(hood.astype(np.uint8),(w,h),interpolation=cv2.INTER_NEAREST); v,u=np.mgrid[0:h,0:w]; ray=np.stack([((u+.5)*W/w-W/2)/k[0,0],((v+.5)*H/h-H/2)/k[1,1],np.ones_like(d)],-1)@R[i]; ok=(ray[...,2]<-.03)&(lab==0)&(ho==0)&(d>1); vv,uu=np.nonzero(ok); r=ray[vv,uu]
    # where the view ray meets the measured road
    e=np.clip(-float(g['camera'])/r[:,2],1,90)
    for _ in range(12): x=C[i]+r*e[:,None]; e=.5*e+.5*np.clip((gz(x[:,0],x[:,1])-C[i,2])/r[:,2],1,90)
    x=C[i]+r*e[:,None]; ix=np.clip(((x[:,0]-g['x0'])/S).astype(int),0,Hg.shape[1]-1); iy=np.clip(((x[:,1]-g['y0'])/S).astype(int),0,Hg.shape[0]-1); far=T.query(x[:,:2])[0]; on=g['mask'][iy,ix]&(e<38)&(far<13); vv,uu,e,far=vv[on],uu[on],e[on],far[on]
    if len(vv)<200: return 0.,0.
    # own lane first: it is always road, so its error over the distance is the error of the picture there
    a=np.log(e/d[vv,uu]); lane=far<1.6; edges=np.array([3,5,7,10,14,20,28,38]); mid=[]; val=[]
    for lo,hi in zip(edges[:-1],edges[1:]):
        m=lane&(e>=lo)&(e<hi)
        if m.sum()>25: mid.append(math.log((lo*hi)**.5)); val.append(float(np.median(a[m])))
    base=np.interp(np.log(np.maximum(e,1)),mid,val) if mid else np.zeros(len(e)); good=np.abs(a-base)<.05+.02*np.minimum(far,8)/8+.5*np.abs(base)*(far<5); num=np.zeros_like(d); den=np.zeros_like(d); num[vv[good],uu[good]]=a[good]; den[vv[good],uu[good]]=1; b=cv2.GaussianBlur(num,(0,0),5)/(cv2.GaussianBlur(den,(0,0),5)+.12); q['depth']=(d*np.exp(b)).astype(np.float16); q['settled']=np.array(1); np.savez_compressed(f,**q); m=lane
    return float(np.median(np.abs(a[m]))) if m.any() else 0.,float(np.median(np.abs(np.log(e/q['depth'][vv,uu].astype(np.float32)))[m])) if m.any() else 0.
with ThreadPoolExecutor(8) as ex: r=np.array(list(ex.map(one,range(len(K)))))
print(c,'road in the depth pictures against the measured road: typical',(np.median(r,0)*100).round(2),'% before and after, worst picture',(r.max(0)*100).round(1))
