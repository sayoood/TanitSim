"""The road beyond the measured surface: vehicles that drove there show how high it lies. Their height offsets (objects.py) lift the guessed ground, and are
then taken out of the list. Run once after objects.py.   python groundfar.py <clip>  (changes ground.npz and objects.json)"""
import sys, json, numpy as np
from scipy.ndimage import distance_transform_edt, gaussian_filter
from common import *
c=sys.argv[1]; D=WORK+c+'/'; g=dict(np.load(D+'ground.npz')); z=np.load(D+'scene.npz'); O=json.load(open(D+'objects.json')); S=float(g['step']); base=g.get('height0',g['height']); H_=base.copy(); ny,nx=H_.shape; out=distance_transform_edt(~g['mask'])*S; have=float(g.get('lifted',0))
def cell(x,y): return np.clip(((np.asarray(y)-g['y0'])/S).astype(int),0,ny-1),np.clip(((np.asarray(x)-g['x0'])/S).astype(int),0,nx-1)
def gz(h,x,y): i=np.clip((np.asarray(x)-g['x0'])/S,0,nx-1.001); j=np.clip((np.asarray(y)-g['y0'])/S,0,ny-1.001); a,b=np.floor(i).astype(int),np.floor(j).astype(int); u,v=i-a,j-b; return h[b,a]*(1-u)*(1-v)+h[b,a+1]*u*(1-v)+h[b+1,a]*(1-u)*v+h[b+1,a+1]*u*v
num=np.zeros((ny,nx)); den=np.zeros((ny,nx)); n=0
for o in O:
    if o['still'] or o['kind'] in('person','bike'): continue
    xy=np.array(o['xy']); up=np.array(o['up'])+gz(g['height'],xy[:,0],xy[:,1])-gz(base,xy[:,0],xy[:,1]); j,i=cell(xy[:,0],xy[:,1]); q=np.array([np.argmin(np.abs(z['keys']-k)) for k in o['keys']]); d=np.linalg.norm(xy-z['C'][q,:2],axis=1); w=1/(.15+(d/60)**2); m=out[j,i]>1.5; np.add.at(num,(j[m],i[m]),(w*up)[m]); np.add.at(den,(j[m],i[m]),w[m]); n+=int(m.sum())
lift=np.zeros((ny,nx)); got=np.zeros((ny,nx))
for sg in (12,30):
    a,b=gaussian_filter(num,sg/S),gaussian_filter(den,sg/S)*S*0+gaussian_filter(den,sg/S); k=(b/(b+2e-5))*(1-got); lift+=k*np.where(b>1e-12,a/np.maximum(b,1e-12),0); got+=k
soft=np.clip(out/4,0,1); soft=soft*soft*(3-2*soft); H_=(base+gaussian_filter(lift,1.5/S)*soft).astype(np.float32); r=[]
for o in O:
    xy=np.array(o['xy']); old=np.array(o['up']); new=old+gz(g['height'],xy[:,0],xy[:,1])-gz(H_,xy[:,0],xy[:,1]); o['up']=np.round(new,3).tolist()
    if not o['still'] and o['kind'] not in('person','bike'): r.append((o['id'],round(float(np.abs(old).max()),2),round(float(np.abs(new).max()),2)))
g['height0']=base; g['height']=H_; np.savez(D+'ground.npz',**g); json.dump(O,open(D+'objects.json','w')); print(c,n,'places of vehicles beyond the measured road; largest height offset before and after per vehicle',r)
