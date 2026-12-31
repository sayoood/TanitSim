"""Semitrailers for the traffic of the large map, build 0.120. All shapes are our own.
   blender -b --factory-startup --python tools/rigs120.py -- <out folder> [kind,kind]
Five kinds: curtain, reefer, tank, box (container on a chassis), tipper. Metres, front +Y, origin on the road below the king pin.
Each file holds three levels: near_*, mid_*, far_*. Materials: body (colours in the vertices), alu, skin (company print, u along
the vehicle as one reads it, v from the floor to the roof), lamp, paint (container, coloured by the program).
*_axle_*: one axle with both wheels around the origin, placed and turned by the program."""
import bpy,sys,math,random,os
from mathutils import Vector
pi=math.pi
AX=(-6.39,-7.70,-9.01);REAR=-12.10;FRONT=1.30;HALF=1.275;FLOOR=1.20;TOP=4.0;WR=.525
class M:
    """Collects faces per material: positions, colour, uv."""
    def __init__(s):s.v={}
    def face(s,mat,pts,col=(.5,.5,.5),uv=None,smooth=False):
        s.v.setdefault(mat,[]).append(([Vector(p) for p in pts],col,uv,smooth))
    def box(s,mat,x0,x1,y0,y1,z0,z1,col=(.5,.5,.5),skip=''):
        x0,x1=min(x0,x1),max(x0,x1);y0,y1=min(y0,y1),max(y0,y1)
        P=[(x,y,z) for x in(x0,x1) for y in(y0,y1) for z in(z0,z1)]
        for k,f in {'l':(0,1,3,2),'r':(4,6,7,5),'b':(0,4,5,1),'f':(2,3,7,6),'u':(1,5,7,3),'d':(0,2,6,4)}.items():
            if k not in skip:s.face(mat,[P[i] for i in f],col)
    def tube(s,mat,a,b,r,n=10,col=(.5,.5,.5),caps=True):
        a,b=Vector(a),Vector(b);d=(b-a).normalized();u=d.orthogonal().normalized();w=d.cross(u);T=[2*pi*i/n for i in range(n)]
        A=[a+(u*math.cos(t)+w*math.sin(t))*r for t in T];B=[b+(u*math.cos(t)+w*math.sin(t))*r for t in T]
        for i in range(n):s.face(mat,[A[i],A[(i+1)%n],B[(i+1)%n],B[i]],col,smooth=True)
        if caps:s.face(mat,A[::-1],col);s.face(mat,B,col)
    def lathe(s,mat,c,prof,n,col,side=1):
        """prof: [(x outward, radius)] around the wheel axis through c."""
        R=[[Vector((c[0]+side*x,c[1]+r*math.cos(2*pi*i/n),c[2]+r*math.sin(2*pi*i/n))) for i in range(n)] for x,r in prof]
        for p,q in zip(R,R[1:]):
            for i in range(n):f=[p[i],p[(i+1)%n],q[(i+1)%n],q[i]];s.face(mat,f if side>0 else f[::-1],col,smooth=True)
BLACK=(.018,.018,.019);DARK=(.045,.046,.050);STEEL=(.13,.135,.14);ZINC=(.36,.37,.38);WHITE=(.70,.70,.68);RUB=(.020,.020,.020);LIGHT=(.60,.61,.62)
def wheel(m,x,q,side):
    n=[14,20,32][q];c=(x,0,0);w=.385
    tyre=[(-w/2,WR*.60),(-w/2+.004,WR*.80),(-w/2+.03,WR*.955),(-w/2+.06,WR),(w/2-.06,WR),(w/2-.03,WR*.955),(w/2-.004,WR*.80),(w/2-.012,WR*.585)]
    m.lathe('body',c,tyre if q else tyre[::2]+[tyre[-1]],n,RUB,side)
    if q:m.lathe('alu',c,[(w/2-.012,WR*.585),(w/2-.030,WR*.565),(w/2-.115,WR*.545),(w/2-.150,WR*.40),(w/2-.120,WR*.30),(w/2-.060,WR*.26),(w/2-.055,.001)],n,ZINC,side)
    else:m.lathe('alu',c,[(w/2-.012,WR*.585),(w/2-.12,WR*.45),(w/2-.09,.001)],n,ZINC,side)
    if q==2:
        for i in range(10):
            a=2*pi*i/10;p=Vector((x+side*(w/2-.126),math.cos(a)*WR*.475,math.sin(a)*WR*.475));u=Vector((0,-math.sin(a),math.cos(a)));r=Vector((0,math.cos(a),math.sin(a)))
            E=[p+u*.034*math.cos(t)+r*.024*math.sin(t) for t in[2*pi*k/8 for k in range(8)]];m.face('body',E if side>0 else E[::-1],(.006,.006,.006))
            a+=pi/10;b=Vector((x+side*(w/2-.134),math.cos(a)*WR*.335,math.sin(a)*WR*.335));m.tube('alu',b,b+Vector((side*.045,0,0)),.015,6,STEEL)
def axle(q):
    m=M()
    for s in(-1,1):wheel(m,s*1.03,q,s)
    if q:m.tube('body',(-.85,0,0),(.85,0,0),.075,8,BLACK)
    return m
def chassis(m,q):
    rear,front=REAR,FRONT
    for s in(-1,1):
        x0,x1=(s*.58,s*.72) if s>0 else (s*.72,s*.58)
        m.box('body',x0,x1,-1.6,front-.25,1.04,1.17,DARK);m.box('body',x0,x1,rear+.15,-2.3,.80,1.17,DARK);m.box('body',x0,x1,-2.3,-1.6,1.04,1.17,DARK)
        m.face('body',[(x0,-1.6,1.04),(x0,-2.3,.80),(x1,-2.3,.80),(x1,-1.6,1.04)],DARK)
        for x in(x0,x1):f=[(x,-1.6,1.04),(x,-2.3,1.04),(x,-2.3,.80)];m.face('body',f if x==x0 else f[::-1],DARK)
        if q:
            m.box('body',s*.80-.07,s*.80+.07,-2.62,-2.48,.42,1.17,ZINC);m.box('body',s*.80-.045,s*.80+.045,-2.60,-2.50,.24,.5,ZINC);m.box('body',s*.80-.14,s*.80+.14,-2.68,-2.42,.20,.24,ZINC)
        for y in AX:
            n=[4,7,12][q];r=WR+.075;A=[(math.cos(t)*r+y,math.sin(t)*r+WR) for t in[pi*.10+pi*.80*i/n for i in range(n+1)]]
            for (ya,za),(yb,zb) in zip(A,A[1:]):
                xa,xb=min(s*.83,s*1.25),max(s*.83,s*1.25);f=[(xa,ya,za),(xb,ya,za),(xb,yb,zb),(xa,yb,zb)];m.face('body',f,BLACK,smooth=True)
                if q:m.face('body',[(x,y_,z-.006) for x,y_,z in f][::-1],BLACK,smooth=True);e=[(s*1.25,ya,za),(s*1.25,yb,zb),(s*1.25,yb,zb-.03),(s*1.25,ya,za-.03)];m.face('body',e if s<0 else e[::-1],BLACK)
        for z in(.52,.86):m.box('alu',s*1.235-.015,s*1.235+.015,-5.62,-2.95,z,z+.12,(.62,.63,.64))
        if q:
            for y in(-3.2,-4.3,-5.4):m.box('body',s*1.20-.02,s*1.20+.02,y-.03,y+.03,.50,1.17,DARK)
        if s>0:m.box('body',.74,1.17,-5.35,-3.35,.50,1.10,STEEL)
        else:m.tube('body',(-.90,-3.6,.80),(-.90,-5.1,.80),.21,[8,12,18][q],BLACK)
        if q:m.box('body',s*1.05-.19,s*1.05+.19,rear+.14,rear+.16,.28,.80,BLACK)
    if q:
        for i in range(12):y=front-.6-i*(front-.6-rear-.4)/11;m.box('body',-.6,.6,y-.05,y+.05,1.03,1.15,DARK)
        m.box('body',-.55,.55,-.45,.55,1.10,1.16,STEEL)
    m.box('body',-1.22,1.22,rear+.02,rear+.14,.46,.60,ZINC);m.box('body',-1.27,1.27,rear+.0,rear+.10,.98,1.18,BLACK)
    for s in(-1,1):
        m.box('body',s*.60,s*1.20,rear-.045,rear+.0,.70,.88,BLACK);m.box('body',s*.80-.03,s*.80+.03,rear+.0,rear+.05,.60,.98,BLACK);n=[6,10,18][q]
        for x,c in((1.10,(1.,.30,.02)),(.95,(.9,.02,.015)),(.80,(.9,.02,.015)),(.67,(.8,.8,.76))):
            C=[(s*x+math.cos(t)*.062,rear-.052,.79+math.sin(t)*.062) for t in[2*pi*i/n for i in range(n)]];m.face('lamp',C,c)
        if q:
            for i in range(5):y=-1.0-i*2.45;m.box('lamp',s*1.262-.006,s*1.262+.006,y-.05,y+.05,1.11,1.145,(1.,.35,.03))
    m.box('body',-.26,.26,rear-.012,rear,.98,1.095,(.72,.72,.70))
def tape(m,a,b,w,col,out):
    """Contour tape: pieces of half a metre with small gaps, along a line on the skin."""
    a,b,out=Vector(a),Vector(b),Vector(out);L=(b-a).length;n=max(1,round(L/.55));d=(b-a)/n;u=(b-a).normalized();up=out.cross(u)*w/2
    for i in range(n):p=a+d*i+u*.02+out*.004;r=a+d*(i+1)-u*.02+out*.004;m.face('body',[p-up,r-up,r+up,p+up],col)
def tapes(m,col=(.78,.78,.74),z=None):
    for s in(-1,1):
        A,B=(s*1.287,REAR+.1,z),(s*1.287,FRONT-.1,z);tape(m,*((A,B) if s>0 else (B,A)),.05,col,(s,0,0))
def doors(m,q,z0,z1,col=WHITE):
    y=REAR;m.face('body',[(-HALF,y,z0),(HALF,y,z0),(HALF,y,z1),(-HALF,y,z1)],col)
    for a,b,c,d in((-HALF,-HALF+.07,z0,z1),(HALF-.07,HALF,z0,z1),(-HALF,HALF,z1-.09,z1),(-HALF,HALF,z0,z0+.06),(-.018,.018,z0,z1)):m.box('alu',a,b,y-.022,y,c,d,LIGHT,skip='f')
    if not q:return
    for x in(-.92,-.36,.36,.92):
        m.tube('alu',(x,y-.045,z0+.03),(x,y-.045,z1-.05),.017,[6,6,10][q],ZINC,False)
        if q==2:
            for z in(z0+.10,z0+.75,z1-.8,z1-.12):m.box('alu',x-.045,x+.045,y-.055,y,z-.02,z+.02,ZINC,skip='f')
            m.box('alu',x-.02 if x<0 else x-.30,x+.30 if x<0 else x+.02,y-.075,y-.055,z0+.40,z0+.435,ZINC)
    for s in(-1,1):
        for z in(z0+.25,(z0+z1)/2,z1-.25):m.box('alu',s*1.17,s*1.29,y-.03,y,z-.035,z+.035,ZINC)
    r=(.62,.02,.015);o=(0,-1,0);Y=y-.024
    tape(m,(-1.2,Y,z0+.09),(1.2,Y,z0+.09),.05,r,o);tape(m,(-1.2,Y,z1-.13),(1.2,Y,z1-.13),.05,r,o);tape(m,(-1.17,Y,z0+.12),(-1.17,Y,z1-.16),.05,r,o);tape(m,(1.17,Y,z0+.12),(1.17,Y,z1-.16),.05,r,o)
def skin(m,q,z0,z1,wave=0):
    R=random.Random(5);y0,y1=REAR,FRONT
    nx,nz=((1,1),(24,4),(88,8))[q] if wave else (1,1);ph=[R.random()*6 for _ in range(6)]
    def bulge(y,v):
        f=min(v,1-v)*2
        return wave*(.45*math.sin(y*10.2+ph[0])+.35*math.sin(y*4.1+ph[1]+v*2.2)+.35*math.sin(y*1.3+ph[2]+v*3))*f**.5-wave*.8*(abs(math.sin(y*pi/.62))**24)*(1-v)-wave*1.6*(1-f)**6
    for s in(-1,1):
        p=lambda i,j:Vector((s*(HALF+(bulge(y0+(y1-y0)*i/nx,j/nz) if wave and q else 0)),y0+(y1-y0)*i/nx,z0+(z1-z0)*j/nz))
        for i in range(nx):
            for j in range(nz):
                K=((i,j),(i+1,j),(i+1,j+1),(i,j+1));Q=[p(*k) for k in K];U=[(a/nx,b/nz) for a,b in K]
                # One reads from the left: on the right side of the vehicle from its rear to its front.
                if s>0:m.face('skin',Q,(1,1,1),U,True)
                else:m.face('skin',Q[::-1],(1,1,1),[(1-a,b) for a,b in U][::-1],True)
def roof(m,z,col=WHITE):
    y0,y1=REAR,FRONT;m.face('body',[(-HALF+.04,y0,z+.02),(HALF-.04,y0,z+.02),(HALF-.04,y1,z+.02),(-HALF+.04,y1,z+.02)],col)
    for s in(-1,1):f=[(s*HALF,y0,z-.05),(s*HALF,y1,z-.05),(s*(HALF-.04),y1,z+.02),(s*(HALF-.04),y0,z+.02)];m.face('alu',f if s>0 else f[::-1],LIGHT)
def hull(m,col=WHITE):
    m.face('body',[(HALF,FRONT,FLOOR-.02),(-HALF,FRONT,FLOOR-.02),(-HALF,FRONT,TOP),(HALF,FRONT,TOP)],col)
    m.face('body',[(-HALF,REAR,FLOOR-.03),(-HALF,FRONT,FLOOR-.03),(HALF,FRONT,FLOOR-.03),(HALF,REAR,FLOOR-.03)],DARK)
def curtain(q):
    m=M();chassis(m,q);skin(m,q,FLOOR+.10,TOP-.06,.014);roof(m,TOP-.03);doors(m,q,FLOOR,TOP-.02);hull(m)
    for s in(-1,1):
        m.box('alu',s*1.255,s*1.285,REAR,FRONT,FLOOR-.04,FLOOR+.10,LIGHT)
        for y in(REAR+.04,FRONT-.05):m.box('alu',s*1.24,s*1.288,y-.05,y+.05,FLOOR,TOP-.03,LIGHT)
        if q==2:
            y=REAR+.45
            while y<FRONT-.3:m.box('body',s*1.283,s*1.293,y-.022,y+.022,FLOOR-.05,FLOOR+.30,(.03,.03,.032));m.box('alu',s*1.29,s*1.305,y-.03,y+.03,FLOOR+.02,FLOOR+.10,ZINC);y+=.62
    if q:tapes(m,z=FLOOR+.03)
    return m
def reefer(q):
    c=(.74,.74,.73);m=M();chassis(m,q);skin(m,q,FLOOR+.12,TOP-.05);roof(m,TOP-.02);doors(m,q,FLOOR,TOP-.02,c);hull(m,c)
    for s in(-1,1):m.box('alu',s*1.255,s*1.285,REAR,FRONT,FLOOR-.04,FLOOR+.12,(.62,.63,.64))
    m.box('body',-1.0,1.0,FRONT,FRONT+.30,2.35,3.92,(.66,.66,.65))
    if q:
        tapes(m,z=FLOOR+.05);m.box('body',-.86,.86,FRONT+.30,FRONT+.315,3.15,3.80,BLACK);n=9 if q==2 else 4
        for i in range(n):z=3.2+i*.55/(n-1);m.box('body',-.84,.84,FRONT+.315,FRONT+.335,z,z+.022,DARK)
        m.box('body',-.86,.86,FRONT+.30,FRONT+.31,2.42,3.08,(.60,.60,.59))
    return m
def tank(q):
    m=M();chassis(m,q);n=[10,20,40][q];a,b,zc=1.24,.98,2.42;L=[(FRONT-.02,.001),(FRONT-.10,.55),(FRONT-.22,.80),(FRONT-.42,.94),(FRONT-.75,1.),(REAR+.75,1.),(REAR+.42,.94),(REAR+.22,.80),(REAR+.10,.55),(REAR+.02,.001)]
    if not q:L=[L[0],L[2],L[4],L[5],L[7],L[9]]
    if q==2:L=L[:5]+[(y,k) for i in range(7) for y,k in((FRONT-.9-i*1.70,1.),(FRONT-.905-i*1.70,1.022),(FRONT-.965-i*1.70,1.022),(FRONT-.97-i*1.70,1.)) if y>REAR+.8]+L[5:]
    P=[[Vector((math.cos(t)*a*k,y,zc+math.sin(t)*b*k)) for t in[2*pi*i/n for i in range(n)]] for y,k in L]
    for p,r in zip(P,P[1:]):
        for i in range(n):m.face('alu',[p[i],r[i],r[(i+1)%n],p[(i+1)%n]][::-1],(.66,.67,.68),smooth=True)
    for y in(-1.2,-6.0,-9.4):m.box('body',-.75,.75,y-.10,y+.10,1.15,1.62,DARK)
    m.box('alu',-.36,.36,REAR+1.0,FRONT-.9,3.40,3.45,(.45,.46,.47))
    if q:
        for y in(-.9,-3.6,-6.3,-9.0):m.tube('alu',(0,y,3.35),(0,y,3.56),.23,14,(.62,.63,.64))
        for s in(-1,1):
            m.tube('alu',(s*.42,REAR+1.0,3.86),(s*.42,FRONT-.9,3.86),.018,6,ZINC);m.tube('alu',(s*.20,REAR-.02,.95),(s*.20,REAR+.62,3.42),.018,6,ZINC)
            for i in range(8):y=REAR+1.0+i*(FRONT-1.9-REAR)/7;m.tube('alu',(s*.42,y,3.40),(s*.42,y,3.86),.014,6,ZINC)
        for i in range(9):f=i/8;m.tube('alu',(-.20,REAR-.02+.64*f,.95+2.47*f),(.20,REAR-.02+.64*f,.95+2.47*f),.012,6,ZINC)
        m.box('body',-1.05,-.65,REAR-.06,REAR-.045,.98,1.28,(.85,.24,.01));m.box('body',.72,1.18,-5.3,-3.5,.50,1.08,(.55,.56,.57))
    return m
def fold(m,q,p0,p1,z0,z1,out,col):
    """Wall of a container between two points, seen from outside from left to right: folds of 36 mm depth."""
    p0,p1,out=Vector(p0),Vector(p1),Vector(out);d=p1-p0;L=d.length;u=d/L;S=[(0,0)]
    if q==2:
        n=round(L/.278);w=L/n
        for i in range(n):a=i*w;S+=[(a+w*.25,0),(a+w*.38,-.036),(a+w*.76,-.036),(a+w*.89,0)]
    S+=[(L,0)];Q=[p0+u*a+out*b for a,b in S]
    for a,b in zip(Q,Q[1:]):m.face('body',[(a.x,a.y,z0),(b.x,b.y,z0),(b.x,b.y,z1),(a.x,a.y,z1)],col)
def container(q):
    m=M();chassis(m,q);C=(.80,.80,.80);y0,y1,z0,z1=REAR+.02,REAR+.02+12.19,1.20,4.05;w=1.219;k=M()
    fold(k,q,(w-.02,y0+.1,0),(w-.02,y1-.1,0),z0+.16,z1-.11,(1,0,0),C);fold(k,q,(-w+.02,y1-.1,0),(-w+.02,y0+.1,0),z0+.16,z1-.11,(-1,0,0),C);fold(k,q,(w-.1,y1-.03,0),(-w+.1,y1-.03,0),z0+.16,z1-.11,(0,1,0),C)
    for x0,x1,a,b in((-w,-w+.12,y0,y0+.12),(w-.12,w,y0,y0+.12),(-w,-w+.12,y1-.12,y1),(w-.12,w,y1-.12,y1)):
        k.box('body',x0,x1,a,b,z0,z1,C)
        if q==2:
            for z in(z0-.002,z1-.118):m.box('body',x0-.004,x1+.004,a-.004,b+.004,z,z+.12,STEEL)
    for z,h in((z0,.16),(z1-.11,.11)):
        for s in(-1,1):k.box('body',s*w,s*(w-.06),y0,y1,z,z+h,C)
        k.box('body',-w,w,y1-.06,y1,z,z+h,C);k.box('body',-w,w,y0,y0+.06,z,z+h,C)
    k.face('body',[(-w,y0,z1-.01),(w,y0,z1-.01),(w,y1,z1-.01),(-w,y1,z1-.01)],C);k.face('body',[(-w,y0+.03,z0),(w,y0+.03,z0),(w,y0+.03,z1),(-w,y0+.03,z1)],C)
    if q:
        for x in(-.85,-.33,.33,.85):
            m.tube('alu',(x,y0-.01,z0+.05),(x,y0-.01,z1-.05),.017,8,ZINC,False)
            if q==2:
                for z in(z0+.2,z0+1.,z1-.9,z1-.2):m.box('alu',x-.04,x+.04,y0-.02,y0+.03,z-.02,z+.02,ZINC)
        for z in(z0+.55,z0+1.25,z0+1.95):k.box('body',-1.05,-.03,y0,y0+.03,z,z+.05,C);k.box('body',.03,1.05,y0,y0+.03,z,z+.05,C)
        tape(m,(-1.1,y0-.01,z0+.09),(1.1,y0-.01,z0+.09),.05,(.62,.02,.015),(0,-1,0))
    m.v['paint']=k.v['body'];return m
def tipper(q):
    m=M();chassis(m,q);C=(.30,.31,.32);S=[(1.27,3.25),(1.27,2.05),(1.05,1.55),(.55,1.24),(-.55,1.24),(-1.05,1.55),(-1.27,2.05),(-1.27,3.25)];y0,y1=REAR+.05,FRONT-1.6;soil=(.20,.15,.11)
    for (xa,za),(xb,zb) in zip(S,S[1:]):
        m.face('alu',[(xa,y0,za),(xa,y1,za),(xb,y1,zb),(xb,y0,zb)],C,smooth=False);m.face('body',[(xa*.985,y0,za+.012),(xb*.985,y0,zb+.012),(xb*.985,y1,zb+.012),(xa*.985,y1,za+.012)],soil)
    for y,f in((y0,-1),(y1,1)):P=[(x,y,z) for x,z in S];m.face('alu',P[::f],C);m.face('body',[(x*.98,y-f*.02,z) for x,z in S][::-f],soil)
    for s in(-1,1):m.box('alu',s*1.24,s*1.30,y0,y1,3.20,3.32,(.50,.51,.52))
    n=[4,10,26][q];R=random.Random(3);H=[[2.95+.36*math.sin(pi*(i+.5)/(n+1))*(1-(2*j/6-1)**2)+R.random()*.05 for j in range(7)] for i in range(n+1)]
    pt=lambda a,b:(-1.24+2.48*b/6,y0+.03+(y1-y0-.06)*a/n,H[a][b] if 0<b<6 else 2.93)
    for i in range(n):
        for j in range(6):g=.22+.05*R.random();m.face('body',[pt(i,j),pt(i,j+1),pt(i+1,j+1),pt(i+1,j)],(g,g*.92,g*.80),smooth=True)
    if q:
        for i in range(9):
            y=y0+.4+i*(y1-y0-.8)/8
            for s in(-1,1):m.box('alu',s*1.27,s*1.31,y-.05,y+.05,2.05,3.2,C)
        m.tube('alu',(0,y1+.35,1.18),(0,y1+.12,3.1),.11,14,ZINC);tape(m,(-1.2,y0-.005,1.98),(1.2,y0-.005,1.98),.05,(.62,.02,.015),(0,-1,0))
    return m
def realise(m,name,mats):
    out=[]
    for mat,F in m.v.items():
        idx={};V=[];faces=[];cols=[];uvs=[];sm=[]
        for pts,c,uv,s in F:
            f=[]
            for p in pts:
                k=(round(p.x,4),round(p.y,4),round(p.z,4)) if s else None;i=idx.get(k) if s else None
                if i is None:
                    i=len(V);V.append(p)
                    if s:idx[k]=i
                f.append(i)
            g=[a for n,a in enumerate(f) if a not in f[:n]]
            if len(g)<3:continue
            faces.append(g);cols.append(c);uvs.append(uv);sm.append(s)
        me=bpy.data.meshes.new(name+mat);me.from_pydata(V,[],faces);col=me.color_attributes.new('Color','FLOAT_COLOR','CORNER');uvl=me.uv_layers.new(name='UVMap') if mat=='skin' else None
        for pl,c,uv,s in zip(me.polygons,cols,uvs,sm):
            pl.use_smooth=s
            for n,l in enumerate(pl.loop_indices):
                col.data[l].color=(*c,1)
                if uvl and uv:uvl.data[l].uv=uv[n]
        o=bpy.data.objects.new(name+mat,me);me.materials.append(mats[mat]);bpy.context.scene.collection.objects.link(o);out.append(o)
    return out
def materials():
    R={}
    for n,r,me in(('body',.62,0),('alu',.34,.85),('skin',.52,0),('lamp',.25,0),('paint',.5,0)):
        a=bpy.data.materials.new(n);a.use_nodes=True;b=a.node_tree.nodes['Principled BSDF'];b.inputs['Roughness'].default_value=r;b.inputs['Metallic'].default_value=me
        v=a.node_tree.nodes.new('ShaderNodeVertexColor');v.layer_name='Color';a.node_tree.links.new(v.outputs['Color'],b.inputs['Base Color']);R[n]=a
    return R
def shade(objs,strength=.85,rays=24,reach=1.7):
    """Light from the sky and the road that reaches each corner, multiplied into the colours. Rays by hand: quick, and it needs no render engine."""
    from mathutils.bvhtree import BVHTree
    V=[];F=[]
    for o in objs:
        n=len(V);V+=[v.co for v in o.data.vertices];F+=[[n+i for i in p.vertices] for p in o.data.polygons]
    n=len(V);V+=[Vector(p) for p in((-30,-30,0),(30,-30,0),(30,30,0),(-30,30,0))];F.append([n,n+1,n+2,n+3]);tree=BVHTree.FromPolygons(V,F);R=random.Random(1);D=[]
    while len(D)<rays:
        d=Vector((R.gauss(0,1),R.gauss(0,1),R.gauss(0,1)))
        if d.length>1e-3:D.append(d.normalized())
    for o in objs:
        if 'lamp' in o.name:continue
        me=o.data;col=me.color_attributes['Color'].data;memo={}
        for p in me.polygons:
            N=p.normal;c=p.center
            for l in p.loop_indices:
                v=me.vertices[me.loops[l].vertex_index].co;k=(round(v.x,2),round(v.y,2),round(v.z,2),round(N.x,1),round(N.y,1),round(N.z,1));a=memo.get(k)
                if a is None:
                    q=v+(c-v)*.06+N*.012;t=0;w=0
                    for d in D:
                        e=d+N
                        if e.length<1e-3:continue
                        e.normalize();h=tree.ray_cast(q,e,reach);w+=1;t+=1 if h[0] is None else min(1,h[3]/reach)*.8
                    a=memo[k]=t/max(w,1)
                b=1-strength*(1-a);x=col[l].color;col[l].color=(x[0]*b,x[1]*b,x[2]*b,1)
KINDS={'curtain':curtain,'reefer':reefer,'tank':tank,'box':container,'tipper':tipper}
if __name__=='__main__':
    a=sys.argv[sys.argv.index('--')+1:];out=a[0]
    for name in (a[1].split(',') if len(a)>1 else KINDS):
        bpy.ops.wm.read_factory_settings(use_empty=True);mats=materials();total=[]
        for q,pre in((2,'near_'),(1,'mid_'),(0,'far_')):
            O=realise(KINDS[name](q),pre,mats)
            if q:shade(O,rays=28 if q==2 else 16)
            A=realise(axle(q),pre+'axle_',mats);total.append(sum(len(p.vertices)-2 for o in O for p in o.data.polygons)+3*sum(len(p.vertices)-2 for o in A for p in o.data.polygons))
        f=f'{out}/trailer-{name}.glb';bpy.ops.export_scene.gltf(filepath=f,export_format='GLB',export_vertex_color='MATERIAL',export_yup=True,export_normals=True)
        print('TRAILER',name,'triangles near/mid/far',total,os.path.getsize(f)//1024,'KB',flush=True)
