import bpy,sys,os,re,json,math
import numpy as np
from mathutils import Vector,Matrix
def opt(n,d=None):
  a=sys.argv[sys.argv.index('--')+1:]
  return a[a.index(n)+1] if n in a else d
def log(*a):print('[moto]',*a,flush=True)
def meshes():return [o for o in bpy.context.scene.objects if o.type=='MESH']
def verts(o):
  me=o.data;n=len(me.vertices);a=np.empty(n*3,np.float32);me.vertices.foreach_get('co',a);return a.reshape(-1,3)
def load(cfg,src):
  bpy.ops.wm.read_factory_settings(use_empty=True)
  bpy.ops.import_scene.gltf(filepath=src)
  bpy.context.view_layer.update()
  for o in meshes():
    mw=o.matrix_world.copy();o.parent=None;o.matrix_world=mw
  for o in list(bpy.context.scene.objects):
    if o.type!='MESH':bpy.data.objects.remove(o,do_unlink=True)
  dr=cfg.get('drop')
  for o in list(meshes()):
    s=o.name+' '+' '.join(m.material.name for m in o.material_slots if m.material)
    if dr and re.search(dr,s,re.I):bpy.data.objects.remove(o,do_unlink=True)
  ds=cfg.get('dropsmall')
  if ds:
    n0=len(meshes())
    for o in list(meshes()):
      v=verts(o);d=np.linalg.norm(v.max(0)-v.min(0))*cfg.get('scale',1.0)
      if d<ds:bpy.data.objects.remove(o,do_unlink=True)
    log('dropsmall',ds,n0,'->',len(meshes()))
  for o in meshes():
    o.parent=None
  for o in meshes():
    for m in list(o.modifiers):o.modifiers.remove(m)
  bpy.ops.object.select_all(action='DESELECT')
  for o in meshes():o.select_set(True)
  bpy.context.view_layer.objects.active=meshes()[0]
  bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
  # orientation: list of [axis,deg]
  for ax,deg in cfg.get('rot',[]):
    R=Matrix.Rotation(math.radians(deg),4,ax)
    for o in meshes():o.data.transform(R)
  S=cfg.get('scale',1.0);t=cfg.get('shift',[0,0,0])
  for o in meshes():
    o.data.transform(Matrix.Diagonal((S,S,S,1)));o.data.transform(Matrix.Translation(Vector(t)))
    o.data.update()
  if cfg.get('decimate'):decimate_all(cfg)
  if cfg.get('decimate'):decimate_all(cfg)

def tris(o):return sum(len(p.vertices)-2 for p in o.data.polygons)
def smooth_by_angle(o,angle=38):
  import bmesh
  thr=math.radians(angle);bm=bmesh.new();bm.from_mesh(o.data)
  for e in bm.edges:e.smooth=True if len(e.link_faces)!=2 else e.calc_face_angle(0)<=thr
  for f in bm.faces:f.smooth=True
  bm.to_mesh(o.data);bm.free()
def decimate_all(cfg):
  d=cfg['decimate'];K=d.get('K',3.5);mats=d.get('mat',{});mn=d.get('min',20);budget=d.get('budget',50000)
  info=[]
  for o in meshes():
    v=verts(o);diag=float(np.linalg.norm(v.max(0)-v.min(0)))
    mname=o.material_slots[0].material.name if o.material_slots and o.material_slots[0].material else ''
    k=K
    for rx,kk in mats.items():
      if re.search(rx,mname,re.I):k=kk
    t_=tris(o);info.append([o,diag,t_,t_ if t_<=d.get('keep_below',0) else (k*diag*1000+d.get('K2',0)*math.sqrt(t_))])
  scale=1.0
  for it in range(6):
    tot=sum(min(t,max(mn,w*scale)) if w!=t else t for o,dg,t,w in info)
    if tot<=budget*1.03:break
    scale*=budget/tot*.97
  log('decimate scale %.3f est tris %d'%(scale,tot))
  for o,dg,t,w in info:
    tgt=t if w==t else min(t,max(mn,w*scale))
    if tgt>=t*.97:continue
    bpy.context.view_layer.objects.active=o
    if d.get('dissolve') and re.search(d.get('dissolve_re','^$'),o.name):
      import bmesh
      bm=bmesh.new();bm.from_mesh(o.data)
      bmesh.ops.dissolve_limit(bm,angle_limit=math.radians(d['dissolve']),verts=bm.verts,edges=bm.edges)
      bmesh.ops.triangulate(bm,faces=bm.faces)
      bm.to_mesh(o.data);bm.free()
      if len(o.data.polygons)<=tgt*1.1:
        try:bpy.ops.mesh.customdata_custom_splitnormals_clear()
        except Exception:pass
        smooth_by_angle(o,d.get('angle',38));continue
      t=len(o.data.polygons)
    m=o.modifiers.new('d','DECIMATE');m.decimate_type='COLLAPSE';m.ratio=max(.001,tgt/t);m.use_collapse_triangulate=True
    bpy.ops.object.modifier_apply(modifier='d')
    try:bpy.ops.mesh.customdata_custom_splitnormals_clear()
    except Exception as ex:pass
    smooth_by_angle(o,d.get('angle',38))
  log('after decimate tris',sum(tris(o) for o in meshes()))

def tris(o):return sum(len(p.vertices)-2 for p in o.data.polygons)
def smooth_by_angle(o,angle=38):
  import bmesh
  thr=math.radians(angle);bm=bmesh.new();bm.from_mesh(o.data)
  for e in bm.edges:e.smooth=True if len(e.link_faces)!=2 else e.calc_face_angle(0)<=thr
  for f in bm.faces:f.smooth=True
  bm.to_mesh(o.data);bm.free()
def decimate_all(cfg):
  d=cfg['decimate'];K=d.get('K',3.5);mats=d.get('mat',{});mn=d.get('min',20);budget=d.get('budget',50000)
  info=[]
  for o in meshes():
    v=verts(o);diag=float(np.linalg.norm(v.max(0)-v.min(0)))
    mname=o.material_slots[0].material.name if o.material_slots and o.material_slots[0].material else ''
    k=K
    for rx,kk in mats.items():
      if re.search(rx,mname,re.I):k=kk
    t_=tris(o);info.append([o,diag,t_,t_ if t_<=d.get('keep_below',0) else (k*diag*1000+d.get('K2',0)*math.sqrt(t_))])
  scale=1.0
  for it in range(6):
    tot=sum(min(t,max(mn,w*scale)) if w!=t else t for o,dg,t,w in info)
    if tot<=budget*1.03:break
    scale*=budget/tot*.97
  log('decimate scale %.3f est tris %d'%(scale,tot))
  for o,dg,t,w in info:
    tgt=t if w==t else min(t,max(mn,w*scale))
    if tgt>=t*.97:continue
    bpy.context.view_layer.objects.active=o
    if d.get('dissolve') and re.search(d.get('dissolve_re','^$'),o.name):
      import bmesh
      bm=bmesh.new();bm.from_mesh(o.data)
      bmesh.ops.dissolve_limit(bm,angle_limit=math.radians(d['dissolve']),verts=bm.verts,edges=bm.edges)
      bmesh.ops.triangulate(bm,faces=bm.faces)
      bm.to_mesh(o.data);bm.free()
      if len(o.data.polygons)<=tgt*1.1:
        try:bpy.ops.mesh.customdata_custom_splitnormals_clear()
        except Exception:pass
        smooth_by_angle(o,d.get('angle',38));continue
      t=len(o.data.polygons)
    m=o.modifiers.new('d','DECIMATE');m.decimate_type='COLLAPSE';m.ratio=max(.001,tgt/t);m.use_collapse_triangulate=True
    bpy.ops.object.modifier_apply(modifier='d')
    try:bpy.ops.mesh.customdata_custom_splitnormals_clear()
    except Exception as ex:pass
    smooth_by_angle(o,d.get('angle',38))
  log('after decimate tris',sum(tris(o) for o in meshes()))
