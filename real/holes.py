"""Places in the replay where nothing at all is drawn below the horizon, from the pictures of real/plates.mjs. python holes.py <clip> [folder of the plates]
Every number above zero is a hole in the street: the sky shows through."""
import sys, os, numpy as np
from common import *
c=sys.argv[1]; folder=sys.argv[2] if len(sys.argv)>2 else WORK+c+'/plates'; K=np.load(WORK+c+'/scene.npz')['keys']; R=[]
for i,k in enumerate(K):
    f=f'{folder}/{i:04d}.map'
    if os.path.exists(f): R.append((float((np.fromfile(f,np.uint8).reshape(216,384,2)[125:,:,0]==0).mean()*100),int(k)))
R.sort(reverse=True); print(c,len(R),'pictures, more than .2 % empty:',sum(a>.2 for a,_ in R),'worst (picture, percent)',[(k,round(a,1)) for a,k in R[:6]])
