"""Closes the street for views that the film never had. Seen against the way of the film, or from the side, the learned points leave holes in the road, because no picture asked for them.
The place of the road is known everywhere (ground.py), and so is its colour, from the film picture that came closest. So flat points are laid 2 cm below the road.
Each has a limit (same rule as in growgl.py): it is not drawn within 38 degrees of the way the film looked there, and in between it lies below the filmed points. So the filmed views stay as they were.
python carpet.py <clip> <world> [folder of plates.mjs] [step=0.13]   adds the points at the end of <world>/world.pt (again: replaces them); then light.py, looks.py, pack.py"""
import sys, os, json, math, numpy as np, cv2, torch
from concurrent.futures import ThreadPoolExecutor
from scipy.spatial import cKDTree
from scipy.ndimage import gaussian_filter, distance_transform_edt
from common import *
from dots import undot
from pattern import moves
c,world,*r=sys.argv[1:]; o=dict(step=.13,low=.12,side=38); folder=WORK+c+'/plates'
for a in r:
    if '=' in a: k,v=a.split('='); o[k]=float(v)
    else: folder=a
D=WORK+c+'/'; z=np.load(D+'scene.npz'); g=np.load(groundfile(c)); keys,K=z['keys'],z['K']; n=len(keys); f_=D+world+'/world.pt'; Q=torch.load(f_,map_location='cpu',weights_only=False); s=Q['splats']; old=int(Q.get('carpet',0))
if old: # the last carpet goes first
    m=len(s['means'])-old; Q['splats']=s={k:v[:m] for k,v in s.items()}; Q['share']=Q['share'][:m] if 'share' in Q else None; Q['limit']={k:(v if k=='gates' else v[:m]) for k,v in Q['limit'].items()} if Q.get('limit') else None
if Q.get('turned'): w=Q.pop('turned'); Q['limit']['dir'][w['i']]=w['dir']; Q['limit']['cone'][w['i']]=w['cone']
look=Q['look'].numpy(); up=lambda a: cv2.resize(a.astype(np.float32),(W,H),interpolation=cv2.INTER_LINEAR).reshape(H,W,-1); glass=up(torch.sigmoid(Q['glassV'])[0].permute(1,2,0).numpy()); dark=1-up(torch.sigmoid(Q['glassT']-4)[0,0].numpy()); dots=np.load(D+'dots.npy',mmap_mode='r'); PT=np.load(D+'pattern.npy').astype(np.float32)/255 if os.path.exists(D+'pattern-at.npz') else None; MV=moves(D,n) if PT is not None else None
hood=cv2.dilate((cv2.imread(D+'uhood.png',0)>0).astype(np.uint8),np.ones((9,9)))>0; C=z['C']; R,t=z['R'],z['t']; G=float(g['step']); S=o['step']
# places: the road and what the film saw beside it on the ground
area=(g['mask']|g['mask2']|(cv2.morphologyEx((g['count']>0).astype(np.uint8),cv2.MORPH_OPEN,np.ones((5,5),np.uint8))>0)) if 'mask2' in g else g['mask']; area=cv2.morphologyEx(area.astype(np.uint8),cv2.MORPH_CLOSE,np.ones((9,9),np.uint8))>0
ny,nx=area.shape; X,Y=np.meshgrid(np.arange(g['x0'],g['x0']+nx*G,S),np.arange(g['y0'],g['y0']+ny*G,S)); X,Y=X.ravel(),Y.ravel(); at=lambda a,x,y,i=cv2.INTER_LINEAR: cv2.remap(a.astype(np.float32),((x-g['x0'])/G).astype(np.float32)[None],((y-g['y0'])/G).astype(np.float32)[None],i)[0]
q=np.concatenate([cv2.remap(area.astype(np.float32),((X[j:j+30000]-g['x0'])/G).astype(np.float32)[None],((Y[j:j+30000]-g['y0'])/G).astype(np.float32)[None],cv2.INTER_NEAREST)[0] for j in range(0,len(X),30000)])>.5; X,Y=X[q],Y[q]
way=cKDTree(C[:,:2]); d,_=way.query(np.c_[X,Y]); q=d<26; X,Y=X[q],Y[q]; big=lambda a: np.concatenate([at(a,X[j:j+30000],Y[j:j+30000]) for j in range(0,len(X),30000)]); Z=big(g['height']); P=np.c_[X,Y,Z].astype(np.float32)
# colour: from the pictures that came closest, without reflection, in the neutral tone of the points; the page's own distance map tells what stood in front
acc=np.zeros((len(P),3)); wt=np.zeros(len(P))
def one(i):
    dd=np.hypot(P[:,0]-C[i,0],P[:,1]-C[i,1]); s_=np.flatnonzero(dd<24)
    if not len(s_) or not os.path.exists(f'{folder}/{i:04d}.map'): return None
    p=P[s_]@R[i].T.astype(np.float32)+t[i].astype(np.float32); u=p[:,0]/np.maximum(p[:,2],.1)*K[0,0]+K[0,2]; v=p[:,1]/np.maximum(p[:,2],.1)*K[1,1]+K[1,2]; q=(p[:,2]>2.)&(u>30)&(u<W-30)&(v>20)&(v<H-3); s_,p,u,v=s_[q],p[q],u[q],v[q]
    if not len(s_): return None
    m=np.fromfile(f'{folder}/{i:04d}.map',np.uint8).reshape(216,384,2)[(v/5).astype(int).clip(0,215),(u/5).astype(int).clip(0,383)]; far=.5*np.exp((m[:,0].astype(np.float32)-1)/254*math.log(400)); mv=cv2.dilate((label(c,keys[i])>0).astype(np.uint8),np.ones((35,35)))>0
    ok=(m[:,0]>0)&(np.abs(far/p[:,2]-1)<.14)&~(mv|hood)[v.astype(int),u.astype(int)]; s_,p,u,v=s_[ok],p[ok],u[ok],v[ok]
    if not len(s_): return None
    I=undot(cv2.imread(f'{D}u/{keys[i]:05d}.jpg')[...,::-1].astype(np.float32),dots[i])/255; I=((I-glass)/dark-(cv2.warpAffine(PT,np.float32([[1,0,MV[i,0]],[0,1,MV[i,1]]]),(W,H),borderMode=cv2.BORDER_REPLICATE)*float(MV[i,2]) if PT is not None else 0)-look[i,3:])/np.exp(look[i,:3]); I=cv2.GaussianBlur(I,(0,0),1.2)
    a=np.concatenate([cv2.remap(I,u[None,j:j+30000].astype(np.float32),v[None,j:j+30000].astype(np.float32),cv2.INTER_LINEAR)[0] for j in range(0,len(s_),30000)]); return s_,a,1/p[:,2]**2.5
with ThreadPoolExecutor(8) as ex:
    for e in ex.map(one,range(n)):
        if e: s_,a,w=e; acc[s_]+=a*w[:,None]; wt[s_]+=w
have=wt>0; col=np.zeros((len(P),3),np.float32); col[have]=acc[have]/wt[have,None]; print('places',len(P),'colour from the film',round(float(have.mean()),3),flush=True)
# places no picture showed (below parked cars, close to the start): the nearest known colours, spread softly; far from any known place nothing is laid
tree=cKDTree(P[have,:2]); dist,near=tree.query(P[~have,:2],k=12); w=1/np.maximum(dist,.05)**2; col[~have]=(col[have][near]*w[...,None]).sum(1)/w.sum(1)[:,None]; ok=np.ones(len(P),bool); ok[np.flatnonzero(~have)[dist[:,0]>3]]=False; P,col,have=P[ok],col[ok],have[ok]
# the way the film looked there, and the slope of the ground
_,j=way.query(P[:,:2],k=5); F=np.stack([R[j[:,e],2] for e in range(5)]).mean(0); F[:,2]=0; F/=np.linalg.norm(F,axis=1,keepdims=True); hs=gaussian_filter(g['height'].astype(np.float32),2.); gy,gx=np.gradient(hs,G); sx=np.concatenate([at(gx,P[k:k+30000,0],P[k:k+30000,1]) for k in range(0,len(P),30000)]).clip(-.3,.3); sy=np.concatenate([at(gy,P[k:k+30000,0],P[k:k+30000,1]) for k in range(0,len(P),30000)]).clip(-.3,.3); N=np.c_[-sx,-sy,np.ones(len(P))]; N/=np.linalg.norm(N,axis=1,keepdims=True)
quat=np.c_[1+N[:,2],-N[:,1],N[:,0],np.zeros(len(P))]; quat/=np.linalg.norm(quat,axis=1,keepdims=True); T=lambda a: torch.tensor(np.asarray(a),dtype=torch.float32); m=len(P); mean=P-N*.02
new=dict(means=T(mean),quats=T(quat),scales=torch.log(T(np.tile([S*.62,S*.62,.004],(m,1)))),opacities=torch.full((m,),3.9),sh0=T((np.clip(col,0,1)-.5)/.28209479),shN=torch.zeros((m,)+tuple(s['shN'].shape[1:]))); n0=len(s['means'])
Q['splats']={k:torch.cat([v,new[k].to(v.dtype)]) for k,v in s.items()}; L=Q.get('limit') or dict(dir=torch.zeros(n0,3),cone=torch.full((n0,),4.),near=torch.zeros(n0)); add=dict(dir=T(F),cone=torch.full((m,),math.radians(180-o['side'])),near=torch.zeros(m),zone=torch.zeros(m,dtype=torch.int8)); Q['limit']={k:(v if k=='gates' else torch.cat([v,add[k].to(v.dtype)])) for k,v in L.items()}
# imagined points on the road (grow.py) are not needed where the film knows the road: seen from behind they were dark patches. A limit of 0 means: never drawn, pack.py leaves them out
M=s['means'].numpy(); nf=int(Q.get('filmed',n0)); zone=L['zone'].numpy() if 'zone' in L else np.zeros(n0,np.int8); idx=np.arange(nf,n0)[zone[nf:n0]==0]; dc,jc=cKDTree(P[have,:2]).query(M[idx,:2],distance_upper_bound=S*1.2); q=np.isfinite(dc); idx,jc=idx[q],jc[q]; up_=M[idx,2]-P[have][jc,2]; q=(up_<o['low'])&(up_>-.6); idx=idx[q]
Q['turned']=dict(i=torch.tensor(idx),dir=Q['limit']['dir'][idx].clone(),cone=Q['limit']['cone'][idx].clone()); Q['limit']['cone'][idx]=0.; print('imagined road points left out',len(idx),'of',int((zone[nf:n0]==0).sum()))
Q['share']=torch.cat([Q['share'] if Q.get('share') is not None else torch.full((n0,),1.),torch.full((m,),1e9)]); Q['filmed']=int(Q.get('filmed',n0)); Q['carpet']=m; torch.save(Q,f_+'.new'); os.replace(f_+'.new',f_)
k=D+world+'/parked.pt'
if os.path.exists(k): e=torch.load(k,map_location='cpu',weights_only=False); w=e['owner'][:n0]; e['owner']=torch.cat([w,torch.zeros(m,dtype=w.dtype)]); torch.save(e,k)
print(c,world,'points',n0,'+',m)
