"""Composite photographed CC0 leaves into branch sprays.

Eight layers of 1.15 m by 1.15 m, twig base at the bottom centre:
 0,1 linden (ambientCG Leaf001)      2,3 chestnut and plane (Poly Haven island_tree_02)
 4   ash (Poly Haven jacaranda_tree) 5   fir bough (Poly Haven fir_tree_01)
 6,7 the same twig structure without leaves, for winter
foliage.png     albedo and coverage, layers stacked top to bottom
foliage-n.jpg   normal x, normal y, one random number per leaf
bark.jpg        plane tree and rough grey-brown bark (Poly Haven bark_platanus, bark_brown_02)
usage: python -I foliage110.py <folder with the source images> <public folder>
"""
import sys,os
import numpy as np
from PIL import Image,ImageDraw,ImageFilter
src,out=sys.argv[1:3]
SIZE=768;Q=1536;METRE=Q/1.15
lin=lambda a:np.where(a<=.04045,a/12.92,((a+.055)/1.055)**2.4)
gam=lambda a:np.where(a<=.0031308,a*12.92,1.055*np.clip(a,0,None)**(1/2.4)-.055)
def load(d,a,n,box):
    x0,y0,x1,y1=box
    im=lambda f,m:Image.open(os.path.join(src,f)).convert(m)
    D=im(d,'RGB');W=D.width;c=tuple(int(v*W) for v in (x0,y0,x1,y1))
    rgb=lin(np.asarray(D.crop(c),np.float32)/255)
    al=np.asarray(im(a,'L').resize(D.size).crop(c),np.float32)/255
    al=np.clip((al-.35)/.4,0,1)
    if n:
        nn=np.asarray(im(n,'RGB').resize(D.size).crop(c),np.float32)/127.5-1
    else:nn=np.zeros_like(rgb);nn[...,2]=1
    return rgb,al,nn
def tone(rgb,al,target,keep):
    """Set the mean reflectance. Keep the measured variation inside a leaf."""
    m=al>.6;mean=rgb[m].mean(0);lum=rgb@[.2126,.7152,.0722]
    rel=lum/max(1e-4,(mean@[.2126,.7152,.0722]))
    own=rgb/np.maximum(mean,1e-4)
    return np.clip(np.asarray(target)*(rel[...,None]*(1-keep)+own*keep),0,1)
class Canvas:
    def __init__(s):
        s.rgb=np.zeros((Q,Q,3),np.float32);s.a=np.zeros((Q,Q),np.float32)
        s.n=np.zeros((Q,Q,3),np.float32);s.n[...,2]=1;s.id=np.full((Q,Q),.5,np.float32)
    def shade(s,mask,off,k):
        """Contact shadow of the next leaf on everything already below it."""
        soft=np.asarray(Image.fromarray((mask*255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(9)),np.float32)/255
        soft=np.roll(soft,off,(0,1));s.rgb*=1-k*soft[...,None]
    def put(s,leaf,x,y,phi,length,tilt,roll,gain,ident,stem=1.):
        rgb,al,nn=leaf;h,w=al.shape
        # Leaf axis up in the source, stem at the bottom centre.
        k=length*METRE/h
        ct,st=np.cos(tilt),np.sin(tilt);cr,sr=np.cos(roll),np.sin(roll);cp,sp=np.cos(phi),np.sin(phi)
        Rx=np.array([[1,0,0],[0,ct,-st],[0,st,ct]]);Ry=np.array([[cr,0,sr],[0,1,0],[-sr,0,cr]]);Rz=np.array([[cp,sp,0],[-sp,cp,0],[0,0,1]])
        R=Rz@Rx@Ry
        # u right, v up in leaf space to canvas x right, y up
        M=R[:2,:2]*k
        corners=np.array([[-w/2,0],[w/2,0],[-w/2,h],[w/2,h]])@M.T
        lo=np.floor(corners.min(0)).astype(int)-2;hi=np.ceil(corners.max(0)).astype(int)+2
        W,H=hi-lo
        if W<3 or H<3 or abs(np.linalg.det(M))<k*k*.05:return
        ox,oy=int(round(x))+lo[0],int(round(Q-y))-hi[1]
        inv=np.linalg.inv(M)
        # output pixel (i,j) -> canvas offset (i+lo0, hi1-j) -> leaf (u,v) -> source (u+w/2, h-v)
        a,b=inv[0,0],-inv[0,1];c=inv[0,0]*lo[0]+inv[0,1]*hi[1]+w/2
        d,e=-inv[1,0],inv[1,1];f=h-(inv[1,0]*lo[0]+inv[1,1]*hi[1])
        step=max(1,1/k)
        def warp(ch):
            im=Image.fromarray(ch.astype(np.float32),'F')
            if step>1.6:
                q=int(step);im=im.reduce(q);co=(a/q,b/q,c/q,d/q,e/q,f/q)
            else:co=(a,b,c,d,e,f)
            return np.asarray(im.transform((int(W),int(H)),Image.AFFINE,co,Image.BILINEAR))
        A=np.clip(warp(al),0,1)
        x0,y0,x1,y1=max(0,ox),max(0,oy),min(Q,ox+W),min(Q,oy+H)
        if x1<=x0 or y1<=y0:return
        win=(slice(y0-oy,y1-oy),slice(x0-ox,x1-ox));dst=(slice(y0,y1),slice(x0,x1))
        A=A[win];C=np.stack([warp(rgb[...,i]*al)[win] for i in range(3)],-1)/np.maximum(A,.02)[...,None]
        N=np.stack([warp(nn[...,i])[win] for i in range(3)],-1)@R.T
        N*=np.where(N[...,2:]<0,-1,1);N/=np.maximum(1e-3,np.linalg.norm(N,axis=-1,keepdims=True))
        pad=26;px0,py0,px1,py1=max(0,x0-pad),max(0,y0-pad),min(Q,x1+pad),min(Q,y1+pad)
        m=np.zeros((py1-py0,px1-px0),np.float32);m[y0-py0:y1-py0,x0-px0:x1-px0]=A
        soft=np.asarray(Image.fromarray((m*255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(8)),np.float32)/255
        s.rgb[py0:py1,px0:px1]*=1-.30*soft[...,None]
        A3=A[...,None]
        s.rgb[dst]=s.rgb[dst]*(1-A3)+C*gain*A3;s.n[dst]=s.n[dst]*(1-A3)+N*A3
        s.id[dst]=s.id[dst]*(1-A)+ident*A;s.a[dst]=np.maximum(s.a[dst],A)
    def twig(s,pts,widths,color,rng):
        """Tapered round shoot with bark noise."""
        im=Image.new('L',(Q,Q));d=ImageDraw.Draw(im)
        for (p,q),(r0,r1) in zip(zip(pts,pts[1:]),zip(widths,widths[1:])):
            n=max(2,int(np.hypot(*(np.subtract(q,p)))/2))
            for t in np.linspace(0,1,n):
                x,y=np.add(p,np.subtract(q,p)*t);r=(r0+(r1-r0)*t)*METRE
                d.ellipse((x-r,Q-y-r,x+r,Q-y+r),fill=255)
        m=np.asarray(im,np.float32)/255
        soft=np.asarray(im.filter(ImageFilter.GaussianBlur(2.2)),np.float32)/255
        g=(.55+.65*soft**2)*(.86+.28*rng.random((Q//8,Q//8)).repeat(8,0).repeat(8,1))
        A=m[...,None];s.rgb=s.rgb*(1-A)+np.asarray(color)*g[...,None]*A
        s.n=s.n*(1-A)+np.array([0,0,1])*A;s.id=s.id*(1-m)+.02*m;s.a=np.maximum(s.a,m)
def skeleton(rng,shoots,spread,fine):
    """One main shoot with alternate side shoots. Points in canvas pixels, y up."""
    base=np.array([Q/2,0.]);main=[base];a=0.
    n=11
    for i in range(n):
        a+=rng.normal(0,.075)-.10*a;main.append(main[-1]+Q*.074*np.array([np.sin(a),np.cos(a)]))
    lines=[(main,np.linspace(.0046,.0012,len(main)),0)]
    for j in range(shoots):
        t=.10+.86*(j+rng.random()*.5)/shoots;i=int(t*n);p=main[i]+(main[i+1]-main[i])*(t*n-i)
        side=1 if j%2 else -1;ang=side*(spread+rng.normal(0,.14))*(1-.25*t);L=Q*(.47-.33*t)*(.8+.35*rng.random())
        pts=[p];m=6
        for k in range(m):
            ang+=rng.normal(0,.09)-side*.055;pts.append(pts[-1]+L/m*np.array([np.sin(ang),np.cos(ang)]))
        lines.append((pts,np.linspace(.0024,.0007,m+1),1))
        for k in range(fine):
            u=.22+.7*(k+rng.random()*.6)/fine;ii=min(m-1,int(u*m));pp=pts[ii]+(pts[ii+1]-pts[ii])*(u*m-ii)
            an=ang+(1 if k%2 else -1)*(.72+rng.normal(0,.17));l=L*(.36-.16*u)*(.7+.6*rng.random());q=[pp]
            for _ in range(4):
                an+=rng.normal(0,.12);q.append(q[-1]+l/4*np.array([np.sin(an),np.cos(an)]))
            lines.append((q,np.linspace(.0013,.0004,5),2))
    return lines
def along(lines,gap,rng,first=.1):
    for pts,_,order in lines:
        pts=np.array(pts);seg=np.linalg.norm(np.diff(pts,axis=0),axis=1);cum=np.concatenate([[0],np.cumsum(seg)])
        s=gap*(.3+rng.random()) if order else cum[-1]*first;side=1
        while s<cum[-1]:
            i=np.searchsorted(cum,s)-1;t=(s-cum[i])/seg[i];d=(pts[i+1]-pts[i])/seg[i]
            yield pts[i]+(pts[i+1]-pts[i])*t,np.arctan2(d[0],d[1]),side,s/cum[-1],order
            side=-side;s+=gap*(.7+.6*rng.random())
        d=(pts[-1]-pts[-2])/seg[-1];yield pts[-1],np.arctan2(d[0],d[1]),0,1.,order
def broad(seed,leaves,length,gap,bark,shoots=11,spread=.92,fine=4,groups=1,droop=.18):
    rng=np.random.default_rng(seed);c=Canvas();lines=skeleton(rng,shoots,spread,fine)
    for pts,w,o in lines:c.twig(pts,w,bark,rng)
    places=[p for p in along(lines,gap*METRE,rng)];rng.shuffle(places)
    n=len(places)
    for j,(p,ang,side,t,order) in enumerate(places):
        depth=j/n
        ident=.08+.9*rng.random();gain=(.50+.62*depth)*(.84+.32*rng.random())
        for g in range(groups):
            fan=(g-(groups-1)/2)*.62 if groups>1 else 0
            phi=ang+side*(.95+rng.normal(0,.27))+fan+rng.normal(0,.12)
            size=length*(1-.18*t)*(.72+.5*rng.random())*(1-.25*abs(fan))
            L=leaves[rng.integers(len(leaves))]
            q=p+np.array([np.sin(phi),np.cos(phi)])*.010*METRE
            c.put(L,q[0],q[1],phi,size,rng.normal(droop,.52),rng.normal(0,.60),gain*(1+.08*rng.normal()),np.clip(ident+.02*rng.normal(),.06,1))
    return c
def attached(leaf):
    """Keep only what is connected to the stem at the bottom centre."""
    r,a,n=leaf;m=a>.2;seed=np.zeros_like(m);h,w=m.shape;seed[int(h*.55):,int(w*.35):int(w*.65)]=True;seed&=m
    for _ in range(900):
        g=seed.copy()
        for dy,dx in ((0,1),(1,0),(0,-1),(-1,0),(0,2),(2,0),(0,-2),(-2,0)):g|=np.roll(seed,(dy,dx),(0,1))
        g&=m
        if (g==seed).all():break
        seed=g
    return r,a*np.clip(box(seed.astype(np.float32),2)*4,0,1),n
def bare(seed,bark,shoots,spread,fine):
    rng=np.random.default_rng(seed);c=Canvas();lines=skeleton(rng,shoots,spread,fine)
    extra=[]
    for pts,w,o in lines:
        if o!=2:continue
        for k in range(2):
            i=1+k;d=np.subtract(pts[i+1],pts[i]);a=np.arctan2(*d)+(1 if k else -1)*(.7+rng.normal(0,.2));l=np.hypot(*d)*2.1
            extra.append(([pts[i],pts[i]+l*.5*np.array([np.sin(a),np.cos(a)]),pts[i]+l*np.array([np.sin(a+.1),np.cos(a+.1)])],[.0007,.0005,.0003],3))
    for pts,w,o in lines+extra:c.twig(pts,np.maximum(np.array(w)*1.7,.0011),bark,rng)
    return c
def fir(seed,twigs):
    rng=np.random.default_rng(seed);c=Canvas();lines=skeleton(rng,15,.84,3)
    for pts,w,o in lines:c.twig(pts,w,(.055,.040,.026),rng)
    places=list(along(lines,.052*METRE,rng,.03));rng.shuffle(places)
    for j,(p,ang,side,t,order) in enumerate(places):
        gain=(.55+.55*j/len(places))*(.85+.3*rng.random())
        c.put(twigs[rng.integers(len(twigs))],p[0],p[1],ang+side*.55+rng.normal(0,.16),.21*(1-.3*t)*(.75+.45*rng.random()),rng.normal(.1,.3),rng.normal(0,.4),gain,.3+.6*rng.random())
    return c
def box(z,r):
    """Mean over a square window from the summed-area table."""
    q=np.pad(z.astype(np.float64),((r+1,r),(r+1,r)),mode='edge').cumsum(0).cumsum(1);n=2*r+1
    return ((q[n:,n:]-q[:-n,n:]-q[n:,:-n]+q[:-n,:-n])/n**2).astype(np.float32)
def finish(c):
    """Dilate colour below the transparent texels, then reduce."""
    rgb,a=c.rgb*c.a[...,None],c.a.copy();fill=rgb.copy();w=a.copy()
    for r in (2,5,12,30,70):
        f=lambda z:box(z,r)
        bw=f(a);bc=np.stack([f(rgb[...,i]) for i in range(3)],-1);miss=(w<.02)&(bw>.003)
        fill[miss]=bc[miss]/bw[miss][...,None];w[miss]=1
    solid=c.a>.02;fill[solid]=c.rgb[solid]
    if (w<.02).any():fill[w<.02]=rgb[a>.5].mean(0)
    red=lambda z:np.array(Image.fromarray(z.astype(np.float32),'F').resize((SIZE,SIZE),Image.BOX))
    A=red(c.a);C=np.stack([red(fill[...,i]) for i in range(3)],-1);N=np.stack([red(c.n[...,i]) for i in range(3)],-1);I=red(c.id)
    A[:,:3]=A[:,-3:]=0;A[:2]=0;A[-1:]=0
    rgba=np.dstack([gam(C),A]);norm=np.dstack([N[...,0]*.5+.5,N[...,1]*.5+.5,I])
    return (np.clip(rgba,0,1)*255+.5).astype(np.uint8),(np.clip(norm,0,1)*255+.5).astype(np.uint8)
island=lambda *b:load('island_tree_02-d.jpg','island_tree_02-a.jpg','island_tree_02-n.jpg',b)
lin1=[load('L1/Leaf001_1K-JPG_Color.jpg','L1/Leaf001_1K-JPG_Opacity.jpg','L1/Leaf001_1K-JPG_NormalGL.jpg',b) for b in [(.03,.08,.48,.88),(.53,.08,.98,.88)]]
isl=[island(*b) for b in [(.005,.015,.15,.41),(.155,.015,.35,.40),(.35,.015,.485,.37),(.505,.015,.655,.37),(.685,.015,.83,.42),(.01,.61,.19,.99),(.21,.57,.37,1.),(.41,.60,.575,.99)]]
linden=[(tone(r,a,(.047,.081,.021),.35),a,n) for r,a,n in lin1]
chest=[(tone(r,a,(.040,.061,.019),.30),a,n) for r,a,n in isl]
def turned(box,ang):
    """Rotate a frond so that its stem points down."""
    r,a,n=load('jacaranda_tree-d.jpg','jacaranda_tree-a.jpg','jacaranda_tree-n.jpg',box)
    rot=lambda z:np.asarray(Image.fromarray(z.astype(np.float32),'F').rotate(ang,expand=True,resample=Image.BILINEAR))
    A=rot(a);C=np.stack([rot(r[...,i]) for i in range(3)],-1);N=np.stack([rot(n[...,i]) for i in range(3)],-1)
    t=np.radians(ang);N=np.stack([N[...,0]*np.cos(t)-N[...,1]*np.sin(t),N[...,0]*np.sin(t)+N[...,1]*np.cos(t),N[...,2]],-1);N[...,2][A<.01]=1
    return C,A,N
ash=[(tone(r,a,(.050,.078,.024),.35),a,n) for r,a,n in [turned((.16,.02,.99,.47),90),turned((.22,.59,1.,.99),-90)]]
firs=[(tone(r,a,(.021,.036,.016),.35),a,n) for r,a,n in [attached(load('fir-d.jpg','fir-a.jpg',None,b)) for b in [(.19,.04,.44,.31),(.64,.04,.95,.37),(.30,.38,.66,.80),(.62,.45,.97,.84)]]]
bark=(.092,.074,.055)
jobs=[lambda:broad(11,linden,.100,.025,bark,14,1.08,5),lambda:broad(12,linden,.092,.029,bark,12,1.15,5),
 lambda:broad(21,chest,.150,.070,bark,10,1.12,3,5,.1),lambda:broad(22,linden+chest,.140,.040,bark,12,1.12,5,1,.25),
 lambda:broad(31,ash,.27,.092,bark,9,.9,2,1,.1),lambda:fir(41,firs),
 lambda:bare(51,(.066,.055,.044),12,.82,5),lambda:bare(52,(.062,.052,.043),10,1.0,5)]
def layer(i):return finish(jobs[i]())
# Pale flakes separate the plane tree from the ridged bark of the others.
def rind(f,target,contrast,sat):
    a=lin(np.asarray(Image.open(os.path.join(src,f)).convert('RGB').resize((1024,1024)),np.float32)/255)
    y=a@[.2126,.7152,.0722];rel=(y/box(y,120))**contrast;own=a/np.maximum(y,1e-4)[...,None];own/=own.mean((0,1))
    return np.clip(np.asarray(target)*rel[...,None]*(1-sat+sat*own),0,1)
if __name__=='__main__':
    from concurrent.futures import ProcessPoolExecutor
    with ProcessPoolExecutor() as pool:C,N=zip(*pool.map(layer,range(len(jobs))))
    for i,c in enumerate(C):print(i,'coverage %.3f'%((c[...,3]>110).mean()),'mean',(lin(c[...,:3]/255.)[c[...,3]>200].mean(0)).round(3))
    Image.fromarray(np.vstack(C),'RGBA').save(os.path.join(out,'foliage.png'),optimize=True)
    Image.fromarray(np.vstack(N),'RGB').save(os.path.join(out,'foliage-n.jpg'),quality=88)
    B=np.vstack([rind('../tex/bark/bark_platanus-diff.jpg',(.150,.132,.100),1.55,.7),rind('../tex/bark/bark_brown_02-diff.jpg',(.105,.090,.070),1.1,.45)])
    Image.fromarray((gam(B)*255+.5).astype(np.uint8)).save(os.path.join(out,'bark.jpg'),quality=86)
