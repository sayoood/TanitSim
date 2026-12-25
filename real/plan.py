"""Chooses camera places for one round of real/extend.py.
python plan.py <clip> <round> <way> <from> <to> <step> [side=-3.2,0] [turn=0,30] [text=fix] [up=1.25] [add=1]
way: "film" (the filmed path) or lane numbers from lanes.json joined by "+" (written by net.mjs), for example 16+5
side: metres to the left (positive) or right; turn: degrees to the left; 180 looks back; add=1: put the places behind those that are already in the round; sort=1: order all of them along the way"""
import sys, os, json, math, numpy as np
from common import *
c,rnd,way,a,b,step=sys.argv[1:7]; a,b,step=float(a),float(b),float(step); o=dict(side='0',turn='0',text='fix',up='',pitch='-4',like='',add='',sort='')
for q in sys.argv[7:]: k,v=q.split('='); o[k]=v
D=WORK+c+'/'
if way=='film': z=np.load(D+'scene.npz'); P=np.c_[z['C'][:,:2],np.arctan2(z['R'][:,2,1],z['R'][:,2,0])]
else:
    L={l['index']:l for l in json.load(open(D+'lanes.json'))}; P=np.concatenate([np.array(L[int(i)]['p']) for i in way.split('+')])
s=np.r_[0,np.cumsum(np.linalg.norm(np.diff(P[:,:2],axis=0),axis=1))]; keep=np.r_[True,np.diff(s)>.05]; P,s=P[keep],s[keep]; h=np.unwrap(P[:,2]); F=D+rnd+'/views.json'; out=json.load(open(F)) if o['add'] and os.path.exists(F) else []
for d in np.arange(a,min(b,s[-1])+1e-6,step):
    x,y,q=np.interp(d,s,P[:,0]),np.interp(d,s,P[:,1]),np.interp(d,s,h)
    for e in map(float,o['side'].split(',')):
        for t in map(float,o['turn'].split(',')):
            v=dict(name=f'{len(out):03d}',x=round(float(x-e*math.sin(q)),3),y=round(float(y+e*math.cos(q)),3),yaw=round(math.degrees(q)+t,2),pitch=float(o['pitch']),text=o['text'],way=round(float(d),1),side=e,turn=t)
            if o['up']: v['up']=float(o['up'])
            if o['like']: v['like']=int(o['like'])
            out.append(v)
if o['sort']: # all directions of one place together, so that they build on each other
    out.sort(key=lambda v: (v['way'],abs(v['turn'])))
    for i,v in enumerate(out): v['name']=f'{i:03d}'
os.makedirs(D+rnd,exist_ok=True); json.dump(out,open(D+rnd+'/views.json','w'),indent=0); print(c,rnd,len(out),'views')
