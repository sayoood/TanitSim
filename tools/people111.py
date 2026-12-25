# People pipeline for TaniWorld 0.111: Microsoft Rocketbox (MIT) -> compact skinned GLB + shared motion clips.
#   python people111.py avatar <key> [<key>...]   fetch one avatar, build textures, run Blender, write public/person-<key>.glb
#   python people111.py motion                    fetch the mocap clips, bake public/people-motion.glb + src/people-clips.js
# Run it with a Python that has Pillow and numpy (the scratch venv). It calls Blender itself (same file, second mode).
import sys,os,json,subprocess,hashlib,urllib.request
try:
 import bpy
 INSIDE=True
except ImportError:
 INSIDE=False
HERE=os.path.dirname(os.path.abspath(__file__));STAGE=os.path.dirname(HERE)
SCR=os.environ['PEOPLE_SCRATCH'] # working folder with the downloaded sources
BLENDER=r'C:\Program Files\Blender Foundation\Blender 5.2\blender.exe'
NOHAIR={'Construction_Male_01','Business_Female_02'}
SOFTHAIR={'Male_Adult_04','Male_Adult_01','Male_Adult_12','Business_Female_01'}
RAW='https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/'
UA={'User-Agent':'asset-fetch/1.0'}
# the common trimmed skeleton: Rocketbox bone -> short name (fingers 2..4 fold into one, face bones fold into the head)
KEEP={'Pelvis':'pelvis','Spine':'spine','Spine1':'spine1','Spine2':'spine2','Neck':'neck','Head':'head',
 'L Clavicle':'clavL','L UpperArm':'armL','L Forearm':'foreL','L Hand':'handL','L Finger0':'thumbL','L Finger1':'idxL','L Finger2':'fingL',
 'R Clavicle':'clavR','R UpperArm':'armR','R Forearm':'foreR','R Hand':'handR','R Finger0':'thumbR','R Finger1':'idxR','R Finger2':'fingR',
 'L Thigh':'thighL','L Calf':'calfL','L Foot':'footL','L Toe0':'toeL','R Thigh':'thighR','R Calf':'calfR','R Foot':'footR','R Toe0':'toeR'}
KEEP={'Bip01 '+k:v for k,v in KEEP.items()}
def fold_target(name):
 # a removed bone folds into the nearest kept ancestor by name
 n=name.replace('Bip01 ','')
 if n.startswith(('L Finger','R Finger')):
  s=n[0];d=n[8]
  return 'Bip01 %s Finger%s'%(s,'2' if d in '234' else d)
 if n in('REye','LEye','MJaw','MBottomLip','MTongue') or n[0] in 'LRM' and n[1:2].isupper() and not n.startswith(('L ','R ')):return 'Bip01 Head'
 return None
if not INSIDE:
 import numpy as np
 from PIL import Image,ImageFilter
 def get(url,dst):
  if os.path.exists(dst) and os.path.getsize(dst)>0:return dst
  os.makedirs(os.path.dirname(dst),exist_ok=True)
  with urllib.request.urlopen(urllib.request.Request(url,headers=UA)) as r,open(dst,'wb') as f:f.write(r.read())
  return dst
 def tree():
  p=os.path.join(SCR,'tree.json')
  if not os.path.exists(p):
   get('https://api.github.com/repos/microsoft/Microsoft-Rocketbox/git/trees/master?recursive=1',p)
  return {x['path']:x['size'] for x in json.load(open(p))['tree'] if x['type']=='blob'}
 def sha(p):return hashlib.sha256(open(p,'rb').read()).hexdigest()
 def avatar_dir(T,key):
  for grp in('Adults','Children','Professions'):
   if 'Assets/Avatars/%s/%s/Export/%s.fbx'%(grp,key,key) in T:return 'Assets/Avatars/%s/%s'%(grp,key)
  raise SystemExit('unknown avatar '+key)
 def lum(im):return np.asarray(im.convert('L'),dtype=np.float32)/255
 def avatar(key,lods=(2600,)):
  T=tree();base=avatar_dir(T,key);work=os.path.join(SCR,'raw',key);os.makedirs(work,exist_ok=True)
  fbx=get(RAW+base+'/Export/%s.fbx'%key,os.path.join(work,key+'.fbx'))
  tex={p.split('/')[-1][:-4]:p for p in T if p.startswith(base+'/Textures/') and p.endswith('.tga')}
  def tx(name):
   if name not in tex:name=sorted(n for n in tex if n.startswith(name))[0]
   return Image.open(get(RAW+tex[name],os.path.join(work,name+'.tga')))
  pre=sorted(tex)[0].split('_')[0]
  out=os.path.join(work,'out');os.makedirs(out,exist_ok=True)
  # 0.112 atlas: body 1024 left, head 1024 right (colour 2048x1024; normal and roughness 1024x512, head 512)
  slug=key.lower().replace('_','-');HD=os.path.join(SCR,'head')
  def gen(suffix):
   f=os.path.join(HD,slug+'_'+suffix+'.png');return Image.open(f) if os.path.exists(f) else None
  def atlas(kind,wb,wh,mode,fn,hgen=None,bgen=None):
   body=bgen.convert(mode).resize((wb,wb),Image.LANCZOS) if bgen is not None else fn('body',tx(pre+'_body_'+kind)).resize((wb,wb),Image.LANCZOS)
   head=hgen.convert(mode).resize((wh,wh),Image.LANCZOS) if hgen is not None else fn('head',tx(pre+'_head_'+kind)).resize((wh,wh),Image.LANCZOS)
   A=Image.new(mode,(wb+wh,max(wb,wh)));A.paste(body,(0,0));A.paste(head,(wb,0));return A
  ident=lambda part,im:im.convert('RGB')
  col=atlas('color',1024,1024,'RGB',ident,gen('color'),gen('bcolor'));col.save(os.path.join(out,'color.jpg'),quality=88,optimize=True,subsampling=0)
  nor=atlas('normal',512,512,'RGB',ident,gen('normal'),gen('bnormal'));nor.save(os.path.join(out,'normal.jpg'),quality=90,optimize=True,subsampling=0)
  def rough(part,im):
   s=lum(im)
   r=np.clip(.58-1.1*s,.3,.6) if part=='head' else np.clip(.9-1.6*s,.32,.92)
   return Image.fromarray((r*255).astype(np.uint8),'L').convert('RGB')
  atlas('specular',512,512,'RGB',rough,gen('rough'),gen('brough')).save(os.path.join(out,'rough.jpg'),quality=90,optimize=True)
  # hair/eyelash cards: alpha-tested PNG, colour bled into the transparent area so mips have no halo
  if pre+'_opacity_color' in tex:
   h=tx(pre+'_opacity_color').convert('RGBA').resize((1024,1024),Image.LANCZOS)
   a=np.asarray(h).copy();m=a[...,3]>40
   rgb=Image.fromarray(a[...,:3])
   for _ in range(6):
    g=rgb.filter(ImageFilter.MaxFilter(5));r=np.asarray(rgb).copy();r[~m]=np.asarray(g)[~m];rgb=Image.fromarray(r);m=m|(np.asarray(g).sum(2)>0)
   a[...,:3]=np.asarray(rgb);h=Image.fromarray(a).resize((512,512),Image.LANCZOS) if False else Image.fromarray(a)
   al=h.getchannel('A').filter(ImageFilter.GaussianBlur(2.2))
   if key in SOFTHAIR:
    A=np.asarray(al).astype(np.float32)/255;L=lum(h);hp=L-np.asarray(Image.fromarray((L*255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(3)),dtype=np.float32)/255
    from scipy.ndimage import distance_transform_edt as edt
    d=edt(A>.5);edge=np.clip(d/9,0,1);A=A*(.25+.75*edge)*np.clip(.75+5*hp,.35,1.1)+A*edge*.15
    al=Image.fromarray((np.clip(A,0,1)*255).astype(np.uint8))
   h.putalpha(al);h=h.resize((512,512),Image.LANCZOS);h.quantize(256,Image.Quantize.FASTOCTREE).save(os.path.join(out,'hair.png'),optimize=True)
  extra=[n for n in tex if '_color' in n and not any(k in n for k in('_body_','_head_','_opacity_','pistol','weapon'))]
  for n in extra:
   tx(n).convert('RGB').resize((512,512),Image.LANCZOS).save(os.path.join(out,n.split('_',1)[1]+'.jpg'),quality=86)
  glb=os.path.join(STAGE,'public','person-%s.glb'%key.lower().replace('_','-'))
  cfg=json.dumps({'nohair':key in NOHAIR,'softhair':key in SOFTHAIR,'fbx':fbx,'out':out,'glb':glb,'key':key,'lods':list(lods),'extra':[n.split('_',1)[1] for n in extra]})
  subprocess.run([BLENDER,'--background','--python',os.path.abspath(__file__),'--',cfg],check=True,stdout=None)
  print(key,os.path.getsize(glb)//1024,'KB',glb)
  # delete the big raw TGAs of this avatar again (they are re-fetchable)
  for n in tex:
   p=os.path.join(work,n+'.tga')
   if os.path.exists(p):os.remove(p)
  return glb

 # ---- motion clips. (name, folder, source name without m_/f_, loop). names are stored as <name>.m and <name>.f
 LOCO='all_animations_max_motextr_xy';STAT='all_animations_max_motextr_static'
 CLIPS=[('walk',LOCO,'walk_neutral',1),('walkBrisk',LOCO,'walk_fast_01',1),('walkSlow',LOCO,'walk_slow_01',1),('walkStroll',LOCO,'walk_stroll_01',1),
  ('walkCool',LOCO,'walk_cool_01',1),('walkOld',LOCO,'walk_bruised',1),('jog',LOCO,'run_slow_01',1),('run',LOCO,'run_neutral',1),('sprint',LOCO,'run_fast_01',1),
  ('walkStart',LOCO,'walk_start',0),('walkStop',LOCO,'walk_stop',0),('runStart',LOCO,'run_start',0),('runStop',LOCO,'run_stop',0),
  ('idleWait',STAT,'idle_waiting_01',1),('idleLook',STAT,'idle_look_around_01',1),('idlePhone',STAT,'cell_phone_textmessage',1),('idleTalk',STAT,'cell_phone_talk_01',1),
  ('idleStand',STAT,'idle_neutral_01',1),('idleNervous',STAT,'idle_nervous_01',1),('chat',STAT,'gestic_talk_neutral_01',1),('wave',STAT,'wave_01',0),('hail',STAT,'wave_02',0),
  ('sit',STAT,'sit_chair_idle_neutral_01',1),('bag',STAT,'hold_bag_idle',1),('shrug',STAT,'gestic_shrug_01',0)]
 def motion(*only):
  T=tree();work=os.path.join(SCR,'raw','motion');os.makedirs(work,exist_ok=True)
  items=[]
  for name,folder,src,loop in CLIPS:
   if only and name not in only:continue
   for sx in 'mf':
    fn=('%s_%s'%(sx,src))
    path='Assets/Animations/%s/%s.max.fbx'%(folder,fn)
    if path not in T:
     path='Assets/Animations/%s/%s.max.fbx'%(folder,'m_'+src)
     if path not in T:continue
    items.append({'name':'%s.%s'%(name,sx),'fbx':get(RAW+path,os.path.join(work,os.path.basename(path))),'loop':loop,'loco':folder==LOCO})
  rest=os.path.join(SCR,'raw','Male_Adult_05','out','rest.json')
  cfg={'mode':'motion','items':items,'rest':rest,'out':os.path.join(work,'clips.json'),'ref':os.path.join(SCR,'raw','Male_Adult_05','Male_Adult_05.fbx')}
  subprocess.run([BLENDER,'--background','--python',os.path.abspath(__file__),'--',json.dumps(cfg)],check=True)
  data=json.load(open(cfg['out']));data['clips']+=author_falls(data);pack_motion(data)

 # ---- authored falls: stumble, tumble, lie. Keyframes are world-axis rotation vectors per bone, cumulative down the chain,
 # laid over the standing pose of idleStand. Axes: x right, y up, z back (character looks along -z).
 def qm(a,b):
  x1,y1,z1,w1=a;x2,y2,z2,w2=b
  return np.array([w1*x2+x1*w2+y1*z2-z1*y2,w1*y2-x1*z2+y1*w2+z1*x2,w1*z2+x1*y2-y1*x2+z1*w2,w1*w2-x1*x2-y1*y2-z1*z2])
 def qc(a):return np.array([-a[0],-a[1],-a[2],a[3]])
 def qrv(v):
  v=np.asarray(v,dtype=float);an=np.linalg.norm(v)
  if an<1e-9:return np.array([0,0,0,1.])
  ax=v/an;return np.append(ax*np.sin(an/2),np.cos(an/2))
 FALL={
  'fallBack':[(0,(0,.9,0),{}),
   (.22,(0,.88,.1),{'pelvis':(.18,0,0),'spine':(.22,0,0),'spine1':(.15,0,0),'armR':(-.7,0,.5),'armL':(-.7,0,-.5),'calfL':(-.4,0,0)}),
   (.6,(0,.62,.42),{'pelvis':(.9,0,0),'spine':(.1,0,0),'armR':(-.3,0,1.3),'armL':(-.3,0,-1.3),'calfR':(-.7,0,0),'calfL':(-.9,0,0),'neck':(-.3,0,0)}),
   (1.0,(0,.2,.6),{'pelvis':(1.45,0,0),'armR':(-.4,.3,1.0),'armL':(-.4,-.3,-1.0),'calfR':(-.35,0,0),'calfL':(-.5,0,0),'neck':(-.25,0,0),'thighR':(0,-.1,0),'thighL':(0,.1,0)}),
   (1.22,(0,.165,.64),{'pelvis':(1.54,0,0),'armR':(0,.35,.9),'armL':(0,-.35,-.9),'calfR':(-.2,0,0),'calfL':(-.4,0,0),'neck':(.15,0,0),'thighR':(0,-.14,0),'thighL':(0,.16,0)}),
   (1.8,(0,.14,.66),{'pelvis':(1.57,0,0),'spine':(-.08,0,0),'armR':(0,.5,.7),'armL':(0,-.5,-.7),'calfR':(-.1,0,0),'calfL':(-.3,0,0),'neck':(.1,.0,0),'head':(0,0,.25),'thighR':(0,-.16,0),'thighL':(0,.18,0)})],
  'fallFwd':[(0,(0,.9,0),{}),
   (.3,(0,.86,-.15),{'pelvis':(-.25,0,0),'spine':(-.2,0,0),'neck':(.3,0,0),'armR':(1.4,0,.4),'armL':(1.4,0,-.4),'thighL':(.9,0,0),'calfL':(-.3,0,0)}),
   (.7,(0,.52,-.5),{'pelvis':(-.9,0,0),'spine':(-.1,0,0),'neck':(.5,0,0),'armR':(2.0,0,.3),'armL':(2.0,0,-.3),'thighL':(.8,0,0),'thighR':(-.3,0,0),'calfL':(-1.1,0,0),'calfR':(-1.4,0,0)}),
   (1.1,(0,.24,-.72),{'pelvis':(-1.45,0,0),'neck':(.5,0,0),'armR':(2.4,0,.5),'armL':(2.4,0,-.5),'thighR':(0,-.1,0),'thighL':(0,.1,0),'calfR':(-.2,0,0),'calfL':(-.3,0,0)}),
   (1.7,(0,.14,-.76),{'pelvis':(-1.57,0,0),'neck':(.2,.9,0),'head':(0,.3,0),'armR':(2.5,0,.7),'armL':(2.2,0,-.9),'thighR':(0,-.15,0),'thighL':(0,.15,0),'calfL':(-.35,0,0)})]
 }
 def author_falls(data):
  bones=data['bones'];rest=json.load(open(os.path.join(SCR,'raw','Male_Adult_05','out','rest.json')));bi={b:i for i,b in enumerate(bones)}
  Lr={b:np.array(rest[b]['q'][1:]+rest[b]['q'][:1]) for b in bones};par={b:rest[b]['parent'] for b in bones}
  Wp=np.array([-.4999989867,-.4999997019,.5000010132,.5000003577])
  base=[c for c in data['clips'] if c['name']=='idleStand.m'][0];nb=len(bones)
  B0=np.array(base['q'][:nb*4]).reshape(nb,4)
  order=list(bones)  # parents come before children in export order? sort by depth
  def depth(b):return 0 if par[b] is None else 1+depth(par[b])
  order.sort(key=depth)
  Ws={}
  for b in order:
   Ws[b]=qm(Wp,B0[bi[b]]) if par[b] is None else qm(qm(Ws[par[b]],Lr[b]),B0[bi[b]])
  out=[]
  def smooth(x):x=min(1,max(0,x));return x*x*(3-2*x)
  for name,keys in FALL.items():
   dur=keys[-1][0]+.9;n=int(dur*30);Q=np.zeros((n,nb,4),dtype=np.float32);P=np.zeros((n,3),dtype=np.float32)
   for f in range(n):
    t=min(f/30,keys[-1][0])
    k=max(i for i,e in enumerate(keys) if e[0]<=t);k1=min(k+1,len(keys)-1)
    u=0 if k1==k else smooth((t-keys[k][0])/(keys[k1][0]-keys[k][0]))
    pos=np.array(keys[k][1])*(1-u)+np.array(keys[k1][1])*u
    if f/30>keys[-1][0]:pos=np.array(keys[-1][1])
    Wn={};D={}
    for b in order:
     a=np.array(keys[k][2].get(b,(0,0,0)),dtype=float);c=np.array(keys[k1][2].get(b,(0,0,0)),dtype=float);rv=a*(1-u)+c*u
     d=qrv(rv);D[b]=d if par[b] is None else qm(d,D[par[b]])
     Wn[b]=qm(D[b],Ws[b])
    for b in order:
     Q[f,bi[b]]=qm(qc(Wp),Wn[b]) if par[b] is None else qm(qc(Lr[b]),qm(qc(Wn[par[b]]),Wn[b]))
    P[f]=(pos[0],pos[1],pos[2])
   # hold the same hemisphere so blending stays short-path
   for b in range(nb):
    for f in range(1,n):
     if np.dot(Q[f,b],Q[f-1,b])<0:Q[f,b]=-Q[f,b]
   out.append({'name':name,'fps':30,'n':n,'q':Q.reshape(-1).round(6).tolist(),'p':P.reshape(-1).round(5).tolist(),'meta':{'loco':False,'loop':0,'fps':30,'n':n,'dur':n/30,'dist':0,'hip':.902,'speed':0,'fall':True}})
   # a looping lie with slow breathing
   Ql=np.tile(Q[-1:],(120,1,1));Pl=np.tile(P[-1:],(120,1))
   for f in range(120):
    for b in ('spine1','spine2'):
     Ql[f,bi[b]]=qm(Ql[f,bi[b]],qrv((.012*np.sin(f/120*2*np.pi),0,0)))
   out.append({'name':'lying'+name[4:],'fps':30,'n':120,'q':Ql.reshape(-1).round(6).tolist(),'p':Pl.reshape(-1).round(5).tolist(),'meta':{'loco':False,'loop':1,'fps':30,'n':120,'dur':4.0,'dist':0,'hip':.902,'speed':0}})
  return out
 def f32(a):return np.asarray(a,dtype='<f4').tobytes()
 def write_glb(path,j,blob):
  js=json.dumps(j,separators=(',',':')).encode();js+=b' '*(-len(js)%4);blob+=b'\0'*(-len(blob)%4)
  with open(path,'wb') as f:
   f.write(b'glTF'+(2).to_bytes(4,'little')+(28+len(js)+len(blob)).to_bytes(4,'little'));f.write(len(js).to_bytes(4,'little')+b'JSON'+js);f.write(len(blob).to_bytes(4,'little')+b'BIN\0'+blob)
 def pack_motion(data):
  bones=data['bones'];groups={}
  size={}
  for c in data['clips']:
   g='loco' if c['meta']['loco'] else 'pose%d'%(size.get('cur',0))
   if not c['meta']['loco']:
    size[g]=size.get(g,0)+c['n']*len(bones)*16
    if size[g]>1700000:size['cur']=size.get('cur',0)+1;g='pose%d'%size['cur'];size[g]=c['n']*len(bones)*16
   groups.setdefault(g,[]).append(c)
  meta={}
  for gname,cl in groups.items():
   blob=b'';views=[];acc=[];anims=[]
   def add(arr,typ,count,minmax=None):
    nonlocal blob
    off=len(blob);b=f32(arr);blob+=b+b'\0'*(-len(b)%4);views.append({'buffer':0,'byteOffset':off,'byteLength':len(b)})
    a={'bufferView':len(views)-1,'componentType':5126,'count':count,'type':typ}
    if minmax:a['min'],a['max']=minmax
    acc.append(a);return len(acc)-1
   nodes=[{'name':b} for b in bones]
   for c in cl:
    n=c['n'];t=[i/c['fps'] for i in range(n)];ti=add(t,'SCALAR',n,([0],[t[-1]]))
    q=np.asarray(c['q'],dtype=np.float32).reshape(n,len(bones),4);samplers=[];channels=[]
    for bi,b in enumerate(bones):
     a=add(q[:,bi,:],'VEC4',n);samplers.append({'input':ti,'output':a,'interpolation':'LINEAR'});channels.append({'sampler':len(samplers)-1,'target':{'node':bi,'path':'rotation'}})
    a=add(np.asarray(c['p'],dtype=np.float32).reshape(n,3),'VEC3',n);samplers.append({'input':ti,'output':a,'interpolation':'LINEAR'});channels.append({'sampler':len(samplers)-1,'target':{'node':0,'path':'translation'}})
    anims.append({'name':c['name'],'samplers':samplers,'channels':channels});meta[c['name']]=c['meta']
   j={'asset':{'version':'2.0','generator':'people111.py'},'scene':0,'scenes':[{'nodes':list(range(len(bones)))}],'nodes':nodes,'buffers':[{'byteLength':len(blob)}],'bufferViews':views,'accessors':acc,'animations':anims}
   out=os.path.join(STAGE,'public','people-motion-%s.glb'%gname);write_glb(out,j,blob);print(out,os.path.getsize(out)//1024,'KB',len(cl),'clips')
  js=os.path.join(STAGE,'src','people-clips.js')
  with open(js,'w',encoding='utf8') as f:
   f.write('// generated by tools/people111.py (motion): clip metadata of public/people-motion-*.glb. Do not edit.\n')
   f.write('export const bones=%s\n'%json.dumps(bones,separators=(",",":")))
   f.write('export const clips=%s\n'%json.dumps(meta,separators=(',',':')))
 if __name__=='__main__':
  if sys.argv[1]=='avatar':
   for k in sys.argv[2:]:avatar(k)
  elif sys.argv[1]=='motion':motion(*sys.argv[2:])
  sys.exit(0)
# ---------------------------------------------------------------- Blender side
try:
 import bpy,bmesh
 from mathutils import Matrix,Vector
except ImportError:pass
import math
def build_avatar(cfg):
 bpy.ops.wm.read_factory_settings(use_empty=True)
 bpy.ops.import_scene.fbx(filepath=cfg['fbx'])
 arm=[o for o in bpy.data.objects if o.type=='ARMATURE'][0];mesh=[o for o in bpy.data.objects if o.type=='MESH'][0]
 # the FBX carries 2 frames of object animation that would overwrite the baked transforms
 for o in bpy.data.objects:o.animation_data_clear()
 for b in arm.data.bones:
  if b.name.startswith('Bip02 '):b.name='Bip01 '+b.name[6:]
 for o in list(bpy.data.objects):
  if o.type=='EMPTY':
   for c in o.children:
    m=c.matrix_world.copy();c.parent=None;c.matrix_world=m
 for o in list(bpy.data.objects):
  if o.type=='EMPTY':bpy.data.objects.remove(o)
 # rocketbox faces -Y; glTF wants -Z = Blender +Y
 R=Matrix.Rotation(math.pi,4,'Z')
 for o in (arm,mesh):
  m=o.matrix_world.copy();o.parent=None;o.matrix_world=R@m
 bpy.ops.object.select_all(action='DESELECT');arm.select_set(True);bpy.context.view_layer.objects.active=arm
 bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
 bpy.ops.object.select_all(action='DESELECT');mesh.select_set(True);bpy.context.view_layer.objects.active=mesh
 bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
 arm.show_in_front=True
 mesh.parent=arm
 for md in mesh.modifiers:
  if md.type=='ARMATURE':md.object=arm
 # drop weapon faces
 bm=bmesh.new();bm.from_mesh(mesh.data)
 bad=[i for i,m in enumerate(mesh.data.materials) if any(k in m.name for k in('pistol','weapon')) or (cfg.get('nohair') and m.name.endswith('_opacity'))]
 bmesh.ops.delete(bm,geom=[f for f in bm.faces if f.material_index in bad],context='FACES')
 bm.to_mesh(mesh.data);bm.free()
 # fold deformation weights of removed bones into kept ones
 vg={g.index:g.name for g in mesh.vertex_groups}
 for v in mesh.data.vertices:
  acc={}
  for g in v.groups:
   n=vg[g.group]
   if n in KEEP:t=n
   else:
    t=fold_target(n)
    if t is None:t=parent_keep(arm,n)
   acc[t]=acc.get(t,0)+g.weight
  for g in list(v.groups):mesh.vertex_groups[g.group].remove([v.index])
  tot=sum(acc.values()) or 1
  for t,w in acc.items():
   if t not in mesh.vertex_groups:mesh.vertex_groups.new(name=t)
   mesh.vertex_groups[t].add([v.index],w/tot,'REPLACE')
 for g in list(mesh.vertex_groups):
  if g.name not in KEEP:mesh.vertex_groups.remove(g)
 bpy.context.view_layer.objects.active=arm;bpy.ops.object.mode_set(mode='EDIT')
 for b in list(arm.data.edit_bones):
  if b.name not in KEEP:arm.data.edit_bones.remove(b)
 bpy.ops.object.mode_set(mode='OBJECT')
 for b in arm.data.bones:b.name=KEEP[b.name]

 # ---- materials: atlas for body+head, hair cards, extras
 O=cfg['out'];names=[m.name for m in mesh.data.materials]
 def kind(n):
  for k in('body','head','opacity'):
   if n.endswith('_'+k):return k
  return n.split('_',1)[-1]
 uv=mesh.data.uv_layers[0].data
 for p in mesh.data.polygons:
  k=kind(names[p.material_index])
  for li in p.loop_indices:
   u,v=uv[li].uv
   if k=='head':uv[li].uv=(.5+u/2,v)
   elif k=='body':uv[li].uv=(u/2,v)
 def img(fn,srgb=True):
  im=bpy.data.images.load(os.path.join(O,fn));im.colorspace_settings.name='sRGB' if srgb else 'Non-Color';im.pack();return im
 def mat(name,color=None,normal=None,rough=None,alpha=False,rconst=.8):
  m=bpy.data.materials.new(name);m.use_nodes=True;nt=m.node_tree;nt.nodes.clear()
  out=nt.nodes.new('ShaderNodeOutputMaterial');b=nt.nodes.new('ShaderNodeBsdfPrincipled');nt.links.new(b.outputs[0],out.inputs[0])
  b.inputs['Roughness'].default_value=rconst
  t=nt.nodes.new('ShaderNodeTexImage');t.image=img(color);nt.links.new(t.outputs[0],b.inputs['Base Color'])
  if alpha:
   nt.links.new(t.outputs[1],b.inputs['Alpha']);m.blend_method='CLIP' if hasattr(m,'blend_method') else None
  if normal:
   n=nt.nodes.new('ShaderNodeTexImage');n.image=img(normal,False);nm=nt.nodes.new('ShaderNodeNormalMap');nt.links.new(n.outputs[0],nm.inputs['Color']);nt.links.new(nm.outputs[0],b.inputs['Normal'])
  if rough:
   r=nt.nodes.new('ShaderNodeTexImage');r.image=img(rough,False);s=nt.nodes.new('ShaderNodeSeparateColor');nt.links.new(r.outputs[0],s.inputs[0]);nt.links.new(s.outputs[1],b.inputs['Roughness'])
  return m
 skin=mat(cfg['key']+'_skin','color.jpg','normal.jpg','rough.jpg')
 hairm=mat(cfg['key']+'_hair','hair.png',alpha=True,rconst=.6) if os.path.exists(os.path.join(O,'hair.png')) else None
 ex={n:mat(cfg['key']+'_'+n,n+'.jpg') for n in cfg['extra']}
 kinds=[kind(names[p.material_index]) for p in mesh.data.polygons]
 mesh.data.materials.clear();mesh.data.materials.append(skin);slots={'body':0,'head':0}
 if hairm:mesh.data.materials.append(hairm);slots['opacity']=len(mesh.data.materials)-1
 for n,m in ex.items():mesh.data.materials.append(m);slots[n]=len(mesh.data.materials)-1
 for p,k in zip(mesh.data.polygons,kinds):p.material_index=slots.get(k,0)
 for p in mesh.data.polygons:p.use_smooth=True
 # ---- split by material, build LODs
 def split(o,tag):
  bpy.ops.object.select_all(action='DESELECT');o.select_set(True);bpy.context.view_layer.objects.active=o
  bpy.ops.object.mode_set(mode='EDIT');bpy.ops.mesh.select_all(action='SELECT');bpy.ops.mesh.separate(type='MATERIAL');bpy.ops.object.mode_set(mode='OBJECT')
  parts=[x for x in bpy.context.selected_objects]
  for x in parts:
   mn=x.data.materials[0].name.split('_',1)[1];x.name=tag+mn;x.data.name=x.name
  return parts
 lod1=mesh.copy();lod1.data=mesh.data.copy();bpy.context.collection.objects.link(lod1)
 target=cfg['lods'][0]
 ntri=lambda o:sum(len(p.vertices)-2 for p in o.data.polygons)
 # decimate the skin part only: hair cards are already cheap
 p0=split(mesh,'lod0_');p1=split(lod1,'lod1_')
 for o in p1:
  if o.name.endswith('skin'):
   for md in list(o.modifiers):
    if md.type=='ARMATURE':o.modifiers.remove(md)
   d=o.modifiers.new('dec','DECIMATE');d.ratio=min(1,target/max(1,ntri(o)));d.use_collapse_triangulate=True
   bpy.context.view_layer.objects.active=o;bpy.ops.object.modifier_apply(modifier='dec')
   md=o.modifiers.new('Armature','ARMATURE');md.object=arm
  elif not o.name.endswith('hair'):pass
 for o in p0+p1:
  o.parent=arm
  if not any(m.type=='ARMATURE' for m in o.modifiers):
   md=o.modifiers.new('Armature','ARMATURE');md.object=arm
 stats={o.name:ntri(o) for o in p0+p1};print('TRIS',json.dumps(stats))
 dump_rest(arm,cfg)
 bpy.ops.object.select_all(action='SELECT')
 bpy.ops.export_scene.gltf(filepath=cfg['glb'],export_format='GLB',use_selection=True,export_apply=False,export_animations=False,export_skins=True,
  export_yup=True,export_image_format='AUTO',export_jpeg_quality=88,export_texcoords=True,export_normals=True,export_tangents=False,export_materials='EXPORT',export_def_bones=False)

def bake_motion(cfg):
 from mathutils import Quaternion
 import numpy as np
 rest=json.load(open(cfg['rest']))
 bones=['pelvis']+[n for n in rest if n!='pelvis']
 src={v:k for k,v in KEEP.items()}
 Lq={n:Quaternion(rest[n]['q']) for n in bones}
 Rz=Quaternion((0,0,1),math.pi);HA=.902
 sc=bpy.context.scene;clips=[]
 def stable(arr):
  # keep quaternion signs continuous so linear blending is safe
  for i in range(1,len(arr)):
   if arr[i].dot(arr[i-1])<0:arr[i]=-arr[i]
  return arr
 for it in cfg['items']:
  before=set(bpy.data.objects);bpy.ops.import_scene.fbx(filepath=it['fbx'])
  new=[o for o in bpy.data.objects if o not in before]
  A=[o for o in new if o.type=='ARMATURE'][0];FS=[o for o in new if o.type=='EMPTY' and 'Footsteps' in o.name][0]
  fr=A.animation_data.action.frame_range;f0,f1=int(fr[0]),int(fr[1])
  Q={n:[] for n in bones};P=[];FSW=[];FL=[];FR=[];PW=[];TL=[];TR=[]
  for f in range(f0,f1+1):
   sc.frame_set(f);mw=A.matrix_world
   W={}
   for n in bones:
    pb=A.pose.bones[src[n]];W[n]=(mw@pb.matrix).to_3x3().normalized().to_quaternion()
   for n in bones:
    par=rest[n]['parent']
    if par is None:b=Lq[n].inverted()@(Rz@W[n]) if False else Quaternion(rest[n]['q']).inverted()@(Rz@W[n])
    else:b=Lq[n].inverted()@(W[par].inverted()@W[n])
    Q[n].append(b)
   wp=mw@A.pose.bones['Bip01 Pelvis'].head;fw=FS.matrix_world.translation
   P.append((-(wp.x-fw.x),wp.z,wp.y-fw.y));FSW.append(fw.copy());PW.append(wp.copy())
   FL.append(mw@A.pose.bones['Bip01 L Foot'].head);FR.append(mw@A.pose.bones['Bip01 R Foot'].head);TL.append(mw@A.pose.bones['Bip01 L Toe0'].head);TR.append(mw@A.pose.bones['Bip01 R Toe0'].head)
  n=f1-f0+1;loop=it['loop']
  fwd=(FSW[-1]-FSW[0]);fwd.z=0;dist=fwd.length
  if loop:n-=1
  if not it['loco'] and n>210:n=210;f1=f0+n
  if it['loco'] and not loop:pass
  roll=0
  if it['loco'] and loop and dist>.05:
   zz=[FL[i].z for i in range(n)];lo=min(zz);st=[i for i in range(n) if zz[i]<lo+.035]
   roll=min(i for i in st if (i-1)%n not in st) if len(st)<n else 0
  idx=[(i+roll)%n for i in range(n)]
  q=[[stable([Q[b][i] for i in idx])[k] for b in bones] for k,i in enumerate(range(n))] if False else None
  qs={b:stable([Q[b][i] for i in idx]) for b in bones}
  pp=[P[i] for i in idx]
  zl=[FL[i].z for i in idx];zr=[FR[i].z for i in idx]
  if not it['loco'] and loop:
   k=min(24,n//4)
   if k>2:
    for b in bones:
     a=qs[b];qs[b]=a[k:n]
     for j in range(k):
      pass
    # cross-fade the tail with the head so the loop closes
    for b in bones:
     full=stable([Q[b][i] for i in idx]);body=full[k:]
     for j in range(k):
      body[len(body)-k+j]=full[n-k+j].slerp(full[j],(j+1)/k)
     qs[b]=body
    ppf=pp;pp=pp[k:];m=len(pp)
    for j in range(k):
     a=ppf[n-k+j];c=ppf[j];w=(j+1)/k;pp[m-k+j]=tuple(a[t]*(1-w)+c[t]*w for t in range(3))
    zl=zl[k:];zr=zr[k:];n=n-k
  # effective ground distance of a cycle: speed of the planted toe relative to the root, not the root's own travel
  if it['loco'] and loop and dist>.05:
   d=fwd.normalized();vs=[]
   for T_ in (TL,TR):
    z=[T_[i].z for i in range(n+1)];lo=min(z)
    for i in range(n):
     if z[i]<lo+.02 and z[i+1]<lo+.02:
      r0=T_[i]-FSW[i];r1=T_[i+1]-FSW[i+1];vs.append(-((r1.x-r0.x)*d.x+(r1.y-r0.y)*d.y)*30)
   if len(vs)>3:dist_eff=sum(vs)/len(vs)*n/30;print('EFF',it['name'],round(dist,3),round(dist_eff,3));dist=dist_eff
  qa=np.zeros((n,len(bones),4),dtype=np.float32)
  for bi,b in enumerate(bones):
   for i in range(n):
    x=qs[b][i];qa[i,bi]=(x.x,x.y,x.z,x.w)
  meta={'loco':bool(it['loco']),'loop':loop,'fps':30,'n':n,'dur':n/30,'dist':dist,'hip':HA,'speed':dist/((f1-f0)/30) if dist>.05 else 0}
  if it['loco'] and loop:
   def win(z):
    lo=min(z);st=[i for i in range(n) if z[i]<lo+.035]
    # first contiguous run (cyclic)
    s0=min(i for i in st if (i-1)%n not in st) if len(st)<n else 0
    return [round(s0/n,4),round(len(st)/n,4)]
   meta['stance']=[win(zl),win(zr)]
  clips.append({'name':it['name'],'fps':30,'n':n,'q':qa.reshape(-1).round(6).tolist(),'p':[round(v*1.0,5) for t in pp for v in t],'meta':meta})
  for o in new:bpy.data.objects.remove(o)
  for a in list(bpy.data.actions):bpy.data.actions.remove(a)
  print('CLIP',it['name'],n,round(dist,3),meta.get('stance'))
 json.dump({'bones':bones,'clips':clips},open(cfg['out'],'w'))
def dump_rest(arm,cfg):
 # parent-relative rest frames in Blender bone axes (metres), for the motion bake
 d={}
 for b in arm.data.bones:
  m=b.parent.matrix_local.inverted()@b.matrix_local if b.parent else b.matrix_local
  q=m.to_quaternion();t=m.translation
  d[b.name]={'q':[q.w,q.x,q.y,q.z],'t':list(t),'parent':b.parent.name if b.parent else None,'head':list(b.head_local),'mw':[list(r) for r in b.matrix_local]}
 json.dump(d,open(os.path.join(cfg['out'],'rest.json'),'w'))
def parent_keep(arm,n):
 b=arm.data.bones.get(n)
 while b and b.name not in KEEP:b=b.parent
 return b.name if b else 'Bip01 Pelvis'
import json
if INSIDE and '--' in sys.argv:
 cfg=json.loads(sys.argv[sys.argv.index('--')+1]) if sys.argv[sys.argv.index('--')+1].startswith('{') else None
 if cfg:(bake_motion if cfg.get('mode')=='motion' else build_avatar)(cfg)
