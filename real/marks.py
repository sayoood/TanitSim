"""Marks in the replay that the film does not have: places where the live page has a sharp edge and the film is smooth. A mean difference hides them, the eye sees them at once.
python marks.py <clip> list <list.json> [every=9]     pictures for shoot.mjs
python marks.py <clip> score <folder> <sheet.jpg>      the worst places, page beside film. Places made unreadable in the film (faces, plates) also show up: there the page is sharper than the film, which is no fault"""
import sys,os,json,numpy as np,cv2
from common import *
c,mode,where=sys.argv[1:4]; z=np.load(WORK+c+'/scene.npz'); K,t=z['keys'],z['time']
if mode=='list':
    n=int(next((a[6:] for a in sys.argv[4:] if a.startswith('every=')),9)); L=[dict(name=f'm{k:05d}',t=float(t[i]-t[0]),look='filmed',mix=1,glass=True,detail=True) for i,k in enumerate(K) if i%n==1]; json.dump(L,open(where,'w')); print(len(L),'pictures'); sys.exit()
def worst(a,f):
    """strength and place of the strongest edge that only the page has"""
    lap=lambda i: np.abs(i-cv2.blur(i,(9,9))).max(2); ef=cv2.dilate(lap(f),np.ones((9,9))); d=np.clip(lap(a)-1.3*ef-9,0,40)
    smooth=cv2.boxFilter(np.abs(f-cv2.GaussianBlur(f,(0,0),1.)).max(2),-1,(15,15))<.28; d[cv2.dilate(smooth.astype(np.uint8),np.ones((31,31),np.uint8))>0]=0; b=cv2.boxFilter(d,-1,(25,25)); y,x=np.unravel_index(int(b.argmax()),b.shape); return float(b[y,x]),int(x),int(y)
R=[]
for k in K:
    k=int(k)
    if not os.path.exists(f'{where}/m{k:05d}.jpg'): continue
    a,f=cv2.imread(f'{where}/m{k:05d}.jpg'),cv2.imread(f'{WORK}{c}/u/{k:05d}.jpg')
    a,f=[i[8:760,24:1896].astype(np.float32) for i in (a,f)]; v,x,y=worst(a,f); R.append((v,k,x+24,y+8,float(np.abs(a-f).mean())))
R.sort(reverse=True); print(c,len(R),'pictures, mean difference',round(np.mean([r[4] for r in R]),2),'marks: middle',round(np.median([r[0] for r in R]),2),'over 4:',sum(r[0]>4 for r in R))
T=[]
for v,k,x,y,_ in R[:12]:
    print(f'{k:05d}',x,y,round(v,1)); x0,y0=min(max(x-120,0),W-240),min(max(y-70,0),940); q=np.hstack([cv2.imread(p)[y0:y0+140,x0:x0+240] for p in (f'{where}/m{k:05d}.jpg',f'{WORK}{c}/u/{k:05d}.jpg')]); cv2.putText(q,f'{k} {v:.1f}',(4,16),0,.5,(0,0,255),1); T.append(q)
if len(sys.argv)>4 and T: T+=[np.zeros_like(T[0])]*(len(T)%2); cv2.imwrite(sys.argv[4],cv2.resize(np.vstack([np.hstack(T[i:i+2]) for i in range(0,len(T),2)]),None,fx=1.6,fy=1.6,interpolation=cv2.INTER_CUBIC),[1,88])
