"""Painted views of the extension as additional pictures for the fine structure (src/real-detail.js), so that streets the film never entered are as clear as the filmed one.
python extra.py <clip> <out folder> <round> [<round> ...]     run after the last round of extend.py
Writes <out folder>/views.json (for plates.mjs) and <out folder>/extra.json (for detail.py extra=<out folder>). Order:
 python extra.py village X a b c d;  node plates.mjs village X <port> 1 X/views.json;  python detail.py village <plates> extra=X"""
import sys, os, json, math, numpy as np
from common import *
c,out,*rounds=sys.argv[1:]; D=WORK+c+'/'; g=np.load(D+'ground.npz'); S=json.load(open('G:/Meine Ablage/SayBouBase/raw/Projects/TanitSimA/public/real/'+c+'/scene.json')); o=S['origin']; A=np.array([[1.,0,0],[0,0,1],[0,-1,0]]); w,h,FX=1248,704,850.; os.makedirs(out,exist_ok=True); views=[]; extra=[]
def gz(x,y): i=np.clip((x-g['x0'])/g['step'],0,g['height'].shape[1]-2); j=np.clip((y-g['y0'])/g['step'],0,g['height'].shape[0]-2); return float(g['height'][int(j),int(i)])
for r in rounds:
    for v in json.load(open(f'{D}{r}/views.json')):
        p=f"{D}{r}/{v['name']}-join.png"
        if not os.path.exists(p) or v.get('skip'): continue
        a,t=math.radians(v['yaw']),math.radians(v.get('pitch',-4)); f=np.array([math.cos(a)*math.cos(t),math.sin(a)*math.cos(t),math.sin(t)]); right=np.array([math.sin(a),-math.cos(a),0]); down=np.cross(f,right); X=np.array([v['x'],v['y'],v['z'] if v.get('z') is not None else gz(v['x'],v['y'])+v.get('up',float(g['camera']))])
        m=np.eye(4); m[:3,0]=A@right; m[:3,1]=-A@down; m[:3,2]=-A@f; m[:3,3]=A@X+[o['x'],0,o['z']]; m=[round(float(q),5) for q in m.T.ravel()]; name=r+'-'+v['name']
        views.append(dict(name=name,m=m)); extra.append(dict(name=name,m=m,picture=p,f=FX,cx=w/2,cy=h*.44))
json.dump(views,open(out+'/views.json','w')); json.dump(extra,open(out+'/extra.json','w')); print(c,len(views),'painted views')
