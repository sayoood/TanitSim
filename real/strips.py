"""Garden walls, fences and hedges along a filmed street: upright strips on measured lines, painted with the film. They stand along the street, so the film saw the side that a driver sees from the other direction too.
python strips.py <clip> <folder with yard.npz, strips.json, tone.npz>   -> tex/S_<name>-front.png, strips-shape.json
strips.json: [{name, p:[[s,d],..] line in street coordinates, h: height, lift?: lower edge above the ground on the road side, thick?, fix?: 1 = do not move the line to the measured surface, cross?: 1 = the line runs away from the street, seen from the near side}]"""
import sys, os, json, math, numpy as np, cv2
from scipy.spatial import cKDTree
from scipy.ndimage import gaussian_filter1d, median_filter
from filmpaint import *
c,B,*r=sys.argv[1:]; B+='/'; names=r[0].split(',') if r else None; F=Film(c,B); y=np.load(B+'yard.npz'); P,Z,s0,CE,WD,ws,wp,wt=y['P'],y['Z'],float(y['s0']),float(y['cell']),float(y['wide']),y['ws'],y['wp'],y['wt']; v=np.load(WORK+c+'/solid.npz')['v']; T=cKDTree(v[:,:2].astype(np.float32)); DOT=.015; out={}
def place(s,d): p=np.stack([np.interp(s,ws,wp[:,k]) for k in (0,1)],-1); t=np.stack([np.interp(s,ws,wt[:,k]) for k in (0,1)],-1); t/=np.linalg.norm(t,axis=-1,keepdims=True); return p+np.stack([-t[...,1],t[...,0]],-1)*np.asarray(d)[...,None]
def ground(s,d): return cv2.remap(Z.astype(np.float32),((np.asarray(d)+WD)/CE).astype(np.float32).reshape(1,-1),((np.asarray(s)-s0)/CE).astype(np.float32).reshape(1,-1),cv2.INTER_LINEAR,borderMode=cv2.BORDER_REPLICATE)[0]
old=json.load(open(B+'strips-shape.json')) if names and os.path.exists(B+'strips-shape.json') else {}
for q in json.load(open(B+'strips.json')):
    if names and q['name'] not in names: continue
    L=np.array(q['p'],float); e=np.r_[0,np.cumsum(np.hypot(*np.diff(place(L[:,0],L[:,1]),axis=0).T))]; m=max(2,int(round(e[-1]/.5))+1); k=np.linspace(0,e[-1],m); s=np.interp(k,e,L[:,0]); d=np.interp(k,e,L[:,1]); side=np.sign(np.mean(d)) or 1; p=place(s,d); t=np.gradient(p,axis=0); t/=np.linalg.norm(t,axis=1,keepdims=True); nrm=np.stack([-t[:,1],t[:,0]],-1); mid=place(s-1.5,d) if q.get('cross') else place(s,np.zeros(m)); nrm*=np.sign(((mid-p)*nrm).sum(1,keepdims=True)); foot=(ground(s-.4,d) if q.get('cross') else ground(s,d-side*.45))+q.get('lift',0)
    # the line moves to the measured surface: middle distance of the surface points in the height of the strip
    if not q.get('fix'):
        off=np.full(m,np.nan)
        for i in range(m):
            l=T.query_ball_point(p[i],.75); 
            if not l: continue
            w=v[l]; w=w[(w[:,2]>foot[i]+.25*q['h'])&(w[:,2]<foot[i]+.95*q['h'])]
            if len(w)>8: a=(w[:,:2]-p[i])@nrm[i]; off[i]=np.quantile(a,.7)
        ok=np.isfinite(off); 
        if ok.sum()>3: o_=np.interp(np.arange(m),np.flatnonzero(ok),off[ok]); o_=gaussian_filter1d(median_filter(o_,7,mode='nearest'),2,mode='nearest'); p=p+nrm*o_[:,None]; print(q['name'],'moved by',round(float(np.median(o_)),2),'surface known',round(float(ok.mean()),2),end='  ')
    foot=gaussian_filter1d(foot,2,mode='nearest')-.06; h=q['h']+.06; ln=np.r_[0,np.cumsum(np.hypot(*np.diff(p,axis=0).T))]; nw,nh=int(ln[-1]/DOT),int(h/DOT); u=(np.arange(nw)+.5)*DOT; zz=h-(np.arange(nh)+.5)*DOT; X=np.stack([np.broadcast_to(np.interp(u,ln,p[:,0]),(nh,nw)),np.broadcast_to(np.interp(u,ln,p[:,1]),(nh,nw)),np.interp(u,ln,foot)+zz[:,None]],-1); N=np.stack([np.broadcast_to(np.interp(u,ln,nrm[:,0]),(nh,nw)),np.broadcast_to(np.interp(u,ln,nrm[:,1]),(nh,nw)),np.zeros((nh,nw))],-1)
    a,al=F.bake(X,N,reach=26.,front=.9); cv2.imwrite(f"{B}tex/S_{q['name']}-front.png",np.dstack([(a[...,::-1]*255).astype(np.uint8),al])); out[q['name']]=dict(p=p.tolist(),n=nrm.tolist(),foot=foot.tolist(),h=h,thick=q.get('thick',.22),len=float(ln[-1])); print((nh,nw),'free',round(float((al==255).mean()),2),flush=True)
json.dump({**old,**out},open(B+'strips-shape.json','w'))
