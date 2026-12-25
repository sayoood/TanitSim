"""Fit a sloped rear plate in each recess. Check full triangles in the footprint."""
from pathlib import Path
import numpy as np
from coachwork64 import models,mesh
import json
# Measured usable heights of the five car recesses, in metres above the tire base.
sills=[.812,.748,.764,.768,.776]
def clip(poly,k,b,sign):
    out=[]
    for i,c in enumerate(poly):
        a=poly[i-1]
        ai=sign*(a[k]-b)>=0
        ci=sign*(c[k]-b)>=0
        if ai!=ci:out.append(a+(c-a)*((b-a[k])/(c[k]-a[k])))
        if ci:out.append(c)
    return out
def fit(spec,center):
    v,ix,*_=mesh(*spec)
    t=v[ix]
    near=np.all(abs(t.mean(1)[:,:2]-[0,center])<[.38,.115],axis=1)&(t[:,:,2].mean(1)>spec[3]*.5-.22)
    xy=t[near].reshape(-1,3)
    mid=xy[(abs(xy[:,0])<=.213)&(abs(xy[:,1]-center)<=.053)]
    slope=float(np.clip(np.polyfit(mid[:,1]-center,mid[:,2],1)[0],-.57,.1))
    # Bound exact projection of all triangles intersecting the plate footprint.
    height=.058/np.hypot(1,slope)
    lo,hi=t.min(1),t.max(1)
    relevant=t[(lo[:,0]<=.265)&(hi[:,0]>=-.265)&(lo[:,1]<=center+height)&(hi[:,1]>=center-height)&(hi[:,2]>spec[3]*.5-.25)]
    points=[]
    for tri in relevant:
        p=tri
        for k,b,sign in [(0,-.265,1),(0,.265,-1),(1,center-height,1),(1,center+height,-1)]:p=clip(p,k,b,sign)
        points.extend(p)
    points=np.array(points)
    z=points[:,2]-slope*(points[:,1]-center)
    target=z.max()+.006
    return dict(y=center,z=target,slope=slope,tilt=np.arctan(slope),triangles=len(relevant),
                minGapMm=(target-z.max())*1e3,medianGapMm=np.median(target-z)*1e3,
                maxGapMm=(target-z.min())*1e3)
if __name__=='__main__':
    data={s[0]:fit(s,y) for s,y in zip(models,sills)}
    print(json.dumps(data,indent=2))
    Path('evidence/plates66.json').write_text(json.dumps(data,indent=2))
