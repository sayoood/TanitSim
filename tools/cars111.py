# Blender 5.x pipeline: raw Objaverse car -> game-ready GLB (near + far LOD, named wheels, <=10 material classes).
#   blender --background --python cars111.py -- <key> [--src DIR] [--out DIR] [--models FILE]
# The models table lives in cars111-models.json (key -> source uid, real length, overrides).
import bpy,bmesh,sys,os,re,json,math,mathutils
from mathutils import Vector,Matrix
argv=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
def opt(n,d):
 return argv[argv.index(n)+1] if n in argv else d
here=os.path.dirname(os.path.abspath(__file__))
SRC=opt('--src','glb');OUT=opt('--out','out');MODELS=opt('--models',os.path.join(here,'cars111-models.json'))
keys=[a for i,a in enumerate(argv) if not a.startswith('--') and (i==0 or not argv[i-1].startswith('--'))]
cfgs=json.load(open(MODELS))
os.makedirs(OUT,exist_ok=True)

CLASSES=['paint','glass','chrome','trim','rubber','rim','lamp_front','lamp_rear','interior']
RX=lambda s:re.compile(s,re.I)
R_DROP=RX(r'logo|badge|emblem|sticker|licen|regist|plate|numb|shadow|ground|platform|backdrop|studio|text(?!ure)')
R_HIDDEN=RX(r'chassis|chasis|under[_ ]?(body|car|side)|engine|exhaust|knalpot|suspension|motor(?!cycle)|bottom|dessous|transmission|axle')
R_LAMP=RX(r'headl|headlight|fary|phare|fog|turn|indicat|blink|signal|light|lamp|lght|lite|reflector|stoplight|taillight|brake_?l|breaklight|backlg|headlg')
R_REAR=RX(r'red|tail|rear|back|stop|brak|break|r_glass|rear')
R_FRONT=RX(r'head|front|fary|phare|fog|dipped|high')
R_GLASS=RX(r'glass|glas|window|windshield|windscreen|vitre|kaca|screen|cristal|transp|lens')
R_RUBBER=RX(r'tire|tyre|rubber|(?<![a-z])gum|tread|weather|wiper|toyo|pneu')
R_RIM=RX(r'(?<![a-z])(rim|rims|disk|disc|hub|nut|bolt)(?![a-z])|wheel|alloy|cerchi|bashmaki|baki|caliper|etrier|lugnut')
R_CHROME=RX(r'chrome|chrom|metal|alum|steel|silver|inox|mirror|miroir|nickel|(?<![a-z])iron|gold|zinc|brushed')
R_INT=RX(r'interior|interrieur|inside|salon|seat|leather|dash|gauge|carpet|cabin|inner|sieges|inter$|belt|steer|cloth|fabric|lcd|upholst|wood|pedal|speaker|(?<![a-z])panel')
R_PAINT=RX(r'paint|body|carpain|carrosserie|lacquer|varni|coat|shell|exterior|krylja|kozhuh|door|hood|roof|fender|bonnet|metallic')
R_TRIM=RX(r'black|plastic|plastik|trim|grille|grill|matte|dark|hitam|carbon|bumper|noir|cover|frame|bak|kunststoff')

import time
T0=time.time()
def log(*a):print('[cars111] %5.1fs'%(time.time()-T0),*a,flush=True)

def principled(m):
 if m and m.use_nodes:
  for n in m.node_tree.nodes:
   if n.type=='BSDF_PRINCIPLED':return n
 return None
def base_color(m):
 p=principled(m)
 if p:
  c=p.inputs['Base Color'].default_value;return (c[0],c[1],c[2])
 return tuple(m.diffuse_color[:3]) if m else (.5,.5,.5)
def mat_traits(m):
 p=principled(m)
 if not p:return dict(metal=0,rough=.5,trans=0,alpha=1)
 g=lambda n,d=0:(p.inputs[n].default_value if n in p.inputs else d)
 return dict(metal=g('Metallic'),rough=g('Roughness',.5),trans=g('Transmission Weight'),alpha=g('Alpha',1))

def mat_lum(m):
 p=principled(m)
 if p and p.inputs['Base Color'].links:
  n=p.inputs['Base Color'].links[0].from_node
  if n.type=='TEX_IMAGE' and n.image and n.image.size[0]>0:
   try:
    im=n.image.copy();im.scale(16,16);px=list(im.pixels);bpy.data.images.remove(im)
    r=sum(px[0::4])/(len(px)/4);g=sum(px[1::4])/(len(px)/4);b=sum(px[2::4])/(len(px)/4)
    return .2126*r+.7152*g+.0722*b
   except Exception:pass
 c=base_color(m);return .2126*c[0]+.7152*c[1]+.0722*c[2]
def classify(name,m,cfg,area_rank=None):
 for rgx,cls in cfg.get('mats',{}).items():
  if re.search(rgx,name,re.I):return cls
 for rgx in cfg.get('livery',[]):
  if re.search(rgx,name,re.I):return 'livery'
 n=name
 t=mat_traits(m);bc=base_color(m)
 lum=.2126*bc[0]+.7152*bc[1]+.0722*bc[2]
 if R_DROP.search(n) and not R_PAINT.search(n):return 'drop'
 if R_HIDDEN.search(n):return 'hidden'
 if R_LAMP.search(n):
  if R_REAR.search(n):return 'lamp_rear'
  if R_FRONT.search(n):return 'lamp_front'
  return 'lamp'
 if R_GLASS.search(n):return 'glass'
 if R_RUBBER.search(n):return 'rubber'
 if R_RIM.search(n):return 'rim'
 if R_INT.search(n):return 'interior'
 if R_CHROME.search(n):return 'chrome'
 if R_PAINT.search(n):return 'paint'
 if R_TRIM.search(n):return 'trim'
 if t['trans']>.5 or t['alpha']<.85:return 'glass'
 if t['metal']>.8 and t['rough']<.45:return 'chrome'
 if lum<.06:return 'trim'
 return 'unknown'

def meshes():return [o for o in bpy.context.scene.objects if o.type=='MESH']
def select(objs,active=None):
 bpy.ops.object.select_all(action='DESELECT')
 for o in objs:o.select_set(True)
 bpy.context.view_layer.objects.active=active or (objs[0] if objs else None)
def bbox(objs):
 mn=Vector((1e18,)*3);mx=Vector((-1e18,)*3)
 for o in objs:
  for v in o.data.vertices:
   w=o.matrix_world@v.co
   for i in range(3):
    mn[i]=min(mn[i],w[i]);mx[i]=max(mx[i],w[i])
 return mn,mx
def bake(o):
 o.data=o.data.copy()
 o.data.transform(o.matrix_world)
 o.parent=None;o.matrix_world=Matrix.Identity(4)
def np_verts(o):
 import numpy as np
 n=len(o.data.vertices);a=np.empty(n*3,dtype=np.float32);o.data.vertices.foreach_get('co',a);return a.reshape(-1,3)
def bbox_np(objs):
 import numpy as np
 a=np.concatenate([np_verts(o) for o in objs]);return Vector(a.min(0)),Vector(a.max(0))
def join(objs):
 select(objs);bpy.ops.object.join();return bpy.context.view_layer.objects.active
def tris(o):
 return sum(len(p.vertices)-2 for p in o.data.polygons)
def decimate(o,target):
 for _ in range(3):
  n=tris(o)
  if n<=target*1.12:return
  md=o.modifiers.new('d','DECIMATE');md.decimate_type='COLLAPSE';md.ratio=max(.002,min(.95,target/n));md.use_collapse_triangulate=True
  select([o]);bpy.ops.object.modifier_apply(modifier='d')
def prune_islands(o,minf):
 bm=bmesh.new();bm.from_mesh(o.data);bm.faces.ensure_lookup_table()
 seen=[False]*len(bm.faces);kill=[]
 for f0 in bm.faces:
  if seen[f0.index]:continue
  comp=[f0];seen[f0.index]=True;i=0
  while i<len(comp):
   f=comp[i];i+=1
   for e in f.edges:
    for g in e.link_faces:
     if not seen[g.index]:seen[g.index]=True;comp.append(g)
  if len(comp)<minf:kill+=comp
 if kill:bmesh.ops.delete(bm,geom=kill,context='FACES')
 bm.to_mesh(o.data);bm.free()
 return len(kill)
def weld(o,d=0.0008):
 md=o.modifiers.new('w','WELD');md.merge_threshold=d
 select([o]);bpy.ops.object.modifier_apply(modifier='w')
def smooth(o,angle=38):
 thr=math.radians(angle)
 bm=bmesh.new();bm.from_mesh(o.data)
 for e in bm.edges:
  e.smooth=True if len(e.link_faces)!=2 else e.calc_face_angle(0)<=thr
 for f in bm.faces:f.smooth=True
 bm.to_mesh(o.data);bm.free()
def recalc(o):
 select([o]);bpy.ops.object.mode_set(mode='EDIT');bpy.ops.mesh.select_all(action='SELECT')
 bpy.ops.mesh.normals_make_consistent(inside=False);bpy.ops.object.mode_set(mode='OBJECT')
def loose(o):
 select([o]);bpy.ops.object.mode_set(mode='EDIT');bpy.ops.mesh.select_all(action='SELECT')
 bpy.ops.mesh.separate(type='LOOSE');bpy.ops.object.mode_set(mode='OBJECT')
 return list(bpy.context.selected_objects)

def class_material(cls,col=None,rough=.5,metal=0):
 m=bpy.data.materials.get(cls)
 if m:return m
 m=bpy.data.materials.new(cls);m.use_nodes=True
 p=principled(m);c=col or (.5,.5,.5)
 p.inputs['Base Color'].default_value=(c[0],c[1],c[2],1);p.inputs['Roughness'].default_value=rough;p.inputs['Metallic'].default_value=metal
 return m
CLS_LOOK={'paint':((.8,.8,.82),.35,0),'glass':((.02,.025,.03),.05,0),'chrome':((.85,.85,.87),.2,1),'trim':((.03,.03,.032),.6,0),'rubber':((.02,.02,.02),.85,0),'rim':((.7,.7,.72),.3,1),'lamp_front':((.9,.9,.9),.1,0),'lamp_rear':((.5,.02,.02),.1,0),'interior':((.06,.06,.065),.7,0)}

def run(key):
 cfg=cfgs[key]
 bpy.ops.wm.read_factory_settings(use_empty=True)
 bpy.ops.import_scene.gltf(filepath=os.path.join(SRC,cfg['uid']+'.glb'))
 objs=meshes()
 for o in list(bpy.context.scene.objects):
  if o.type!='MESH':bpy.data.objects.remove(o,do_unlink=True)
 objs=meshes()
 # strip modifiers/shape keys, bake world matrices
 for o in objs:
  for m in list(o.modifiers):o.modifiers.remove(m)
  bake(o)
 # drop by object name
 dn=cfg.get('drop_obj')
 if dn:
  for o in list(objs):
   if re.search(dn,o.name,re.I):bpy.data.objects.remove(o,do_unlink=True)
  objs=meshes()
 # rotate to Z up if needed
 up=cfg.get('rot')
 if up:
  R=Matrix.Rotation(math.radians(up[1]),4,up[0])
  for o in objs:o.data.transform(R)
 # per-object spurious junk: flat wide plates far from body
 mn,mx=bbox_np(objs);d=mx-mn
 L0=max(d.x,d.y)
 for o in list(objs):
  a,b=bbox_np([o]);dd=b-a
  if dd.z<0.012*L0 and max(dd.x,dd.y)>.5*L0:bpy.data.objects.remove(o,do_unlink=True)
 objs=meshes()
 # classify materials
 matcls={}
 mats=[]
 for o in objs:
  for s in o.material_slots:
   if s.material and s.material not in mats:mats.append(s.material)
 # area per material
 area={}
 for o in objs:
  for p in o.data.polygons:
   mi=p.material_index
   if mi<len(o.material_slots) and o.material_slots[mi].material:
    m=o.material_slots[mi].material;area[m.name]=area.get(m.name,0)+p.area
 for m in mats:matcls[m.name]=classify(m.name,m,cfg)
 unk=[m for m in mats if matcls[m.name]=='unknown']
 for m in unk:
  bc=base_color(m);lum=.2126*bc[0]+.7152*bc[1]+.0722*bc[2]
  matcls[m.name]='trim' if lum<.12 else 'chrome' if mat_traits(m)['metal']>.7 else 'unknown'
 haspaint=[n for n,c in matcls.items() if c=='paint']
 if not haspaint:
  cand=[m for m in mats if matcls[m.name] in('unknown','trim','chrome')]
  cand.sort(key=lambda m:-area.get(m.name,0))
  if cand:matcls[cand[0].name]='paint';log('paint guessed',cand[0].name)
 for n in list(matcls):
  if matcls[n]=='unknown':matcls[n]='trim'
 log('MATERIAL CLASSES')
 for n,c in sorted(matcls.items(),key=lambda kv:kv[1]):log('  %-12s %-40s area %.2f'%(c,n[:40],area.get(n,0)))

 # keep one car: objects whose boxes touch form components; the heaviest component wins (files with 2 cars, turntables)
 import numpy as np
 real=[o for o in meshes() if any(matcls.get(sl.material.name if sl.material else '', 'trim') not in('drop',) for sl in o.material_slots) or not o.material_slots]
 if len(real)>1:
  bb=[];wt=[]
  for o in real:
   v=np_verts(o);bb.append((v.min(0),v.max(0)));wt.append(len(o.data.polygons))
  lo=np.array([b[0] for b in bb])-.25;hi=np.array([b[1] for b in bb])+.25
  par=list(range(len(real)))
  def find(i):
   while par[i]!=i:par[i]=par[par[i]];i=par[i]
   return i
  for i in range(len(real)):
   ov=np.nonzero(((lo[i]<=hi)&(hi[i]>=lo)).all(1))[0]
   for j in ov:
    a,b=find(i),find(int(j))
    if a!=b:par[a]=b
  comp={}
  for i in range(len(real)):comp.setdefault(find(i),[]).append(i)
  if len(comp)>1:
   best=max(comp.values(),key=lambda l:sum(wt[i] for i in l))
   keep=set(best)
   for i,o in enumerate(real):
    if i not in keep:bpy.data.objects.remove(o,do_unlink=True)
   log('clusters',len(comp),'kept objects',len(best),'of',len(real))

 # livery baking: flat exterior colours (or texture samples at the UVs) go into a vertex colour layer, one 'livery' material
 baked=set()
 objs=meshes()
 if cfg.get('bake'):
  bake_cls=set(cfg.get('bake_classes',['paint','trim','unknown','chrome']))
  texcache={}
  def tex_pixels(m):
   p=principled(m)
   if p and p.inputs['Base Color'].links:
    n=p.inputs['Base Color'].links[0].from_node
    if n.type=='TEX_IMAGE' and n.image and n.image.size[0]>0:
     im=n.image
     if im.name not in texcache:
      c=im.copy();c.scale(256,256);px=np.empty(256*256*4,dtype=np.float32);c.pixels.foreach_get(px);bpy.data.images.remove(c)
      px=px.reshape(256,256,4)[:,:,:3];texcache[im.name]=np.power(np.clip(px,0,1),2.2)
     return texcache[im.name]
   return None
  for o in objs:
   me=o.data
   if 'Col' in me.attributes:me.attributes.remove(me.attributes['Col'])
   att=me.attributes.new('Col','FLOAT_COLOR','CORNER')
   nl=len(me.loops);col=np.ones((nl,4),dtype=np.float32)
   ls=np.empty(len(me.polygons),dtype=np.int32);lt=np.empty(len(me.polygons),dtype=np.int32);mi=np.empty(len(me.polygons),dtype=np.int32)
   me.polygons.foreach_get('loop_start',ls);me.polygons.foreach_get('loop_total',lt);me.polygons.foreach_get('material_index',mi)
   loop_poly=np.repeat(np.arange(len(ls)),lt)
   uvl=me.uv_layers.active
   uv=None
   if uvl:
    uv=np.empty(nl*2,dtype=np.float32);uvl.data.foreach_get('uv',uv);uv=uv.reshape(-1,2)
   for si,sl in enumerate(o.material_slots):
    m=sl.material
    if not m or matcls.get(m.name,'trim') not in bake_cls:continue
    mask=(mi[loop_poly]==si)
    if not mask.any():continue
    px=tex_pixels(m) if uv is not None else None
    if px is not None:
     u=np.mod(uv[mask,0],1.0);v=np.mod(uv[mask,1],1.0)
     col[mask,:3]=px[np.minimum((v*256).astype(int),255),np.minimum((u*256).astype(int),255)]
    else:
     c=base_color(m);col[mask,:3]=c
    baked.add(m.name)
   att.data.foreach_set('color',col.ravel())
  for n in baked:matcls[n]='livery'
  log('baked materials',len(baked))
 objs=meshes()
 # drop faces of 'drop' materials, keep others; join everything, then split per class
 big=join(objs);big.name='all'
 # exterior visibility: shoot parallel rays from a sphere of directions, count which opaque material is hit first
 if cfg.get('auto_paint',True):
  from mathutils.bvhtree import BVHTree
  names=[(sl.material.name if sl.material else '') for sl in big.material_slots]
  vs=[tuple(v.co) for v in big.data.vertices];polys=[];pm=[]
  for p in big.data.polygons:
   nm=names[p.material_index] if p.material_index<len(names) else ''
   if matcls.get(nm,'trim') in('glass','lamp','lamp_front','lamp_rear','interior','drop','hidden'):continue
   polys.append(tuple(p.vertices));pm.append(nm)
  if polys:
   bvh=BVHTree.FromPolygons(vs,polys)
   a_,b_=bbox_np([big]);ctr=(a_+b_)/2;Rr=(b_-a_).length
   vis={};n=420;seed=1;tot=0
   for i in range(n):
    z=1-2*(i+.5)/n;rr=math.sqrt(max(0,1-z*z));ph=i*2.399963
    d=Vector((rr*math.cos(ph),rr*math.sin(ph),z))
    if d.z<-.2:continue
    u_=d.cross(Vector((0,0,1)));u_=u_.normalized() if u_.length>1e-4 else Vector((1,0,0));v_=d.cross(u_)
    for k in range(7):
     seed=(seed*1103515245+12345)&0x7fffffff;ra=math.sqrt((seed%1000)/1000)*Rr*.32
     seed=(seed*1103515245+12345)&0x7fffffff;th=(seed%1000)/1000*6.2832
     o_=ctr+d*Rr+u_*(ra*math.cos(th))+v_*(ra*math.sin(th))
     hit=bvh.ray_cast(o_,-d)
     if hit[0] is not None:vis[pm[hit[2]]]=vis.get(pm[hit[2]],0)+1;tot+=1
   log('visibility',{k:round(v/max(tot,1),3) for k,v in sorted(vis.items(),key=lambda kv:-kv[1])[:10]})
   for nm,cnt in vis.items():
    sh=cnt/max(tot,1);cur=matcls.get(nm,'trim')
    mm=bpy.data.materials.get(nm)
    lum=mat_lum(mm) if mm else .1
    if sh>=.03 and ((cur=='trim' and not R_TRIM.search(nm) and lum>=.05) or cur=='unknown'):
     matcls[nm]='paint';log('auto paint',nm,round(sh,3))
 slots=[s.material for s in big.material_slots]
 for i,s in enumerate(big.material_slots):
  cls=matcls.get(s.material.name if s.material else '', 'trim')
  if cls=='lamp' :cls='lamp'  # resolved per island later
  if cls=='livery' and s.material and s.material.name in baked:
   s.material=class_material('livery',(1,1,1),.38,0)
  elif cls=='livery':
   keep=s.material;keep.name='livery_'+str(i)
  else:
   s.material=class_material(cls if cls in CLASSES+['drop','hidden','lamp'] else 'trim',*CLS_LOOK.get(cls,((.5,.5,.5),.5,0)))
 select([big]);bpy.ops.object.material_slot_remove_unused()
 bpy.ops.object.mode_set(mode='OBJECT')
 for sl in big.material_slots:pass
 # split per material (class)
 select([big]);bpy.ops.object.mode_set(mode='EDIT');bpy.ops.mesh.select_all(action='SELECT')
 bpy.ops.mesh.separate(type='MATERIAL');bpy.ops.object.mode_set(mode='OBJECT')
 parts={}
 for o in meshes():
  nm=o.material_slots[0].material.name if o.material_slots and o.material_slots[0].material else 'trim'
  parts.setdefault(nm,[]).append(o)
 for nm in list(parts):
  if nm in('drop',) or (nm=='hidden' and not cfg.get('keep_hidden')):
   for o in parts[nm]:bpy.data.objects.remove(o,do_unlink=True)
   del parts[nm]
 for nm in parts:
  if len(parts[nm])>1:parts[nm]=[join(parts[nm])]
 P={nm:v[0] for nm,v in parts.items()}
 for nm_,o in list(P.items()):
  if not o.material_slots or not o.material_slots[0].material:
   bpy.data.objects.remove(o,do_unlink=True);del P[nm_]
 for o in P.values():o.name=o.material_slots[0].material.name
 # outlier trimming: stray plates/gizmos far outside the car
 import numpy as np
 def _fc(o):
  n=len(o.data.polygons);a=np.empty(n*3,dtype=np.float32);o.data.polygons.foreach_get('center',a);return a.reshape(-1,3)
 allc=np.concatenate([_fc(o) for o in P.values()])
 lo=np.percentile(allc,0.15,axis=0);hi_=np.percentile(allc,99.85,axis=0);pad=(hi_-lo)*.06
 lo-=pad;hi_+=pad
 for nm,o in list(P.items()):
  c=_fc(o);out_=((c<lo)|(c>hi_)).any(1)
  if out_.any():
   bm=bmesh.new();bm.from_mesh(o.data);bm.faces.ensure_lookup_table()
   bmesh.ops.delete(bm,geom=[bm.faces[i] for i in np.nonzero(out_)[0]],context='FACES');bm.to_mesh(o.data);bm.free()
   log('trimmed',int(out_.sum()),'outlier faces from',nm)
 for nm in list(P):
  if len(P[nm].data.polygons)==0:bpy.data.objects.remove(P[nm],do_unlink=True);del P[nm]
 # orientation: find length axis
 allobjs=list(P.values())
 mn,mx=bbox_np(allobjs);d=mx-mn
 log('bbox raw',tuple(round(x,3) for x in d))
 # wheels first help orientation, but use bbox: longest horizontal axis
 ax=0 if d.x>d.y else 1
 if cfg.get('axis'):ax='xy'.index(cfg['axis'])
 if ax==0:
  R=Matrix.Rotation(math.radians(90),4,'Z')
  for o in allobjs:o.data.transform(R)
  mn,mx=bbox_np(allobjs)
 # front sign: +Y is front
 def centroid_y(o):
  v=np_verts(o);return float(v[:,1].mean())
 cy=(mn.y+mx.y)/2
 front=cfg.get('front')   # '+y'|'-y' meaning where the front is after the axis fix (rare)
 vote=0
 for n in('lamp_rear','lamp_front'):
  pass
 g=P.get('glass')
 if front is None:
  if 'lamp_rear' in P and 'lamp_front' not in P:vote=-(centroid_y(P['lamp_rear'])-cy)
  elif 'lamp_front' in P and 'lamp_rear' not in P:vote=(centroid_y(P['lamp_front'])-cy)
  elif 'lamp_front' in P and 'lamp_rear' in P:vote=centroid_y(P['lamp_front'])-centroid_y(P['lamp_rear'])
  elif g:vote=-(centroid_y(g)-cy)
  front='+y' if vote>=0 else '-y'
  log('front auto',front,'vote',round(vote,3))
 if front=='-y':
  R=Matrix.Rotation(math.pi,4,'Z')
  for o in allobjs:o.data.transform(R)
 # scale to real length, wheels on the ground, centre x/y
 mn,mx=bbox_np(allobjs);d=mx-mn
 # wheel-based ground: lowest point of rubber/rim else global
 L=cfg['length'];s=L/d.y;S=Matrix.Scale(s,4)
 for o in allobjs:o.data.transform(S)
 mn,mx=bbox_np(allobjs)
 gz=mn.z
 if 'rubber' in P:
  gz=float(np_verts(P['rubber'])[:,2].min())
 T=Matrix.Translation(Vector((-(mn.x+mx.x)/2,-(mn.y+mx.y)/2,-gz)))
 for o in allobjs:o.data.transform(T)
 mn,mx=bbox_np(allobjs)
 log('final dims w %.3f h %.3f l %.3f scale %.5f'%(mx.x-mn.x,mx.z,mx.y-mn.y,s))
 info=dict(key=key,size=[round(mx.x-mn.x,3),round(mx.z,3),round(mx.y-mn.y,3)],scale=s)

 # ---- face-based helpers (no loose-part separation: scans have 10k+ islands) ----
 import numpy as np
 def fcenters(o):
  n=len(o.data.polygons);a=np.empty(n*3,dtype=np.float32);o.data.polygons.foreach_get('center',a);return a.reshape(-1,3)
 def split_faces(o,mask,name):
  bm=bmesh.new();bm.from_mesh(o.data);bm.faces.ensure_lookup_table()
  rest=bm.copy();rest.faces.ensure_lookup_table()
  bmesh.ops.delete(bm,geom=[f for f,m in zip(bm.faces,mask) if not m],context='FACES')
  bmesh.ops.delete(rest,geom=[f for f,m in zip(rest.faces,mask) if m],context='FACES')
  me=bpy.data.meshes.new(name);bm.to_mesh(me);bm.free()
  for m in o.data.materials:me.materials.append(m)
  o2=bpy.data.objects.new(name,me);bpy.context.collection.objects.link(o2)
  rest.to_mesh(o.data);rest.free()
  return o2
 # ---- wheels ----
 wheels={}
 two=cfg.get('bike',False)
 tirecls='rubber' if 'rubber' in P else 'rim' if 'rim' in P else None
 use_geo=(tirecls is None) or bool(cfg.get('geo_wheels'))
 if cfg.get('wheels',True):
  Zmax=cfg.get('tire_zmax',.95)
  C=fcenters(P[tirecls]) if tirecls else np.zeros((0,3),dtype=np.float32)
  if os.environ.get('CARS_DUMP'):
   np.save(os.environ['CARS_DUMP']+'_rubber.npy',C);np.save(os.environ['CARS_DUMP']+'_rim.npy',fcenters(P['rim']) if 'rim' in P else C[:0])
  Cr=fcenters(P['rim']) if ('rim' in P and tirecls=='rubber') else None
  def geo_hubfor(sx,front):
   # wheels of single-material scans: side-facing low faces cluster at the two axles; hub height is about the tyre radius
   parts_=[(fcenters(o),o) for cls_,o in P.items() if cls_ not in('glass','lamp_front','lamp_rear')]
   Cg=np.concatenate([p[0] for p in parts_])
   Ng=np.concatenate([np.array([tuple(q.normal) for q in o.data.polygons],dtype=np.float32) if len(o.data.polygons) else np.zeros((0,3),np.float32) for _,o in parts_])
   Ag=np.concatenate([np.array([q.area for q in o.data.polygons],dtype=np.float32) for _,o in parts_])
   xm=np.abs(Cg[:,0]).max()
   m=(np.abs(Ng[:,0])>.8)&(Cg[:,2]<.62)&(Cg[:,2]>.06)&(np.abs(Cg[:,0])>.55*xm)&((Cg[:,1]>0)==front)
   if sx is not None:m&=((Cg[:,0]>0)==sx)
   if m.sum()<20:return None
   pts=Cg[m];w_=Ag[m]
   if cfg.get('axle_y'):y0=cfg['axle_y'][0 if front else 1]
   else:
    bins=np.arange(pts[:,1].min(),pts[:,1].max()+.05,.05);h=np.histogram(pts[:,1],bins=bins,weights=w_)[0]
    y0=float(bins[int(np.argmax(np.convolve(h,[.5,1,.5],'same')))]+.025)
   sel=np.abs(pts[:,1]-y0)<.36
   if sel.sum()<10:return None
   hy=float(np.median(pts[sel,1]));hz=float(np.median(pts[sel,2]))
   R=cfg.get('wheel_r') or min(max(hz+.005,.24),.56)
   r=np.hypot(Cg[:,1]-hy,Cg[:,2]-hz);mm=(r<R)&(np.abs(Cg[:,0]-float(np.median(pts[sel,0])))<.4)
   xs=Cg[mm][:,0]
   hx=float((np.percentile(xs,4)+np.percentile(xs,96))/2);hw=float((np.percentile(xs,96)-np.percentile(xs,4))/2)+.02
   if sx is None:hx=0.0;hw=max(hw,.1)
   return (hx,hy,hz,R,max(hw,.1))
  def hubfor(sx,front):
   if use_geo:return geo_hubfor(sx,front)
   rm=cfg.get('rmax',.46)
   def quad(A):
    m=(A[:,2]<Zmax)&((A[:,1]>0)==front)
    if sx is not None:m&=((A[:,0]>0)==sx)
    return A[m]
   pr=quad(C)
   if len(pr)<8:return None
   ext=pr[:,1].max() if front else pr[:,1].min()
   if cfg.get('axle_y'):ext=cfg['axle_y'][0 if front else 1]+(rm if front else -rm)
   pw=quad(Cr) if Cr is not None else None
   if pw is not None and len(pw)>=8:
    ext=pw[:,1].max() if front else pw[:,1].min()
    if cfg.get('axle_y'):ext=cfg['axle_y'][0 if front else 1]+(rm if front else -rm)
    near=pw[np.abs(pw[:,1]-ext)<2*rm]
    if len(near)<8:near=pw
    hy=float((near[:,1].min()+near[:,1].max())/2);hz=float((near[:,2].min()+near[:,2].max())/2)
    hx=float(np.median(near[:,0]))
   else:
    hy=ext+(-rm*.72 if front else rm*.72);hz=rm*.72
    for _ in range(4):
     d=np.hypot(pr[:,1]-hy,pr[:,2]-hz);sel=pr[d<rm+.04]
     if len(sel)<8:break
     hy=float(np.median(sel[:,1]));hz=float(np.median(sel[:,2]))
    hx=float(np.median(sel[:,0]))
   d=np.hypot(pr[:,1]-hy,pr[:,2]-hz)
   # tyre radius: the outermost 1 cm shell that still holds a fair share of the tyre area (tread), arch liners are thin in area
   ar=np.empty(len(P[tirecls].data.polygons),dtype=np.float32);P[tirecls].data.polygons.foreach_get('area',ar)
   qm=(C[:,2]<Zmax)&((C[:,1]>0)==front)
   if sx is not None:qm&=((C[:,0]>0)==sx)
   Aq=ar[qm]
   bins=np.arange(0,rm+.1,.01);hist=np.histogram(d,bins=bins,weights=Aq)[0]
   i0=20;mxh=hist[i0:].max() if len(hist)>i0 else 0
   R=.33
   if mxh>0:
    ok=np.nonzero(hist[i0:]>=.3*mxh)[0]
    R=bins[i0+int(ok.max())+1]
   R=float(R)+.004
   if cfg.get('wheel_r'):R=cfg['wheel_r']
   elif R<.26 or R>rm+.02:R=.33
   side=pr[(d<R)&(d>R*.7)]
   hw=float(np.percentile(np.abs(side[:,0]-hx),96))+.025 if len(side)>4 else .14
   return (hx,hy,hz,R,hw)
  tags={}
  if two:tags={'F':hubfor(None,True),'R':hubfor(None,False)}
  else:
   for sx,lr in((False,'L'),(True,'R')):
    tags['F'+lr]=hubfor(sx,True);tags['R'+lr]=hubfor(sx,False)
  if not use_geo and any(v is None for v in tags.values()):
   use_geo=True;tags={}
   for sx,lr in((False,'L'),(True,'R')):
    tags['F'+lr]=geo_hubfor(sx,True);tags['R'+lr]=geo_hubfor(sx,False)
   log('geometric wheel fallback')
  if not two and tags.get('FL') and tags.get('RL'):
   ym=max(float(np_verts(o)[:,1].max()) for o in P.values());yn=min(float(np_verts(o)[:,1].min()) for o in P.values())
   need=cfg.get('front') is None and (ym-tags['FL'][1])>(tags['RL'][1]-yn)*1.04
   if cfg.get('flip'):need=not need
   if need:
    log('flipping: front overhang',round(ym-tags['FL'][1],3),'rear',round(tags['RL'][1]-yn,3))
    Rf=Matrix.Rotation(math.pi,4,'Z')
    for o in P.values():o.data.transform(Rf)
    C=fcenters(P[tirecls]) if tirecls else C;Cr=fcenters(P['rim']) if ('rim' in P and tirecls=='rubber') else None
    tags={}
    for sx,lr in((False,'L'),(True,'R')):
     tags['F'+lr]=hubfor(sx,True);tags['R'+lr]=hubfor(sx,False)
  log('hubs',{k:(None if v is None else tuple(round(x,3) for x in v)) for k,v in tags.items()})
  if all(v is not None for v in tags.values()):
   for tag,(hx,hy,hz,R_,hw) in tags.items():
    parts_=[]
    for cls in('rubber','rim','trim','chrome')+(('paint','interior','livery') if use_geo else ()):
     if cls not in P:continue
     c=fcenters(P[cls]);r=np.hypot(c[:,1]-hy,c[:,2]-hz)
     ist=(cls==tirecls) and not use_geo
     lim=R_*(1.0 if ist else .97)
     m=(r<lim)&(np.abs(c[:,0]-hx)<hw+(.0 if ist else .02))
     if ist:m&=(c[:,2]<Zmax)
     if m.any():
      p_=split_faces(P[cls],m,'w_'+cls)
      if cls in('paint','interior','livery','trim','chrome') and use_geo:
       # single-material scans: outer ring is tyre, inner 60 percent of the radius is rim
       p_.data.materials.clear();p_.data.materials.append(class_material('rubber',*CLS_LOOK['rubber']));p_.data.materials.append(class_material('rim',*CLS_LOOK['rim']))
       cc_=fcenters(p_);rr_=np.hypot(cc_[:,1]-hy,cc_[:,2]-hz)
       mi_=(rr_<R_*.62).astype(np.int32);p_.data.polygons.foreach_set('material_index',mi_)
      k_=cfg.get('wheel_tris',1800)/1800
      weld(p_,.0005);decimate(p_,int(k_*{'rubber':760,'rim':960,'trim':180,'chrome':160,'paint':760,'interior':200,'livery':700}[cls]))
      parts_.append(p_)
    if not parts_:continue
    w=join(parts_) if len(parts_)>1 else parts_[0]
    hub=Vector((hx,hy,hz));w.data.transform(Matrix.Translation(-hub));w.location=hub;w.name='wheel_'+tag
    wheels['wheel_'+tag]=dict(obj=w,hub=hub,r=R_,width=2*hw)
  else:log('WARNING hubs missing -> wheels stay in body')
 log('wheels done',len(wheels))
 if wheels:
  dz=min(w['hub'].z-w['r'] for w in wheels.values())
  if abs(dz)>.004:
   for o in P.values():o.data.transform(Matrix.Translation((0,0,-dz)))
   for w in wheels.values():
    w['obj'].location.z-=dz;w['hub'].z-=dz
   log('ground shift',round(-dz,3))
 # resolve generic 'lamp' by position along the car
 if 'lamp' in P:
  lo=P['lamp'];c=fcenters(lo);fm=c[:,1]>0
  parts_=[]
  for mk,cls in((fm,'lamp_front'),(~fm,'lamp_rear')):
   if mk.any():
    o2=split_faces(lo,mk,cls) if (~mk).any() else lo
    o2.data.materials.clear();o2.data.materials.append(class_material(cls,*CLS_LOOK[cls]))
    for p in o2.data.polygons:p.material_index=0
    o2.name=cls
    if cls in P:P[cls]=join([P[cls],o2])
    else:P[cls]=o2
  if (fm.all() or (~fm).all()):
   pass
  else:
   bpy.data.objects.remove(lo,do_unlink=True)
  del P['lamp']
 for nm,o in P.items():o.name=nm
 log('lamps resolved')
 info['wheels']={n:dict(hub=[round(w['hub'].x,3),round(w['hub'].z,3),round(-w['hub'].y,3)],r=round(w['r'],3),width=round(w['width'],3)) for n,w in wheels.items()}
 # budgets
 near_budget=cfg.get('tris',26000)
 bud={'livery':.52,'paint':.52,'glass':.07,'chrome':.06,'trim':.12,'rubber':.02,'rim':.02,'lamp_front':.03,'lamp_rear':.03,'interior':.05}
 wheel_tris=cfg.get('wheel_tris',1800)
 body_budget=near_budget-wheel_tris*len(wheels)
 for nm,o in list(P.items()):
  o.name=nm
 # lamps before decimation: area-weighted centre of the left / right half, glTF axes (x, y up, z = -y)
 lp={'front':[],'rear':[]}
 for cls,k in(('lamp_front','front'),('lamp_rear','rear')):
  if cls in P:
   c=fcenters(P[cls]);ar=np.empty(len(c),dtype=np.float32);P[cls].data.polygons.foreach_get('area',ar)
   for mk in(c[:,0]<-.03,c[:,0]>.03):
    if mk.any():
     w=ar[mk];m=(c[mk]*w[:,None]).sum(0)/max(w.sum(),1e-9)
     lp[k].append([round(float(m[0]),3),round(float(m[2]),3),round(float(-m[1]),3)])
 info['lamps']=lp
 # clean only: no decimation here, cars111-opt.mjs (meshoptimizer) simplifies all levels from this full-resolution export
 for nm,o in P.items():
  t0=tris(o)
  if nm in('trim','chrome','interior','rubber','rim','paint','livery') and t0>3000:
   k_=prune_islands(o,5 if nm in('paint','livery') else 12)
   if k_:log('  pruned',nm,k_,'faces in small islands')
  if cfg.get('fill') and nm in('paint','livery','trim'):
   # scans leave pinholes between panels where the dark interior shows: merge by position, close boundary loops up to N edges
   n0=len(o.data.polygons);weld(o,.0004)
   bm=bmesh.new();bm.from_mesh(o.data)
   bound=[e for e in bm.edges if e.is_boundary]
   r=bmesh.ops.holes_fill(bm,edges=bound,sides=int(cfg['fill']))
   bm.to_mesh(o.data);bm.free()
   log('  filled holes',nm,len(o.data.polygons)-n0,'new faces')
  smooth(o,cfg.get('angle',38))
  log('  hires',nm,t0,'->',tris(o))
 for wn,w in wheels.items():
  smooth(w['obj'],40)
 # ground contact etc. info
 hull=P.get('paint')
 near_tris=sum(tris(o) for o in P.values())+sum(tris(w['obj']) for w in wheels.values())
 log('near tris',near_tris)
 far_objs=[]  # far and middle levels are built by cars111-opt.mjs
 # livery on far: keep first livery material
 # export: only near parts + far; name groups
 # strip unused images, shrink textures
 for im in bpy.data.images:
  if im.users==0:bpy.data.images.remove(im)
  elif max(im.size)>1024 and im.size[0]>0:
   k=1024/max(im.size);im.scale(int(im.size[0]*k),int(im.size[1]*k))
 # plate positions: ray from the ends along the car axis at plate height
 from mathutils.bvhtree import BVHTree
 vs=[];ps=[]
 for nm,o in P.items():
  if nm in('interior','glass'):continue
  base=len(vs);vs+= [tuple(v.co) for v in o.data.vertices];ps+= [tuple(base+i for i in p.vertices) for p in o.data.polygons]
 bvh=BVHTree.FromPolygons(vs,ps)
 py=cfg.get('plate_y',[.45,.55])
 def ray(x,h0,sgn):
  for h in(h0,h0+.1,h0-.08,h0+.2,h0-.15):
   for dx in(0,.04,-.04,.08,-.08,.12,-.12):
    hit=bvh.ray_cast(Vector((x+dx,-sgn*8,h)),Vector((0,sgn,0)))
    if hit[0] is not None and ((hit[0].y>0) if sgn<0 else (hit[0].y<0)):return hit[0].y
  return None
 fy=ray(0,py[0],-1);ry=ray(0,py[1],1)
 mn2,mx2=bbox_np(list(P.values()))
 # roof centre and body half width (door height) for decals and light bars, glTF axes
 pv=np_verts(P['paint']) if 'paint' in P else np_verts(P['livery']) if 'livery' in P else np.concatenate([np_verts(o) for o in P.values()])
 zmax=float(pv[:,2].max());top=pv[pv[:,2]>zmax-.05]
 hit=bvh.ray_cast(Vector((8,0,zmax*.55)),Vector((-1,0,0)))
 info['roof']=[0,round(zmax,3),round(-float(top[:,1].mean()),3)]
 info['side']=round(float(hit[0].x) if hit[0] is not None else (mx2.x if False else float(pv[:,0].max())),3)
 info['plate']={'front':[0,py[0],round(-(fy if fy is not None else mx2.y),3)],'rear':[0,py[1],round(-(ry if ry is not None else mn2.y),3)]}
 info['near_tris']=near_tris
 info['far_tris']=sum(tris(o) for o in far_objs)
 select([o for o in meshes()])
 info['paint_color']=None
 for o in meshes():
  if o.name not in('livery','far_livery') and 'Col' in o.data.attributes:o.data.attributes.remove(o.data.attributes['Col'])
 # export: hide nothing; far separate by name
 for o in meshes():
  o.hide_set(False)
 out=os.path.join(OUT,'car-'+key+'.glb')
 for o in meshes():
  o.select_set(True)
 bpy.ops.export_scene.gltf(filepath=out,export_format='GLB',use_selection=False,export_yup=True,export_image_format='JPEG',export_jpeg_quality=78,export_apply=False,export_cameras=False,export_lights=False,export_extras=False,export_vertex_color='ACTIVE',export_animations=False)
 info['bytes']=os.path.getsize(out)
 json.dump(info,open(os.path.join(OUT,'car-'+key+'.json'),'w'),default=float)
 log('DONE',key,info['bytes'],'bytes',near_tris,'near',info['far_tris'],'far')

for k in keys:
 try:run(k)
 except Exception as e:
  import traceback;traceback.print_exc();log('FAILED',k,e)
