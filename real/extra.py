"""Painted views of the extension as additional pictures for the fine structure (src/real-detail.js), so that streets the film never entered are as clear as the filmed one.
python extra.py <clip> <out folder> <round> [<round> ...]     run after grow.py; a round is the folder with its views.json
Writes <out folder>/views.json (for plates.mjs) and <out folder>/extra.json (for detail.py extra=<out folder>). Order:
 a round of dense.py (many pictures of a new street) works as well, every=2 takes every second one
 python extra.py village X g;  node plates.mjs village X <port> 1 X/views.json;  python detail.py village <plates> extra=X"""
import sys, os, json, math, numpy as np
from common import *
c,out,*rounds=sys.argv[1:]; every=next((int(a[6:]) for a in rounds if a.startswith('every=')),1); rounds=[a for a in rounds if '=' not in a]; D=WORK+c+'/'; g=np.load(D+'ground.npz'); S=json.load(open('G:/Meine Ablage/SayBouBase/raw/Projects/TanitSimA/public/real/'+c+'/scene.json')); o=S['origin']; A=np.array([[1.,0,0],[0,0,1],[0,-1,0]]); w,h,FX=VW,VH,VF; os.makedirs(out,exist_ok=True); views=[]; extra=[]
for r in rounds:
    for v in json.load(open(f'{D}{r}/views.json'))[::every]:
        new='M' in v; p=v['picture'] if new else f"{D}{r}/{v['name']}-join.png"  # new: a picture of a street from dense.py, with its own camera
        if not os.path.exists(p) or v.get('skip'): continue
        (right,down,f),X=(np.array(v['M']),np.array(v['X'])) if new else imagined(v,g)
        m=np.eye(4); m[:3,0]=A@right; m[:3,1]=-A@down; m[:3,2]=-A@f; m[:3,3]=A@X+[o['x'],0,o['z']]; m=[round(float(q),5) for q in m.T.ravel()]; name=r+'-'+v['name']
        views.append(dict(name=name,m=m)); extra.append(dict(name=name,m=m,picture=p,f=v['f'],cx=v['w']/2,cy=v['h']*v['cy'],sure=p[:-4]+'.npz') if new else dict(name=name,m=m,picture=p,f=FX,cx=w/2,cy=h*.44))
json.dump(views,open(out+'/views.json','w')); json.dump(extra,open(out+'/extra.json','w')); print(c,len(views),'painted views')
