"""Inspect the original vehicle mesh and texture at the nearest frontal surface."""
import subprocess,json,struct,io
import numpy as np
from pathlib import Path
from PIL import Image
root=Path(__file__).resolve().parents[1]
def mesh(name,w,h,d,*extra):
    b=(root/'public'/(name+'.glb')).read_bytes()
    size=struct.unpack_from('<I',b,12)[0]
    gltf=json.loads(b[20:20+size])
    def view(i):
        v=gltf['bufferViews'][i]
        j=28+size+v.get('byteOffset',0)
        return b[j:j+v['byteLength']]
    def acc(i,k):
        a=gltf['accessors'][i]
        return np.frombuffer(view(a['bufferView']),dtype={5126:'<f4',5123:'<u2',5125:'<u4'}[a['componentType']],offset=a.get('byteOffset',0)).reshape(-1,k)
    v=acc(0,3)
    v=((v-v.min(axis=0))/np.ptp(v,axis=0)-[.5,0,.5])*[-w,h,-d]
    uv=acc(2,2)
    ix=acc(3,3)
    tex=[]
    for im in gltf['images'][:2]:
        tex.append(np.asarray(Image.open(io.BytesIO(view(im['bufferView']))).convert('RGB')))
    return v,ix,uv,tex

def samples(spec):
    v,ix,uv,tex=mesh(*spec)
    t=v[ix]
    j=np.flatnonzero((np.min(t[:,:,2],axis=1)<0)&(np.max(t[:,:,1],axis=1)>.65))
    t=t[j]
    a,b,c=np.moveaxis(t,1,0)
    d=b-a
    e=c-a
    det=d[:,0]*e[:,1]-e[:,0]*d[:,1]
    det=np.where(abs(det)<1e-8,np.nan,det)
    def hit(x,y):
        x=x-a[:,0];y=y-a[:,1]
        u=(x*e[:,1]-y*e[:,0])/det
        w=(y*d[:,0]-x*d[:,1])/det
        choose=np.flatnonzero((u>=0)&(w>=0)&(u+w<=1))
        if not len(choose):return None
        z=a[:,2]+d[:,2]*u+e[:,2]*w
        k=choose[np.argmin(z[choose])]
        cord=np.array([1-u[k]-w[k],u[k],w[k]])@uv[ix[j[k]]]
        rgb,orm=[m[tuple(np.minimum((cord[::-1]*m.shape[:2]).astype(int),np.array(m.shape[:2])-1))] for m in tex]
        return round(float(z[k]),3),round(float(rgb.mean())),int(orm[1]),int(orm[2])
    return hit
if __name__=='__main__':
    models=json.loads(subprocess.check_output(['node','--input-type=module','-e',"import {vehicles} from './src/catalog.js';console.log(JSON.stringify(vehicles))"],cwd=root))
    for spec in models:
        hit=samples(spec)
        print(spec[0])
        for y in np.arange(.8,spec[2]-.001,.08):
            p=[hit(x,y) for x in [0,.48,.64,.72]]
            print(round(float(y),2),p[0],*(f'{v[0]}/{v[1]}' if v else '-' for v in p[1:]))

