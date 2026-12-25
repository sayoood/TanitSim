import sys,os,bmesh
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from common import *
cfg=json.load(open(opt('--cfg')));key=opt('--key');src=opt('--src');out=opt('--out')
load(cfg,src)
sc=bpy.context.scene
objs=meshes()
# ---- tyre analysis -> axles
def faces_of(o,rx):
  if cfg.get('tyre_obj') and re.search(cfg['tyre_obj'],o.name,re.I):return np.ones(len(o.data.polygons),bool)
  if cfg.get('tyre_obj') and not rx:return np.zeros(len(o.data.polygons),bool)
  me=o.data;mi=np.empty(len(me.polygons),np.int32);me.polygons.foreach_get('material_index',mi)
  ok=[i for i,s in enumerate(o.material_slots) if s.material and rx and re.search(rx,s.material.name,re.I)]
  return np.isin(mi,ok)
def poly_centers(o):
  me=o.data;a=np.empty(len(me.polygons)*3,np.float32);me.polygons.foreach_get('center',a);return a.reshape(-1,3)
def poly_vertex_sets(o,mask):
  me=o.data;idx=np.where(mask)[0];vs=[]
  for i in idx:vs.extend(me.polygons[i].vertices)
  return np.unique(np.array(vs,np.int64)) if vs else np.zeros(0,np.int64)
TV=[]
for o in objs:
  m=faces_of(o,cfg.get('tyre'))
  if m.any():TV.append(verts(o)[poly_vertex_sets(o,m)])
TV=np.concatenate(TV)
ym=cfg.get('ysplit',(TV[:,1].min()+TV[:,1].max())/2)
def ring(W):
  c=W.mean(0);u,s,vt=np.linalg.svd(W-c,full_matrices=False);a=vt[2];a=a if a[0]>=0 else -a
  return a
rear=TV[TV[:,1]<ym];front=TV[TV[:,1]>=ym]
r_deg=cfg['rake'];r=math.radians(r_deg);cr,sr=math.cos(r),math.sin(r)
# centre: rear wheel x, midpoint y of axles, ground z
def ctr(W):return np.array([(W[:,0].max()+W[:,0].min())/2,(W[:,1].max()+W[:,1].min())/2,(W[:,2].max()+W[:,2].min())/2])
cR=ctr(rear);Rr=(rear[:,2].max()-rear[:,2].min())/2
cF=ctr(front);Rf=(front[:,2].max()-front[:,2].min())/2
a=ring(front);delta=cfg.get('delta',None)
if delta is None:delta=math.degrees(math.atan2(a[1]/cr,a[0]))
delta=math.radians(delta) if abs(delta)>1e-9 else 0.0
log('rake',r_deg,'unsteer deg',math.degrees(delta),'axle dir',np.round(a,3))
# the steered front wheel centre is only approximately the axle; after unsteer about the axis through cF it stays
shift=Vector((-cR[0],-(cR[1]+cF[1])/2,-min(TV[:,2].min(),0)))
shift=Vector((-cR[0],-(cR[1]+cF[1])/2,-(TV[:,2].min())))
for o in objs:o.data.transform(Matrix.Translation(shift));o.data.update()
P=Vector(cF)+shift;Pr=Vector(cR)+shift
if cfg.get('replace'):
  # remove detailed parts and put simple ellipsoids in their place (mirror glasses)
  rep=cfg['replace']
  for o in list(objs):
    if re.search(rep['drop'],o.name):objs.remove(o);bpy.data.objects.remove(o,do_unlink=True)
  mat=bpy.data.materials.new(rep['mat']);mat.use_nodes=True;pb=mat.node_tree.nodes['Principled BSDF'];pb.inputs['Base Color'].default_value=(.02,.02,.022,1);pb.inputs['Roughness'].default_value=.3
  for sp in rep['add']:
    bpy.ops.mesh.primitive_uv_sphere_add(segments=18,ring_count=9,radius=1.0,location=sp['at'])
    e=bpy.context.active_object;e.scale=sp['r'];e.rotation_euler=[math.radians(a) for a in sp.get('rot',[0,0,0])]
    bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
    e.data.materials.append(mat)
    for pl in e.data.polygons:pl.use_smooth=True
    objs.append(e)
if cfg.get('replace'):
  # remove detailed parts and put simple ellipsoids in their place (mirror glasses)
  rep=cfg['replace']
  for o in list(objs):
    if re.search(rep['drop'],o.name):objs.remove(o);bpy.data.objects.remove(o,do_unlink=True)
  mat=bpy.data.materials.new(rep['mat']);mat.use_nodes=True;pb=mat.node_tree.nodes['Principled BSDF'];pb.inputs['Base Color'].default_value=(.02,.02,.022,1);pb.inputs['Roughness'].default_value=.3
  for sp in rep['add']:
    bpy.ops.mesh.primitive_uv_sphere_add(segments=18,ring_count=9,radius=1.0,location=sp['at'])
    e=bpy.context.active_object;e.scale=sp['r'];e.rotation_euler=[math.radians(a) for a in sp.get('rot',[0,0,0])]
    bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
    e.data.materials.append(mat)
    for pl in e.data.polygons:pl.use_smooth=True
    objs.append(e)
if cfg.get('axle_x_from_rear',True):pass
u=Vector((0,-sr,cr))
Mun=Matrix.Translation(P)@Matrix.Rotation(-delta,4,u)@Matrix.Translation(-P)
MunN=np.array(Mun)
Rx_inv=Matrix.Rotation(-r,4,'X')
if opt('--probe'):
  for o in objs:
    mi=np.empty(len(o.data.polygons),np.int32);o.data.polygons.foreach_get('material_index',mi);vv=verts(o)
    for si,sl in enumerate(o.material_slots):
      m=poly_vertex_sets(o,mi==si)
      if len(m)==0:continue
      w=vv[m]
      if opt('--zone'):
        zx,zz=map(float,opt('--zone').split(','));w=w[(np.abs(w[:,0])>zx)&(w[:,2]>zz)];w=(np.c_[w,np.ones(len(w))]@MunN.T)[:,:3] if opt('--unsteer') else w
        if len(w)==0:continue
      print('PROBE %-28s %-24s x[%.3f %.3f] y[%.3f %.3f] z[%.3f %.3f] n=%d'%(o.name[:28],sl.material.name[:24],w[:,0].min(),w[:,0].max(),w[:,1].min(),w[:,1].max(),w[:,2].min(),w[:,2].max(),len(m)))
# if front centre x deviates (steered pose), snap the axle to the centre plane after unsteer
P.x=0.0;Pr.x=0.0
log('axles rear',tuple(np.round(Pr,3)),'front',tuple(np.round(P,3)),'Rr %.3f Rf %.3f'%(Rr,Rf))
# half width of tyres (unsteered)
Fv=(np.c_[front+np.array(shift),np.ones(len(front))])@MunN.T
hwf=(Fv[:,0].max()-Fv[:,0].min())/2;xcf=(Fv[:,0].max()+Fv[:,0].min())/2
hwr=(rear[:,0].max()-rear[:,0].min())/2
log('tyre half widths',hwf,hwr,'front x centre (unsteered)',xcf)
P.x=xcf if abs(xcf)<.08 else 0
pad=cfg.get('hwpad',.012)
sbox=cfg.get('sbox');soff=cfg.get('soff',.03)
nvec=np.array([0,cr,sr])
# ---- classify faces per object
parts={}
tot={0:0,1:0,2:0,3:0}
info=[]
for o in objs:
  C=poly_centers(o)  # in current coords (after shift)
  n=len(C);cls=np.zeros(n,np.int8)
  Pn=np.array(P)
  d=(C-Pn)@nvec
  steer=(d>soff)
  if sbox:
    steer|=(C[:,1]>sbox[0])&(C[:,1]<sbox[1])&(C[:,2]>sbox[2])
  if cfg.get('steer_mode','plane')=='axis':
    # fork tubes only: tight cylinder around the steering axis (unsteered), plus wheel and fender zone, plus named objects
    steer=np.zeros(n,bool)
    Cu0=(np.c_[C,np.ones(n)])@MunN.T;Cu0=Cu0[:,:3]
    dyz=Cu0-Pn;along=dyz[:,1]*(-sr)+dyz[:,2]*cr;perp=np.sqrt((dyz[:,1]-(-sr)*along)**2+(dyz[:,2]-cr*along)**2)
    steer|=(perp<cfg.get('axis_r',.09))&(np.abs(Cu0[:,0]-Pn[0])<cfg.get('axis_w',.14))&(along>-.05)&(along<cfg.get('axis_len',.55))
    ry=(Cu0[:,1]-Pn[1])**2+(Cu0[:,2]-Pn[2])**2
    steer|=(ry<(Rf+.004)**2)&(np.abs(Cu0[:,0]-Pn[0])<hwf+pad)
    if cfg.get('fender',.06)>=0:steer|=(ry<(Rf+cfg.get('fender',.06))**2)&(np.abs(Cu0[:,0]-Pn[0])<cfg.get('fender_w',hwf+.03))
    if sbox:steer|=(C[:,1]>sbox[0])&(C[:,1]<sbox[1])&(C[:,2]>sbox[2])&(np.abs(C[:,0])>sbox[3] if len(sbox)>3 else True)
  else:
    steer|=(np.linalg.norm(C-Pn,axis=1)<Rf+.03)  # whole front wheel zone
  if cfg.get('steer_objs') and re.search(cfg['steer_objs'],o.name,re.I):steer[:]=True
  # never steer: parts far behind (safety)
  Cu=(np.c_[C,np.ones(n)])@MunN.T;Cu=Cu[:,:3]
  Cs=np.where(steer[:,None],Cu,C)
  wf=steer&(((Cs[:,1]-Pn[1])**2+(Cs[:,2]-Pn[2])**2)<=(Rf+.004)**2)&(np.abs(Cs[:,0]-Pn[0])<hwf+pad)
  Prn=np.array(Pr)
  wr=(((C[:,1]-Prn[1])**2+(C[:,2]-Prn[2])**2)<=(Rr+.004)**2)&(np.abs(C[:,0]-Prn[0])<hwr+pad)&~steer
  cls[steer]=1;cls[wf]=2;cls[wr]=3
  parts[o.name]=(cls,Cs)
  for k in range(4):tot[k]+=int((cls==k).sum())
log('face counts body/steer/wheel_f/wheel_r',tot)
# ---- split
fz=front[:,2].min()+shift.z
drop=fz if abs(fz)>.005 and cfg.get('front_drop',True) else 0.0
log('front wheel bottom above ground',fz,'-> drop',drop)
M_front=Rx_inv@Matrix.Translation(-P)@Matrix.Translation((0,0,-drop))@Mun  # world -> steering local (after unsteer)
M_rear=Matrix.Translation(-Pr)
created={0:[],1:[],2:[],3:[]}
for o in objs:
  cls,_=parts[o.name]
  for k in range(4):
    if not (cls==k).any():continue
    d=o.copy();d.data=o.data.copy();sc.collection.objects.link(d)
    bm=bmesh.new();bm.from_mesh(d.data);bm.faces.ensure_lookup_table()
    kill=[bm.faces[i] for i in np.where(cls!=k)[0]]
    bmesh.ops.delete(bm,geom=kill,context='FACES_ONLY')
    # remove loose verts/edges
    loose=[v for v in bm.verts if not v.link_faces]
    bmesh.ops.delete(bm,geom=loose,context='VERTS')
    bm.to_mesh(d.data);bm.free()
    if k in (2,3) and cfg.get('retire') and re.search(cfg['retire'][0],o.name,re.I):
      tm=bpy.data.materials.get('tyre_black')
      if tm is None:
        tm=bpy.data.materials.new('tyre_black');tm.use_nodes=True;pb0=tm.node_tree.nodes['Principled BSDF'];pb0.inputs['Base Color'].default_value=(.025,.025,.027,1);pb0.inputs['Roughness'].default_value=.85;pb0.inputs['Metallic'].default_value=0
      d.data.materials.append(tm);ti=len(d.data.materials)-1
      ctr=P if k==2 else Pr;Rw=Rf if k==2 else Rr
      ac=poly_centers(d)
      if k==2:ac=(np.c_[ac,np.ones(len(ac))])@np.array(Matrix.Translation((0,0,0))).T
      rad=np.sqrt((ac[:,1]-ctr[1])**2+(ac[:,2]-ctr[2])**2)
      # front wheel centres are still in the steered pose here, use the unsteered ones
      if k==2:
        acu=(np.c_[poly_centers(d),np.ones(len(ac))])@MunN.T;rad=np.sqrt((acu[:,1]-P[1])**2+(acu[:,2]-P[2])**2)
      mi=np.array([ti if r_>cfg['retire'][1]*Rw else p_.material_index for r_,p_ in zip(rad,d.data.polygons)],np.int32)
      d.data.polygons.foreach_set('material_index',mi)
    if k in (1,2):d.data.transform(M_front)
    elif k==3:d.data.transform(M_rear)
    d.name=f'{o.name}_{k}'
    created[k].append(d)
for o in objs:bpy.data.objects.remove(o,do_unlink=True)
def joined(lst,name):
  if not lst:return None
  bpy.ops.object.select_all(action='DESELECT')
  for o in lst:o.select_set(True)
  bpy.context.view_layer.objects.active=lst[0]
  if len(lst)>1:bpy.ops.object.join()
  o=bpy.context.view_layer.objects.active;o.name=name;o.data.name=name
  return o
body=joined(created[0],'body');steer=joined(created[1],'steering');wf=joined(created[2],'wheel_front');wr=joined(created[3],'wheel_rear')
steer.location=P;steer.rotation_mode='XYZ';steer.rotation_euler=(r,0,0)
log('steer rot',tuple(steer.rotation_euler),steer.rotation_mode)
wf.parent=steer;wf.location=(0,0,0)
wr.location=Pr
# empties
E=cfg.get('empties',{})
for nm,pos in E.items():
  e=bpy.data.objects.new(nm,None);e.location=Vector(pos);sc.collection.objects.link(e)
# materials: rename frame
fm=cfg.get('frame')
for m in bpy.data.materials:
  if fm and re.search(fm,m.name,re.I) and m.name!='frame':m.name='frame'
log('materials',[m.name for m in bpy.data.materials])
# material overrides from config
ov=cfg.get('mats',{})
def unlink_all(m,names):
  for n in m.node_tree.nodes:
    if n.type=='BSDF_PRINCIPLED':
      for sk in names:
        for l in list(n.inputs[sk].links):m.node_tree.links.remove(l)
for m in list(bpy.data.materials):
  if not m.use_nodes:continue
  for rx,spec in ov.items():
    if not re.search(rx,m.name,re.I):continue
    unlink_all(m,['Normal','Metallic','Roughness']+(['Alpha'] if 'alpha' in spec else [])+(['Alpha'] if 'alpha' in spec else [])+(['Base Color'] if spec.get('notex') else [])+(['Alpha'] if spec.get('opaque') else []))
    pb=[n for n in m.node_tree.nodes if n.type=='BSDF_PRINCIPLED'][0]
    if 'color' in spec:pb.inputs['Base Color'].default_value=(*spec['color'],1)
    if 'rough' in spec:pb.inputs['Roughness'].default_value=spec['rough']
    if 'metal' in spec:pb.inputs['Metallic'].default_value=spec['metal']
    if spec.get('opaque'):pb.inputs['Alpha'].default_value=1.0
    if 'alpha' in spec:
      unlink_all(m,['Alpha']);pb.inputs['Alpha'].default_value=spec['alpha']
      try:m.surface_render_method='BLENDED'
      except Exception:m.blend_method='BLEND'
    if 'alpha' in spec:
      unlink_all(m,['Alpha']);pb.inputs['Alpha'].default_value=spec['alpha']
      try:m.surface_render_method='BLENDED'
      except Exception:m.blend_method='BLEND'
    if 'Transmission Weight' in pb.inputs:
      for l in list(pb.inputs['Transmission Weight'].links):m.node_tree.links.remove(l)
      pb.inputs['Transmission Weight'].default_value=0
    if 'name' in spec:m['final']=spec['name']
    break
# merge materials with the same final name
finals={}
for o in (body,steer,wf,wr):
  for sl in o.material_slots:
    f=sl.material['final'] if sl.material and 'final' in sl.material else None
    if f:
      if f not in finals:finals[f]=sl.material;sl.material.name=f
      else:sl.material=finals[f]
if cfg.get('texmode')=='base':
  for m in bpy.data.materials:
    if not m.use_nodes:continue
    for n in m.node_tree.nodes:
      if n.type=='BSDF_PRINCIPLED':
        for sk in ('Normal','Metallic','Roughness'):
          for l in list(n.inputs[sk].links):m.node_tree.links.remove(l)
      if n.type=='GROUP':
        for i in n.inputs:
          if i.name.lower().startswith('occlusion'):
            for l in list(i.links):m.node_tree.links.remove(l)
for m in bpy.data.materials:
  if not m.use_nodes:continue
  pb=[n for n in m.node_tree.nodes if n.type=='BSDF_PRINCIPLED']
  if not pb:continue
  pb=pb[0];mi=pb.inputs['Metallic'];ro=pb.inputs['Roughness'];bc=pb.inputs['Base Color']
  if m.name=='frame':
    ro.default_value=max(ro.default_value,cfg.get('frame_rough',.38));mi.default_value=min(mi.default_value,.25)
  elif mi.default_value>.5 and not mi.links:
    ro.default_value=max(ro.default_value,.2)
    if not bc.links:
      c=bc.default_value;bc.default_value=(min(c[0],.8),min(c[1],.8),min(c[2],.8),1)
  else:
    if not ro.links:ro.default_value=max(ro.default_value,.4)
  for n in ('Coat Weight',):
    if n in pb.inputs:pb.inputs[n].default_value=min(pb.inputs[n].default_value,.3)
# paint out brand marks that live in an atlas texture (box: x0,y0,x1,y1 in top-left pixel coordinates; filled with the colour just around it)
for po in cfg.get('paint_out',[]):
  im=bpy.data.images.get(po['image'])
  if not im:log('paint_out: no image',po['image']);continue
  W,H=im.size;px=np.empty(W*H*4,np.float32);im.pixels.foreach_get(px);px=px.reshape(H,W,4)
  for (x0,y0,x1,y1) in po['boxes']:
    ya,yb=H-y1,H-y0;m=6
    ring=np.concatenate([px[max(ya-m,0):ya,x0:x1].reshape(-1,4),px[yb:min(yb+m,H),x0:x1].reshape(-1,4),px[ya:yb,max(x0-m,0):x0].reshape(-1,4),px[ya:yb,x1:min(x1+m,W)].reshape(-1,4)])
    col=po.get('rgb') or np.median(ring,axis=0)
    px[ya:yb,x0:x1]=col
  im.pixels.foreach_set(px.reshape(-1));im.update();log('painted out',len(po['boxes']),'marks in',po['image'])
# paint out brand marks that live in an atlas texture (box: x0,y0,x1,y1 in top-left pixel coordinates; filled with the colour just around it)
for po in cfg.get('paint_out',[]):
  im=bpy.data.images.get(po['image'])
  if not im:log('paint_out: no image',po['image']);continue
  W,H=im.size;px=np.empty(W*H*4,np.float32);im.pixels.foreach_get(px);px=px.reshape(H,W,4)
  for (x0,y0,x1,y1) in po['boxes']:
    ya,yb=H-y1,H-y0;m=6
    ring=np.concatenate([px[max(ya-m,0):ya,x0:x1].reshape(-1,4),px[yb:min(yb+m,H),x0:x1].reshape(-1,4),px[ya:yb,max(x0-m,0):x0].reshape(-1,4),px[ya:yb,x1:min(x1+m,W)].reshape(-1,4)])
    col=po.get('rgb') or np.median(ring,axis=0)
    px[ya:yb,x0:x1]=col
  im.pixels.foreach_set(px.reshape(-1));im.update();log('painted out',len(po['boxes']),'marks in',po['image'])
# images
mx=cfg.get('texmax',512)
for im in bpy.data.images:
  if im.size[0]>mx or im.size[1]>mx:
    s=min(mx/im.size[0],mx/im.size[1]);im.scale(max(4,int(im.size[0]*s)),max(4,int(im.size[1]*s)))
# images with real alpha become PNG on export: keep them small
for im in bpy.data.images:
  try:
    if im.size[0]<8 or im.users==0:continue
    px=np.empty(im.size[0]*im.size[1]*4,np.float32);im.pixels.foreach_get(px)
    if px[3::4].min()<.98 and max(im.size)>cfg.get('pngmax',256):
      sc_=cfg.get('pngmax',256)/max(im.size);im.scale(max(4,int(im.size[0]*sc_)),max(4,int(im.size[1]*sc_)))
  except Exception as ex:log('img',ex)
# report tris
def tris(o):return sum(len(p.vertices)-2 for p in o.data.polygons)
log('tris body %d steering %d wf %d wr %d'%(tris(body),tris(steer),tris(wf),tris(wr)))
bpy.ops.object.select_all(action='SELECT')
bpy.ops.export_scene.gltf(filepath=out,export_format='GLB',export_yup=True,export_image_format=cfg.get('imgfmt','JPEG'),export_image_quality=cfg.get('jq',80),export_materials='EXPORT',export_cameras=False,export_lights=False,export_apply=False,export_normals=True,export_tangents=False,export_texcoords=True,export_extras=False,use_selection=False)
log('exported',out,os.path.getsize(out))
