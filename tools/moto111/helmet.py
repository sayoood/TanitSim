import sys,os
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from common import *
cfg=json.load(open(opt('--cfg')));src=opt('--src');out=opt('--out')
load(cfg,src)
objs=meshes()
# class materials
def mk(name,col,rough,metal=0,alpha=1.0):
  m=bpy.data.materials.new(name);m.use_nodes=True;pb=m.node_tree.nodes['Principled BSDF']
  pb.inputs['Base Color'].default_value=(*col,1);pb.inputs['Roughness'].default_value=rough;pb.inputs['Metallic'].default_value=metal
  if alpha<1:
    pb.inputs['Alpha'].default_value=alpha
    try:m.surface_render_method='BLENDED'
    except Exception:m.blend_method='BLEND'
  return m
classes=cfg['classes']
mats={c['name']:mk(c['name'],c['color'],c.get('rough',.5),c.get('metal',0),c.get('alpha',1.0)) for c in classes}
for o in objs:
  me=o.data
  mi=np.empty(len(me.polygons),np.int32);me.polygons.foreach_get('material_index',mi)
  names=[s.material.name if s.material else '' for s in o.material_slots]
  keep=np.ones(len(me.polygons),bool);new=np.zeros(len(me.polygons),np.int32)
  cn=[c['name'] for c in classes]
  for i,mn in enumerate(names):
    s=o.name+' '+mn;sel=mi==i;cl=None
    for ci,c in enumerate(classes):
      if re.search(c['re'],s,re.I):cl=ci;break
    if cl is None or classes[cl].get('drop'):keep[sel]=False
    else:new[sel]=cl
  # assign
  me.materials.clear()
  for c in classes:me.materials.append(mats[c['name']])
  me.polygons.foreach_set('material_index',new)
  import bmesh
  bm=bmesh.new();bm.from_mesh(me);bm.faces.ensure_lookup_table()
  kill=[bm.faces[i] for i in np.where(~keep)[0]]
  if kill:bmesh.ops.delete(bm,geom=kill,context='FACES')
  bm.to_mesh(me);bm.free()
objs=[o for o in meshes() if len(o.data.polygons)>0]
for o in meshes():
  if len(o.data.polygons)==0:bpy.data.objects.remove(o,do_unlink=True)
bpy.ops.object.select_all(action='DESELECT')
for o in meshes():o.select_set(True)
bpy.context.view_layer.objects.active=meshes()[0]
bpy.ops.object.join()
h=bpy.context.view_layer.objects.active;h.name='helmet'
V=verts(h);mn=V.min(0);mx=V.max(0)
W=cfg['width'];s=W/(mx[0]-mn[0])
h.data.transform(Matrix.Scale(s,4))
V=verts(h);mn=V.min(0);mx=V.max(0)
cx=(mn[0]+mx[0])/2;cy=cfg.get('cy_frac',.5)*(mx[1]-mn[1])+mn[1] if cfg.get('cy') is None else cfg['cy']
cz=mx[2]-cfg['below_top']
h.data.transform(Matrix.Translation((-cx,-cy,-cz)))
V=verts(h);mn=V.min(0);mx=V.max(0)
log('size x %.3f y %.3f z %.3f ; min %s max %s tris %d'%(mx[0]-mn[0],mx[1]-mn[1],mx[2]-mn[2],np.round(mn,3),np.round(mx,3),sum(len(p.vertices)-2 for p in h.data.polygons)))
bpy.ops.object.select_all(action='SELECT')
bpy.ops.export_scene.gltf(filepath=out,export_format='GLB',export_yup=True,export_materials='EXPORT',export_apply=False,export_normals=True,export_texcoords=False)
log('exported',os.path.getsize(out))
