"""Blender background import of the specific supplied Q4 USDZ. No external fetch.
Usage: blender --background --disable-autoexec --factory-startup --python-exit-code 1 --python tools/q4-import.py -- PATH.usdz
"""
import bpy, hashlib, json, zipfile, struct, sys
from pathlib import Path
from collections import defaultdict
import numpy as np

root=Path(__file__).resolve().parents[1]
src=Path(sys.argv[-1])
expected="aeb509119f530ceb41fbeab7eebc25cb358ab7e196f6fe042d02d8a85d01e4d7"
if hashlib.sha256(src.read_bytes()).hexdigest()!=expected:raise ValueError("This conversion uses the supplied asset's material and part layout")
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.wm.usd_import(filepath=str(src),import_textures_mode='IMPORT_PACK')
bpy.context.view_layer.update()
objects={int(o.name.split('_')[-1]):o for o in bpy.context.scene.objects if o.type=='MESH'}
assert len(objects)==159
chunks=defaultdict(list)
excluded=[]
mirror_removed=0
prefix='M_2022_Audi_Q4_e_tron_'
wheels={0,1,6,51,52,*range(116,149)}
def get(attr,field,n,typ=np.float32):
    arr=np.empty(len(attr)*n,dtype=typ)
    attr.foreach_get(field,arr)
    return arr.reshape(-1,n)
def xyz(o):
    m=np.asarray(o.matrix_world)
    return get(o.data.vertices,'co',3)@m[:3,:3].T+m[:3,3]
tires=xyz(objects[6])
pivots=[]
for i in range(4):
    p=tires[((tires[:,1]>0)*2+(tires[:,0]>0))==i]
    c=(p.min(0)+p.max(0))/2
    pivots.append(c)
print("Source centres",pivots)
# One linear map for x and height. Longitudinal stations are anchored at
# the published axle and bumper positions, with circular wheels around hubs.
X=np.array([-4.2243,pivots[0][1],pivots[2][1],4.2243])
Z=np.array([-2.294,-1.440,1.324,2.294])
sx,sy=1.054/1.958,1.632/3.
hub=np.array([[(1 if i%2 else -1)*(.7935 if i<2 else .7825),c[2]*sy,Z[1+i//2]] for i,c in enumerate(pivots)])
print('Target centres',hub)
bounds=[]
for i,o in sorted(objects.items()):
    m=o.data
    key=m.materials[0].name.removeprefix(prefix)
    if key=='Interior':
        excluded.append(i)
        continue
    if key.startswith("Philippine_"):key="Plate"
    pos=xyz(o)
    m.calc_loop_triangles()
    loops=get(m.loop_triangles,'loops',3,np.int32)
    indices=get(m.loops,'vertex_index',1,np.int32).reshape(-1)[loops]
    mat=np.array(o.matrix_world)[:3,:3]
    # Map USD forward (-Y) to Three.js forward (-Z) with a proper rotation.
    if np.linalg.det(mat)<0:
        loops=loops[:,::-1]
        indices=indices[:,::-1]
    normal=get(m.corner_normals,'vector',3)@np.linalg.inv(mat)
    # Flip V when going from Blender to glTF. Textures stay byte-identical.
    uv=None
    if key in ['Tires','Plate','BrakeRotors1']:
        assert m.uv_layers.active
        uv=get(m.uv_layers.active.data,'uv',2)
        uv[:,1]=1-uv[:,1]
    a=pos[indices].mean(axis=1)
    if key=='Mirrors':
        # The A6 already provides the central mirror. Preserve the two wing mirrors.
        keep=np.abs(a[:,0]*sx)>.30
        mirror_removed+=int((~keep).sum())
        a,indices,loops=a[keep],indices[keep],loops[keep]
        if not len(a):continue
    ids=np.zeros(len(a),dtype=int)
    if i in wheels:
        ids=1+(a[:,1]>0)*2+(a[:,0]>0)
    elif key=='DRLs':
        ids=np.where(a[:,1]>0,5,np.where(a[:,1]>-2,6,8))+(a[:,0]<0)*10
    elif key in ('BrakeLightsGlass','Reflectors'):
        ids=np.where(a[:,2]>2.5,7,0)
    for k in np.unique(ids):
        mask=ids==k
        p=pos[indices[mask].reshape(-1)]
        li=loops[mask].reshape(-1)
        n=normal[li][:,[0,2,1]]*[-1,1,1]
        points=np.stack((-sx*p[:,0],sy*p[:,2],np.interp(p[:,1],X,Z)),axis=1)
        role,material='Body',key
        if 1<=k<=4:
            j=k-1
            base=pivots[j]
            offset=(p-base)[:,[0,2,1]]
            if np.abs(offset[:,2]).max()>.74:raise ValueError((i,j,'unexpected wheel geometry'))
            j=j^1
            points=offset*[-sx,sy,sy]+hub[j]
            role=('Caliper' if key=='Calipers' else 'Wheel')+str(j)
        elif key=='DRLs':material={5:'RearDRL',6:'MirrorDRL',8:'FrontDRL'}[int(k)%10]+str(int(k)//10)
        elif k==7:material='HighStop'
        n/=np.maximum(1e-10,np.linalg.norm(n,axis=1)[:,None])
        data=np.concatenate([points,n]+([uv[li]] if uv is not None else []),axis=1).astype('<f4')
        assert np.isfinite(data).all()
        chunks[(role,material)].append(data)
        bounds.append([points.min(0),points.max(0)])
# Dense glTF with welded, smooth-indexed material groups. Round only to
# 1 micrometre and 1e-5 in normals to merge split import corners.
g=dict(asset={'version':'2.0','generator':'TaniWorld / Q4 geometry'},scene=0,scenes=[{'nodes':[]}],nodes=[],meshes=[],materials=[],images=[],textures=[],accessors=[],bufferViews=[])
buf=bytearray()
def binary(data,**extra):
    while len(buf)%4:buf.append(0)
    g['bufferViews'].append(dict(buffer=0,byteOffset=len(buf),byteLength=len(data),**extra))
    buf.extend(data)
    return len(g['bufferViews'])-1
def accessor(a,kind,index=False):
    a=np.ascontiguousarray(a)
    view=binary(a.tobytes(),target=34963 if index else 34962)
    acc=dict(bufferView=view,componentType=(5123 if a.dtype.itemsize==2 else 5125) if index else 5126,count=len(a),type=kind)
    if kind=='VEC3':
        acc.update(min=a.min(0).tolist(),max=a.max(0).tolist())
    g['accessors'].append(acc)
    return len(g['accessors'])-1
textures={}
with zipfile.ZipFile(src) as z:
    for name in z.namelist():
        if not name.endswith('.jpg'):continue
        mat='Plate' if 'License' in name else 'Tires' if 'Tires' in name else 'BrakeRotors1'
        textures[mat]=len(g['images'])
        g['images'].append(dict(name=mat,bufferView=binary(z.read(name)),mimeType='image/jpeg'))
        g['textures'].append(dict(source=textures[mat]))
seen={}
groups=[]
for (role,key),blocks in sorted(chunks.items()):
    if key not in seen:
        seen[key]=len(g['materials'])
        pbr=dict(metallicFactor=.15,roughnessFactor=.42)
        if key in textures:pbr.update(baseColorTexture=dict(index=textures[key]))
        g['materials'].append(dict(name=key,pbrMetallicRoughness=pbr,doubleSided=True))
    data=np.ascontiguousarray(np.concatenate(blocks))
    data[:,:3]=np.round(data[:,:3],6)
    data[:,3:6]=np.round(data[:,3:6],5)
    data[data==0]=0.
    _,sel,ix=np.unique(data.view('V'+str(data.shape[1]*4)),return_index=True,return_inverse=True)
    data=data[sel]
    ix=ix.reshape(-1).astype('<u2' if len(data)<65535 else '<u4')
    attrs=dict(POSITION=accessor(data[:,:3],'VEC3'),NORMAL=accessor(data[:,3:6],'VEC3'))
    if data.shape[1]>6:attrs['TEXCOORD_0']=accessor(data[:,6:],'VEC2')
    name=role+'_'+key
    g['scenes'][0]['nodes'].append(len(g['nodes']))
    g['nodes'].append(dict(name=name,mesh=len(g['meshes'])))
    g['meshes'].append(dict(name=name,primitives=[dict(attributes=attrs,indices=accessor(ix,'SCALAR',True),material=seen[key])]))
    groups.append(dict(name=name,vertices=len(data),triangles=len(ix)//3))
while len(buf)%4:buf.append(0)
g['buffers']=[dict(byteLength=len(buf))]
meta=json.dumps(g,separators=(',',':'),allow_nan=False).encode()
meta+=b' '*(-len(meta)%4)
out=root/'public/q4-body.glb'
with out.open('wb') as f:
    f.write(struct.pack('<4sIIII',b'glTF',2,28+len(buf)+len(meta),len(meta),0x4E4F534A))
    f.write(meta);f.write(struct.pack('<II',len(buf),0x004E4942));f.write(buf)
extent=np.array(bounds)
size=extent[:,1].max(0)-extent[:,0].min(0)
assert mirror_removed>0
report=dict(removedCabinMirrorTriangles=mirror_removed,source=src.name,inputSHA256=expected,inputMeshes=len(objects),interiorExcluded=excluded,groups=groups,
     bounds=size.tolist(),pivots=hub.tolist(),vertices=sum(r['vertices'] for r in groups),
     triangles=sum(r['triangles'] for r in groups),bytes=out.stat().st_size,sha256=hashlib.sha256(out.read_bytes()).hexdigest())
print('Converted',len(groups),report['vertices'],report['triangles'],size,report['bytes'])
assert np.allclose(size,[2.108,1.632,4.588],atol=.0002)
(root/'evidence/q4-source.json').write_text(json.dumps(report,indent=2))
