"""Sample outer rear and side surfaces and the packed material properties."""
import json,subprocess,runpy
from pathlib import Path
import numpy as np
mesh=runpy.run_path(str(Path(__file__).with_name('windshield-profile.py')))['mesh']
models=json.loads(subprocess.check_output(['node','--input-type=module','-e',"import {vehicles} from './src/catalog.js';console.log(JSON.stringify(vehicles))"],cwd=Path(__file__).resolve().parents[1]))
def sample(spec,side):
 v,ix,uv,tex=mesh(*spec)
 p=v[:,[2,1,0] if side else [0,1,2]]
 tri=p[ix]
 take=np.flatnonzero(np.max(tri[:,:,2],axis=1)>0)
 a,b,c=np.moveaxis(tri[take],1,0)
 d=b-a;e=c-a;det=d[:,0]*e[:,1]-e[:,0]*d[:,1]
 det=np.where(abs(det)<1e-8,np.nan,det)
 def hit(x,y):
  xx=x-a[:,0];yy=y-a[:,1]
  f=(xx*e[:,1]-yy*e[:,0])/det;g=(yy*d[:,0]-xx*d[:,1])/det
  valid=np.flatnonzero((f>=0)&(g>=0)&(f+g<=1))
  if not len(valid):return None
  z=a[:,2]+d[:,2]*f+e[:,2]*g
  k=valid[np.argmax(z[valid])]
  coord=np.array([1-f[k]-g[k],f[k],g[k]])@uv[ix[take[k]]]
  rgb,orm=[m[tuple(np.minimum((coord[::-1]*m.shape[:2]).astype(int),np.array(m.shape[:2])-1))] for m in tex]
  return [round(float(z[k]),3),*map(int,rgb),int(orm[1]),int(orm[2])]
 return hit
if __name__=='__main__':
 result={}
 for spec in models:
  name=spec[0]
  rear,side=sample(spec,False),sample(spec,True)
  data=[]
  for y in np.arange(.58,spec[2]-.01,.04):
   data.append(dict(y=round(float(y),2),rear=[rear(x,y) for x in [0,.45,.6,.7,.8]],side=[side(z,y) for z in np.arange(-1.2,2.1,.1)]))
  result[name]=data
 Path('evidence/coachwork64.json').write_text(json.dumps(result,separators=(',',':')))
