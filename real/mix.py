"""Real film pixels where the film knows the place, painted ones everywhere else. python mix.py <painted folder> <film pixel folder (png and npz with real)> <out folder>
The painted picture gets the tone of the film around every known place; the border runs softly and never through a thin remainder."""
import sys, os, glob, cv2, numpy as np
a,b,o=sys.argv[1:4]; only='tone' in sys.argv[4:]  # tone: only brightness and colour come from the film side
os.makedirs(o,exist_ok=True); bl=lambda x,s: cv2.GaussianBlur(x,(0,0),s)
for f in sorted(glob.glob(b+'/*.npz')):
    n=os.path.basename(f)[:-4]
    if not os.path.exists(f'{a}/{n}.png'): continue
    R=cv2.imread(f'{b}/{n}.png').astype(np.float32); h,w=R.shape[:2]; N=cv2.resize(cv2.imread(f'{a}/{n}.png'),(w,h),interpolation=cv2.INTER_AREA).astype(np.float32); g=(np.load(f)['real'].astype(np.float32)>.97).astype(np.uint8); ins=cv2.imread(f'{a}/{n}-inside.png',0); g=g if ins is None else g*(cv2.resize(ins,(w,h),interpolation=cv2.INTER_NEAREST)>250)
    g=cv2.morphologyEx(cv2.morphologyEx(g,cv2.MORPH_CLOSE,np.ones((5,5))),cv2.MORPH_OPEN,cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(31,31)))
    # what the painter changed on purpose (broken places) is not taken back: large difference in the large
    d=np.abs(bl(R,6)-bl(N,6)).max(2); m=bl((g>0).astype(np.float32),30); t=bl((R-N)*g[...,None],30)/np.maximum(m,.05)[...,None]*np.clip(m/.15,0,1)[...,None]; N2=np.clip(N+t,0,255); bad=np.abs(bl(R,5)-bl(N2,5)).max(2)>26
    # fine structure that contradicts (a bent lamp post, a torn edge): the painted picture kept the shape of the 3D points and is right there
    p,q=[bl(x.mean(2),1.)-bl(x.mean(2),7.) for x in (R,N2)]; e1,e2,x=bl(p*p,9),bl(q*q,9),bl(p*q,9); odd=(np.maximum(e1,e2)>90)&(x/np.sqrt(e1*e2+1e-3)<.22); bad=bad|odd; g=g*(cv2.dilate(cv2.morphologyEx(bad.astype(np.uint8),cv2.MORPH_OPEN,np.ones((9,9))),np.ones((15,15)))==0)
    g=cv2.morphologyEx(g.astype(np.uint8),cv2.MORPH_OPEN,cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(25,25))); k=np.clip((bl(cv2.erode(g,np.ones((9,9))).astype(np.float32),5)-.1)/.8,0,1)[...,None]*(not only); cv2.imwrite(f'{o}/{n}.png',np.clip(N2*(1-k)+R*k+.5,0,255).astype(np.uint8)); print(n,'film',round(float(k.mean()),2),flush=True)
