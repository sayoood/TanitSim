"""What the road of the page lacks against the film: contrast per grain size at the slowest moments of a drive (least blur). python tarfilm.py <clip> <folder with <name>-<t>.jpg> <names,...> <t,t,...>"""
import sys,numpy as np,cv2
from common import *
from tar import above,contrast
c,F,names,ts=sys.argv[1:5]; D=WORK+c+'/'; z=np.load(D+'scene.npz'); g=np.load(groundfile(c)); keys=z['keys']; T=times(c); t=np.array([T[int(k)-1]-T[0] for k in keys]); R={}
for tt in map(float,ts.split(',')):
    i=int(np.argmin(abs(t-tt)))
    for n in ['film']+names.split(','):
        im=cv2.imread(f'{D}u/{int(keys[i]):05d}.jpg' if n=='film' else f'{F}/{n}-{tt}.jpg'); a=above(im,z['R'][i],z['C'][i],z['K'],g,near=5.8,far=8.0,half=.9); R.setdefault(n,[]).append(contrast(a))
print('mm      ',['4-8','8-16','16-32','32-64','64-128','128-256'])
for n,v in R.items(): print(f'{n:8s}',np.median(v,0).round(2).tolist())
