"""Clean models of the houses along a filmed street, built in Blender from measured planes and painted with straightened film pictures.
blender -b --python-exit-code 1 -P houses.py -- <folder with houses.json and full/> <out folder> [render=<views.json>] [only=L1,L4]
clones.json (branches.py): the same bodies again at other places, 'like' names the house whose pictures they take
houses.json: [{name, o:[x,y] corner of near and street wall, X, Y directions along and away from the street, Lx, Ly, eaves, ground, tilt, ridge:'x'|'y', roof?:'hip'|'flat' (tilt 0, a low wall around it), chimneys?:[[x,y,size,height]], balconies?:[[wall near|street, u, v of the rail below the top of the wall, width, height, depth],..], over?}]
bridges.json: [{name, p:[[x,y],[x,y]] lower edge of the face that the film saw, from left to right, out:[x,y] direction away from the viewer, wide, z: [underside, top of the concrete, top of the steel plate, top of the lattice],
 ribs: distance of the ribs on the steel plate, field: length of one V of the lattice, rows:[distance of every lattice from the face,..], columns:[[along, away, ground],..], rise?:[[along, top],..] top of the steel plate of the seen face where it is not level, foot?: lower end of the lattice, colours?:{concrete,steel,lattice,under,edge,column}}], full/<name>-face.png: its face
full/<name>-<near|street|roofnear|roofstreet>.png: textures, 2 cm per dot. The wall that no picture ever showed is the mirror image of the near one, and so is the far half of the roof.
-> street.blend, faces.npz (triangles, picture coordinates, material), materials.json, and one picture per view"""
import bpy, bmesh, sys, os, json, math, numpy as np
from mathutils import Vector, Matrix
a=sys.argv[sys.argv.index('--')+1:]; SRC,OUT=a[0]+'/',a[1]+'/'; o=dict(q.split('=',1) for q in a[2:]); os.makedirs(OUT,exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True); S=bpy.context.scene; HS=json.load(open(SRC+'houses.json'))+(json.load(open(SRC+'clones.json')) if os.path.exists(SRC+'clones.json') and 'only' not in o else []); only=o['only'].split(',') if 'only' in o else None; MAT={}
def material(name,picture=None,colour=(.5,.5,.5)):
    """light of the film is already in the picture, so it shines by itself; plain parts get their colour the same way"""
    if name in MAT: return MAT[name]
    m=bpy.data.materials.new(name); m.use_nodes=True; n=m.node_tree.nodes; n.clear(); out=n.new('ShaderNodeOutputMaterial'); e=n.new('ShaderNodeEmission'); m.node_tree.links.new(e.outputs[0],out.inputs[0]); lin=lambda c: c/12.92 if c<=.04045 else ((c+.055)/1.055)**2.4
    if picture: t=n.new('ShaderNodeTexImage'); t.image=bpy.data.images.load(picture); t.extension='EXTEND'; m.node_tree.links.new(t.outputs[0],e.inputs[0])
    else: e.inputs[0].default_value=(*[lin(c) for c in colour],1)
    m['picture']=picture or ''; m['colour']=colour; MAT[name]=m; return m
class Body:
    def __init__(s,name,flip=False): s.name=name; s.flip=flip; s.bm=bmesh.new(); s.uv=s.bm.loops.layers.uv.new(); s.mats=[]
    def slot(s,m):
        if m not in s.mats: s.mats.append(m)
        return s.mats.index(m)
    def face(s,pts,uvs,m):
        if s.flip: pts,uvs=list(pts)[::-1],list(uvs)[::-1] if uvs else None   # houses on the other side of the street are mirrored: their faces must look outwards too
        f=s.bm.faces.new([s.bm.verts.new(p) for p in pts]); f.material_index=s.slot(m)
        for l,u in zip(f.loops,uvs or [(0,0)]*len(pts)): l[s.uv].uv=u
        return f
    def box(s,c,ax,ay,az,m,top=None):
        """box around c with half axes"""
        v=lambda i,j,k: c+ax*i+ay*j+az*k
        for q in (((-1,-1,-1),(1,-1,-1),(1,-1,1),(-1,-1,1)),((1,1,-1),(-1,1,-1),(-1,1,1),(1,1,1)),((1,-1,-1),(1,1,-1),(1,1,1),(1,-1,1)),((-1,1,-1),(-1,-1,-1),(-1,-1,1),(-1,1,1)),((-1,1,-1),(1,1,-1),(1,-1,-1),(-1,-1,-1))): s.face([v(*e) for e in q],None,m)
        s.face([v(-1,-1,1),v(1,-1,1),v(1,1,1),v(-1,1,1)],None,top or m)
    def tube(s,p,q,r,m,n=8):
        d=(q-p).normalized(); u=d.orthogonal().normalized(); w=d.cross(u); c=[(u*math.cos(t)+w*math.sin(t))*r for t in [2*math.pi*k/n for k in range(n)]]
        for k in range(n): s.face([p+c[k],p+c[(k+1)%n],q+c[(k+1)%n],q+c[k]],None,m)
    def done(s):
        me=bpy.data.meshes.new(s.name); s.bm.to_mesh(me); [me.materials.append(m) for m in s.mats]; ob=bpy.data.objects.new(s.name,me); S.collection.objects.link(ob); return ob
def house(h):
    n=h.get('like',h['name']); b=Body(h['name'],h['X'][0]*h['Y'][1]-h['X'][1]*h['Y'][0]<0); O=Vector((*h['o'],0)); X=Vector((*h['X'],0)); Y=Vector((*h['Y'],0)); Z=Vector((0,0,1)); L,D,e,g=h['Lx'],h['Ly'],h['eaves'],h['ground']; t=math.tan(math.radians(h['tilt'])); c=math.cos(math.radians(h['tilt'])); si=math.sin(math.radians(h['tilt'])); hip=h.get('roof')=='hip'; flat=h.get('roof')=='flat'; ry=h['ridge']=='y'; ov=h.get('over',.5); P=lambda x,y,z: O+X*x+Y*y+Z*z
    tex=lambda part,colour: (lambda f: material(f'{n}-{part}',f) if os.path.exists(f) else material(f'{n}-{part}',None,colour))(SRC+f'full/{n}-{part}.png')
    wall=h.get('colour',[.72,.70,.66]); NEAR,STREET=tex('near',wall),tex('street',wall); RN,RS=tex('roofnear',[.45,.45,.47]),tex('roofstreet',[.45,.45,.47]); hy=e+L/2*t; hx=e+D/2*t; wood=material('eaves',None,(.30,.27,.25)); zinc=material('zinc',None,(.42,.43,.44)); brick=material('chimney',None,(.40,.36,.34)); cap=material('cap',None,(.55,.55,.56))
    nt=e if hip or ry or flat else hx; st=e if hip or not ry or flat else hy
    # walls: near and far take the near picture, street and back take the street picture (u from the corner at the street / at the near wall, v from the top)
    def wallface(x0,which,flip):
        w,top=(D,nt) if which=='near' else (L,st); gable=(which=='near')!=ry and not hip and not flat; pts=[(0,g),(w,g),(w,e)]+([(w/2,top)] if gable else [])+[(0,e)]; at=(lambda u,z: P(x0,u,z)) if which=='near' else (lambda u,z: P(u,x0,z)); uv=[(u/w,(z-g)/(top-g)) for u,z in pts]; q=[at(*p) for p in pts]
        if flip: q,uv=q[::-1],uv[::-1]
        b.face(q,uv,NEAR if which=='near' else STREET)
    wallface(0,'near',True); wallface(L,'near',False); wallface(0,'street',False); wallface(D,'street',True)
    th=.16
    def slab(p,uv,m,nrm):
        """roof plate: picture on top, boards below, dark edges"""
        q=[v+nrm*th for v in p]; b.face(q,uv,m); b.face(p[::-1],None,wood)
        for i in range(len(p)): j=(i+1)%len(p); b.face([p[i],p[j],q[j],q[i]],None,wood)
    lx,ly=L/2/c+ov,D/2/c+ov; fall=ov*si; out=ov*c
    if flat:
        k,lo=.32,.45; rim=material('rim',None,h.get('rim',(.50,.50,.50))); grit=material('grit',None,(.44,.43,.41)); q=lambda i,z: [P(i,i,z),P(L-i,i,z),P(L-i,D-i,z),P(i,D-i,z)]; b.face(q(k,e-lo),None,grit); A_,B_,C_,E_=q(-.06,e-.1),q(-.06,e+.04),q(k,e+.04),q(k,e-lo)
        for i in range(4): j=(i+1)%4; b.face([A_[i],A_[j],B_[j],B_[i]],None,rim); b.face([B_[i],B_[j],C_[j],C_[i]],None,rim); b.face([C_[i],C_[j],E_[j],E_[i]],None,rim)
    elif hip:
        m=min(L,D)/2; r0,r1=(P(m,D/2,e+m*t),P(L-m,D/2,e+m*t)) if L>=D else (P(L/2,m,e+m*t),P(L/2,D-m,e+m*t)); k=out; z=e-fall; a,b_,c_,d=P(-k,-k,z),P(L+k,-k,z),P(L+k,D+k,z),P(-k,D+k,z)
        sides=[([a,b_]+([r1,r0] if L>=D else [r0]),RS,'x',Vector((-Y*si+Z*c))),([c_,d]+([r0,r1] if L>=D else [r1]),RS,'x',Vector((Y*si+Z*c))),([b_,c_]+([r1] if L>=D else [r1,r0]),RN,'y',Vector((X*si+Z*c))),([d,a]+([r0] if L>=D else [r0,r1]),RN,'y',Vector((-X*si+Z*c)))]
        for p,mt,ax,nrm in sides:
            uv=[]
            for v in p: r=v-O; u=(r.dot(X)+ov)/(L+2*ov) if ax=='x' else (r.dot(Y)+ov)/(D+2*ov); down=((e+(D if ax=='x' else L)/2*t)-v.z)/si/((D/2/c if ax=='x' else L/2/c)+ov); uv.append((u,1-down))
            slab(p,uv,mt,nrm)
    elif ry:
        for sg,xe in ((-1,-out),(1,L+out)): p=[P(xe,-ov,e-fall),P(xe,D+ov,e-fall),P(L/2,D+ov,hy),P(L/2,-ov,hy)]; uv=[(0,0),(1,0),(1,1),(0,1)]; p,uv=(p[::-1],uv[::-1]) if sg<0 else (p,uv); slab(p,uv,RN,Vector(X*sg*si+Z*c))
        b.tube(P(L/2,-ov,hy+th*.9),P(L/2,D+ov,hy+th*.9),.11,cap)
    else:
        for sg,ye in ((-1,-out),(1,D+out)): p=[P(-ov,ye,e-fall),P(L+ov,ye,e-fall),P(L+ov,D/2,hx),P(-ov,D/2,hx)]; uv=[(0,0),(1,0),(1,1),(0,1)]; p,uv=(p,uv) if sg<0 else (p[::-1],uv[::-1]); slab(p,uv,RS,Vector(Y*sg*si+Z*c))
        b.tube(P(-ov,D/2,hx+th*.9),P(L+ov,D/2,hx+th*.9),.11,cap)
    # gutters along the eaves, a pipe at the far corners
    z=e-fall+.02
    if flat: pass
    elif ry and not hip:
        for x in (-out-.06,L+out+.06): b.tube(P(x,-ov,z),P(x,D+ov,z),.07,zinc)
        b.tube(P(L+.07,.25,z),P(L+.07,.25,g+.2),.045,zinc)
    elif not hip:
        for y in (-out-.06,D+out+.06): b.tube(P(-ov,y,z),P(L+ov,y,z),.07,zinc)
        b.tube(P(L-.25,-.07,z),P(L-.25,-.07,g+.2),.045,zinc)
    top=lambda x,y: e+(0 if flat else min(x,L-x,y,D-y) if hip else min(x,L-x) if ry else min(y,D-y))*t
    for x,y,w,hh in h.get('chimneys',[]): zt=top(L/2 if ry else x,y if ry else D/2)+hh; z0=top(x,y)-.3; b.box(P(x,y,(zt+z0)/2),X*w/2,Y*w/2,Z*(zt-z0)/2,brick); b.box(P(x,y,zt+.05),X*(w/2+.06),Y*(w/2+.06),Z*.05,cap)
    # balconies stand out of the wall; their front is the film picture of that place
    for wl,u,v,w_,hh,dp in h.get('balconies',[]):
        near=wl=='near'; WW,T_=(D,nt) if near else (L,st); at=(lambda a,out,z: P(-out,a,z)) if near else (lambda a,out,z: P(a,-out,z)); z1=T_-v; z0=z1-hh; uvf=lambda a,z: (a/WW,(z-g)/(T_-g)); mt=NEAR if near else STREET; slab_=material('balcony',None,(.62,.59,.54)); side=material('rail',None,(.20,.18,.17)); fc=lambda p,uv,m_: b.face(p[::-1] if near else p,(uv[::-1] if near else uv) if uv else None,m_)
        c4=[(u,z0),(u+w_,z0),(u+w_,z1),(u,z1)]; fc([at(a,dp,z) for a,z in c4],[uvf(*q) for q in c4],mt)
        for a in (u,u+w_): p4=[at(a,0,z0),at(a,dp,z0),at(a,dp,z1),at(a,0,z1)]; b.face(p4,None,side); b.face(p4[::-1],None,side)
        fc([at(u,dp-.05,z0+.15),at(u+w_,dp-.05,z0+.15),at(u+w_,dp-.05,z1),at(u,dp-.05,z1)][::-1],None,side)
        for z,up in ((z0,False),(z0+.15,True)): p4=[at(u,0,z),at(u+w_,0,z),at(u+w_,dp,z),at(u,dp,z)]; b.face(p4,None,slab_); b.face(p4[::-1],None,slab_)
    return b.done()
def bridge(q):
    """a railway bridge: concrete edge, steel plate with ribs, a lattice of beams, cross beams below, cast columns"""
    c={'concrete':(.58,.55,.49),'steel':(.47,.47,.46),'lattice':(.45,.43,.38),'under':(.16,.17,.19),'edge':(.33,.46,.58),'column':(.66,.64,.58)}|{k:tuple(v) for k,v in q.get('colours',{}).items()}; b=Body(q['name']); m={k:material('bridge-'+k,None,v) for k,v in c.items()}; f=SRC+f"full/{q['name']}-face.png"; face=material(q['name']+'-face',f) if os.path.exists(f) else None
    A,E=Vector((*q['p'][0],0)),Vector((*q['p'][1],0)); X=(E-A).normalized(); L=(E-A).length; Y=Vector((*q['out'],0)); Y=(Y-X*Y.dot(X)).normalized(); Z=Vector((0,0,1)); z0,z1,z2,z3=q['z']; D=q['wide']; P=lambda x,y,z: A+X*x+Y*y+Z*z; b.flip=X.cross(Y).z<0; beam=lambda x0,x1,y0,y1,za,zb,mt: b.box(P((x0+x1)/2,(y0+y1)/2,(za+zb)/2),X*(x1-x0)/2,Y*(y1-y0)/2,Z*(zb-za)/2,mt)
    # both faces: the film picture, on the far side the same turned around
    n=max(1,round(L/3)); rise=q.get('rise') or [[0,z2],[L,z2]]; top=lambda x: float(np.interp(x,[v[0] for v in rise],[v[1] for v in rise])); zt=max(v[1] for v in rise); vv=lambda z: (z-z0)/(zt-z0)
    for i in range(n):
        a_,b_=i/n,(i+1)/n; x0,x1=L*a_,L*b_
        if face: b.face([P(x0,0,z0),P(x1,0,z0),P(x1,0,top(x1)),P(x0,0,top(x0))],[(a_,0),(b_,0),(b_,vv(top(x1))),(a_,vv(top(x0)))],face); b.face([P(x1,.1,z1),P(x0,.1,z1),P(x0,.1,top(x0)),P(x1,.1,top(x1))],None,m['steel']); b.face([P(x1,D,z0),P(x0,D,z0),P(x0,D,z2),P(x1,D,z2)],[(b_,0),(a_,0),(a_,vv(z2)),(b_,vv(z2))],face)
        else: beam(x0,x1,0,.05,z0,z1,m['concrete']); beam(x0,x1,0,.05,z1,z2,m['steel']); beam(x0,x1,D-.05,D,z0,z1,m['concrete']); beam(x0,x1,D-.05,D,z1,z2,m['steel'])
    for y in (.0,D): s_=-1 if y==0 else 1; beam(0,L,min(y,y+.12*s_),max(y,y+.12*s_),z0-.06,z0+.05,m['edge'])
    beam(0,L,D,D+.16,z2-.05,z2+.05,m['steel'])
    for i in range(n):
        x0,x1=L*i/n,L*(i+1)/n; p,r_=P(x0,.02,top(x0)),P(x1,.02,top(x1)); d=(r_-p); l=d.length; d.normalize(); b.box((p+r_)/2,d*l/2,Y*.12,d.cross(Y).normalized()*.05,m['steel'])
    k=q.get('ribs',1.7)
    for i in range(int(L/k)+1): x=min(L-.03,i*k); beam(x-.03,x+.03,-.1,0,z1,top(x)-.05,m['steel']); beam(x-.03,x+.03,D,D+.13,z1,z2-.05,m['steel'])
    b.face([P(0,0,z0+.75),P(0,D,z0+.75),P(L,D,z0+.75),P(L,0,z0+.75)],None,m['under']); b.face([P(0,0,z2-.35),P(L,0,z2-.35),P(L,D,z2-.35),P(0,D,z2-.35)],None,m['concrete'])
    for i in range(int(L/2.6)+1): x=min(L-.12,.12+i*2.6); beam(x-.11,x+.11,.1,D-.1,z0+.12,z0+.75,m['under'])
    for y in (D*.33,D*.66): beam(0,L,y-.13,y+.13,z0+.02,z0+.6,m['under'])
    # lattice: chords above and below, a V in every field
    w=q.get('field',3.2); nf=max(1,round(L/w)); w=L/nf; zf=q.get('foot',z2)
    for y in q.get('rows',[]):
        beam(0,L,y-.17,y+.17,z3-.26,z3,m['lattice']); beam(0,L,y-.17,y+.17,zf-.1,zf+.12,m['lattice'])
        for i in range(nf):
            for p,r_ in ((P(i*w,y,zf+.1),P((i+.5)*w,y,z3-.2)),(P((i+.5)*w,y,z3-.2),P((i+1)*w,y,zf+.1))): d=(r_-p); l=d.length; d.normalize(); s_=d.cross(Y).normalized(); b.box((p+r_)/2,d*l/2,Y*.11,s_*.10,m['lattice'])
    rows=q.get('rows',[])
    for u,v in zip(rows[:-1],rows[1:]):
        for i in range(0,nf+1): x=min(L-.1,max(.1,i*w)); beam(x-.08,x+.08,u,v,z3-.2,z3-.02,m['lattice'])
    for x,y,g in q.get('columns',[]):
        beam(x-.55,x+.55,y-.55,y+.55,g-.3,g+.55,m['concrete']); beam(x-.34,x+.34,y-.26,y+.26,g+.55,g+1.25,m['column']); b.tube(P(x,y,g+1.2),P(x,y,z0-.55),.21,m['column'],12); beam(x-.36,x+.36,y-.26,y+.26,z0-.62,z0+.02,m['column'])
    return b.done()
obs=[house(h) for h in HS if not only or h['name'] in only]
if os.path.exists(SRC+'bridges.json') and not only: obs+=[bridge(q) for q in json.load(open(SRC+'bridges.json'))]
# triangles for the page
T,U,M,N_=[],[],[],[]; names=[]
for ob in obs:
    me=ob.data; me.calc_loop_triangles(); uv=me.uv_layers[0].data
    for t in me.loop_triangles: T.append([me.vertices[v].co[:] for v in t.vertices]); U.append([uv[l].uv[:] for l in t.loops]); mt=me.materials[t.material_index].name; names.append(mt) if mt not in names else None; M.append(names.index(mt)); N_.append(ob.name)
np.savez(OUT+'faces.npz',t=np.array(T,np.float32),uv=np.array(U,np.float32),m=np.array(M),house=np.array(N_)); json.dump([dict(name=q,picture=MAT[q]['picture'],colour=list(MAT[q]['colour'])) for q in names],open(OUT+'materials.json','w'),indent=1); print('houses',len(obs),'triangles',len(T))
bpy.ops.wm.save_as_mainfile(filepath=OUT+'street.blend')
if 'render' in o:
    V=json.load(open(o['render'])); S.render.engine='CYCLES'; S.cycles.samples=16; S.cycles.use_denoising=False; S.cycles.device='CPU'; S.view_settings.view_transform='Standard'; S.render.film_transparent=True; S.render.image_settings.file_format='PNG'; S.render.image_settings.color_mode='RGBA'
    for v in V: # {name, w, h, f, cx, cy, M: rows right, down, forward; X place}
        ca=bpy.data.cameras.new(v['name']); co=bpy.data.objects.new(v['name'],ca); S.collection.objects.link(co); r=np.array(v['M']); W=np.stack([r[0],-r[1],-r[2]],1); co.matrix_world=Matrix([[*W[i],v['X'][i]] for i in range(3)]+[[0,0,0,1]]); ca.sensor_width=36; ca.lens=v['f']/v['w']*36; ca.shift_x=-(v['cx']-v['w']/2)/v['w']; ca.shift_y=(v['cy']-v['h']/2)/v['w']; ca.clip_start=.1; ca.clip_end=900; S.camera=co; S.render.resolution_x,S.render.resolution_y=v['w'],v['h']; S.render.filepath=OUT+v['name']+'.png'; bpy.ops.render.render(write_still=True)
    print('pictures',len(V))
