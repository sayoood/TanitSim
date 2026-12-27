"""Do the lanes lie where the road is drawn? The finished ground of a street from above, 5 cm per dot, with the lanes (yellow), crossings (blue) and the filmed way (red).
python lanecheck.py <clip> <folder of yard> <out.jpg> <branch name | s0:s1>     (lanes.json from net.mjs, ground pictures from yard.py and yardfill.py)"""
import sys, os, json, numpy as np, cv2
from common import *; from branches import load
c,B,out,what=sys.argv[1:5]; B+='/'; m,Br=load(c,B); J=json.load(open(B+'yard-pieces.json')); y=np.load(B+'yard.npz'); dot,s0,WD=float(y['dot']),float(y['s0']),float(y['wide']); CE,HALF=.05,12.
T=np.hstack([cv2.imread(f'{B}full/yard-{i}.png')[:,:J['step']+(0 if i<J['pieces']-1 else 9999)] for i in range(J['pieces'])])
if ':' in what: b=None; u0,u1=map(float,what.split(':'))
else: b=[q for q in Br if q.name==what][0]; u0,u1=0.,float(min(b.end,200))
n=int((u1-u0)/CE)//2*2; uu,gg=np.meshgrid(u0+np.arange(n)*CE,np.arange(HALF,-HALF,-CE))
if b is None: s,d,ok=uu,gg,np.ones(uu.shape,bool)
else: p,t=b.frame(uu.ravel()); ok,s,d,_,_=b.source(p+np.stack([-t[:,1],t[:,0]],-1)*gg.ravel()[:,None]); ok,s,d=[v.reshape(uu.shape) for v in (ok,s,d)]
im=np.zeros(uu.shape+(3,),np.uint8); mx,my=((s-s0)/dot).astype(np.float32),((WD-d)/dot).astype(np.float32)
for k in range(0,n,2000): im[:,k:k+2000]=cv2.remap(T,mx[:,k:k+2000],my[:,k:k+2000],cv2.INTER_AREA)
im[~ok]=0
def at(X):
    if b is None: s_,d_,on=m.at(X); return s_.ravel(),d_.ravel(),on.ravel()
    k=np.hypot(b.p[:,0]-X[:,:1],b.p[:,1]-X[:,1:]).argmin(1); r=X-b.p[k]; t=b.t[k]; al=(r*t).sum(1); return b.u[k]+al,t[:,0]*r[:,1]-t[:,1]*r[:,0],np.abs(al)<.6
S=json.load(open(PUBLIC+c+'/scene.json')); L=[(np.array(l['p'])[:,:2],(255,160,0) if l['junction'] else (0,255,255)) for l in json.load(open(WORK+c+'/lanes.json'))]+[(np.c_[np.array(S['ego']['x'])-S['origin']['x'],S['origin']['z']-np.array(S['ego']['z'])],(80,80,255))]
for X,col in L:
    q,g,on=at(X); on&=(np.abs(g)<HALF)&(q>u0)&(q<u1); D=[(int((a-u0)/CE),int((HALF-e)/CE)) if o else None for a,e,o in zip(q,g,on)]
    for a,e in zip(D,D[1:]):
        if a and e and abs(a[0]-e[0])<60: cv2.line(im,a,e,col,3)
for g in range(-10,11,2): cv2.putText(im,str(g),(4,int((HALF-g)/CE)+6),0,.6,(0,255,0),2)
for q in range(int(u0),int(u1),10): cv2.putText(im,str(q),(int((q-u0)/CE),20),0,.7,(0,0,255),2)
cv2.imwrite(out,np.vstack([im[:,:n//2],np.full((6,n//2,3),255,np.uint8),im[:,n//2:]]),[1,88]); print(what,im.shape)
