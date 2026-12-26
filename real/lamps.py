"""Street lamps of a filmed street: where do the lamps burn in the pictures painted as night? Every bright spot is followed through the film pictures around it; the track gives its place in space.
python lamps.py <clip> <folder with looks and list.json>  ->  <work>/<clip>/lamps.json [{x,y,z,up}] (map: east, north, height; up: height above the road); scene.py takes it over"""
import sys, json, numpy as np, cv2
from common import *
from lookfield import Pairs, rgb
c,folder=sys.argv[1:3]; P=Pairs(c,folder); K=P.z['K']; x0,y0,x1,y1=P.box; g=np.load(groundfile(c)); H_=g['height']; st=float(g['step'])
def gz(x,y): i=int(np.clip((x-g['x0'])/st,0,H_.shape[1]-1)); j=int(np.clip((y-g['y0'])/st,0,H_.shape[0]-1)); return float(H_[j,i])
n=len(P.keys); grey=lambda i,store={}: store.setdefault(i,cv2.imread(f'{P.D}u/{P.keys[i]:05d}.jpg',0)); found=[]
for k in P.L['film']:
    a=rgb(f'{folder}/night/{k:05d}.png').astype(np.float32); i=int(np.flatnonzero(P.keys==k)[0]); m=(a.max(2)>225)&(a[...,1]>120); m=cv2.morphologyEx(m.astype(np.uint8),cv2.MORPH_CLOSE,np.ones((9,9))); kk,_,s,q=cv2.connectedComponentsWithStats(m); sky=cv2.resize(np.load(f'{P.D}depth/{k:05d}.npz')['sky'].astype(np.float32),(W,H),interpolation=cv2.INTER_LINEAR)
    for b in range(1,kk):
        if s[b,4]<20 or s[b,4]>9000: continue
        u=x0+(q[b][0]+.5)*(x1-x0)/a.shape[1]; v=y0+(q[b][1]+.5)*(y1-y0)/a.shape[0]; d=np.array([(u-K[0,2])/K[0,0],(v-K[1,2])/K[1,1],1.])@P.z['R'][i]
        if d[2]/np.linalg.norm(d)<.03: continue
        # a lamp stands in front of the sky: look at a ring around it
        an=np.linspace(0,2*np.pi,24,endpoint=False); ring=[sky[int(np.clip(v+r*np.sin(e),0,H-1)),int(np.clip(u+r*np.cos(e),0,W-1))] for e in an for r in (34,48)]
        if np.mean(np.array(ring)>.5)<.7: continue
        # the darkest thing near the painted light is the head of the lamp in the film
        y,x=np.mgrid[int(max(v-16,0)):int(min(v+17,H)),int(max(u-24,0)):int(min(u+25,W))]; w=np.clip(cv2.GaussianBlur(grey(i),(0,0),8)[y,x].astype(np.float32)-grey(i)[y,x]-12,0,None)
        if w.sum()<200: continue
        p0=np.array([u,v],np.float32); track=[(i,p0)]
        for step in (1,-1):
            p=p0.copy(); j=i
            while 0<=j+step<n and abs(j+step-i)<=14:
                o,ok,e=cv2.calcOpticalFlowPyrLK(grey(j),grey(j+step),p[None,None],None,winSize=(31,31),maxLevel=4); back,ok2,_=cv2.calcOpticalFlowPyrLK(grey(j+step),grey(j),o,None,winSize=(31,31),maxLevel=4)
                if not ok[0,0] or not ok2[0,0] or np.linalg.norm(back[0,0]-p)>1.2: break
                j+=step; p=o[0,0].copy()
                if not (8<p[0]<W-8 and 8<p[1]<H-8): break
                track.append((j,p))
        if len(track)<6: continue
        A=np.zeros((3,3)); B=np.zeros(3); L=[]
        for j,p in track: r=np.array([(p[0]-K[0,2])/K[0,0],(p[1]-K[1,2])/K[1,1],1.])@P.z['R'][j]; r/=np.linalg.norm(r); M=np.eye(3)-np.outer(r,r); A+=M; B+=M@P.z['C'][j]; L.append((j,p))
        X=np.linalg.solve(A,B); e=[]
        for j,p in L: q3=P.z['R'][j]@(X-P.z['C'][j]); e.append(np.linalg.norm(q3[:2]/q3[2]*[K[0,0],K[1,1]]+[K[0,2],K[1,2]]-p) if q3[2]>1 else 99)
        up=X[2]-gz(X[0],X[1]); far=np.linalg.norm(X-P.z['C'][i])
        if np.median(e)<2.5 and 3.4<up<11 and far<90: found.append((X,up,len(track),float(np.median(e))))
found.sort(key=lambda q:-q[2]); out=[]
for X,up,k,e in found:
    if all(np.linalg.norm(X[:2]-np.array([q['x'],q['y']]))>5 for q in out): out.append(dict(x=round(float(X[0]),2),y=round(float(X[1]),2),z=round(float(X[2]),2),up=round(float(up),2),pictures=k,pixel=round(e,2)))
json.dump(out,open(P.D+'lamps.json','w'),indent=1); print(len(found),'spots,',len(out),'lamps'); [print(q) for q in out]
# to look at: the lamps drawn into film pictures
sheet=[]
for i in range(8,n,max(1,n//8)):
    im=cv2.imread(f'{P.D}u/{P.keys[i]:05d}.jpg')
    for q in out:
        r=P.z['R'][i]@(np.array([q['x'],q['y'],q['z']])-P.z['C'][i])
        if r[2]>2: cv2.circle(im,(int(r[0]/r[2]*K[0,0]+K[0,2]),int(r[1]/r[2]*K[1,1]+K[1,2])),int(400/r[2])+6,(0,0,255),3)
    sheet.append(cv2.resize(im[:800],(960,400)))
cv2.imwrite(P.D+'lamps.jpg',np.vstack([np.hstack(sheet[i:i+2]) for i in range(0,len(sheet)//2*2,2)]),[1,85])
