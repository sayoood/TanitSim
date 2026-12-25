# blender --background --python bl_veh.py -- outdir
# Two-wheelers: rear is Blender -Y (glTF +Z), front +Y. Names: wheel_rear, wheel_front, steering, crank, pedal_l, pedal_r, seat, grip_l, grip_r, peg_l, peg_r.
import sys,os
src=open('bl_street.py').read().split('made=[]')[0]
exec(src)
OUTDIR=sys.argv[sys.argv.index('--')+1]
def tube_(p,a,b,r,m,seg=10,r2=None):return p.tube(a,b,r,m,seg,r2)
def spoked(p,R,tyre,spokes,hub,col=STEEL,dish=.0,seg=56):
    p.torus((0,0,0),R-tyre,tyre,RUB,axis='x',seg=seg,tseg=10)
    rr=R-2*tyre
    p.torus((0,0,0),rr,.007,col,axis='x',seg=seg,tseg=6)
    p.tube((-hub,0,0),(hub,0,0),.014,col,seg=12)
    p.tube((-hub,0,0),(-hub,0,0),.02,col,seg=8)
    for s_ in (-1,1):p.cyl(s_*hub,0,0,.02,.006,col,seg=12) if False else None
    for i in range(spokes):
        a=i/spokes*2*pi;side=-1 if i%2 else 1;a2=a+ (.02 if i%2 else -.02)
        p.tube((side*hub*.8,.022*cos(a),.022*sin(a)),(0,rr*cos(a2),rr*sin(a2)),.0012,col,seg=4)
def cast_wheel(p,R,tyre,hub,col,spokes=5,width=.09,seg=56):
    p.torus((0,0,0),R-tyre,tyre,RUB,axis='x',seg=seg,tseg=12)
    rr=R-2*tyre+.002
    p.tube((-width/2,0,0),(width/2,0,0),rr,col,seg=seg)   # rim barrel
    p.tube((-width/2-.001,0,0),(-width/2-.001,0,0),rr,col)
    for i in range(spokes):
        a=i/spokes*2*pi+.3;ca,sa=cos(a),sin(a);b=.0
        p.tube((0,.03*ca,.03*sa),(0,(rr-.01)*cos(a-.12),(rr-.01)*sin(a-.12)),.012,col,seg=6,r2=.016)
        p.tube((0,.03*ca,.03*sa),(0,(rr-.01)*cos(a+.12),(rr-.01)*sin(a+.12)),.012,col,seg=6,r2=.016)
    p.tube((-width/2,0,0),(width/2,0,0),.035,col,seg=14)
def disc(p,r,x,col):
    p.tube((x-.003,0,0),(x+.003,0,0),r,col,seg=40)
    for i in range(10):
        a=i/10*2*pi;p.tube((x,(r*.55)*cos(a),(r*.55)*sin(a)),(x,(r*.8)*cos(a),(r*.8)*sin(a)),.012,DSTEEL if False else BLACK,seg=6) if False else None
def objof(p,loc=(0,0,0),parent=None,world=False):
    o=p.build();o.location=loc
    if world:
        for v in o.data.vertices:v.co=v.co-Vector(loc)
    if parent is not None:
        bpy.context.view_layer.update();o.parent=parent;o.matrix_parent_inverse=parent.matrix_world.inverted()
    return o
def empty(name,loc,parent=None):
    e=bpy.data.objects.new(name,None);bpy.context.collection.objects.link(e);e.location=loc
    if parent is not None:
        bpy.context.view_layer.update();e.parent=parent;e.matrix_parent_inverse=parent.matrix_world.inverted()
    return e
def finish(name,body_objs):
    for o in bpy.data.objects:o.select_set(True)
    bpy.ops.export_scene.gltf(filepath=os.path.join(OUTDIR,name),export_format='GLB',export_apply=True,export_materials='EXPORT',export_cameras=False,export_lights=False)
    t=0
    for o in bpy.data.objects:
        if o.type=='MESH':t+=tris(o);print('PART',name,o.name,tris(o))
    print('TRIS',name,t)
    for o in list(bpy.data.objects):bpy.data.objects.remove(o,do_unlink=True)
    for m in list(bpy.data.meshes):bpy.data.meshes.remove(m)
FRAME=mat('frame',(.6,.05,.05),.5,.32);CHROME=mat('chrome',(.75,.76,.78),1.0,.12);SADDLE=mat('saddle',(.07,.05,.04),0,.6);ALU=mat('alu',(.6,.62,.64),.9,.3)
LAMP=mat('lamp',(.9,.88,.75),.0,.05);REDL=mat('taillight',(.5,.02,.02),0,.2);GOLD=mat('gold',(.72,.55,.12),.9,.28);TANK=mat('tank',(.06,.08,.1),.5,.25);PLAS=mat('plastic',(.04,.04,.045),0,.45)
SILV=mat('silver',(.68,.7,.72),.9,.35);TAN=mat('tan',(.6,.45,.28),0,.7);ENG=mat('engine',(.1,.1,.11),.7,.5);ALUCAST=mat('alucast',(.38,.4,.42),.8,.45)
# ---------------------------------------------------------------- city bicycle
def city():
    R=.34;rear=(0,-.55,R);front=(0,.55,R);BB=(0,-.12,.29)
    top=(0,.41,.90);seat_top=(0,-.26,1.0);hb=(0,.46,.83)
    # frame (a single object, origin at world zero)
    f=Prop('frame')
    f.tube(BB,(0,-.30,.93),.017,FRAME)                                # seat tube
    f.tube(BB,(0,.40,.80),.021,FRAME,r2=.019)                         # down tube
    f.tube((0,.40,.88),(0,-.28,.88),.019,FRAME)                       # top tube (level)
    f.tube((0,.43,.79),(0,.37,.93),.026,FRAME)                        # head tube
    for s_ in (-1,1):
        f.tube((s_*.055,-.5,R+.01),BB,.011,FRAME)                      # chain stay
        f.tube((s_*.055,-.55,R),(0,-.28,.9),.009,FRAME)                # seat stay
        f.tube((s_*.045,.56,R),(0,.43,.8),.012,SILV,r2=.016)           # fork blade
    f.tube((0,-.30,.93),(0,-.31,1.0),.014,CHROME)                      # seat post
    f.box(0,-.30,1.0,.17,.26,.04,SADDLE,.015,seg=2);f.box(0,-.40,1.03,.2,.2,.04,SADDLE,.02,seg=2);f.box(0,-.2,1.02,.05,.17,.03,SADDLE,.01)
    # fenders and chain guard, rack
    for cy,sgn in ((.55,1),(-.55,-1)):
        pass
    f.box(0,-.62,.80,.07,.38,.012,CHROME,.004);f.box(0,-.63,.56,.07,.012,.5,CHROME,.004,rz=0)
    for yy,zz in ((-.58,.77),(-.62,.7)):f.tube((-.05,yy,zz),(.05,yy,zz),.005,CHROME,seg=4)
    f.box(0,-.4,.43,.015,.55,.08,PLAS,.004)     # chain guard
    f.cyl(0,-.12,.0,.0,.0,CHROME) if False else None
    f.box(0,-.60,.62,.18,.32,.02,CHROME,.005)   # rack
    f.tube((0,-.48,.6),(0,-.50,.35),.007,CHROME,seg=4)
    # lamps
    f.cyl(0,.5,.88,.045,.05,LAMP,seg=14)
    f.box(0,-.64,.7,.05,.02,.04,REDL,.004)
    # kickstand
    f.tube((.04,-.3,.27),(.09,-.38,.0),.007,DSTEEL,seg=5)
    fo=objof(f)
    wr=Prop('wr');spoked(wr,R,.03,36,.04,ALU);o_wr=objof(wr,rear);o_wr.name='wheel_rear'
    # fender over rear wheel as thin arc
    fr=Prop('fenderR')
    for i in range(24):
        a=pi*.1+i/24*pi*.9;a2=a+pi*.9/24
    # steering assembly
    st=Prop('steer')
    st.tube((0,.40,.80),(0,.41,.93),.013,CHROME);st.tube((0,.41,.93),(0,.37,1.08),.012,CHROME)      # steerer + stem
    st.tube((0,.37,1.08),(0,.30,1.10),.012,CHROME)
    st.tube((-.3,.2,1.07),(.3,.2,1.07),.0115,CHROME)                                                # bar
    st.tube((-.3,.2,1.07),(-.34,.26,1.07),.0115,CHROME);st.tube((.3,.2,1.07),(.34,.26,1.07),.0115,CHROME)
    for s_ in (-1,1):
        st.tube((s_*.34,.26,1.07),(s_*.3,.08,1.04),.0115,CHROME);st.cyl(s_*.3,.08,1.0,.0,.0,BLACK) if False else None
        st.tube((s_*.3,.10,1.05),(s_*.3,.20,1.07),.017,BLACK,seg=10)
        st.tube((s_*.27,.16,1.08),(s_*.27,.22,1.17),.005,BLACK,seg=4)      # brake lever
    st.cyl(0,.5,.88,.0,.0,LAMP) if False else None
    for s_ in (-1,1):st.tube((s_*.055,.55,.0+R+.01),(s_*.052,.44,.82),.0,FRAME) if False else None
    o_st=objof(st,(0,.42,.86),None,True);o_st.name='steering'
    wf=Prop('wf');spoked(wf,R,.03,36,.04,ALU);o_wf=objof(wf,front,o_st);o_wf.name='wheel_front'
    # crank
    cr=Prop('crank')
    cr.tube((-.075,0,0),(.075,0,0),.013,CHROME)
    cr.cyl(0,0,0,.0,.0,CHROME) if False else None
    cr.tube((.04,0,0),(.04,0,0),.09,CHROME,seg=36)          # chainring (flat disc)
    cr.tube((.075,0,0),(.075,0,0),.0,CHROME) if False else None
    for s_ in (-1,1):cr.tube((s_*.075,0,0),(s_*.075,.0,-.17*s_),.011,CHROME)
    o_cr=objof(cr,BB);o_cr.name='crank'
    for s_,nm in ((-1,'pedal_l'),(1,'pedal_r')):
        pd=Prop(nm);pd.box(0,0,0,.1,.11,.025,BLACK,.006);pd.tube((0,0,0),(s_*.0,0,0),.0,BLACK) if False else None
        o=objof(pd,(s_*.105,0,-.17*s_),o_cr);o.name=nm
    empty('seat',(0,-.30,1.04));empty('grip_l',(-.3,.1,1.05));empty('grip_r',(.3,.1,1.05))
    # fender arcs as thin torus segments (full torus, hidden under frame)
    fe=Prop('fenders')
    fe.torus((0,0,0),R+.018,.0075,CHROME,axis='x',seg=36,tseg=4)
    o1=objof(fe,front,o_st) ;o1.name='fender_front';fe2=Prop('fender2');fe2.torus((0,0,0),R+.018,.0075,CHROME,axis='x',seg=36,tseg=4);o2=objof(fe2,rear);o2.name='fender_rear'
    finish('bike-city.glb',[])
# ---------------------------------------------------------------- racing bicycle
def racer():
    R=.335;rear=(0,-.5,R);front=(0,.5,R);BB=(0,-.11,.27)
    f=Prop('frame')
    f.tube(BB,(0,-.2,.80),.016,FRAME,r2=.014)
    f.tube(BB,(0,.4,.67),.026,FRAME,r2=.022)
    f.tube((0,.39,.73),(0,-.2,.76),.019,FRAME,r2=.016)
    f.tube((0,.4,.64),(0,.37,.76),.021,FRAME)
    for s_ in (-1,1):
        f.tube((s_*.052,-.47,R+.005),BB,.01,FRAME)
        f.tube((s_*.052,-.5,R),(0,-.2,.76),.007,FRAME)
        f.tube((s_*.04,.5,R),(0,.41,.64),.011,CHROME,r2=.013)
    f.tube((0,-.2,.80),(0,-.215,.88),.013,CARB if False else DSTEEL)
    f.box(0,-.225,.9,.13,.27,.035,SADDLE,.012);f.box(0,-.28,.915,.13,.15,.025,SADDLE,.01)
    f.tube((0,-.2,.9),(0,-.24,.9),.005,CHROME,seg=4)
    # brakes
    for s_ in (-1,1):f.box(s_*.04,.485,.63+R*0+.08,.012,.018,.04,BLACK,.003)
    f.tube((0,-.1,.17),(0,-.1,.17),.0,BLACK) if False else None
    objof(f)
    wr=Prop('wr');spoked(wr,R,.014,24,.04,ALU);spoked_=objof(wr,rear);spoked_.name='wheel_rear'
    st=Prop('steer')
    st.tube((0,.4,.64),(0,.38,.76),.012,CHROME);st.tube((0,.38,.78),(0,.34,.8),.014,CHROME)
    st.tube((-.2,.3,.8),(.2,.3,.8),.012,ALU)
    for s_ in (-1,1):
        st.tube((s_*.2,.3,.8),(s_*.21,.38,.79),.011,ALU);st.tube((s_*.21,.38,.79),(s_*.21,.4,.7),.011,ALU)
        st.tube((s_*.21,.4,.7),(s_*.2,.33,.67),.011,ALU);st.tube((s_*.21,.4,.74),(s_*.2,.46,.72),.0,BLACK) if False else None
        st.tube((s_*.2,.34,.77),(s_*.205,.37,.74),.016,BLACK,seg=8);st.box(s_*.215,.36,.73,.02,.09,.04,BLACK,.005)
    o_st=objof(st,(0,.4,.7),None,True);o_st.name='steering'
    wf=Prop('wf');spoked(wf,R,.014,24,.04,ALU);o=objof(wf,front,o_st);o.name='wheel_front'
    cr=Prop('crank');cr.tube((-.07,0,0),(.07,0,0),.012,ALU);cr.tube((.045,0,0),(.045,0,0),.09,ALU,seg=44);cr.tube((.045,0,0),(.045,0,0),.07,BLACK,seg=36)
    for s_ in (-1,1):cr.tube((s_*.07,0,0),(s_*.07,0,-.1725*s_),.012,ALU)
    o_cr=objof(cr,BB);o_cr.name='crank'
    for s_,nm in ((-1,'pedal_l'),(1,'pedal_r')):
        pd=Prop(nm);pd.box(0,0,0,.075,.1,.02,BLACK,.004);o=objof(pd,(s_*.105,0,-.1725*s_),o_cr);o.name=nm
    empty('seat',(0,-.225,.9));empty('grip_l',(-.21,.32,.72));empty('grip_r',(.21,.32,.72))
    finish('bike-race.glb',[])
CARB=DSTEEL
# ---------------------------------------------------------------- naked motorcycle
def moto():
    R=.31;wb=1.42;rear=(0,-.7,R);front=(0,.72,R)
    body=Prop('body')
    # frame: trellis
    for s_ in (-1,1):
        x=s_*.1
        body.tube((x,.52,.74),(x,-.05,.7),.014,PLAS);body.tube((x,.52,.74),(x,.02,.38),.012,PLAS);body.tube((x,-.05,.7),(x,-.38,.42),.012,PLAS)
        body.tube((x,-.38,.42),(x,-.62,.4),.016,PLAS);body.tube((x,.02,.38),(x,-.38,.42),.012,PLAS);body.tube((x,-.05,.7),(x,-.62,.78),.014,PLAS)
        body.tube((x,-.62,.78),(x,-.84,.78),.012,PLAS);body.tube((x,-.62,.78),(x,-.62,.4),.012,PLAS)
    body.tube((-.1,.52,.74),(.1,.52,.74),.02,PLAS)
    # engine
    body.box(0,-.02,.28,.28,.34,.3,ENG,.025,seg=3)                 # crankcase
    body.box(0,.1,.45,.26,.26,.24,ENG,.02,seg=2)                   # cylinder block
    for k in range(7):body.box(0,.1,.42+k*.03,.3,.28,.008,ALUCAST,.002)  # cooling fins
    body.box(0,.12,.7,.22,.28,.09,ALUCAST,.02,seg=2)                # head
    body.box(0,-.2,.34,.32,.2,.2,ALUCAST,.02,seg=2);body.cyl(.15,-.02,.28,.07,.04,ALUCAST,seg=16);body.cyl(-.15,-.02,.28,.07,.04,ALUCAST,seg=16)
    body.tube((-.16,-.02,.3),(.16,-.02,.3),.0,ALUCAST) if False else None
    # radiator
    body.box(0,.34,.48,.22,.05,.3,BLACK,.008)
    # tank (naked: sculpted)
    body.sphere((0,.18,.82),.2,TANK,seg=20,sc=(.85,1.55,.78));body.box(0,-.08,.82,.26,.3,.14,TANK,.05,seg=3)
    body.cyl(0,.22,.97,.06,.02,CHROME,seg=14)
    # seat and tail
    body.box(0,-.48,.79,.32,.7,.09,SADDLE,.04,seg=3);body.box(0,-.2,.76,.3,.3,.05,SADDLE,.03)
    body.box(0,-.92,.84,.2,.34,.1,TANK,.04,seg=3);body.box(0,-1.09,.75,.14,.04,.08,REDL,.01);body.box(0,-1.07,.62,.2,.012,.14,WHITE,.004)
    # airbox / side panels
    body.box(0,-.15,.62,.3,.4,.2,PLAS,.04,seg=3)
    # exhaust
    body.tube((.12,.2,.3),(.12,-.1,.2),.026,CHROME);body.tube((.12,-.1,.2),(.1,-.7,.3),.032,CHROME,r2=.04);body.tube((.1,-.7,.3),(.1,-.98,.38),.05,SILV,r2=.055)
    body.tube((.1,-.98,.38),(.1,-1.0,.38),.04,BLACK)
    # swingarm and shock
    for s_ in (-1,1):body.tube((s_*.09,-.4,.34),(s_*.105,-.7,R),.022,ALU)
    body.tube((.0,-.55,.74),(.0,-.5,.4),.03,GOLD,seg=10);body.tube((0,-.55,.74),(0,-.55,.74),.03,GOLD) if False else None
    body.tube((0,-.55,.5),(0,-.5,.4),.034,BLACK) if False else None
    # footpegs, chain, sprockets
    for s_ in (-1,1):body.tube((s_*.14,-.12,.26),(s_*.2,-.12,.26),.012,CHROME,seg=6);body.box(s_*.23,-.12,.26,.07,.07,.02,BLACK,.004)
    body.tube((-.14,-.04,.36),(-.14,-.7,R),.0,CHROME) if False else None
    body.box(-.11,-.35,.325,.012,.65,.03,DSTEEL,.002)
    body.box(0,-.0,.58,.18,.1,.08,PLAS,.02)
    # fender rear + license
    body.box(0,-.78,.58,.13,.36,.012,PLAS,.004)
    objof(body)
    wr=Prop('wr');cast_wheel(wr,R,.085,.04,ALU,5,.15);disc(wr,.12,.06,STEEL);o=objof(wr,rear);o.name='wheel_rear'
    wr2=Prop('sprocket');wr2.tube((-.075,0,0),(-.075,0,0),.08,DSTEEL,seg=30);o2=objof(wr2,rear,o);o2.name='sprocket'
    # steering with forks
    st=Prop('steer')
    for s_ in (-1,1):
        st.tube((s_*.09,.0,.0),(s_*.09,.2,-.16),.0,GOLD) if False else None
        st.tube((s_*.1,-.02,.12),(s_*.1,.14,-.2),.025,GOLD,seg=12);st.tube((s_*.1,.14,-.2),(s_*.1,.19,-.43),.019,SILV,seg=12)
    st.tube((-.1,.0,.12),(.1,.0,.12),.02,ALU);st.tube((-.1,-.02,.0),(.1,-.02,.0),.02,ALU)
    st.tube((0,-.04,.0),(0,-.04,.14),.02,ALU)
    # bars: tapered, rise
    st.tube((-.36,-.12,.22),(.36,-.12,.22),.011,BLACK) ;st.tube((-.36,-.12,.22),(-.38,-.0,.23),.011,BLACK);st.tube((.36,-.12,.22),(.38,0,.23),.011,BLACK)
    for s_ in (-1,1):
        st.tube((s_*.1,-.03,.14),(s_*.17,-.1,.22),.013,BLACK);st.tube((s_*.3,-.11,.22),(s_*.375,-.03,.225),.017,BLACK,seg=10)
        st.tube((s_*.31,-.08,.23),(s_*.28,.0,.25),.005,CHROME,seg=4)
        st.tube((s_*.34,-.05,.25),(s_*.4,-.1,.4),.006,BLACK,seg=4);st.sphere((s_*.405,-.1,.41),.05,PLAS,seg=10,sc=(1,.3,.7));st.box(s_*.405,-.1,.41,.1,.02,.06,SILV,.005) if False else None
    # headlight, instrument
    st.sphere((0,.14,.1),.1,CHROME,seg=14,sc=(1,.7,1));st.box(0,.2,.1,.12,.02,.12,LAMP,.01)
    st.box(0,-.07,.2,.11,.09,.06,BLACK,.01)
    # wheel + fender + discs
    # front fender
    o_st=objof(st,(0,.45,.8));o_st.name='steering'
    wf=Prop('wf');cast_wheel(wf,R,.07,.04,ALU,5,.11);disc(wf,.14,.06,STEEL);disc(wf,.14,-.06,STEEL);wf.box(0,0,.0,.001,.001,.001,BLACK) if False else None
    o=objof(wf,front,o_st);o.name='wheel_front'
    fd=Prop('fender');fd.torus((0,0,0),R+.01,.006,PLAS,axis='x',seg=24,tseg=4);objof(fd,front,o_st)
    empty('seat',(0,-.42,.85),None);empty('grip_l',(-.375,.37,1.03));empty('grip_r',(.375,.37,1.03));empty('peg_l',(-.23,-.12,.26));empty('peg_r',(.23,-.12,.26))
    finish('moto-naked.glb',[])
# ---------------------------------------------------------------- scooter / moped
def scooter():
    R=.2;rear=(0,-.46,R);front=(0,.6,R)
    SC=mat('scootbody',(.82,.82,.80),.3,.3)
    b=Prop('body')
    # floor, leg shield, rear body
    b.box(0,.1,.16,.34,.62,.05,PLAS,.02);b.box(0,.1,.2,.3,.5,.015,BLACK,.004)
    b.box(0,.36,.26,.34,.06,.42,SC,.025,seg=3);b.box(0,.4,.5,.3,.08,.12,SC,.03,seg=3)   # leg shield
    b.box(0,-.2,.3,.34,.64,.28,SC,.06,seg=3);b.box(0,-.2,.5,.3,.62,.06,SC,.04)         # rear body / seat base
    b.box(0,-.2,.57,.31,.72,.08,SADDLE,.04,seg=3)                                       # seat
    b.box(0,-.68,.5,.28,.14,.15,SC,.05,seg=3);b.box(0,-.76,.46,.1,.03,.05,REDL,.006);b.box(0,-.77,.34,.2,.01,.12,WHITE,.003)
    # engine unit / swingarm
    b.box(.07,-.34,.22,.16,.5,.2,ALUCAST,.03,seg=3);b.tube((.12,-.3,.14),(.12,-.7,.1),.035,CHROME,r2=.045);b.tube((.12,-.7,.1),(.12,-.82,.14),.055,SILV)
    b.tube((.1,-.36,.38),(.1,-.5,.2),.02,GOLD,seg=8)
    b.box(0,-.3,.18,.2,.4,.02,DSTEEL,.004)
    b.box(0,-.52,.37,.22,.18,.12,SC,.03)      # rear fender
    # front fender
    objof(b)
    wr=Prop('wr');cast_wheel(wr,R,.06,.04,ALU,5,.09,seg=40);disc(wr,.075,.05,STEEL);o=objof(wr,rear);o.name='wheel_rear'
    st=Prop('steer')
    for s_ in (-1,1):st.tube((s_*.07,0,0),(s_*.07,.08,-.28),.014,SILV);st.tube((s_*.07,.0,.0),(s_*.07,.0,.08),.012,SILV)
    st.tube((0,-.0,.0),(0,-.05,.3),.026,SC)     # steering column
    st.box(0,.0,.36,.34,.12,.12,SC,.04,seg=3)    # handlebar cover
    st.box(0,-.05,.45,.2,.08,.06,BLACK,.02)
    for s_ in (-1,1):
        st.tube((s_*.14,0,.36),(s_*.33,-.04,.4),.013,CHROME);st.tube((s_*.3,-.04,.4),(s_*.38,.05,.4),.0175,BLACK,seg=10)
        st.tube((s_*.3,-.02,.42),(s_*.28,.06,.43),.005,CHROME,seg=4)
        st.tube((s_*.22,-.03,.42),(s_*.26,-.05,.62),.006,BLACK,seg=4);st.sphere((s_*.26,-.05,.63),.05,PLAS,seg=10,sc=(1,.3,.7))
    st.sphere((0,.07,.27),.12,SC,seg=14,sc=(1.1,.7,1.0));st.box(0,.15,.27,.15,.02,.13,LAMP,.01)
    st.box(0,.0,.2,.3,.05,.2,SC,.03)
    o_st=objof(st,(0,.4,.4));o_st.name='steering'
    wf=Prop('wf');cast_wheel(wf,R,.055,.04,ALU,5,.08,seg=40);disc(wf,.08,.045,STEEL);o=objof(wf,front,o_st);o.name='wheel_front'
    fd=Prop('fender');fd.box(0,.0,.0,.14,.34,.015,SC,.006) if False else fd.torus((0,0,0),R+.012,.01,SC,axis='x',seg=24,tseg=4);objof(fd,front,o_st)
    empty('seat',(0,-.25,.62));empty('grip_l',(-.34,.36,.82));empty('grip_r',(.34,.36,.82));empty('peg_l',(-.15,.12,.2));empty('peg_r',(.15,.12,.2))
    finish('moto-scooter.glb',[])
for fn in (city,racer,moto,scooter):fn()
