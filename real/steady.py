"""Brightness and colour of the phone over time, in closed form: film picture = drawn picture x gain + offset, per colour, from all quiet pixels (robust fit).
The values learned during the training shook by up to 4 %, because every picture is visited only a few times. In a replay that cancels out; beside the filmed way and in changed light it was a tint.
python steady.py <clip> <world> <folder of real/plates.mjs> [smooth=1.0]   ->  look in <world>/world.pt (the old one stays as look_trained) and public/real/<clip>/film.json; then run detail.py"""
import sys, os, json, numpy as np, cv2, torch
from concurrent.futures import ThreadPoolExecutor
from common import *
c,world,folder,*r=sys.argv[1:]; o=dict(smooth='1.0'); [o.__setitem__(*a.split('=',1)) for a in r]; D=WORK+c+'/'; OUT='G:/Meine Ablage/SayBouBase/raw/Projects/TanitSimA/public/real/'+c+'/'; z=np.load(D+'scene.npz'); keys=z['keys']; n=len(keys)
up=lambda a: cv2.resize(a.astype(np.float32),(W//8,H//8),interpolation=cv2.INTER_AREA).reshape(H//8,W//8,-1); glass=up(cv2.imread(OUT+'glass.jpg')[...,::-1]/255.); dark=1-up(cv2.imread(OUT+'glass-dark.jpg')[...,::-1][...,:1]/255.)*.25; hood=cv2.resize(cv2.dilate((cv2.imread(D+'uhood.png',0)>0).astype(np.uint8),np.ones((25,25))),(W//8,H//8),interpolation=cv2.INTER_NEAREST)>0
def one(i):
    f=f'{folder}/{i:04d}.png'
    if not os.path.exists(f): return None
    B=up(cv2.imread(f)[...,::-1]/255.); I=(up(cv2.imread(f'{D}u/{keys[i]:05d}.jpg')[...,::-1]/255.)-glass)/dark; lab=cv2.dilate((label(c,keys[i])>0).astype(np.uint8),np.ones((41,41))); ok=~hood&(cv2.resize(lab,(W//8,H//8),interpolation=cv2.INTER_NEAREST)==0)&(np.abs(I-B).max(2)<.25); ok[:3]=ok[:,:3]=ok[:,-3:]=False; out=np.zeros(6)
    for j in range(3):
        x,y=B[...,j][ok],I[...,j][ok]; w=np.ones_like(x); g,l=1.,0.
        for _ in range(12):
            A=np.array([[(w*x*x).sum(),(w*x).sum()],[(w*x).sum(),w.sum()]]); b=np.array([(w*x*y).sum(),(w*y).sum()]); p=len(x)*np.diag([.004,.004]); g,l=np.linalg.solve(A+p,b+p@[1,0]); e=np.abs(y-g*x-l); w=1/np.maximum(1,e/.02)
        out[j],out[3+j]=np.log(g),l
    return out
with ThreadPoolExecutor(12) as ex: L=list(ex.map(one,range(n)))
have=np.array([i for i,q in enumerate(L) if q is not None]); V=np.array([L[i] for i in have]); L=np.stack([np.interp(np.arange(n),have,V[:,j]) for j in range(6)],1); s=float(o['smooth'])
if s>0: k=np.exp(-.5*(np.arange(-6,7)/s)**2); k/=k.sum(); L=np.stack([np.convolve(np.pad(L[:,j],6,mode='edge'),k,'valid') for j in range(6)],1)
f=D+world+'/world.pt'; q=torch.load(f,map_location='cpu',weights_only=False); old=np.array(q.get('look_trained',q['look']).tolist()); grey=lambda a: np.exp(a[:,:3])*.6+a[:,3:]
print('effect on a middle grey (.6), steps of 255, jump from picture to picture (mean): trained',np.round(np.abs(np.diff(grey(old),axis=0)).mean(0)*255,2),' now',np.round(np.abs(np.diff(grey(L),axis=0)).mean(0)*255,2)); t=grey(L); print('tint now (green against red and blue), every 24th picture',np.round((t[:,1]-(t[:,0]+t[:,2])/2)[::24]*255,1)); t=grey(old); print('tint before',np.round((t[:,1]-(t[:,0]+t[:,2])/2)[::24]*255,1))
np.save(D+'steady.npy',L)
if '--dry' not in sys.argv and o.get('dry')!='1':
    q['look_trained']=q.get('look_trained',q['look']); q['look']=torch.tensor(L,dtype=torch.float32); torch.save(q,f+'.new'); os.replace(f+'.new',f); j=json.load(open(OUT+'film.json')); j['look']=[[round(float(v),4) for v in r_] for r_ in L]; json.dump(j,open(OUT+'film.json','w'),separators=(',',':')); print('written')
