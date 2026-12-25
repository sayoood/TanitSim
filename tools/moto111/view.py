import sys,os
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from common import *
cfg=json.load(open(opt('--cfg')));key=opt('--key');out=opt('--out')
src=opt('--src')
load(cfg,src)
if cfg.get('auto',True):
  A=np.concatenate([verts(o) for o in meshes()]);mn=A.min(0);mx=A.max(0)
  t=Vector((-(mn[0]+mx[0])/2,-(mn[1]+mx[1])/2,-mn[2]))
  for o in meshes():o.data.transform(Matrix.Translation(t))
  log('auto shift',tuple(round(v,4) for v in t),'dims',tuple(round(float(v),3) for v in mx-mn))
sc=bpy.context.scene;sc.render.engine='BLENDER_WORKBENCH'
sc.display.shading.light='STUDIO';sc.display.shading.color_type='TEXTURE';sc.display.shading.show_backface_culling=False
W,H=1500,1000;sc.render.resolution_x=W;sc.render.resolution_y=H
sc.world=bpy.data.worlds.new('w');sc.world.color=(.85,.85,.85)
cam=bpy.data.objects.new('c',bpy.data.cameras.new('c'));sc.collection.objects.link(cam);sc.camera=cam
cam.data.type='ORTHO';cam.data.ortho_scale=3.0;cam.data.clip_end=100;cam.data.clip_start=.01
for nm,loc,cen in (('s',(10,0,0),(0,0,.6)),('t',(0,0,10),(0,0,0)),('f',(0,10,0),(0,0,.6))):
  d=Vector(loc).normalized();cam.location=Vector(cen)+d*10
  up='Y' if nm=='t' else 'Z'
  cam.rotation_euler=(-d).to_track_quat('-Z','Y').to_euler()
  sc.render.filepath=os.path.join(out,key+'_'+nm+'.png');bpy.ops.render.render(write_still=True)
