"""Cuts parked vehicles out of the trained still world, so that each can be removed, moved, painted or replaced like every other road user.
A point belongs to a vehicle when it lies near its box and falls into its outline in most pictures. Below each vehicle a piece of clean road is made from the
ground around it; the browser shows it only when the vehicle is gone.
python cut.py <clip> <world>  ->  <work>/<clip>/<world>/parked.pt {owner per point, ids, boxes, patches}, parked.jpg"""
import sys, json, math, numpy as np, torch, cv2
from scipy.spatial import cKDTree
from common import *
c,world=sys.argv[1:3]; D=WORK+c+'/'; W0=torch.load(D+world+'/world.pt',map_location='cpu',weights_only=False); s={k:v.numpy() for k,v in W0['splats'].items()}; z=np.load(D+'scene.npz'); g=np.load(D+'ground.npz'); K,R,t,k=z['keys'],z['R'],z['t'],z['K']; S=float(g['step']); Hg=g['height']; O=[q for q in json.load(open(D+'objects.json')) if q['still'] and q['kind']!='person' and not q.get('drop')]
def gz(x,y): i=np.clip((np.asarray(x)-g['x0'])/S,0,Hg.shape[1]-1.001); j=np.clip((np.asarray(y)-g['y0'])/S,0,Hg.shape[0]-1.001); a,b=np.floor(i).astype(int),np.floor(j).astype(int); u,v=i-a,j-b; return Hg[b,a]*(1-u)*(1-v)+Hg[b,a+1]*u*(1-v)+Hg[b+1,a]*(1-u)*v+Hg[b+1,a+1]*u*v
P=s['means']; op=1/(1+np.exp(-s['opacities'])); up=P[:,2]-gz(P[:,0],P[:,1]); T=cKDTree(P[:,:2]); owner=np.zeros(len(P),np.int32); score=np.zeros(len(P),np.float32); ids=[]; boxes=[]; patches=[]; labs={}
def lab(i):
    if i not in labs: labs[i]=label(c,K[i])
    return labs[i]
for q in O:
    p=np.array(q['xy'][0]); a=q['yaw'][0]; L,Wd,H_=q['size']; lift=float(q.get('up',[0])[0]); near=np.array(T.query_ball_point(p,math.hypot(L,Wd)/2+.9)); 
    if len(near)<400: print(q['id'],'too few points',len(near)); continue
    d=P[near,:2]-p; f=d[:,0]*math.cos(a)+d[:,1]*math.sin(a); l=-d[:,0]*math.sin(a)+d[:,1]*math.cos(a); ok=(np.abs(f)<L/2+.6)&(np.abs(l)<Wd/2+.5)&(up[near]-lift>.05)&(up[near]-lift<H_+.45); near,f,l=near[ok],f[ok],l[ok]
    V=[i for i in range(len(K)) if q['first']<=K[i]<=q['last']]; area=[]
    for i in V[::max(1,len(V)//24)]: area.append(((lab(i)==q['id']).sum(),i))
    V=[i for n,i in sorted(area,reverse=True)[:12] if n>400]
    if not V: print(q['id'],'never large enough'); continue
    inn=np.zeros(len(near)); seen=np.zeros(len(near))
    for i in V:
        x=P[near]@R[i].T+t[i]; u=(x[:,0]/x[:,2]*k[0,0]+W/2).astype(int); v=(x[:,1]/x[:,2]*k[1,1]+H/2).astype(int); see=(x[:,2]>.5)&(u>=0)&(u<W)&(v>=0)&(v<H); m=cv2.dilate((lab(i)==q['id']).astype(np.uint8),np.ones((5,5)))>0; oth=(lab(i)>0)&~m; hit=np.zeros(len(near),bool); hit[see]=m[v[see],u[see]]; hid=np.zeros(len(near),bool); hid[see]=oth[v[see],u[see]]; seen+=see&~hid; inn+=hit
    r=inn/np.maximum(seen,1); core=(np.abs(f)<L/2+.12)&(np.abs(l)<Wd/2+.12); mine=((seen>=1)&(r>np.where(core,.45,.8)))|((seen==0)&core&(up[near]>.12)); j=near[mine]; val=np.where(core[mine],1,.5)+r[mine]; better=val>score[j]; j=j[better]; score[j]=val[better]; owner[j]=len(ids)+1; ids.append(q['id'])
    # the box that the points really fill
    o=op[near[mine]]>.3; ff,ll,zz=f[mine][o],l[mine][o],up[near[mine]][o]
    if len(ff)>300: lo,hi=np.percentile(ff,[1,99]); la,ha=np.percentile(ll,[1,99]); print(q['id'],'points',len(j),'pictures',len(V),'fills forward',lo.round(2),hi.round(2),'side',la.round(2),ha.round(2),'top',np.percentile(zz,99).round(2),'size',q['size'])
    boxes.append(dict(id=q['id'],x=float(p[0]),y=float(p[1]),yaw=a,up=lift,size=q['size'],points=int(len(j))))
    # clean road below: colours from the ground around the vehicle, without its shadow
    ring=np.array(T.query_ball_point(p,math.hypot(L,Wd)/2+1.6)); d=P[ring,:2]-p; fr=d[:,0]*math.cos(a)+d[:,1]*math.sin(a); lr=-d[:,0]*math.sin(a)+d[:,1]*math.cos(a); gr=(np.abs(up[ring])<.06)&(op[ring]>.4)&((np.abs(fr)>L/2+.55)|(np.abs(lr)>Wd/2+.55)); rg=ring[gr]
    if len(rg)<60: patches.append(None); continue
    col=s['sh0'][rg]*.28209479+.5; lum=col.mean(1); good=lum>np.percentile(lum,30); rg,col=rg[good],col[good]; n1,n2=int((L+.7)/.16),int((Wd+.7)/.16); fx,ly=np.meshgrid((np.arange(n1)+.5)/n1*(L+.7)-(L+.7)/2,(np.arange(n2)+.5)/n2*(Wd+.7)-(Wd+.7)/2); fx,ly=[v.ravel()+np.random.RandomState(1).uniform(-.05,.05,v.size) for v in (fx,ly)]; X=np.c_[p[0]+fx*math.cos(a)-ly*math.sin(a),p[1]+fx*math.sin(a)+ly*math.cos(a)]; w,nn=cKDTree(P[rg,:2]).query(X,k=min(24,len(rg))); wt=1/(w+.3)**2; wt=wt/wt.sum(1)[:,None]; cl=(col[nn]*wt[...,None]).sum(1)+np.random.RandomState(2).normal(0,.012,(len(X),1)); edge=np.clip(np.minimum((L+.7)/2-np.abs(fx),(Wd+.7)/2-np.abs(ly))/.3,.15,1)
    patches.append(dict(means=np.c_[X,gz(X[:,0],X[:,1])+.012].astype(np.float32),rgb=cl.astype(np.float32),scales=np.tile([.115,.115,.004],(len(X),1)).astype(np.float32),opacities=(.96*edge).astype(np.float32),near=rg[nn].astype(np.int32),weight=wt.astype(np.float32)))
torch.save(dict(owner=torch.tensor(owner),ids=ids,boxes=boxes,patches=patches),D+world+'/parked.pt'); print(c,len(ids),'parked vehicles cut out,',int((owner>0).sum()),'points')
