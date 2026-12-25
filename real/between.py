"""The film pictures between the used ones (30 instead of 10 per second): straightened, with exact camera places. Known 3D points are followed from both neighbours
into the picture between them; where both ways agree, they fix the camera (least squares).
python between.py <clip>  ->  <work>/<clip>/ub/*.jpg, umb/*.png (255 = leave out), between.npz"""
import sys, os, json, time, numpy as np, cv2
from concurrent.futures import ThreadPoolExecutor
from scipy.spatial.transform import Rotation as Ro, Slerp
from common import *
c=sys.argv[1]; D=WORK+c+'/'; z=np.load(D+'scene.npz'); K=[int(k) for k in z['keys']]; R,t,tk=z['R'],z['t'],z['time']; f=float(z['K'][0,0]); tm=np.atleast_1d(times(c)); P=z['points'][(z['track']>=4)&(z['error']<1.2)]; hood=cv2.imread(D+'uhood.png',0)>0; cv2.setNumThreads(1); os.makedirs(D+'ub',exist_ok=True); os.makedirs(D+'umb',exist_ok=True)
Km,Kn=z['maps'][0].reshape(3,3),z['maps'][1].reshape(3,3); m1,m2=cv2.initUndistortRectifyMap(Km,z['dist'],None,Kn,(W,H),cv2.CV_32FC1); hide=json.load(open(D+'private.json')); f2=f
def proj(R_,t_,X): p=X@R_.T+t_; return p[:,:2]/p[:,2:]*f+[W/2,H/2],p[:,2]
opt=dict(winSize=(21,21),maxLevel=3,criteria=(3,30,.01),flags=cv2.OPTFLOW_USE_INITIAL_FLOW)
def pair(i):
    out=[]; k0,k1=K[i],K[i+1]
    if k1-k0<2: return out
    g0,g1=[cv2.cvtColor(cv2.imread(f'{D}u/{k:05d}.jpg'),cv2.COLOR_BGR2GRAY) for k in (k0,k1)]; l0,l1=label(c,k0),label(c,k1); d0=np.load(f'{D}depth/{k0:05d}.npz')['depth'].astype(np.float32); p0,z0=proj(R[i],t[i],P); p1,z1=proj(R[i+1],t[i+1],P)
    ok=(z0>2)&(z1>1.5)&(z0<140)&(p0[:,0]>25)&(p0[:,0]<W-25)&(p0[:,1]>25)&(p0[:,1]<H-25)&(p1[:,0]>25)&(p1[:,0]<W-25)&(p1[:,1]>25)&(p1[:,1]<H-25); q=np.flatnonzero(ok); a=p0[q].astype(int); dv=d0[(a[:,1]*d0.shape[0]//H),(a[:,0]*d0.shape[1]//W)]; q=q[(np.abs(dv/z0[q]-1)<.08)&(l0[a[:,1],a[:,0]]==0)&~hood[a[:,1],a[:,0]]]
    # evenly over the picture
    rng=np.random.default_rng(i); q=rng.permutation(q); cell=(p0[q,0]//80).astype(int)*100+(p0[q,1]//80).astype(int); keep=[]; cnt={}
    for j,e in zip(q,cell):
        if cnt.get(e,0)<9: keep.append(j); cnt[e]=cnt.get(e,0)+1
    q=np.array(keep)
    if len(q)<60: return out
    sl=Slerp([0,1],Ro.from_matrix(np.stack([R[i],R[i+1]]))); C0,C1=z['C'][i],z['C'][i+1]; mv=cv2.dilate(((l0>0)|(l1>0)).astype(np.uint8),np.ones((25,31),np.uint8))
    for r in hide.get(str(k0),[])+hide.get(str(k1),[]): x0,y0,x1,y1=r; w=max(12,(x1-x0)//2); mv[max(0,y0-w):y1+w,max(0,x0-w):x1+w]=1
    mv[hood]=1
    for k in range(k0+1,k1):
        u=(tm[k-1]-tm[k0-1])/(tm[k1-1]-tm[k0-1]); im=cv2.remap(cv2.imread(frame(c,k)),m1,m2,cv2.INTER_LANCZOS4); g=cv2.cvtColor(im,cv2.COLOR_BGR2GRAY); Rk=sl(u).as_matrix(); tt=-Rk@(C0*(1-u)+C1*u); g_,_=proj(Rk,tt,P[q]); g_=g_.astype(np.float32)[:,None]
        a,s0,_=cv2.calcOpticalFlowPyrLK(g0,g,p0[q].astype(np.float32)[:,None],g_.copy(),**opt); b,s1,_=cv2.calcOpticalFlowPyrLK(g1,g,p1[q].astype(np.float32)[:,None],g_.copy(),**opt); a,b=a[:,0],b[:,0]; good=(s0[:,0]>0)&(s1[:,0]>0)&(np.linalg.norm(a-b,axis=1)<1.)&(np.linalg.norm(a-g_[:,0],axis=1)<60)
        if good.sum()<40: out.append((k,i,u,Rk,tt,0,9.)); continue
        m=(a*(1-u)+b*u)[good].astype(np.float64); X=P[q[good]]; rv=cv2.Rodrigues(Rk)[0]; tv=tt.reshape(3,1).copy(); inl=np.ones(len(X),bool)
        for _ in range(4): rv,tv=cv2.solvePnPRefineLM(X[inl],m[inl],z['K'],None,rv,tv); e=np.linalg.norm(cv2.projectPoints(X,rv,tv,z['K'],None)[0][:,0]-m,axis=1); inl=e<max(1.,2.5*np.median(e))
        R2=cv2.Rodrigues(rv)[0]; out.append((k,i,u,R2,tv.ravel(),int(inl.sum()),float(np.median(e)))); cv2.imwrite(f'{D}ub/{k:05d}.jpg',im,[1,95]); cv2.imwrite(f'{D}umb/{k:05d}.png',mv*255)
    return out
t0=time.time()
with ThreadPoolExecutor(8) as ex: L=[x for l in ex.map(pair,range(len(K)-1)) for x in l]
good=[x for x in L if x[5]>=40]; e=np.array([x[6] for x in good]); Cn=np.array([-x[3].T@x[4] for x in good]); lin=np.array([z['C'][x[1]]*(1-x[2])+z['C'][x[1]+1]*x[2] for x in good]); turn=np.array([np.degrees(np.linalg.norm((Slerp([0,1],Ro.from_matrix(np.stack([R[x[1]],R[x[1]+1]])))(x[2]).inv()*Ro.from_matrix(x[3])).as_rotvec())) for x in good])
np.savez(D+'between.npz',keys=[x[0] for x in good],left=[x[1] for x in good],u=[x[2] for x in good],R=np.array([x[3] for x in good]),t=np.array([x[4] for x in good]))
print(c,len(good),'of',len(L),'pictures between; error in pixels',np.percentile(e,[50,90]).round(2),'; away from the straight line between neighbours: cm',(np.percentile(np.linalg.norm(Cn-lin,axis=1),[50,90])*100).round(1),'degrees',np.percentile(turn,[50,90]).round(3),round(time.time()-t0),'s')
