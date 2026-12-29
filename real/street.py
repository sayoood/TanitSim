"""Clean ground of a filmed street, for everybody who does not look through the lens of the film (src/real-street.js draws it).
The ground picture made from the film (ground.py, carpet.py) is a patchwork: 3 cm per dot, smeared behind cars, without kerbs. Seen from a new place that shows at once. Here the
road map (a plan in road coordinates, read from the filmed top view) becomes one surface: carriageway, raised kerb stones, paths, grass, islands, covers. Every edge between two
materials is an edge of the mesh. Lines, arrows and letters are kept as distances to their outline (5 cm per dot), so they stay sharp however near the eye comes.
Height, tone, light and weather rule come from the film.
python street.py <clip folder with scene.json, ground.bin, houses.bin> <plan.json> <roads.json (roads.mjs)> <flat picture prefix> <out folder> [ox oz [signs.json (findsigns.py)]]"""
import sys,os,json,struct,zlib,math,numpy as np,cv2,contourpy
from PIL import Image
from scipy.ndimage import gaussian_filter,distance_transform_edt,map_coordinates
from scipy.interpolate import PchipInterpolator
from scipy.spatial import cKDTree,Delaunay
Image.MAX_IMAGE_PIXELS=None
D=.05; TILE,RIM=512,8; PAINT,EDGE,LANE=.25,2.,2.
GRASS,ROAD,PATH,YARD,PAVE,RED,ISLE,IRON,KERB,FACE,WALL=range(11)
def smooth(a,b,x): t=np.clip((x-a)/(b-a),0,1); return t*t*(3-2*t)
def bodies(F):
    raw=open(F+'houses.bin','rb').read(); l=struct.unpack_from('<I',raw,4)[0]; h=json.loads(raw[8:8+l]); at=8+l; at+=(4-at%4)%4; n=h['corners']; o={}
    for k,t,w in (('pos','<f4',3),('uv','<f4',3),('turn','i1',4),('aim','i1',4),('light','u1',4),('card','<f4',2),('rule','<u4',1),('index','<u4',0),('tone','u1',4)):
        q=n*w if w else h['triangles']*3; o[k]=np.frombuffer(raw,t,q,at).reshape(-1,w or 3); at+=o[k].nbytes; at+=(4-at%4)%4
    return h,o
class Roads:
    def __init__(s,R,plan):
        s.R={str(r['k']):r for r in R}; s.at={}
        for k,r in s.R.items():
            q=r['stations']; u=np.array([a['u'] for a in q]); s.at[k]=(u,np.array([a['x'] for a in q]),np.array([a['z'] for a in q]),np.unwrap([a['h'] for a in q]))
    def pose(s,k,u,t):
        U,X,Z,H=s.at[str(k)]; u=np.asarray(u,float); t=np.asarray(t,float); c=np.clip(u,U[0],U[-1]); x,z,h=np.interp(c,U,X),np.interp(c,U,Z),np.interp(c,U,H); d=u-c
        return np.stack([x-t*np.cos(h)+d*np.sin(h),z-t*np.sin(h)-d*np.cos(h)],-1),h
    def point(s,p): # [x,z] of the world or [[road,s,t]]
        if isinstance(p[0],list): return s.pose(p[0][0],p[0][1],p[0][2])[0]
        return np.array(p,float)
def spline(P,step=.1):
    """Smooth curve through points, parameter: length."""
    P=np.asarray(P,float); keep=np.r_[True,np.linalg.norm(np.diff(P,axis=0),axis=1)>1e-6]; P=P[keep]; l=np.r_[0,np.cumsum(np.linalg.norm(np.diff(P,axis=0),axis=1))]
    if len(P)<3: u=np.arange(0,l[-1]+step*.5,step); return np.stack([np.interp(u,l,P[:,k]) for k in(0,1)],1)
    # Catmull-Rom with real lengths: no overshoot at short pieces
    T=np.zeros_like(P); T[1:-1]=((P[1:-1]-P[:-2])/(l[1:-1]-l[:-2])[:,None]*(l[2:]-l[1:-1])[:,None]+(P[2:]-P[1:-1])/(l[2:]-l[1:-1])[:,None]*(l[1:-1]-l[:-2])[:,None])/(l[2:]-l[:-2])[:,None]; T[0]=(P[1]-P[0])/(l[1]-l[0]); T[-1]=(P[-1]-P[-2])/(l[-1]-l[-2])
    u=np.linspace(0,l[-1],max(2,int(l[-1]/step)+1)); i=np.clip(np.searchsorted(l,u,side='right')-1,0,len(P)-2); h=l[i+1]-l[i]; t=((u-l[i])/h)[:,None]; h=h[:,None]
    return (2*t**3-3*t**2+1)*P[i]+(t**3-2*t**2+t)*h*T[i]+(-2*t**3+3*t**2)*P[i+1]+(t**3-t**2)*h*T[i+1]
def ribbon(C,w):
    d=np.gradient(C,axis=0); d/=np.linalg.norm(d,axis=1)[:,None]+1e-9; n=np.stack([-d[:,1],d[:,0]],1)*w/2; return np.r_[C+n,(C-n)[::-1]]
class Map:
    def __init__(s,ox,oz,W,H): s.o=np.array([ox,oz]); s.W,s.H=W,H
    def px(s,P): return (np.asarray(P)-s.o)/D-.5
    def fill(s,mask,P,v=1): cv2.fillPoly(mask,[np.round(s.px(P)*16).astype(np.int32)],v,cv2.LINE_8,4); return mask
    def look(s,A,P,order=1): q=s.px(P); return map_coordinates(A,[q[:,1],q[:,0]],order=order,mode='nearest')
def signed(m):
    """Distance to the edge of a mask in metres (inside positive), without the steps of the dots."""
    a=cv2.distanceTransform(m.astype(np.uint8),cv2.DIST_L2,5); b=cv2.distanceTransform((m==0).astype(np.uint8),cv2.DIST_L2,5); return cv2.GaussianBlur((np.where(m>0,a-.5,.5-b)*D).astype(np.float32),(0,0),2.4)
# ---- shapes of the markings, driving direction = +y, metres
def arrow(kind):
    """The arrows of the German rules for towns, 5 m long."""
    if kind=='straight': return [np.array([[-.10,-2.5],[.10,-2.5],[.10,.3],[.33,.3],[0,2.5],[-.33,.3],[-.10,.3]])]
    if kind in('left','right'):
        a=np.array([[-.13,0],[.13,0],[.13,3.55],[.06,4.05],[-.10,4.38],[-.30,4.5],[-.30,5.5],[-.68,4.1],[-.30,2.8],[-.30,3.85],[-.18,3.72],[-.13,3.5]])-[0,2.75]; 
        if kind=='right': a=a*[-1,1]
        return [a]
def letters(t):
    """BUS, 1.6 m high strokes, as polygons (x across, y along)."""
    out=[]; s=.14; H=1.6; W=.62
    def bar(x0,y0,x1,y1): out.append(np.array([[x0,y0],[x1,y0],[x1,y1],[x0,y1]],float))
    def B(o):
        bar(o,0,o+s,H)
        for y in(0,H/2-s/2,H-s): bar(o,y,o+W-.1,y+s)
        for a,b in((.02,H/2-.02),(H/2+.02,H-.02)): bar(o+W-s,a+.07,o+W,b-.07)
    def U(o): bar(o,.08,o+s,H); bar(o+W-s,.08,o+W,H); bar(o+.05,0,o+W-.05,s)
    def S(o): bar(o,0,o+W-.06,s); bar(o+.03,H/2-s/2,o+W-.03,H/2+s/2); bar(o+.06,H-s,o+W,H); bar(o,H/2,o+s,H-.07); bar(o+W-s,.07,o+W,H/2)
    x=-1.09
    for c in t: {'B':B,'U':U,'S':S}[c](x); x+=.78
    return out
def turned(S,at,h,k=1.):
    """h: driving direction in degrees, 0 = north, clockwise."""
    a=math.radians(h); f=np.array([math.sin(a),-math.cos(a)]); r=np.array([math.cos(a),math.sin(a)]); return [np.asarray(at)+p[:,:1]*r*k+p[:,1:]*f for p in S]
def polydist(P,x,z):
    """Signed distance to a polygon, inside positive."""
    d=np.full(x.shape,1e9); ins=np.zeros(x.shape,bool); n=len(P)
    for i in range(n):
        a,b=P[i],P[(i+1)%n]; e=b-a; w0,w1=x-a[0],z-a[1]; t=np.clip((w0*e[0]+w1*e[1])/max(e@e,1e-12),0,1); d=np.minimum(d,(w0-t*e[0])**2+(w1-t*e[1])**2)
        c=(a[1]>z)!=(b[1]>z); 
        if a[1]!=b[1]: ins^=c&(x<(b[0]-a[0])*(z-a[1])/(b[1]-a[1])+a[0])
    return np.where(ins,1,-1)*np.sqrt(d)
def main():
    F,plan,roads,flat,out=sys.argv[1]+'/',json.load(open(sys.argv[2])),json.load(open(sys.argv[3])),sys.argv[4],sys.argv[5]+'/'; ox,oz=map(float,sys.argv[6:8])
    R=Roads(roads,plan); im=np.array(Image.open(flat+'.png')); H,W=im.shape[:2]; M=Map(ox,oz,W,H); scene=json.load(open(F+'scene.json',encoding='utf8')); g=scene['ground']; raw=np.fromfile(F+'ground.bin',np.uint8); nh=g['nx']*g['ny']; land0=raw[:nh*2].view('<i2').reshape(g['ny'],g['nx']).astype(np.float32)/500; kinds=raw[nh*2:].copy()
    def land(P,A=land0): u=(P[:,0]-g['x0'])/g['step']; v=(-P[:,1]-g['y0'])/g['step']; return map_coordinates(A,[v,u],order=1,mode='nearest')
    # ---- areas
    road=np.zeros((H,W),np.uint8); lim={}
    for k,q in plan['roads'].items():
        a,b=q['s']; u=np.arange(a,b+.01,.25); f=lambda c,u: PchipInterpolator(*np.array(c,float).T,extrapolate=True)(np.clip(u,c[0][0],c[-1][0])); ul=np.arange(*(q.get('left_s') or q['s']),.25)
        L=R.pose(k,u,f(q['left'],u))[0]; X=R.pose(k,u,f(q['right'],u))[0]; M.fill(road,np.r_[L,X[::-1]]); lim[k]=(lambda c,f=f:lambda u:f(c,u))(q['left']),(lambda c,f=f:lambda u:f(c,u))(q['right'])
    closed=lambda P: spline(np.r_[P,P[:1]],.1)[:-1]
    for P in plan['road']: M.fill(road,np.array(P,float))
    for q in plan.get('mouth',[]): M.fill(road,R.pose(q['road'],*np.array(q['poly'],float).T)[0])
    r=int(1.0/D); ker=cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(2*r+1,2*r+1)); road=cv2.morphologyEx(road,cv2.MORPH_CLOSE,ker); road=cv2.morphologyEx(road,cv2.MORPH_OPEN,ker); round_=lambda m,s: (cv2.GaussianBlur(m*255,(0,0),s/D)>127).astype(np.uint8); road=round_(road,.65)
    isle=np.zeros_like(road)
    for P in plan['island']: M.fill(isle,closed(np.array(P,float)))
    for k,a,b,t,w in plan.get('island_road',[]): u=np.linspace(0,2*np.pi,60,endpoint=False); M.fill(isle,R.pose(k,(a+b)/2+np.sign(np.cos(u))*((b-a)/2-w)+w*np.cos(u),t+w*np.sin(u))[0])
    road[isle>0]=0; red=np.zeros_like(road)
    for P in plan['red']: M.fill(red,np.array(P,float))
    red&=road; sr=signed(road)
    path=np.zeros_like(road)
    for q in plan['path']:
        if 'area' in q: M.fill(path,np.array(q['area'],float))
        elif 'line' in q: M.fill(path,ribbon(spline([R.point(p) for p in q['line']]),q['w']))
        else: u=np.arange(q['s'][0],q['s'][1]+.01,.25); lo,hi=lim[str(q['road'])]; e=hi if q['t'][0]<0 else lo; t0=e(u)+(.3 if q['t'][0]<0 else -.3); M.fill(path,np.r_[R.pose(q['road'],u,t0)[0],R.pose(q['road'],u,t0*0+q['t'][1])[0][::-1]])
    path=round_(path|road,.4)&(1-road)
    if plan.get('walk'): path[(sr>-plan['walk'])&(sr<=0)]=1
    # what lies further out was grass or paved already in the old ground: by colour, without small pieces
    lab=cv2.GaussianBlur(im,(0,0),9).astype(np.float32); green=lab[...,1]-(lab[...,0]+lab[...,2])/2; bright=lab.mean(-1); k3=cv2.GaussianBlur(np.abs(im.astype(np.float32).mean(-1)-bright),(0,0),9)
    hard=((green<plan.get('green',6))&(k3<plan.get('busy',9))).astype(np.uint8); r=int(.7/D); ker=cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(2*r+1,2*r+1)); hard=cv2.morphologyEx(cv2.morphologyEx(hard,cv2.MORPH_OPEN,ker),cv2.MORPH_CLOSE,ker); n,lb,st,_=cv2.connectedComponentsWithStats(hard); big=np.r_[False,st[1:,4]*D*D>18]; hard=big[lb].astype(np.uint8)
    if plan.get('near') is not None: hard[sr>-plan['near']]=0   # beside the road only the plan speaks
    for P in plan.get('soft',[]): M.fill(hard,np.array(P,float),0)
    brown=(lab[...,0]-lab[...,2]>plan.get('brown',9))&(hard>0); cls=np.zeros_like(road); cls[hard>0]=YARD; cls[brown]=PAVE; cls[path>0]=PATH; cls[isle>0]=ISLE; cls[road>0]=ROAD; cls[red>0]=RED
    print('areas m2',{k:int((cls==v).sum()*D*D) for k,v in dict(grass=0,road=ROAD,path=PATH,yard=YARD,pave=PAVE,red=RED,isle=ISLE).items()})
    # ---- lines and arrows as polygons
    polys=[]; grey=cv2.GaussianBlur(im.astype(np.float32).mean(-1),(0,0),1.2)
    for q in plan['lines']:
        if q.get('skip'): continue
        if 'road' in q:
            a,b=q['s']; u=np.arange(a,b,.1); t=PchipInterpolator(*np.array(q['t'],float).T)(np.clip(u,q['t'][0][0],q['t'][-1][0]))
            if q.get('fit'): # the line where the film shows it: brightest place across, smooth along
                o=np.arange(-q['fit'],q['fit']+.01,.02); G=np.stack([M.look(grey,R.pose(q['road'],u,t+d)[0]) for d in o],1); G-=np.median(G,1,keepdims=True); w=np.clip(G-12,0,None)**2; s=w.sum(1); c=(w*o).sum(1)/np.maximum(s,1e-6); ok=(s>2000)&(M.look(cls.astype(np.float32),R.pose(q['road'],u,t)[0],0)==ROAD); from_=gaussian_filter(np.where(ok,c,0.),25); k=gaussian_filter(ok.astype(float),25); t=t+np.where(k>.05,from_/np.maximum(k,.05),0)*np.clip(k*4,0,1); print(' line',q['road'],q['s'],'fitted',round(ok.mean(),2),'shift',np.abs(from_).max().round(2))
            C=R.pose(q['road'],u,t)[0]
        else: C=spline(np.array(q['line'],float),.05)
        l=np.r_[0,np.cumsum(np.linalg.norm(np.diff(C,axis=0),axis=1))]; at=lambda v: np.stack([np.interp(v,l,C[:,0]),np.interp(v,l,C[:,1])],1); cut=[]
        if 'dash' in q: on,off,p=q['dash']; s=p; 
        if 'dash' in q:
            while s<l[-1]-.3*on: cut.append((s,min(s+on,l[-1]))); s+=on+off
        else: cut=[(a,min(a+6.,l[-1])) for a in np.arange(0,l[-1],6.)]
        for a,b in cut:
            m=max(2,int((b-a)/.75)+1); P=at(np.linspace(a,b,m)); 
            if q.get('until') and P[-1][0]>q['until']: continue
            d=np.gradient(at(np.linspace(a,b,m)),axis=0) if m>2 else np.repeat((P[-1]-P[0])[None],2,0); d/=np.linalg.norm(d,axis=1)[:,None]+1e-9; n=np.stack([-d[:,1],d[:,0]],1)*q['w']/2; polys.append(np.r_[P+n,(P-n)[::-1]])
    for q in plan['arrows']:
        if 'road' in q: (p,h)=R.pose(q['road'],q['s'],q['t']); h=math.degrees(float(h))+(180 if q.get('back') else 0)
        else: p,h=q['at'],q['h']
        polys+=turned(arrow(q['k']),p,h)
    for k,s,t,back in plan['bus']: p,h=R.pose(k,s,t); polys+=turned(letters('BUS'),p,math.degrees(float(h))+(180 if back else 0),1.0)
    paint=np.full((H,W),-PAINT,np.float32)
    for P in polys:
        a=np.floor(M.px(P.min(0)-PAINT)).astype(int); b=np.ceil(M.px(P.max(0)+PAINT)).astype(int)+1; a=np.clip(a,0,[W,H]); b=np.clip(b,0,[W,H])
        if (b<=a).any(): continue
        x=ox+(np.arange(a[0],b[0])+.5)*D; z=oz+(np.arange(a[1],b[1])+.5)*D; X,Z=np.meshgrid(x,z); s=slice(a[1],b[1]),slice(a[0],b[0]); paint[s]=np.maximum(paint[s],polydist(P,X,Z))
    paint=np.where(sr>.02,paint,-PAINT)
    # ---- distance to the middle of the next lane, for the tracks of the wheels
    mid=np.ones_like(road)
    for r in roads:
        for i in range(12):
            P=[]
            for q in r['stations']:
                w=[a for a in q['rows'] if a[1]=='driving']
                if i<len(w): t=(w[i][2]+w[i][3])/2; P.append([q['x']-t*math.cos(q['h']),q['z']-t*math.sin(q['h'])])
            if len(P)>1: cv2.polylines(mid,[np.round(M.px(P)*16).astype(np.int32)],False,0,1,cv2.LINE_8,4)
    lane=np.minimum(cv2.GaussianBlur(cv2.distanceTransform(mid,cv2.DIST_L2,5)*D,(0,0),2),LANE)
    # ---- mesh: points on every edge, then between them
    pts=[]; prio=[]; have=[]
    def add(P,least):
        nonlocal have
        P=np.asarray(P); 
        if not len(P): return
        if have:
            d,_=cKDTree(np.concatenate(have)).query(P,distance_upper_bound=least); P=P[~np.isfinite(d)]
        if len(P):
            t=cKDTree(P); kill=set(); 
            for i,j in sorted(t.query_pairs(least*.7)): 
                if i not in kill: kill.add(j)
            P=np.delete(P,sorted(kill),0) if kill else P; have.append(P)
    def contour(A,v,step):
        o=[]; q=2 # every second dot is enough: the field is smooth
        for c in contourpy.contour_generator(z=A[::q,::q]).lines(v):
            P=c*q*D+[ox+.5*D,oz+.5*D]; l=np.r_[0,np.cumsum(np.linalg.norm(np.diff(P,axis=0),axis=1))]
            if l[-1]<.8: continue
            u=np.linspace(0,l[-1],max(4,int(l[-1]/step)+1)); o.append(np.stack([np.interp(u,l,P[:,0]),np.interp(u,l,P[:,1])],1)[:-1 if np.allclose(P[0],P[-1]) else None])
        return o
    edge=contour(sr,0,.22); back=contour(sr,-.15,.22); 
    for P in edge: add(P,.1)
    for P in back: add(P,.11)
    covers=[list(c) for c in plan['covers']]+[[*R.pose(k,s,t)[0],.34] for k,s,t in plan.get('covers_road',[])]
    for x,z,r in covers: u=np.arange(0,2*np.pi,np.pi/10); add(np.stack([x+r*np.cos(u),z+r*np.sin(u)],1),.04); cv2.circle(cls,tuple(np.round(M.px([x,z])*16).astype(int)),int(r/D*16),int(IRON),-1,cv2.LINE_8,4)
    s_red=signed(red); s_path=signed(((path>0)|(road>0)|(isle>0)).astype(np.uint8)); s_hard=signed(((hard>0)|(path>0)|(road>0)|(isle>0)).astype(np.uint8)); s_brown=signed(brown.astype(np.uint8))
    near=lambda P: M.look(sr,P)
    for A,need in ((s_red,lambda P: near(P)>.05),(s_path,lambda P: near(P)<-.27),(s_hard,lambda P: near(P)<-.3),(s_brown,lambda P: near(P)<-.3)):
        for P in contour(A,0,.25 if A is s_red else .3): add(P[need(P)],.12)
    # between: every metre beside the road, wider further out
    x0,x1,z0,z1=ox+.3,ox+W*D-.3,oz+.3,oz+H*D-.3
    for step,lo,hi in ((1.,-4,99),(2.,-14,-4),(5.,-999,-14)):
        X,Z=np.meshgrid(np.arange(x0,x1,step),np.arange(z0,z1,step*.866)); X[1::2]+=step/2; P=np.stack([X.ravel(),Z.ravel()],1); P=P[(P[:,0]<x1)]; d=near(P); add(P[(d>=lo)&(d<hi)],.24 if step==1 else step*.35)
    rim=np.r_[[[x,z] for x in np.arange(x0,x1,4) for z in(z0,z1)],[[x,z] for z in np.arange(z0,z1,4) for x in(x0,x1)]]; add(rim,.3)
    P=np.concatenate(have); tri=Delaunay(P).simplices; c=P[tri].mean(1); a=P[tri]; area=(a[:,1,0]-a[:,0,0])*(a[:,2,1]-a[:,0,1])-(a[:,1,1]-a[:,0,1])*(a[:,2,0]-a[:,0,0]); tri=np.where(area[:,None]>0,tri[:,[0,2,1]],tri); ok=np.abs(area)>1e-5; tri,c=tri[ok],c[ok] # seen from above
    q=np.clip(np.round(M.px(c)).astype(int),0,[W-1,H-1]); K=cls[q[:,1],q[:,0]].astype(int); d=M.look(sr,c); K=np.where((K!=IRON)&(d>0)&(K!=RED),ROAD,K); K=np.where((K==RED)&(M.look(s_red,c)<=0),ROAD,K); K=np.where((K!=IRON)&(d<=0)&(d>-.15),KERB,K); fix=(d<=-.15)&((K==ROAD)|(K==RED)); K[fix]=np.where(M.look(s_path,c[fix])>0,PATH,GRASS); K=np.where((K==GRASS)&(M.look(s_path,c)>0)&(d<-.15),PATH,K)
    # ---- height: the road as measured; what lies beside it one kerb higher
    low=np.zeros(len(P)); 
    for x,z,r in plan.get('low',[]): low=np.maximum(low,1-smooth(r*.7,r*1.15,np.hypot(P[:,0]-x,P[:,1]-z)))
    if plan.get('walk'): yard=signed(cv2.dilate(hard,np.ones((9,9),np.uint8))); low=np.maximum(low,smooth(-2.6,-1.6,M.look(yard,P)))
    low=gaussian_filter(np.zeros(1),1)[0]+low; step=plan['kerb']*(1-.8*low); dist=-near(P)
    idx=distance_transform_edt(sr[::4,::4]<=0,return_distances=False,return_indices=True); q=np.clip((M.px(P)/4).astype(int),0,[idx.shape[2]-1,idx.shape[1]-1]); foot=np.stack([ox+(idx[1][q[:,1],q[:,0]]*4+.5)*D,oz+(idx[0][q[:,1],q[:,0]]*4+.5)*D],1); foot=np.where((dist>0)[:,None],foot,P)
    soft=gaussian_filter(land0,1.2); ze=land(foot,soft)
    # beside kerbs and islands the measured height already climbs: there the road takes the height of the free road next to it
    gx=g['x0']+np.arange(g['nx'])*g['step']; gz=-(g['y0']+np.arange(g['ny'])*g['step']); GX,GZ=np.meshgrid(gx,gz); gs=near(np.stack([GX.ravel(),GZ.ravel()],1)).reshape(GX.shape); w_=np.clip((gs-.45)/.3,0,1).astype(np.float32); near_=gaussian_filter(land0*w_,1.6)/np.maximum(gaussian_filter(w_,1.6),1e-4); far_=gaussian_filter(land0*w_,4)/np.maximum(gaussian_filter(w_,4),1e-5); even=np.where(gaussian_filter(w_,1.6)>.04,near_,np.where(gaussian_filter(w_,4)>1e-3,far_,soft)); k_=1-smooth(.5,1.5,np.abs(gs)); landR=np.where(gs>-1.2,land0*(1-k_)+even*k_,land0).astype(np.float32); zr=land(P,landR); ze=land(foot,landR)
    isle_=M.look(isle.astype(np.float32),P)>.5; hi=ze+step+.02*np.clip(dist,0,3); wb=smooth(.9,3.6,dist); up=np.where(isle_,land(P,landR)+step,hi*(1-wb)+np.maximum(zr,np.where(dist<6,hi-.25,-99))*wb); up=np.where(dist<=0.02,zr+step,up)
    # ---- corners: one set per material, so that every edge stays an edge
    raisedK=lambda k: ~np.isin(k,(ROAD,RED,IRON)); ironUp=(K==IRON)&(d<0); Kc=np.repeat(K[:,None],3,1).ravel(); hiC=raisedK(Kc)|np.repeat(ironUp[:,None],3,1).ravel(); key=tri.ravel().astype(np.int64)*32+Kc*2+hiC; un,inv=np.unique(key,return_inverse=True); vi=(un//32).astype(int); vk=(un%32//2).astype(int); vh=(un%2).astype(bool); V=np.c_[P[vi,0],np.where(vh,up[vi],zr[vi]),P[vi,1]]; T=inv.reshape(-1,3)
    # length along the kerb, for its stones
    along=np.zeros(len(P)); e_all=np.concatenate(edge) if edge else np.zeros((0,2)); l_all=np.concatenate([np.r_[0,np.cumsum(np.linalg.norm(np.diff(p,axis=0),axis=1))] for p in edge]); d_,j_=cKDTree(e_all).query(P,distance_upper_bound=.4); on=np.isfinite(d_); along[on]=l_all[j_[on]]
    # faces of the kerb stones: where a road triangle meets a stone
    E={}; F_=[]
    for f,(t,k) in enumerate(zip(tri,K)):
        for i in range(3):
            a,b=int(t[i]),int(t[(i+1)%3]); 
            if (b,a) in E:
                o=E.pop((b,a)); lo,hi_=(f,o) if not raisedK(K[f]) and raisedK(K[o]) else (o,f) if raisedK(K[f]) and not raisedK(K[o]) else (None,None)
                if lo is not None and not ironUp[lo]: F_.append((a,b) if lo==o else (b,a))
            else: E[(a,b)]=f
    n0=len(V); FV=[]; FT=[]; FI=[]
    for a,b in F_: # a -> b as the raised triangle runs
        i=n0+len(FV); FV+=[[P[a,0],zr[a]-.03,P[a,1]],[P[b,0],zr[b]-.03,P[b,1]],[P[b,0],up[b],P[b,1]],[P[a,0],up[a],P[a,1]]]; FI+=[a,b,b,a]; FT+=[[i,i+1,i+2],[i,i+2,i+3]]
    FV=np.array(FV); vi=np.r_[vi,FI].astype(int); vk=np.r_[vk,np.full(len(FV),FACE)]; V=np.r_[V,FV]; T=np.r_[T,np.array(FT)]
    # ---- turn of the surface
    A=V[T]; N=np.cross(A[:,1]-A[:,0],A[:,2]-A[:,0]); Nv=np.zeros_like(V)
    for i in range(3): np.add.at(Nv,T[:,i],N)
    Nv/=np.linalg.norm(Nv,axis=1)[:,None]+1e-12; print('kerb faces look up/side',np.abs(Nv[vk==FACE,1]).mean().round(3),'ground normals up',Nv[vk!=FACE,1].min().round(2)); assert np.median(Nv[vk!=FACE,1])>.9
    # ---- tone of the film: mean colour near by, only from the same material, without paint
    tone=np.zeros((len(V),3)); small=im[::4,::4].astype(np.float32); cs=cls[::4,::4]; pa=paint[::4,::4]; film=np.zeros(cs.shape,np.uint8); eg=scene['ego']; cv2.polylines(film,[np.round((np.c_[eg['x'],eg['z']]-[ox,oz])/(4*D)).astype(np.int32)],False,1,int(24/(4*D))); mean={}
    for k,to in ((ROAD,(ROAD,IRON)),(PATH,(PATH,)),(GRASS,(GRASS,)),(YARD,(YARD,)),(PAVE,(PAVE,)),(RED,(RED,)),(ISLE,(ISLE,))):
        m=(cs==k)&(pa<-.12); 
        if not m.any(): continue
        src=m&(film>0) if (m&(film>0)).sum()>400 else m; med=np.median(small[src],0); mean[k]=med; w=m.astype(np.float32); sg=(6,) if k==ROAD else (10,); lo=np.stack([cv2.GaussianBlur(small[...,i]*w,(0,0),sg[0]) for i in range(3)],-1)/(cv2.GaussianBlur(w,(0,0),sg[0])[...,None]+1e-3); far=np.stack([cv2.GaussianBlur(small[...,i]*w,(0,0),45) for i in range(3)],-1)/(cv2.GaussianBlur(w,(0,0),45)[...,None]+1e-3)
        # the structure of some metres stays, jumps between pictures of the film (wide patches) do not
        ratio=lo.mean(-1)/np.maximum(far.mean(-1),1); lim_={ROAD:.05,PATH:.10,GRASS:.12}.get(k,.06); f=1+np.clip(ratio-1,-lim_,lim_)*.8; f=np.where(cv2.GaussianBlur(w,(0,0),sg[0])>.08,f,1); sel=np.isin(vk,to); q=M.px(V[sel][:,[0,2]])/4; f_=map_coordinates(f,[q[:,1],q[:,0]],order=1,mode='nearest'); tone[sel]=med*f_[:,None]
    print('mean tones',{k:v.round().astype(int).tolist() for k,v in mean.items()}); stone=np.array(plan.get('stone',[148,146,140])); tone[(vk==KERB)|(vk==FACE)]=stone; tone[(vk==IRON)]=np.array([86,84,82]); over=plan.get('tone',{})
    for k,v in over.items(): sel=vk==int(k); f_=tone[sel].mean(1,keepdims=True)/max(1e-6,tone[sel].mean()); tone[sel]=np.array(v)*f_
    # ---- light and weather rule of the place, from the old ground
    h,o=bodies(F); pos=o['pos']; gl=land(pos[:,[0,2]]); up_=o['turn'][:,1]>90; isg=(np.abs(pos[:,1]-gl)<.22)&up_&(o['card']==0).all(1); lum=o['light'][isg]; tree=cKDTree(pos[isg][:,[0,2]]); dd,jj=tree.query(V[:,[0,2]],k=12); w=1/(dd+.3); L=(lum[jj].astype(float)*w[...,None]).sum(1)/w.sum(1)[:,None]; rule=o['rule'].reshape(-1)[isg][jj[:,0]]
    sky,cloud=L[:,0],L[:,1]; free=np.quantile(sky[vk==ROAD],.7); cl=np.quantile(cloud[vk==ROAD],.5); sky=np.where(np.isin(vk,(ROAD,RED,IRON)),np.maximum(sky,.8*free),sky); cloud=np.maximum(cloud,.55*cl); face=vk==FACE; sky[face]*=.55; cloud[face]*=.62; print('sky, cloud of the road',np.quantile(sky[vk==ROAD],[.05,.5,.95]).round(),np.quantile(cloud[vk==ROAD],[.05,.5,.95]).round())
    # one weather rule for all tar and one for all grass: the rule of every single place also holds the shadows and puddles of the picture it was learned from, on a clean street they stand there as dark patches
    if os.path.exists(F+'looks.bin'):
        b_=open(F+'looks.bin','rb').read(8); n_=int(np.frombuffer(b_,'<u4')[1]); hd=json.loads(open(F+'looks.bin','rb').read(8+n_)[8:]); tab=np.memmap(F+'looks.bin','<f2','r',8+n_,(len(hd['looks']),hd['count'],12))
        for ks in ((ROAD,PATH,YARD,PAVE,IRON,KERB,FACE,ISLE),(RED,),(GRASS,)):
            sel=np.isin(vk,ks)
            if not sel.any(): continue
            c_=np.unique(rule[np.isin(vk,ks[:2])]); c_=c_[np.linspace(0,len(c_)-1,min(len(c_),5000)).astype(int)]; r_=np.asarray(tab[:,np.sort(c_)],np.float64); own=np.median(tone[np.isin(vk,ks[:1])],0)/255
            y=np.concatenate([r_[:,:,0:3]*q[0]+r_[:,:,3:6]*q[1]+r_[:,:,6:9]*q[2]+r_[:,:,9:12] for q in ((own,np.full(3,.72)) if ks[0]==ROAD else (own,))],2).clip(0,1); far_=np.abs(y-np.median(y,1,keepdims=True)).max((0,2)); best=int(np.sort(c_)[far_.argmin()]); rule[sel]=best; print('rule of',ks[0],best,'of',len(c_),'largest distance to the middle',round(float(far_.min()),3),'usual',round(float(np.median(far_)),3))
    # ---- signs: places from the bodies (findsigns), faces from the catalogue
    signs=[]; gone=[]
    for q in json.load(open(sys.argv[8])) if len(sys.argv)>8 else []:
        s=plan['signs'].get('%d-%d'%tuple(q['face'])); 
        if s: v=np.array(q['v']); signs.append({'name':s[0],'p':[round(x,3) for x in q['mid']],'n':q['n'],'w':s[1],'h':s[2],**(s[3] if len(s)>3 else {}),'light':o['light'][v][:,:2].mean(0).round().astype(int).tolist(),'rule':int(o['rule'].reshape(-1)[v[0]])}); gone+=q['t']
    # ---- old triangles that this surface replaces
    I=o['index'].astype(np.int64); solid=h['triangles']-h['soft']; T0=pos[I]; g0=gl[I]; old=(np.abs(T0[:,:,1]-g0)<plan.get('take',.24)).all(1); n_=np.cross(T0[:,1]-T0[:,0],T0[:,2]-T0[:,0]); flat_=n_[:,1]/(np.linalg.norm(n_,axis=1)+1e-12); old&=(flat_>.55)|((T0[:,:,1]-g0).max(1)<.16); old[solid:]=False; ins=(T0[:,:,0]>x0-1).all(1)&(T0[:,:,0]<x1+1).all(1)&(T0[:,:,2]>z0-1).all(1)&(T0[:,:,2]<z1+1).all(1); old&=ins; old[np.array(gone,int)]=True; print('old ground triangles',int(old.sum()),'of',len(I),'new corners',len(V),'triangles',len(T))
    # ---- tiles with the exact lines
    ny,nx=math.ceil(H/(TILE-2*RIM)),math.ceil(W/(TILE-2*RIM)); at=np.full((ny,nx),255,np.uint8); tiles=[]; ch=np.stack([np.clip((paint/PAINT*.5+.5)*255+.5,0,255),np.clip(paint/D+.5,0,1)*255,np.clip((sr/EDGE*.5+.5)*255+.5,0,255),lane/LANE*255],-1); pad=np.pad(ch,((RIM,TILE),(RIM,TILE),(0,0)),mode='edge')
    for j in range(ny):
        for i in range(nx):
            y,x=j*(TILE-2*RIM),i*(TILE-2*RIM); t=pad[y:y+TILE,x:x+TILE]
            if (t[...,2]>20).any(): at[j,i]=len(tiles); tiles.append(np.round(t).astype(np.uint8))
    assert len(tiles)<255; tiles=np.stack(tiles); print('tiles',tiles.shape)
    # ---- heights for wheels and feet: the same surface, on the grid of the map
    gx=g['x0']+np.arange(g['nx'])*g['step']; gz=-(g['y0']+np.arange(g['ny'])*g['step']); X,Z=np.meshgrid(gx,gz); Q=np.stack([X.ravel(),Z.ravel()],1); inside=(Q[:,0]>x0)&(Q[:,0]<x1)&(Q[:,1]>z0)&(Q[:,1]<z1); dq=near(Q); chg=inside&(dq<-.1)&(dq>-6); rd_=inside&(dq>=-.1)&(dq<1.6); from scipy.interpolate import LinearNDInterpolator; r_=raisedK(vk)&(vk!=FACE); hq=LinearNDInterpolator(V[r_][:,[0,2]],V[r_][:,1])(Q[chg]); new=land0.copy().ravel(); ok=np.isfinite(hq); idx_=np.flatnonzero(chg)[ok]; new[idx_]=hq[ok]; new[rd_]=landR.ravel()[rd_]; print('height map: changed cells',len(idx_),'mean change',np.abs(new-land0.ravel())[idx_].mean().round(3))
    kinds[inside&(dq>0)]=1 # the exact carriageway: asphalt (SOIL in src/real-world.js); 2 stays for the paved strip the film measured beside it
    os.makedirs(out,exist_ok=True); open(out+'ground.bin','wb').write(np.round(new*500).astype('<i2').tobytes()+kinds.tobytes())
    # ---- concrete walls beside the road: the film saw them only in passing, so their picture is a smear. The measured body stays, its face becomes real concrete (real-street.js)
    walls=[]; al=along[vi]%4096
    for w in plan.get('walls',[]):
        L_=np.array(w['p'],float); sg=np.r_[0,np.cumsum(np.hypot(*np.diff(L_,axis=0).T))]; q=np.linspace(0,sg[-1],int(sg[-1]/.1)+2); fine=np.stack([np.interp(q,sg,L_[:,0]),np.interp(q,sg,L_[:,1])],1); wt=cKDTree(fine); dw,iw=wt.query(pos[:,[0,2]]); near_w=(dw<w.get('thick',.4)+.12)&(pos[:,1]>gl-.7)&(pos[:,1]<gl+2.4); hit=near_w[I].all(1)&~old
        hit&=(np.arange(len(I))<solid); hit&=(o['card'][I]==0).all((1,2)); nn=n_[hit]; ok_=np.linalg.norm(nn,axis=1)>1e-7; tri_=np.flatnonzero(hit)[ok_]; old[tri_]=True; Q3=pos[I[tri_]]; N3=np.repeat((n_[tri_]/np.linalg.norm(n_[tri_],axis=1)[:,None])[:,None],3,1); m=len(Q3)*3; k0=len(V)
        V=np.r_[V,Q3.reshape(-1,3)]; Nv=np.r_[Nv,N3.reshape(-1,3)]; T=np.r_[T,k0+np.arange(m).reshape(-1,3)]; vk=np.r_[vk,np.full(m,WALL)]; tone=np.r_[tone,np.tile(np.array(w.get('tone',[112,114,115]),float),(m,1))]; sky=np.r_[sky,o['light'][I[tri_].ravel(),0].astype(float)]; cloud=np.r_[cloud,np.maximum(o['light'][I[tri_].ravel(),1],.5*cl)]; al=np.r_[al,q[iw[I[tri_].ravel()]]]; rule=np.r_[rule,np.full(m,int(np.median(np.sort(o['rule'].reshape(-1)[I[tri_].ravel()]))))]
        top=[float(pos[near_w][np.hypot(*(pos[near_w][:,[0,2]]-c).T)<1.5,1].max(initial=-99)) for c in L_]; walls.append({'p':np.round(L_,2).tolist(),'top':np.round(top,2).tolist(),'thick':w.get('thick',.4)}); print('wall',w.get('name'),len(tri_),'triangles, top',np.round(top,2)[::max(1,len(top)//6)])
    head={'corners':len(V),'triangles':len(T),'tile':TILE,'rim':RIM,'dot':D,'x0':ox,'z0':oz,'nx':nx,'ny':ny,'tiles':len(tiles),'paint':PAINT,'edge':EDGE,'lane':LANE,'old':len(I),'grass':plan.get('grass','leaf'),'signs':signs,'walls':walls,'air':plan.get('air',[])} # air: boxes [x0,z0,x1,z1,low,top] over the carriageway where the film stored tree crowns at a wrong distance
    parts=[V.astype('<f4'),np.round(Nv*127).astype('i1'),vk.astype('u1'),np.clip(tone,0,255).round().astype('u1'),np.clip(np.stack([sky,cloud],1),0,255).round().astype('u1'),al.astype('<f4'),rule.astype('<u4'),T.astype('<u4'),np.packbits(old),at,tiles]
    body=b''
    for p in parts: b_=p.tobytes(); body+=b_+b'\0'*((4-len(b_)%4)%4)
    hd=json.dumps(head).encode(); hd+=b' '*((4-len(hd)%4)%4); z=zlib.compress(hd and body,6); open(out+'street.bin','wb').write(b'STR1'+struct.pack('<I',len(hd))+hd+z); print('street.bin',len(z)//1024,'KB')
    if os.environ.get('SHOW'):
        col=np.array([[70,95,50],[95,97,102],[135,130,128],[110,110,108],[140,125,110],[60,60,170],[120,120,130],[30,30,30]],np.uint8); v=col[np.clip(cls,0,7)]; v[paint>0]=235; v[np.abs(sr+.07)<.07]=(150,200,220); cv2.imwrite(os.environ['SHOW'],v,[1,85])
main()
