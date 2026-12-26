"""Entrances of the streets that the film never entered: where the new pieces (quilt.py) begin to show. python gates.py <clip>  ->  <work>/<clip>/gates.json
A gate is closed for every place of the filmed camera, so the filmed drive looks the same as before."""
import sys, json, numpy as np
from quilt import *
def gates(c):
    D=WORK+c+'/'; C=np.load(D+'scene.npz')['C'][:,:2]; r=[]
    for name in STREETS[c]:
        _,_,N=plan(c,name); n=N['nodes']; p=n[0,:2]; h=n[24:60,3:5].mean(0); h/=np.linalg.norm(h); d=C-p; s=(d*h).sum(1); l=np.abs(d[:,0]*h[1]-d[:,1]*h[0]); w=8+.3*np.maximum(s,0); near=l<w+3; top=float(s[near].max()) if near.any() else -5.; r.append([round(float(v),3) for v in (*p,*h,top+.3,top+4.3)]); print(name,'film reaches',round(top,1),'m into it, gate',r[-1])
    json.dump(r,open(D+'gates.json','w'))
if __name__=='__main__': gates(sys.argv[1])
