"""Speed of every tracked road user from the movement of its pixels: which speed over the road explains where the pixels go in the next pictures?
A parked car gives zero, whatever the car with the camera does.   python motion.py <clip>  ->  <work>/<clip>/motion.npz (id, picture, vx, vy, trust)"""
import sys, numpy as np, cv2, time
from concurrent.futures import ThreadPoolExecutor
from common import *
c=sys.argv[1]; D=WORK+c+'/'; z=np.load(D+'scene.npz'); K=z['keys']; n=len(K); R,t,tk=z['R'],z['t'],z['time']; f=z['K'][0,0]; h,w=H//2,W//2; cv2.setNumThreads(2)
grey=lambda i: cv2.cvtColor(cv2.resize(cv2.imread(f'{D}u/{K[i]:05d}.jpg'),(w,h),interpolation=cv2.INTER_AREA),cv2.COLOR_BGR2GRAY); lab_=lambda i: cv2.resize(label(c,K[i]),(w,h),interpolation=cv2.INTER_NEAREST)
def one(i):
    out=[]; j=i+2
    if j>=n: return out
    a,b=grey(i),grey(j); fl=cv2.DISOpticalFlow_create(cv2.DISOPTICAL_FLOW_PRESET_MEDIUM); F=fl.calc(a,b,None); G=fl.calc(b,a,None); la,lb=lab_(i),lab_(j); d=cv2.resize(np.load(f'{D}depth/{K[i]:05d}.npz')['depth'].astype(np.float32),(w,h),interpolation=cv2.INTER_NEAREST); dt=tk[j]-tk[i]; f2=f/2
    for q in np.unique(la):
        if not q: continue
        m=cv2.erode((la==q).astype(np.uint8),np.ones((5,5)))>0
        if m.sum()<40: continue
        y,x=np.nonzero(m); s=np.random.default_rng(1).permutation(len(y))[:1500]; y,x=y[s],x[s]; u1=x+F[y,x,0]; v1=y+F[y,x,1]; ok=(u1>2)&(u1<w-3)&(v1>2)&(v1<h-3); y,x,u1,v1=y[ok],x[ok],u1[ok],v1[ok]
        if len(y)<30: continue
        # there and back must agree, and the pixel must still be on the same road user
        g=G[v1.astype(int),u1.astype(int)]; ok=(np.hypot(F[y,x,0]+g[:,0],F[y,x,1]+g[:,1])<1.)&(lb[v1.astype(int),u1.astype(int)]==q); y,x,u1,v1=y[ok],x[ok],u1[ok],v1[ok]
        if len(y)<25: continue
        dz=d[y,x]; md=np.median(dz); ok=np.abs(dz/md-1)<.35; y,x,u1,v1,dz=y[ok],x[ok],u1[ok],v1[ok],dz[ok]
        if len(y)<25: continue
        P=(np.c_[(x+.5-w/2)/f2*dz,(y+.5-h/2)/f2*dz,dz]-t[i])@R[i]; X=P@R[j].T+t[j]; A=R[j][:,:2]*dt; U=(u1+.5-w/2)/f2; V=(v1+.5-h/2)/f2
        # (X+Av)_x = U (X+Av)_z  and the same for y
        M=np.r_[A[0]-U[:,None]*A[2],A[1]-V[:,None]*A[2]]; r=np.r_[U*X[:,2]-X[:,0],V*X[:,2]-X[:,1]]; wt=np.ones(len(r))
        for _ in range(8): v=np.linalg.lstsq(M*wt[:,None],r*wt,rcond=None)[0]; e=np.abs(M@v-r); sg=max(1e-4*md,1.48*np.median(e)); wt=1/(1+(e/sg/2)**2)
        N=(M*wt[:,None]).T@(M*wt[:,None]); cov=np.linalg.inv(N+1e-9*np.eye(2))*(sg**2+(.25/f2*md)**2)*len(r)/60; out.append((int(q),i,v[0],v[1],float(np.sqrt(np.trace(cov))),float(md)))
    return out
t0=time.time()
with ThreadPoolExecutor(8) as ex: r=[x for l in ex.map(one,range(n)) for x in l]
r=np.array(r); np.savez(D+'motion.npz',r=r); print(c,len(r),'speeds in',round(time.time()-t0),'s')
for q in np.unique(r[:,0]).astype(int): a=r[r[:,0]==q]; b=a[a[:,4]<np.percentile(a[:,4],60)+1e-9]; print(q,'speed',np.round(np.median(np.hypot(b[:,2],b[:,3])),2),'mean way',np.round(np.hypot(*np.median(b[:,2:4],0)),2),'trust',np.round(np.median(b[:,4]),2),'at',round(float(np.median(b[:,5]))),'m, n',len(a))
