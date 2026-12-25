"""Estimate wheel positions on normalized, uncompressed source vertices."""
import json
from pathlib import Path
import numpy as np
from scipy.optimize import least_squares
from coachwork64 import models,mesh

def fit(points):
    # The upper arch belongs to the fender. Use the exposed lower arc
    # only, rejecting the inboard part of the curved shoulder.
    low=points[points[:,1]<.10]
    z=(low[:,2].max()+low[:,2].min())*.5
    xlo,xhi=np.percentile(low[:,0],[1,99])
    x=(xlo+xhi)*.5
    band=points[(points[:,1]<.125)&(abs(points[:,0]-x)<.37*(xhi-xlo))&(abs(points[:,2]-z)<.37)]
    assert len(band)>18
    def error(v):
        return np.hypot(band[:,1]-v[0],band[:,2]-v[1])-v[0]
    # The bottom is constrained to ground in the normalized vehicle space.
    keep=abs(error([.34,z]))<.044
    band=band[keep]
    assert len(band)>14
    res=least_squares(error,[.34,z],bounds=([.28,z-.04],[.39,z+.04]),loss='soft_l1',f_scale=.004)
    assert .291<res.x[0]<.38
    return dict(width=float(xhi-xlo),x=float(x),z=float(res.x[1]),r=float(res.x[0]),support=len(band),
                median_mm=float(1000*np.median(abs(res.fun))),p95_mm=float(1000*np.percentile(abs(res.fun),95)))

if __name__=='__main__':
    out={}
    for spec in models:
        v,*_=mesh(*spec)
        hits=[fit(v[(v[:,0]*side>.49)&(v[:,2]*end>.64)]) for end in (-1,1) for side in (-1,1)]
        out[spec[0]]=hits
        print(spec[0])
        for h in hits:print(' '.join(str(round(x,4)) for x in h.values()))
    Path('evidence/wheel-fit69.json').write_text(json.dumps(out,indent=2))
