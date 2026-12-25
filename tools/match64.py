"""Paired local correspondence diagnostic. Reads original JPEGs and integer maps.
The search is initialized with coarse motion from depth. No planner is invoked."""
from pathlib import Path
import numpy as np
from PIL import Image
import json,sys
following='--follow' in sys.argv
trim=following or '--trim' in sys.argv
road=trim or '--road' in sys.argv
folder=Path('comparison66/flow' if trim else 'comparison65/flow' if road else 'comparison64/flow')
if following:folder=Path('comparison66/follow')
poses=json.loads((folder/'poses.json').read_text())
assert len(poses)==(140 if following else 108 if road else 72)
def frame(pose):
 def read(key):
  with Image.open(folder/(str(pose['i'])+'-'+key)) as f:return np.asarray(f)
 def intensity(key):return read(key+'.jpg').astype(np.float32)@np.array([.299,.587,.114],np.float32)
 ids=read('id.png')
 depth=read('depth.png')
 if trim:
  # Reject both 11x11 patches if even one sample differs in geometry or ID.
  ids=np.where((depth==read('z2.png'))&(ids==read('id2.png')),ids,0)
 return (ids,depth*.01,intensity('a'),intensity('b'))
def optical(pose,x,y,z):
 cam=pose['c'];K=np.asarray(cam['K'])
 a=(x+.5-K[0,2])/K[0,0];b=(y+.5-K[1,2])/K[1,1]
 u=a;v=b
 if 'distortion' in cam:
  d=cam['distortion']
  for _ in range(20):
   rr=u*u+v*v
   scale=1+rr*(d['k1']+rr*(d['k2']+rr*d['k3']))
   u,v=(a-2*d['p1']*u*v-d['p2']*(rr+2*u*u))/scale,(b-2*d['p2']*u*v-d['p1']*(rr+2*v*v))/scale
 return (np.stack([u*z,v*z,z],axis=1)-pose['origin'])@np.asarray(pose['rot']).T
def pixel(pose,world):
 cam=pose['c'];K=np.asarray(cam['K'])
 px,py,z=(world@pose['rot']+pose['origin']).T
 x=px/z;y=py/z
 if 'distortion' in cam:
  d=cam['distortion'];rr=x*x+y*y
  scale=1+rr*(d['k1']+rr*(d['k2']+rr*d['k3']))
  x,y=x*scale+2*d['p1']*x*y+d['p2']*(rr+2*x*x),y*scale+2*d['p2']*x*y+d['p1']*(rr+2*y*y)
 return x*K[0,0]+K[0,2]-.5,y*K[1,1]+K[1,2]-.5,z
def centered(v):
 z=v-v.mean(axis=-1,keepdims=True)
 s=np.sqrt(np.mean(z*z,axis=-1))
 return z/np.maximum(s[...,None],.01),s
def compare(cam,next_cam,f,g):
 y,x=np.mgrid[27:485:20,27:933:20].reshape(2,-1)
 mask,depth=f[:2];ids=mask[y,x]
 # Surface interiors only. Reject any pixel patch crossing a silhouette.
 valid=np.isin(ids,[1] if following else [2077] if cam['i']>=288 else [2074,2075])&(depth[y,x]>0)
 y,x,ids=y[valid],x[valid],ids[valid]
 world=optical(cam,x,y,depth[y,x])
 u,v,z=pixel(next_cam,world)
 ok=(u>=24)&(u<935)&(v>=24)&(v<487)&(z>0)
 x,y,u,v,z,ids=[a[ok] for a in (x,y,u,v,z,ids)]
 a=np.rint(u).astype(int);b=np.rint(v).astype(int)
 yy,xx=np.mgrid[-5:6,-5:6].reshape(2,-1)
 ok=(abs(g[1][b,a]-z)<.05)
 for ix,iy,src in [(x,y,mask),(a,b,g[0])]:
  ok&=(src[iy[:,None]+yy,ix[:,None]+xx]==ids[:,None]).all(axis=-1)
 x,y,u,v,ids=[a[ok] for a in (x,y,u,v,ids)]
 # Give each matcher the same coarse flow estimate, quantized to 16 px.
 cx=x+16*np.rint((u-x)/16).astype(int);cy=y+16*np.rint((v-y)/16).astype(int)
 sy,sx=np.mgrid[-10:11,-10:11].reshape(2,-1)
 out=[]
 for k in [2,3]:
  src,contrast=centered(f[k][y[:,None]+yy,x[:,None]+xx])
  tiles=np.lib.stride_tricks.sliding_window_view(g[k],(11,11))
  cols=[]
  for start in range(0,len(x),24):
   r=slice(start,start+24)
   dst,_=centered(tiles[cy[r,None]+sy-5,cx[r,None]+sx-5].reshape(len(cx[r]),len(sx),121))
   score=(src[r,None,:]*dst).mean(axis=-1)
   pred=score.argmax(axis=1)
   error=np.hypot(u[r]-cx[r]-sx[pred],v[r]-cy[r]-sy[pred])
   cols.append(np.column_stack([contrast[r],error,score.max(axis=1)]))
  out.extend(np.concatenate(cols).T if cols else [np.empty(0)]*3)
 # Store world coordinates to audit results by approximate height band.
 return np.column_stack([ids,*out,optical(cam,x,y,depth[y,x])])
def evaluate(data):
 result={'n':len(data)}
 for i,key in [(1,'scan'),(4,'separated')]:
  contrast,error,score=data[:,i:i+3].T
  good=(contrast>=2)&(score>=.7)&(error<=2)
  result[key]=dict(successes=int(good.sum()),rate=float(good.mean()),usable=int((contrast>=2).sum()),median_error_all_px=float(np.median(error)))
 both=(data[:,1]>=2)&(data[:,4]>=2)
 result['both_textured']=int(both.sum())
 for i,key in [(1,'scan'),(4,'separated')]:
  result[key]['success_if_both']=float(((data[both,i+1]<=2)&(data[both,i+2]>=.7)).mean())
 return result
report={}
streams=[('inspection',0),('CAM_R0',36)]
if road:streams.append(('CAM_F0',72))
if following:streams=[('following_CAM_F0',0)]
for k,start in streams:
 rows=[];prev=frame(poses[start])
 for j in range(start,len(poses)-1 if following else start+35):
  curr=frame(poses[j+1])
  rows.append(compare(poses[j],poses[j+1],prev,curr))
  prev=curr
 arr=np.concatenate(rows)
 report[k]=evaluate(arr)
 print(k,report[k])
 if road:
  bands={}
  for tag,lo,hi in [('low',-1,.60),('mid',.60,1.025),('upper',1.025,1.37),('roof',1.37,4)]:
   subset=arr[(arr[:,8]>=lo)&(arr[:,8]<hi)]
   if len(subset):bands[tag]=evaluate(subset)
  report[k]['height_bands']=bands
Path('evidence/follow66-correspondence.json' if following else 'evidence/coachwork66-correspondence.json' if trim else 'evidence/coachwork65-correspondence.json' if road else 'evidence/coachwork64-correspondence.json').write_text(json.dumps(report,indent=2))
