# Builds compact GLBs (one node per link, pivots = MJCF joint origins, hi + lo LOD child meshes) from MuJoCo Menagerie
# unitree_g1 / unitree_h1 (BSD-3, (c) Unitree Robotics). MuJoCo frame (x fwd, z up) -> three frame (-Z fwd, Y up).
# usage: python robots111-glb.py <menagerie_dir> <robot> <out.glb> [hi_tris] [lo_tris]
import sys, json, struct, numpy as np, mujoco, trimesh, fast_simplification
mj=mujoco; root,robot,out=sys.argv[1:4]; HI=int(sys.argv[4]) if len(sys.argv)>4 else 30000; FLOOR=int(sys.argv[6]) if len(sys.argv)>6 else 900; LO=int(sys.argv[5]) if len(sys.argv)>5 else 4500
path={'g1':'unitree_g1/g1.xml','h1':'unitree_h1/h1.xml'}[robot]
m=mj.MjModel.from_xml_path(f"{root}/{path}")
C=np.array([[0,-1,0],[0,0,1],[-1,0,0]],float)
def qmat(q):
  w,x,y,z=q; return np.array([[1-2*(y*y+z*z),2*(x*y-z*w),2*(x*z+y*w)],[2*(x*y+z*w),1-2*(x*x+z*z),2*(y*z-x*w)],[2*(x*z-y*w),2*(y*z+x*w),1-2*(x*x+y*y)]])
def qfrom(R):
  t=np.trace(R)
  if t>0: s=np.sqrt(t+1)*2; return np.array([s/4,(R[2,1]-R[1,2])/s,(R[0,2]-R[2,0])/s,(R[1,0]-R[0,1])/s])
  i=np.argmax(np.diag(R)); j,k=(i+1)%3,(i+2)%3; s=np.sqrt(R[i,i]-R[j,j]-R[k,k]+1)*2; q=np.zeros(4); q[1+i]=s/4; q[0]=(R[k,j]-R[j,k])/s; q[1+j]=(R[j,i]+R[i,j])/s; q[1+k]=(R[k,i]+R[i,k])/s; return q
bname=lambda i: mj.mj_id2name(m,mj.mjtObj.mjOBJ_BODY,i)
# --- materials by link (real-world look: G1 = anodised aluminium shell + black polymer, glossy black head; H1 = black polymer + dark anodised aluminium)
MATS={
 'polymer':dict(base=[0.03,0.032,0.035,1],metal=0.0,rough=0.5),
 'polymer_light':dict(base=[0.09,0.095,0.10,1],metal=0.0,rough=0.5),
 'alu':dict(base=[0.5,0.51,0.53,1],metal=0.88,rough=0.4),
 'alu_dark':dict(base=[0.07,0.073,0.08,1],metal=0.55,rough=0.5),
 'visor':dict(base=[0.008,0.009,0.011,1],metal=0.0,rough=0.06),
 'rubber':dict(base=[0.025,0.025,0.027,1],metal=0.0,rough=0.8),
 'led':dict(base=[0.5,0.9,1.0,1],metal=0.0,rough=0.3,emissive=[0.45,0.85,1.0]),
}
def mat_for(link,gmat):
  if robot=='g1':
    if 'head' in link or link=='head_link': return 'visor'
    if 'rubber' in link: return 'rubber'
    if link.startswith('torso') or 'logo' in link: return 'alu' if link.startswith('torso') else 'polymer'
    if gmat=='black': return 'polymer'
    return 'alu'
  # h1
  if link in ('pelvis','torso_link') or 'ankle' in link or 'shoulder_pitch' in link: return 'polymer'
  if 'logo' in link: return 'polymer_light'
  return 'alu_dark'
body_meshes={}  # body -> {matname: (V,F)}
tri_orig=0
for g in range(m.ngeom):
  if m.geom_type[g]!=mj.mjtGeom.mjGEOM_MESH or m.geom_group[g]!=2: continue
  b=m.geom_bodyid[g]; mid=m.geom_dataid[g]
  va,vn=m.mesh_vertadr[mid],m.mesh_vertnum[mid]; fa,fn=m.mesh_faceadr[mid],m.mesh_facenum[mid]
  V=m.mesh_vert[va:va+vn].astype(float); F=m.mesh_face[fa:fa+fn].astype(int)
  V=V@qmat(m.geom_quat[g]).T+m.geom_pos[g]
  gm=mj.mj_id2name(m,mj.mjtObj.mjOBJ_MATERIAL,m.geom_matid[g]) if m.geom_matid[g]>=0 else None
  mn=mat_for(bname(b),gm)
  # logo geom goes with polymer even in alu torso: separate by mesh name
  mesh_name=mj.mj_id2name(m,mj.mjtObj.mjOBJ_MESH,mid)
  if robot=='g1' and mesh_name in ('logo_link',): mn='polymer'
  if robot=='g1' and mesh_name=='head_link': mn='visor'
  if robot=='g1' and mesh_name=='torso_link': mn='alu'
  body_meshes.setdefault(b,{}).setdefault(mn,[]).append((V,F)); tri_orig+=len(F)
print('orig tris',tri_orig)
def merge(lst):
  Vs=[];Fs=[];o=0
  for V,F in lst: Vs.append(V);Fs.append(F+o);o+=len(V)
  return np.vstack(Vs),np.vstack(Fs)
def weld(V,F):
  t=trimesh.Trimesh(V,F,process=False); t.merge_vertices(digits_vertex=6); t.update_faces(t.nondegenerate_faces()); return np.asarray(t.vertices),np.asarray(t.faces)
def cluster(V,F,cell):
  k=np.floor((V-V.min(0))/cell).astype(np.int64); key=k[:,0]*1000003+k[:,1]*1009+k[:,2]
  u,inv=np.unique(key,return_inverse=True); Vn=np.zeros((len(u),3)); np.add.at(Vn,inv,V); Vn/=np.bincount(inv)[:,None]
  Fn=inv[F]; ok=(Fn[:,0]!=Fn[:,1])&(Fn[:,1]!=Fn[:,2])&(Fn[:,0]!=Fn[:,2]); Fn=Fn[ok]
  s=np.sort(Fn,axis=1); _,ix=np.unique(s,axis=0,return_index=True); Fn=Fn[np.sort(ix)]
  used=np.unique(Fn); mp=-np.ones(len(Vn),int); mp[used]=np.arange(len(used)); return Vn[used],mp[Fn]
def decimate(V,F,n):
  n=max(n,60)
  if len(F)<=n: return V,F
  v,f=V,F
  for _ in range(4):  # low aggressiveness keeps thin rods and plates (agg>=5 lost up to 13 cm of H1 arm); repeat the gentle pass
    if len(f)<=1.1*n: break
    v,f=fast_simplification.simplify(v.astype(np.float32),f.astype(np.int32),target_reduction=1-n/len(f),agg=3)
  v=v.astype(float);f=f.astype(int)
  if len(f)>1.25*n:  # the quadric pass stalls on shells and thin parts: finish by vertex clustering
    lo,hi=0.0005,0.2
    for _ in range(14):
      mid=(lo*hi)**0.5; v2,f2=cluster(v,f,mid)
      if len(f2)>n: lo=mid
      else: hi=mid
    v,f=cluster(v,f,hi)
  return v,f
from scipy.spatial import cKDTree
def transfer_normals(V,F,Vo,Fo,ang=40,k=12):
  # normals of the decimated mesh come from the faces of the ORIGINAL mesh around each corner, restricted to the same side of a crease
  fo=np.cross(Vo[Fo[:,1]]-Vo[Fo[:,0]],Vo[Fo[:,2]]-Vo[Fo[:,0]]); ao=np.linalg.norm(fo,axis=1); fo/=(ao[:,None]+1e-18)
  tree=cKDTree(Vo[Fo].mean(1)); fd=np.cross(V[F[:,1]]-V[F[:,0]],V[F[:,2]]-V[F[:,0]]); fd/=(np.linalg.norm(fd,axis=1)[:,None]+1e-18)
  P=V[F].reshape(-1,3); kk=min(k,len(Fo)); _,idx=tree.query(P,k=kk); idx=idx.reshape(len(P),-1)
  fdr=np.repeat(fd,3,axis=0); dots=np.einsum('nkj,nj->nk',fo[idx],fdr); w=(dots>np.cos(np.radians(ang)))*ao[idx]
  n=(fo[idx]*w[:,:,None]).sum(1); ln=np.linalg.norm(n,axis=1); bad=ln<1e-12; n[bad]=fdr[bad]; n/=np.linalg.norm(n,axis=1)[:,None]
  return n.reshape(-1,3,3)
def pack_corners(V,F,corner):
  keys=np.concatenate([F.reshape(-1,1),np.round(corner.reshape(-1,3)*40).astype(int)],1)
  u,inv=np.unique(keys,axis=0,return_inverse=True); inv=inv.reshape(-1)
  first=np.full(len(u),-1); first[inv[::-1]]=np.arange(len(inv))[::-1]
  Nu=corner.reshape(-1,3)[first]; Nu/=np.linalg.norm(Nu,axis=1)[:,None]
  return V[u[:,0]],Nu,inv.reshape(-1,3)
def uv_sphere(c,r,nu=20,nv=12,cap=None):
  V=[];F=[]
  for j in range(nv+1):
    th=np.pi*j/nv
    for i in range(nu): ph=2*np.pi*i/nu; V.append([np.sin(th)*np.cos(ph),np.sin(th)*np.sin(ph),np.cos(th)])
  for j in range(nv):
    for i in range(nu):
      a=j*nu+i;b=j*nu+(i+1)%nu;c_=(j+1)*nu+i;d=(j+1)*nu+(i+1)%nu; F+=[[a,c_,b],[b,c_,d]]
  V=np.array(V)*np.array(r)+np.array(c); return V,np.array(F)
def torus_ring(c,ry,rz,tube,nu=48,nv=8):
  # ring in the y-z plane at x=c[0] (elliptical, semi-axes ry, rz)
  V=[];F=[]
  for i in range(nu):
    a=2*np.pi*i/nu; cy,cz=ry*np.cos(a),rz*np.sin(a); ny,nz=np.cos(a)/ry,np.sin(a)/rz; nn=np.hypot(ny,nz); ny/=nn; nz/=nn
    for j in range(nv):
      b=2*np.pi*j/nv; V.append([c[0]+tube*np.sin(b),c[1]+cy+tube*np.cos(b)*ny,c[2]+cz+tube*np.cos(b)*nz])
  for i in range(nu):
    for j in range(nv):
      a=i*nv+j;b=i*nv+(j+1)%nv;c_=((i+1)%nu)*nv+j;d=((i+1)%nu)*nv+(j+1)%nv; F+=[[a,c_,b],[b,c_,d]]
  return np.array(V),np.array(F)
# budgets
tot_hi=0
sizes={b:sum(len(F) for lst in d.values() for V,F in lst) for b,d in body_meshes.items()}
w={b:s**0.75*(2.2 if bname(b)=='torso_link' else 1.0) for b,s in sizes.items()}; sw=sum(w.values())
bin_chunks=bytearray(); views=[]; accs=[]; meshes=[]; mats=[]; matidx={}
def add_view(data,target=None):
  while len(bin_chunks)%4: bin_chunks.append(0)
  off=len(bin_chunks); bin_chunks.extend(data); views.append(dict(buffer=0,byteOffset=off,byteLength=len(data),**({'target':target} if target else {}))); return len(views)-1
def add_acc(view,ctype,count,typ,mn=None,mx=None):
  a=dict(bufferView=view,componentType=ctype,count=count,type=typ)
  if mn is not None: a['min']=mn;a['max']=mx
  accs.append(a); return len(accs)-1
def mat_index(n):
  if n in matidx: return matidx[n]
  d=MATS[n]; mm=dict(name=n,pbrMetallicRoughness=dict(baseColorFactor=d['base'],metallicFactor=d['metal'],roughnessFactor=d['rough']),doubleSided=False)
  if 'emissive' in d: mm['emissiveFactor']=d['emissive']
  mats.append(mm); matidx[n]=len(mats)-1; return matidx[n]
def make_mesh(name,parts,budget,extra=None):
  prims=[]; tot=sum(len(F) for V,F in parts.values()); n_tri=0
  items=[(mn,VF,False) for mn,VF in parts.items()]+[(mn,VF,True) for mn,VF in (extra or {}).items()]
  for mn,(V,F),fixed in items:
    if fixed: V2,F2=V,F; corner=np.repeat(np.cross(V[F[:,1]]-V[F[:,0]],V[F[:,2]]-V[F[:,0]])[:,None,:],3,axis=1)
    else:
      t=max(40,int(budget*len(F)/tot)); V2,F2=decimate(V,F,t); corner=transfer_normals(V2,F2,V,F)
    if fixed:  # smooth analytic shapes: vertex normals from the faces
      fn=np.cross(V[F[:,1]]-V[F[:,0]],V[F[:,2]]-V[F[:,0]]); vn=np.zeros_like(V); 
      for k in range(3): np.add.at(vn,F[:,k],fn)
      vn/=np.linalg.norm(vn,axis=1)[:,None]+1e-18; corner=vn[F2]
    Vu,Nu,idx=pack_corners(V2,F2,corner)
    Pu=(Vu@C.T).astype(np.float32); Nn=(Nu@C.T).astype(np.float32); nv=len(Pu)
    ind=idx.astype(np.uint16 if nv<65535 else np.uint32)
    vp=add_view(Pu.tobytes(),34962); vn_=add_view(Nn.tobytes(),34962); vi=add_view(ind.tobytes(),34963)
    ap=add_acc(vp,5126,nv,'VEC3',Pu.min(0).tolist(),Pu.max(0).tolist()); an=add_acc(vn_,5126,nv,'VEC3'); ai=add_acc(vi,5123 if nv<65535 else 5125,len(ind.reshape(-1)),'SCALAR')
    prims.append(dict(attributes=dict(POSITION=ap,NORMAL=an),indices=ai,material=mat_index(mn)))
    n_tri+=len(F2)
  meshes.append(dict(name=name,primitives=prims)); return len(meshes)-1,n_tri
nodes=[]; 
def build(b):
  i=len(nodes); q=m.body_quat[b]; R=C@qmat(q)@C.T; qq=qfrom(R); pos=C@m.body_pos[b]
  nd=dict(name=bname(b),translation=pos.tolist(),rotation=[qq[1],qq[2],qq[3],qq[0]],children=[])
  if m.body_jntnum[b]>0:
    j=m.body_jntadr[b]
    if m.jnt_type[j]==mj.mjtJoint.mjJNT_HINGE: nd['extras']=dict(joint=mj.mj_id2name(m,mj.mjtObj.mjOBJ_JOINT,j),axis=(C@m.jnt_axis[j]).tolist())
  nodes.append(nd)
  if b in body_meshes:
    parts={mn:merge(lst) for mn,lst in body_meshes[b].items()}
    parts={mn:weld(*vf) for mn,vf in parts.items()}
    ex_hi=ex_lo=None
    if robot=='g1' and bname(b)=='torso_link':
      vv,vf=uv_sphere([0.034,0,0.386],[0.03,0.05,0.058],28,16); rr,rf=torus_ring([0.053,0,0.384],0.0475,0.0545,0.0026,56,8)
      ex_hi={'visor':(vv,vf),'led':(rr,rf)}
      vv2,vf2=uv_sphere([0.034,0,0.386],[0.03,0.05,0.058],12,8); rr2,rf2=torus_ring([0.053,0,0.384],0.0475,0.0545,0.0026,24,4); ex_lo={'visor':(vv2,vf2),'led':(rr2,rf2)}
    bud=max(min(sizes[b],FLOOR),int(HI*w[b]/sw)); mh,nh=make_mesh(bname(b)+'.hi',parts,bud,ex_hi); print('  %-28s orig %6d  hi %5d'%(bname(b),sizes[b],nh)); 
    nodes.append(dict(name=bname(b)+'__hi',mesh=mh)); nd['children'].append(len(nodes)-1)
    ml,nl=make_mesh(bname(b)+'.lo',parts,max(40,int(LO*w[b]/sw)),ex_lo); nodes.append(dict(name=bname(b)+'__lo',mesh=ml)); nd['children'].append(len(nodes)-1)
    global tot_hi,tot_lo
    tot_hi+=nh; tot_lo+=nl
  for c in range(m.nbody):
    if m.body_parentid[c]==b and c!=b: nd['children'].append(build(c))
  return i
tot_hi=0; tot_lo=0
pel=1
ri=build(pel)
nodes[ri]['translation']=[0,0,0]  # robots.js places the pelvis
nodes.append(dict(name='robot',children=[ri])); rootn=len(nodes)-1
gltf=dict(asset=dict(version='2.0',generator='robots111-glb.py; source Unitree via MuJoCo Menagerie (BSD-3)',copyright='Unitree Robotics geometry, BSD-3-Clause'),scene=0,scenes=[dict(nodes=[rootn])],nodes=nodes,meshes=meshes,materials=mats,accessors=accs,bufferViews=views,buffers=[dict(byteLength=len(bin_chunks))])
for nd in nodes:
  if nd.get('children')==[]: del nd['children']
js=json.dumps(gltf,separators=(",",":"),default=int).encode(); js+=b' '*((4-len(js)%4)%4)
bn=bytes(bin_chunks)+b'\0'*((4-len(bin_chunks)%4)%4)
open(out,'wb').write(struct.pack('<III',0x46546C67,2,12+8+len(js)+8+len(bn))+struct.pack('<II',len(js),0x4E4F534A)+js+struct.pack('<II',len(bn),0x004E4942)+bn)
print(robot,'hi tris',tot_hi,'lo tris',tot_lo,'bytes',12+8+len(js)+8+len(bn),'materials',[x['name'] for x in mats])
