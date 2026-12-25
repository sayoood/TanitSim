import sys,os
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from common import *
cfg=json.load(open(opt('--cfg')));src=opt('--src')
load(cfg,src)
rx=re.compile(cfg['tyre'],re.I)
V=[]
for o in meshes():
  me=o.data
  # per-face material selection
  sel=np.zeros(len(me.polygons),bool)
  mi=np.empty(len(me.polygons),np.int32);me.polygons.foreach_get('material_index',mi)
  ok=[i for i,s in enumerate(o.material_slots) if s.material and rx.search(s.material.name)]
  if not ok:continue
  vv=verts(o)
  pl=np.empty(len(me.polygons)*0+len(me.loops),np.int32);me.loops.foreach_get('vertex_index',pl)
  # use vertices of faces with ok material
  fm=np.isin(mi,ok)
  lp=np.array([ [ ] ]) if False else None
  vi=set()
  for p in me.polygons:
    if fm[p.index]:vi.update(p.vertices)
  V.append(vv[sorted(vi)])
V=np.concatenate(V);print('tyre verts',len(V))
ym=(V[:,1].min()+V[:,1].max())/2
for nm,sel in (('rear',V[:,1]<ym),('front',V[:,1]>=ym)):
  W=V[sel];c=W.mean(0)
  u,s,vt=np.linalg.svd(W-c,full_matrices=False);a=vt[2];
  if a[0]<0:a=-a
  P=W-c;P=P-np.outer(P@a,a);
  # circle centre: bounding in plane projected on y,z
  cy=(W[:,1].max()+W[:,1].min())/2;cz=(W[:,2].max()+W[:,2].min())/2
  R=(W[:,2].max()-W[:,2].min())/2
  print(nm,'centre(x,y,z)=(%.3f %.3f %.3f)'%((W[:,0].max()+W[:,0].min())/2,cy,cz),'R=%.3f'%R,'axle dir',np.round(a,3),'yaw deg %.1f'%math.degrees(math.atan2(a[1],a[0])),'x range %.3f %.3f'%(W[:,0].min(),W[:,0].max()),'ymin %.3f ymax %.3f zmin %.3f'%(W[:,1].min(),W[:,1].max(),W[:,2].min()))
