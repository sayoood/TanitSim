"""Facts of a drive for the paper and the report: length, pictures, road users, accuracy of path and road.
python facts.py <facts.json> <clip> [clip ...]
Road: the camera is fixed to the car, so the road under it is the camera path minus one constant height. Checked with triangulated points on the own lane
(they give only that one constant): half of the points sets the constant, the other half measures the difference. Error of the path: scene.npz 'error'."""
import sys, os, json, numpy as np
from scipy.spatial import cKDTree
from common import *
out,*clips=sys.argv[1:]; res=json.load(open(out)) if os.path.exists(out) else {}
for c in clips:
    D=WORK+c+'/'; z=np.load(D+'scene.npz'); g=np.load(D+'ground.npz'); C=z['C']; P=z['points']; n=len(C); s=np.r_[0,np.cumsum(np.linalg.norm(np.diff(C,axis=0),axis=1))]; ob=json.load(open(D+'objects.json')); f=np.gradient(C,axis=0); f[:,2]=0; f/=np.linalg.norm(f,axis=1,keepdims=True)+1e-9
    d,k=cKDTree(C[:,:2]).query(P[:,:2]); v=P-C[k]; side=np.abs(-v[:,0]*f[k,1]+v[:,1]*f[k,0]); ok=(side<1.2)&(d<1.6)&(v[:,2]<-.9)&(v[:,2]>-2.); h=-v[ok,2]
    # the road is a surface: points of kerbs and cars are far from the most frequent height
    e,b=np.histogram(h,80); mid=b[e.argmax()]+(b[1]-b[0])/2; near=np.abs(h-mid)<.25; h=h[near]; a=np.arange(len(h))%2==0; H0=np.median(h[a]); r=np.abs(h[~a]-H0)*100
    hh=g['height']; iy=((P[:,1]-g['y0'])/g['step']).astype(int); ix=((P[:,0]-g['x0'])/g['step']).astype(int); inn=(iy>=0)&(ix>=0)&(iy<hh.shape[0])&(ix<hh.shape[1]); m=np.zeros(len(P),bool); m[inn]=g['mask'][iy[inn],ix[inn]]; q=P[m,2]-hh[iy[m],ix[m]]; q=np.abs(q[np.abs(q)<.25])*100
    err=float(np.mean(z['error'])) # mean over the points, pixels at a width of 1920
    test=len([i for i in range(n) if i%16==4 and i+1<n])
    res[c]={**res.get(c,{}),'seconds':round((n-1)/10,1),'metres':round(float(s[-1])),'pictures':n,'left':test,'moving':sum(not q['still'] for q in ob),'parked':sum(q['still'] and q['kind']!='person' for q in ob if q['id'] not in REVIEW[c].get('ghosts',[])),'waiting':sum(q['still'] and q['kind']=='person' for q in ob),'people':sum(q['kind']=='person' for q in ob),'pixel':err and round(err,2),'road':round(float(np.median(r)),1),'road_points':int(len(r)),'camera_height':round(float(H0),2),'road_map':round(float(np.median(q)),1),'road_map_points':int(len(q))}; print(c,res[c])
json.dump(res,open(out,'w'),indent=1)
