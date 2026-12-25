"""Spatially crop the real SidewalkBench capture into a metric Gaussian tile.
Usage: python tools/pack88.py <path to ucla_crosswalk/gs.ply> [count]
No training or model-code execution. The RGB point primitive is a GLB
fallback. Custom attributes store the oriented 3D covariance in square metres.
"""
import numpy as np
import sys, hashlib, json, struct
from pathlib import Path
src=Path(sys.argv[1])
digest='50531bc5c9a9a94598a162b2e934564d1265086088bdbbf797130408c67b25b7'
with src.open('rb') as f:
    if hashlib.file_digest(f,'sha256').hexdigest()!=digest:raise ValueError('Unexpected UCLA capture')
a=np.memmap(src,dtype='<f4',mode='r',offset=382).reshape(-1,15)
# The capture is Z-up. Straighten the road and remove the longitudinal
# slope so that the original metre-scale sidewalks meet the level simulator.
s=.141
c=np.sqrt(1-s*s)
x,y,z=a[:,:3].T
u=c*x-s*y
d=-s*x-c*y-9.17
h=z+.813+.0224*u
take=(u>-16)&(u<26)&(abs(d)<16)&(h>-.39)&(h<15.2)&(a[:,9]>-3.1)
idx=np.nonzero(take)[0]
p=a[idx]
pos=np.stack((d[idx],h[idx],-u[idx]),1).astype('<f4')
alpha=1/(1+np.exp(-np.clip(p[:,9],-20,20)))
scale=np.exp(np.clip(p[:,3:6],-11,1))
ss=np.sort(scale,axis=1)
ground=(abs(pos[:,0])<5.05)&(pos[:,1]<.35)
# Suppress screen-filling background floaters and retain the strongest
# projected contributors per road, pavement and canopy region.
valid=(ss[:,2]<np.where(ground,.57,.39))&(ss[:,1]>.001)
valid&=~((abs(pos[:,0])<3.75)&(pos[:,1]>.26)&(pos[:,1]<3.2))
# Exclude both scanned stop signs, including their stems. The simulator
# owns junction rules, lane paint, the drive surface and dynamic actors.
for u0,d0 in [(15.27,-4.93),(8.64,6.70)]:
    valid&=~((abs(pos[:,2]+u0)<.79)&(abs(pos[:,0]-d0)<.91)&(pos[:,1]>.22)&(pos[:,1]<3.57))
valid&=~((np.abs(pos[:,0])<np.where(pos[:,0]<0,4.87,5.30))&(pos[:,1]<3.15))
# Stitch the shoulder onto the variable-width road. Keep vertical details
# and all tangential distances in metres.
shoulder=np.where(pos[:,0]<0,4.87,5.30)
offset=np.maximum(0,(450+pos[:,2]-452)*3.5/65)
pos[:,0]-=np.sign(pos[:,0])*np.maximum(0,shoulder-4.085-offset)
fac=np.clip((16-abs(pos[:,0]))/2.5,0,1)*np.clip((21-abs(pos[:,2]+5))/3,0,1)
alpha*=fac
budget=int(sys.argv[2]) if len(sys.argv)>2 else 395000
salience=alpha*np.power(ss[:,1]*ss[:,2],.64)/(1+np.abs(pos[:,0])*.045)
groups=[ground,(~ground)&(pos[:,1]<3.0),(~ground)&(pos[:,1]>=3.0)]
retained=[]
for mask,portion in zip(groups,[.02,.58,.40]):
    pool=np.flatnonzero(mask&valid&(alpha>.035))
    k=min(len(pool),int(portion*budget))
    retained.append(pool[np.argpartition(salience[pool],-k)[-k:]])
sel=np.sort(np.concatenate(retained))
alpha=alpha[sel];pos=pos[sel];scale=scale[sel];ground=ground[sel];p=p[sel]
# Project small local height variation onto the shared asphalt contact plane.
pos[ground,1]=.034+np.clip(pos[ground,1]*.034,-.012,.012)
pos[~ground,1]=np.maximum(.028,pos[~ground,1]+.095)
q=p[:,10:14];w,x,y,z=(q/np.linalg.norm(q,axis=1,keepdims=True)).T
R=np.stack([1-2*(y*y+z*z),2*(x*y-z*w),2*(x*z+y*w),2*(x*y+z*w),1-2*(x*x+z*z),2*(y*z-x*w),2*(x*z-y*w),2*(y*z+x*w),1-2*(x*x+y*y)],1).reshape(-1,3,3)
M=np.array([[-s,-c,0],[.0224*c,-.0224*s,1],[-c,s,0]],'f')
E=(M@R)*scale[:,None,:]
E*=np.where(ground,1.05,1.11)[:,None,None]
E[ground,1]*=.08
C=E@E.transpose(0,2,1)
rgba=np.clip(np.column_stack((.5+.282094792*p[:,6:9],alpha))*255+.5,0,255).astype('u1')
data=bytearray();views=[];access=[]
for i,arr in enumerate((pos,rgba,C[:,0],C[:,1,1:],C[:,2,2:])):
    # Store only six independent terms of the symmetric covariance.
    v=np.ascontiguousarray(arr)
    views.append(dict(buffer=0,byteOffset=len(data),byteLength=v.nbytes))
    access.append(dict(bufferView=i,componentType=5121 if i==1 else 5126,count=len(v),type=['SCALAR','SCALAR','VEC2','VEC3','VEC4'][v.shape[1]]))
    if i==0:access[i].update(min=v.min(0).tolist(),max=v.max(0).tolist())
    if i==1:access[i].update(normalized=True)
    data.extend(v.tobytes())
doc={'asset':{'version':'2.0','generator':'TaniWorld','copyright':'UCLA-VAIL / SidewalkBench GS Assets, MIT','extras':{'sourceSha256':digest,'station':452,'type':'gaussian-covariance-v1'}},'buffers':[{'byteLength':len(data)}],'bufferViews':views,'accessors':access,'meshes':[{'primitives':[{'attributes':{'POSITION':0,'COLOR_0':1,'_C0':2,'_C1':3,'_C2':4},'mode':0}]}],'nodes':[{'mesh':0}],'scenes':[{'nodes':[0]}],'scene':0}
j=json.dumps(doc,separators=(',',':')).encode()
j+=b' '*(-len(j)%4)
out=Path('public/campus88.glb')
out.write_bytes(struct.pack('<4sIII4s',b'glTF',2,28+len(j)+len(data),len(j),b'JSON')+j+struct.pack('<I4s',len(data),b'BIN\0')+data)
print(len(idx),len(sel),out.stat().st_size,hashlib.sha256(out.read_bytes()).hexdigest())
