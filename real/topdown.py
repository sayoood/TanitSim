"""Picture of the road from above, 5 cm per pixel, put together from the drive: every place is taken from the pictures that saw it from close by.
python topdown.py <clip>  ->  <work>/<clip>/top.jpg, top.npz (colour, seen, x0, y0, step)"""
import sys, numpy as np, cv2
from common import *
c=sys.argv[1]; D=WORK+c+'/'; z=np.load(D+'scene.npz'); g=np.load(D+'ground.npz'); K,R,t,C,k=z['keys'],z['R'],z['t'],z['C'],z['K']; hood=cv2.imread(D+'uhood.png',0)>0; S=.05; f=int(round(float(g['step'])/S)); Hg=g['height']; ny,nx=Hg.shape
big=cv2.resize(Hg,(nx*f,ny*f),interpolation=cv2.INTER_LINEAR); h,w=big.shape; near=cv2.resize(cv2.dilate(g['mask'].astype(np.uint8),np.ones((9,9))),(w,h),interpolation=cv2.INTER_NEAREST)>0
yy,xx=np.nonzero(near); X=np.c_[g['x0']+(xx+.5)*S-float(g['step'])/2,g['y0']+(yy+.5)*S-float(g['step'])/2,big[yy,xx]].astype(np.float32); col=np.zeros((len(X),3),np.float32); wt=np.zeros(len(X),np.float32)
for i in range(len(K)):
    d2=np.hypot(X[:,0]-C[i,0],X[:,1]-C[i,1]); s=np.flatnonzero(d2<22); p=X[s]@R[i].T.astype(np.float32)+t[i].astype(np.float32); q=p[:,2]>1.5; s,p=s[q],p[q]; u=p[:,0]/p[:,2]*k[0,0]+W/2; v=p[:,1]/p[:,2]*k[1,1]+H/2; q=(u>2)&(u<W-3)&(v>2)&(v<H-3); s,u,v,dz=s[q],u[q],v[q],p[q,2]
    if len(s)==0: continue
    im=cv2.imread(f'{D}u/{K[i]:05d}.jpg'); mv=cv2.dilate((label(c,K[i])>0).astype(np.uint8),np.ones((31,31)))>0; ok=~(mv|hood)[v.astype(int),u.astype(int)]; s,u,v,dz=s[ok],u[ok],v[ok],dz[ok]
    if len(s)==0: continue
    a=cv2.remap(im,u[None].astype(np.float32),v[None].astype(np.float32),cv2.INTER_LINEAR)[0].astype(np.float32) if len(s)<32000 else np.concatenate([cv2.remap(im,u[j:j+30000][None].astype(np.float32),v[j:j+30000][None].astype(np.float32),cv2.INTER_LINEAR)[0] for j in range(0,len(s),30000)]).astype(np.float32)
    # close and in front counts most; the left lower part has a reflection in the glass
    e=1/dz**4; col[s]+=a*e[:,None]; wt[s]+=e
o=np.zeros((h,w,3),np.uint8); q=wt>0; o[yy[q],xx[q]]=np.clip(col[q]/wt[q,None],0,255); np.savez_compressed(D+'top.npz',colour=o,x0=g['x0']-float(g['step'])/2,y0=g['y0']-float(g['step'])/2,step=S); cv2.imwrite(D+'top.jpg',o[::-1],[1,92]); print(c,'top view',o.shape,round(float(q.mean()),2))
