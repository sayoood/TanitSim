# blender --background --python bl_street.py -- out.glb
# Street furniture modelled with bevelled primitives. Front of every prop is Blender +Y (glTF -Z), origin on the ground centre.
import bpy,bmesh,math,sys,os
from math import pi,sin,cos,sqrt
from mathutils import Vector,Matrix
OUT=sys.argv[sys.argv.index('--')+1]
bpy.ops.wm.read_factory_settings(use_empty=True)
MATS={}
def mat(name,col,met=0.0,rough=.6):
    if name in MATS:return MATS[name]
    m=bpy.data.materials.new(name);m.use_nodes=True;b=m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value=(col[0],col[1],col[2],1);b.inputs['Metallic'].default_value=met;b.inputs['Roughness'].default_value=rough
    m.diffuse_color=(col[0],col[1],col[2],1);MATS[name]=m;return m
STEEL=mat('steel',(.50,.52,.53),.85,.42);DSTEEL=mat('darksteel',(.07,.075,.08),.7,.45);ZINC=mat('galv',(.62,.64,.65),.9,.38)
BLACK=mat('black',(.02,.02,.022),0,.55);GREY=mat('greyplastic',(.22,.23,.235),0,.6);LGREY=mat('lightgrey',(.55,.56,.56),0,.7)
WHITE=mat('white',(.72,.72,.70),0,.5);BLUE=mat('usblue',(.025,.08,.33),.2,.35);YEL=mat('postyellow',(.95,.68,.02),.1,.38)
RED=mat('red',(.5,.035,.03),.1,.4);GREEN=mat('green',(.025,.24,.10),0,.55);ORANGE=mat('orange',(.9,.22,.02),0,.5)
WOOD=mat('wood',(.30,.17,.085),0,.8);LWOOD=mat('lightwood',(.55,.36,.18),0,.8);CONC=mat('concrete',(.42,.41,.39),0,.95);RUB=mat('rubber',(.015,.015,.016),0,.85)
GLASS=mat('glass',(.12,.18,.2),0,.06);SOIL=mat('soil',(.07,.045,.03),0,1);LEAF=mat('leaf',(.05,.17,.04),0,.8);BRICK=mat('brick',(.35,.12,.07),0,.9)
PAINTG=mat('paintgrey',(.18,.2,.21),.3,.5);YBIKE=mat('bikeyellow',(.9,.62,.02),.3,.4);BBIKE=mat('bikeblue',(.04,.35,.8),.3,.4);FRUITR=mat('fruitred',(.6,.04,.03),0,.5);FRUITO=mat('fruitorange',(.85,.35,.03),0,.5);FRUITG=mat('fruitgreen',(.3,.5,.05),0,.5)
class Prop:
    def __init__(s,name):
        s.name=name;s.bm=bmesh.new();s.mats=[]
    def mi(s,m):
        if m not in s.mats:s.mats.append(m)
        return s.mats.index(m)
    def _fin(s,geom,m):
        i=s.mi(m)
        for f in geom:
            if isinstance(f,bmesh.types.BMFace):f.material_index=i
    def box(s,cx,cy,z0,w,d,h,m,bev=.008,rz=0,seg=2):
        before=set(s.bm.faces);r=bmesh.ops.create_cube(s.bm,size=1.0);vs=r['verts']
        bmesh.ops.scale(s.bm,vec=(w,d,h),verts=vs);bmesh.ops.translate(s.bm,vec=(0,0,h/2),verts=vs)
        if rz:bmesh.ops.rotate(s.bm,cent=(0,0,0),matrix=Matrix.Rotation(rz,3,'Z'),verts=vs)
        bmesh.ops.translate(s.bm,vec=(cx,cy,z0),verts=vs)
        edges={e for v in vs for e in v.link_edges}
        if bev>0:
            bmesh.ops.bevel(s.bm,geom=list(edges),offset=min(bev,min(w,d,h)*.3),segments=seg,affect='EDGES')
        s._fin([f for f in s.bm.faces if f not in before],m);return vs
    def cyl(s,cx,cy,z0,r,h,m,seg=20,r2=None,caps=True,bev=0):
        res=bmesh.ops.create_cone(s.bm,cap_ends=caps,cap_tris=False,segments=seg,radius1=r,radius2=r if r2 is None else r2,depth=h)
        vs=res['verts'];bmesh.ops.translate(s.bm,vec=(cx,cy,z0+h/2),verts=vs)
        fs={f for v in vs for f in v.link_faces};s._fin(fs,m);return vs
    def tube(s,a,b,r,m,seg=10,r2=None):
        a=Vector(a);b=Vector(b);d=b-a;L=d.length
        res=bmesh.ops.create_cone(s.bm,cap_ends=True,cap_tris=False,segments=seg,radius1=r,radius2=r if r2 is None else r2,depth=L)
        vs=res['verts'];q=Vector((0,0,1)).rotation_difference(d.normalized()).to_matrix()
        bmesh.ops.rotate(s.bm,cent=(0,0,0),matrix=q,verts=vs);bmesh.ops.translate(s.bm,vec=(a+d/2),verts=vs)
        fs={f for v in vs for f in v.link_faces};s._fin(fs,m);return vs
    def sphere(s,c,r,m,seg=12,sc=(1,1,1)):
        res=bmesh.ops.create_uvsphere(s.bm,u_segments=seg,v_segments=max(4,seg//2),radius=r);vs=res['verts']
        bmesh.ops.scale(s.bm,vec=sc,verts=vs);bmesh.ops.translate(s.bm,vec=c,verts=vs)
        fs={f for v in vs for f in v.link_faces};s._fin(fs,m);return vs
    def torus(s,c,R,r,m,axis='y',seg=24,tseg=8):
        vs=[];ring=[]
        for i in range(seg):
            a=i/seg*2*pi;row=[]
            for j in range(tseg):
                b=j/tseg*2*pi;x=(R+r*cos(b))*cos(a);y=(R+r*cos(b))*sin(a);z=r*sin(b)
                row.append(s.bm.verts.new((x,y,z)))
            ring.append(row);vs+=row
        fs=[]
        for i in range(seg):
            for j in range(tseg):
                fs.append(s.bm.faces.new((ring[i][j],ring[(i+1)%seg][j],ring[(i+1)%seg][(j+1)%tseg],ring[i][(j+1)%tseg])))
        # torus axis is z; rotate to the requested axis
        if axis=='x':bmesh.ops.rotate(s.bm,cent=(0,0,0),matrix=Matrix.Rotation(pi/2,3,'Y'),verts=vs)
        elif axis=='y':bmesh.ops.rotate(s.bm,cent=(0,0,0),matrix=Matrix.Rotation(pi/2,3,'X'),verts=vs)
        bmesh.ops.translate(s.bm,vec=c,verts=vs);s._fin(fs,m);return vs
    def quad(s,pts,m):
        f=s.bm.faces.new([s.bm.verts.new(p) for p in pts]);s._fin([f],m);return f
    def build(s):
        bmesh.ops.recalc_face_normals(s.bm,faces=s.bm.faces)
        me=bpy.data.meshes.new(s.name);s.bm.to_mesh(me);s.bm.free()
        for m in s.mats:me.materials.append(m)
        for p in me.polygons:p.use_smooth=True
        o=bpy.data.objects.new(s.name,me);bpy.context.collection.objects.link(o);return o
def tris(o):return sum(len(p.vertices)-2 for p in o.data.polygons)
def lod1(o,name,target=1500):
    c=o.copy();c.data=o.data.copy();bpy.context.collection.objects.link(c);c.name=name
    t=tris(c);want=min(target,max(120,int(t*.45)))
    for k in range(4):
        if tris(c)<=want*1.1:break
        m=c.modifiers.new('d','DECIMATE');m.ratio=max(.02,want/tris(c));m.use_collapse_triangulate=True
        bpy.context.view_layer.objects.active=c;bpy.ops.object.modifier_apply(modifier='d')
    return c
made=[]
def done(p,rot=0):
    o=p.build()
    if rot:
        for v in o.data.vertices:v.co=(v.co.x*cos(rot)-v.co.y*sin(rot),v.co.x*sin(rot)+v.co.y*cos(rot),v.co.z)
    o.name=p.name+'__0';made.append(o);l=lod1(o,p.name+'__1');made.append(l)
# ============================================================== US
def mailbox():
    p=Prop('mailbox')
    for x in (-.2,.2):p.box(x,-.12,0,.05,.05,.28,DSTEEL)
    p.box(0,0,.28,.52,.58,.60,BLUE,.03,seg=3)
    p.tube((0,-.29,.88),(0,.29,.88),.26,BLUE,seg=24)
    p.box(0,.30,.36,.40,.02,.34,WHITE,.004)        # door panel (front, +Y)
    p.box(0,.315,.82,.30,.02,.05,BLACK,.004)        # slot
    p.box(0,.31,.50,.12,.025,.04,DSTEEL,.004)       # handle
    p.box(0,-.28,.62,.34,.02,.34,WHITE,.004)
    done(p)
def newsbox():
    p=Prop('newsbox')
    for x in (-.18,.18):p.box(x,0,0,.05,.4,.18,DSTEEL)
    p.box(0,0,.18,.50,.46,.78,RED,.025,seg=3);p.box(0,.235,.42,.40,.02,.34,GLASS,.004);p.box(0,.24,.30,.2,.02,.09,BLACK,.004);p.box(0,.24,.8,.44,.02,.1,WHITE,.004)
    p.box(0,.236,.78,.12,.02,.03,DSTEEL,.004);p.box(0,0,.96,.52,.48,.04,DSTEEL,.01)
    done(p)
def meter():
    p=Prop('meter')
    p.cyl(0,0,0,.035,1.06,GREY,seg=10);p.cyl(0,0,.18,.045,.05,GREY,seg=10)
    p.box(0,0,1.06,.16,.14,.24,GREY,.03,seg=3);p.box(0,.075,1.2,.11,.01,.07,GLASS,.003);p.box(0,.075,1.12,.03,.01,.05,BLACK,.003)
    p.cyl(0,0,1.30,.07,.03,DSTEEL,seg=12)
    done(p)
def cone():
    p=Prop('cone');p.box(0,0,0,.4,.4,.035,BLACK,.01)
    p.cyl(0,0,.035,.16,.25,ORANGE,seg=20,r2=.1);p.cyl(0,0,.285,.1,.17,WHITE,seg=20,r2=.075);p.cyl(0,0,.455,.075,.17,ORANGE,seg=20,r2=.035);p.cyl(0,0,.625,.034,.05,ORANGE,seg=14)
    done(p)
def busbench():
    p=Prop('busbench')
    for x in (-.8,.8):
        p.box(x,0,0,.06,.5,.42,DSTEEL)
    p.box(0,.03,.44,1.9,.5,.045,LWOOD,.01);p.box(0,-.22,.46,1.9,.05,.55,LWOOD,.01)
    for x in (-.8,.8):p.box(x,-.23,.45,.05,.07,.5,DSTEEL)
    p.box(0,-.26,.52,1.7,.04,.45,WHITE,.006);p.box(0,-.255,.52,1.64,.02,.38,GLASS,.004)
    done(p)
def utilitypole():
    p=Prop('utilitypole')
    p.cyl(0,0,0,.21,10.5,WOOD,seg=14,r2=.15)
    p.box(0,0,9.3,2.2,.12,.14,WOOD,.01);p.box(0,0,8.7,1.4,.1,.12,WOOD,.01)
    for x in (-.9,-.45,.45,.9):p.cyl(x,0,9.44,.04,.22,mat('insulator',(.5,.35,.2),0,.2),seg=8)
    p.cyl(.38,.28,7.5,.28,.7,PAINTG,seg=18);p.cyl(.38,.28,8.2,.06,.07,BLACK,seg=8);p.tube((.38,.28,8.25),(.05,.02,9.0),.012,BLACK,seg=6)
    p.box(0,.12,6.0,.28,.06,.45,DSTEEL,.01)
    for z in (4.0,3.0):p.box(0,.14,z,.2,.02,.02,DSTEEL)
    done(p)
# ============================================================== DE
def letterbox():
    p=Prop('letterbox')
    p.cyl(0,0,0,.04,1.0,DSTEEL,seg=10)
    p.box(0,0,.96,.34,.28,.44,YEL,.03,seg=3);p.cyl(0,0,1.40,.14,.34,YEL,seg=20)
    p.box(0,.145,1.08,.26,.02,.06,BLACK,.004);p.box(0,.147,.99,.15,.02,.14,DSTEEL,.004)
    done(p)
def litfass():
    p=Prop('litfass')
    p.cyl(0,0,0,.62,.14,CONC,seg=32);p.cyl(0,0,.14,.55,2.55,mat('poster',(.55,.5,.42),0,.8),seg=32)
    for i,c in enumerate([RED,BLUE,GREEN,WHITE,YEL,GREY]):
        a=i/6*2*pi;p.box(.56*cos(a),.56*sin(a),.5+.35*(i%3),.08,.5,.6+.1*(i%2),c,.004,rz=a)
    p.cyl(0,0,2.69,.62,.1,DSTEEL,seg=32,r2=.58);p.cyl(0,0,2.79,.58,.16,DSTEEL,seg=32,r2=.3);p.cyl(0,0,2.95,.3,.12,DSTEEL,seg=24,r2=.05)
    done(p)
def bikestand():
    p=Prop('bikestand')
    for i in range(5):
        x=-1.0+i*.5;p.tube((x,0,0),(x,0,.62),.018,ZINC);p.tube((x,0,.62),(x,0,.62),.018,ZINC);p.tube((x,-.2,0),(x,-.2,.62),.018,ZINC);p.tube((x,0,.62),(x,-.2,.62),.018,ZINC)
        p.tube((x,0,.62),(x,0,.9),.018,ZINC) if False else None
        p.tube((x,-.2,.62),(x,-.2,.9),.018,ZINC);p.tube((x,0,.62),(x,0,.9),.018,ZINC);p.tube((x,0,.9),(x,-.2,.9),.018,ZINC)
        p.box(x,-.1,0,.06,.3,.012,DSTEEL,.002)
    p.tube((-1,0,.45),(1,0,.45),.014,ZINC)
    done(p)
def stadtbank():
    p=Prop('stadtbank')
    for x in (-.75,.75):
        p.box(x,0,0,.08,.5,.06,DSTEEL);p.box(x,-.03,.06,.06,.06,.38,DSTEEL);p.box(x,-.22,.40,.06,.06,.45,DSTEEL);p.box(x,.0,.40,.08,.5,.05,DSTEEL)
    for k in range(4):p.box(0,.2-.1*k,.45-.0,1.9,.085,.04,LWOOD,.01)
    for k in range(3):p.box(0,-.27,.62+.12*k,1.9,.04,.09,LWOOD,.01)
    done(p)
def bin_de():
    p=Prop('bin_de')
    p.cyl(0,0,0,.26,.88,ORANGE,seg=24,r2=.24);p.cyl(0,0,.88,.26,.05,DSTEEL,seg=24);p.cyl(0,0,.7,.255,.03,DSTEEL,seg=24)
    p.box(0,.255,.78,.2,.02,.12,BLACK,.004);p.cyl(0,0,.93,.14,.03,DSTEEL,seg=16)
    p.cyl(0,0,.0,.27,.04,DSTEEL,seg=24)
    done(p)
def planter():
    p=Prop('planter')
    p.box(0,0,0,1.0,1.0,.62,CONC,.03,seg=3);p.box(0,0,.58,.88,.88,.05,SOIL,.005)
    import random;random.seed(4)
    for i in range(10):
        a=random.random()*2*pi;r=random.random()*.3;p.sphere((r*cos(a),r*sin(a),.8+random.random()*.25),.26+random.random()*.12,LEAF,seg=10,sc=(1,1,.8))
    done(p)
def busstop():
    p=Prop('busstop')
    p.cyl(0,0,0,.035,2.7,DSTEEL,seg=10);p.cyl(0,.0,2.45,.2,.025,YEL,seg=28);p.cyl(0,.015,2.45,.17,.02,GREEN,seg=28)
    p.box(0,.03,2.47,.05,.012,.2,WHITE,.002);p.box(.085,.03,2.47,.05,.012,.2,WHITE,.002);p.box(-.085,.03,2.47,.05,.012,.2,WHITE,.002);p.box(0,.03,2.47,.17,.012,.045,WHITE,.002)
    p.box(0,.015,2.15,.3,.015,.22,WHITE,.004)
    done(p)
def busshelter():
    p=Prop('busshelter')
    for x in (-1.5,1.5):p.box(x,-.55,0,.07,.07,2.5,DSTEEL);p.box(x,.55,0,.07,.07,2.5,DSTEEL)
    p.box(0,0,2.5,3.3,1.4,.08,DSTEEL,.02);p.box(0,0,2.58,3.1,1.25,.03,GREEN,.005)
    p.box(0,-.58,.2,3.0,.02,2.2,GLASS,.003);p.box(-1.5,0,.2,.02,1.1,2.2,GLASS,.003)
    p.box(0,-.45,.45,2.4,.4,.05,LWOOD,.008);p.box(0,-.45,.2,.06,.3,.25,DSTEEL);p.box(-1.0,-.45,.2,.06,.3,.25,DSTEEL);p.box(1.0,-.45,.2,.06,.3,.25,DSTEEL)
    p.box(1.05,-.54,.3,.9,.03,1.6,WHITE,.004)
    done(p)
def beertable():
    p=Prop('beertable')
    p.box(0,0,.72,2.2,.7,.04,LWOOD,.008)
    for x in (-.9,.9):
        p.box(x,0,0,.06,.6,.72,DSTEEL);p.box(x,-.36,0,.06,.06,.45,DSTEEL);p.box(x,.36,0,.06,.06,.45,DSTEEL)
    for y in (-.62,.62):
        p.box(0,y,.45,2.2,.26,.04,LWOOD,.008)
        for x in (-.9,.9):p.box(x,y,0,.05,.05,.45,DSTEEL)
    done(p)
# ============================================================== CN
def bike(p,x0,y0,col,rz=0):
    # a shared bike lying along Y at x0, wheel radius .33
    def pt(x,y,z):return (x0+x,y0+y,z)
    for y in (-.58,.58):
        p.torus(pt(0,y,.33),.30,.03,RUB,axis='x',seg=20,tseg=6);p.torus(pt(0,y,.33),.26,.006,STEEL,axis='x',seg=20,tseg=4)
        p.cyl(x0,y0+y,.33,.025,.08,STEEL,seg=8)
    p.tube(pt(0,-.58,.33),pt(0,-.25,.62),.014,col);p.tube(pt(0,-.25,.62),pt(0,.28,.62),.016,col);p.tube(pt(0,.28,.62),pt(0,.58,.33),.014,col);p.tube(pt(0,-.1,.4),pt(0,.28,.62),.014,col)
    p.tube(pt(0,-.25,.62),pt(0,-.1,.4),.014,col)
    p.tube(pt(0,-.3,.64),pt(0,-.38,.98),.012,DSTEEL);p.tube(pt(-.2,-.38,.98),pt(.2,-.38,.98),.011,DSTEEL)
    p.box(x0,y0+.28,.62,.1,.22,.03,BLACK,.008);p.box(x0,y0-.46,.68,.28,.22,.18,col,.01)
    p.box(x0,y0-.1,.45,.1,.2,.1,DSTEEL,.01)
def sharedbikes():
    p=Prop('sharedbikes')
    for i in range(6):bike(p,-1.0+i*.4,0,YBIKE if i%3 else BBIKE)
    done(p)
def ebike():
    p=Prop('ebike')
    for y in (-.62,.62):p.torus((0,y,.22),.2,.05,RUB,axis='x',seg=20,tseg=6);p.cyl(0,y,.22,.07,.1,STEEL,seg=12)
    p.box(0,.1,.2,.28,.9,.12,mat('ebikeb',(.12,.36,.27),.1,.4),.03,seg=3);p.box(0,-.45,.24,.22,.4,.62,mat('ebikeb',(.12,.36,.27),.1,.4),.04,seg=3)
    p.box(0,.45,.3,.3,.45,.25,mat('ebikeb',(.12,.36,.27),.1,.4),.04,seg=3);p.box(0,.28,.5,.24,.55,.08,BLACK,.03,seg=3)
    p.tube((0,-.45,.55),(0,-.55,1.05),.014,DSTEEL);p.tube((-.28,-.55,1.05),(.28,-.55,1.05),.012,DSTEEL);p.box(0,-.52,1.0,.2,.1,.1,BLACK,.02)
    p.box(0,-.7,.45,.2,.05,.14,mat('lamp',(.8,.8,.7),0,.1),.01);p.box(0,.7,.45,.16,.03,.06,RED,.008)
    p.box(.0,.1,.1,.4,.6,.04,DSTEEL,.01)
    done(p,pi/2)
def greenbin():
    p=Prop('greenbin')
    p.box(0,0,.05,.58,.58,.84,GREEN,.03,seg=3);p.box(0,0,.88,.62,.62,.07,GREEN,.03,seg=3);p.box(0,.31,.9,.3,.02,.06,BLACK,.004)
    p.box(0,.295,.5,.32,.015,.2,WHITE,.004)
    for x in (-.24,.24):p.cyl(x,-.24,.06,.06,.06,BLACK,seg=10)
    p.box(0,-.31,.62,.45,.03,.03,DSTEEL)
    done(p)
def lantern():
    p=Prop('lantern')
    p.cyl(0,0,0,.05,3.1,mat('redpole',(.3,.03,.03),.3,.4),seg=10)
    p.tube((0,0,3.0),(0,.0,3.0),.01,DSTEEL)
    p.tube((0,0,2.95),(.0,.0,2.95),.01,DSTEEL)
    p.tube((0,0,3.0),(.0,.22,3.12),.02,DSTEEL);p.tube((0,.22,3.12),(0,.22,2.95),.01,DSTEEL)
    LAN=mat('lantern',(.8,.03,.02),0,.4)
    p.sphere((0,.22,2.78),.17,LAN,seg=16,sc=(1,1,.85));p.cyl(0,.22,2.93,.07,.03,DSTEEL,seg=12);p.cyl(0,.22,2.60,.06,.03,DSTEEL,seg=12)
    p.tube((0,.22,2.6),(0,.22,2.35),.006,YEL)
    p.cyl(0,0,.0,.1,.06,DSTEEL,seg=12)
    done(p)
def elbox():
    p=Prop('elbox')
    p.box(0,0,0,.95,.5,.12,CONC,.01);p.box(0,0,.12,.9,.46,1.4,PAINTG,.02,seg=3)
    p.box(-.22,.235,.3,.4,.015,1.0,mat('door',(.22,.24,.25),.3,.45),.004);p.box(.22,.235,.3,.4,.015,1.0,mat('door',(.22,.24,.25),.3,.45),.004)
    p.box(-.04,.245,.8,.03,.02,.14,DSTEEL);p.box(.04,.245,.8,.03,.02,.14,DSTEEL)
    for i in range(6):p.box(0,.24,1.38-i*.0,.7,.01,.012,BLACK,.002) if False else None
    p.box(0,0,1.52,.96,.52,.04,DSTEEL,.01)
    done(p)
def guardbooth():
    p=Prop('guardbooth')
    p.box(0,0,0,1.3,1.3,.1,CONC,.01)
    for sx in (-1,1):
        for sy in (-1,1):p.box(sx*.6,sy*.6,.1,.07,.07,2.1,DSTEEL)
    p.box(-.6,0,.1,.04,1.1,2.1,PAINTG,.005) ;p.box(.6,0,.1,.04,1.1,2.1,PAINTG,.005);p.box(0,-.6,.1,1.1,.04,2.1,PAINTG,.005)
    p.box(0,.6,.1,1.1,.04,.9,PAINTG,.005);p.box(0,.62,1.0,1.1,.01,1.0,GLASS,.002);p.box(0,0,2.2,1.4,1.4,.1,mat('roofblue',(.04,.12,.3),.2,.5),.02)
    p.box(.0,.0,.1,.6,.4,.5,DSTEEL,.01);p.box(.0,-.2,.65,.5,.25,.04,LWOOD,.008)
    done(p)
def fruitstall():
    p=Prop('fruitstall')
    for x in (-1.1,1.1):p.box(x,-.55,0,.06,.06,2.1,DSTEEL);p.box(x,.55,0,.06,.06,1.9,DSTEEL)
    p.box(0,.1,.7,2.4,1.1,.05,LWOOD,.01);p.box(0,.1,0,2.2,.95,.7,mat('stallbase',(.3,.3,.32),.2,.6),.02)
    p.quad([(-1.3,-.7,2.1),(1.3,-.7,2.1),(1.3,.8,1.75),(-1.3,.8,1.75)],mat('awning',(.75,.1,.07),0,.7));p.quad([(1.3,-.7,2.1),(-1.3,-.7,2.1),(-1.3,.8,1.75),(1.3,.8,1.75)],mat('awning',(.75,.1,.07),0,.7))
    import random;random.seed(2)
    for i,(c,x) in enumerate(((FRUITR,-.8),(FRUITO,-.25),(FRUITG,.3),(FRUITR,.85))):
        p.box(x,.1,.75,.5,.7,.14,LWOOD,.008)
        for k in range(14):p.sphere((x+(random.random()-.5)*.4,.1+(random.random()-.5)*.6,.93+random.random()*.05),.06,c,seg=8)
    done(p)
# ============================================================== SERVICE / RACE
def bin_big():
    p=Prop('bin_big')
    p.cyl(0,0,0,.34,.95,mat('bigbin',(.08,.13,.1),0,.6),seg=24,r2=.36);p.cyl(0,0,.95,.37,.06,DSTEEL,seg=24);p.cyl(0,0,1.0,.3,.09,DSTEEL,seg=24,r2=.2)
    p.box(0,.36,.65,.3,.02,.2,BLACK,.004);p.cyl(0,0,.0,.35,.04,DSTEEL,seg=24)
    done(p)
def airstation():
    p=Prop('airstation')
    p.box(0,0,0,.5,.45,.12,CONC,.01);p.box(0,0,.12,.34,.3,1.25,mat('airbody',(.04,.2,.28),.3,.4),.03,seg=3)
    p.cyl(0,.155,1.12,.11,.03,WHITE,seg=20);p.box(0,.155,.7,.2,.015,.25,GLASS,.004);p.box(0,.16,.55,.18,.02,.08,BLACK,.004)
    p.tube((.14,.16,.8),(.3,.25,.5),.012,BLACK,seg=6);p.tube((.3,.25,.5),(.2,.3,.2),.012,BLACK,seg=6)
    done(p)
def marshalpost():
    p=Prop('marshalpost')
    p.box(0,0,0,2.2,2.2,.15,CONC,.02)
    for sx in (-1,1):
        for sy in (-1,1):p.box(sx*.95,sy*.95,.15,.08,.08,2.3,DSTEEL)
    for a in ((-.95,0,.04,1.9),(.95,0,.04,1.9),(0,-.95,1.9,.04)):
        p.box(a[0],a[1],.15,a[2] if a[2]>.1 else .04,a[3] if a[3]>.1 else .04,2.3 if False else 1.2,mat('marshal',(.85,.3,.02),.1,.5),.01) if False else None
    p.box(-.95,0,.15,.04,1.9,1.15,mat('marshal',(.85,.3,.02),.1,.5),.005);p.box(.95,0,.15,.04,1.9,1.15,mat('marshal',(.85,.3,.02),.1,.5),.005);p.box(0,-.95,.15,1.9,.04,1.15,mat('marshal',(.85,.3,.02),.1,.5),.005)
    p.box(0,0,2.45,2.4,2.4,.12,DSTEEL,.02);p.box(0,0,.15,1.9,1.9,.04,LWOOD,.004)
    p.cyl(1.0,-.95,2.55,.025,.9,DSTEEL,seg=8);p.quad([(1.0,-.95,3.4),(1.0,-.95,3.0),(1.0,-.2,3.2),(1.0,-.2,3.55)],RED)
    p.quad([(1.0,-.2,3.55),(1.0,-.2,3.2),(1.0,-.95,3.0),(1.0,-.95,3.4)],RED)
    p.box(0,.95,1.0,1.9,.03,.65,GLASS,.003);p.box(0,.0,.15,.5,.4,.5,DSTEEL,.01) if False else None
    done(p)
for f in (mailbox,newsbox,meter,cone,busbench,utilitypole,letterbox,litfass,bikestand,stadtbank,bin_de,planter,busstop,busshelter,beertable,sharedbikes,ebike,greenbin,lantern,elbox,guardbooth,fruitstall,bin_big,airstation,marshalpost):f()
for o in made:o.select_set(True)
bpy.ops.export_scene.gltf(filepath=OUT,export_format='GLB',export_apply=True,export_materials='EXPORT',export_cameras=False,export_lights=False)
for o in made:
    d=o.dimensions;print('DIM',o.name,tris(o),'%.2f %.2f %.2f'%(d.x,d.y,d.z))
