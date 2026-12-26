"""Extends a filmed street by imagination, view by view. Every new view is first drawn from the world as it is by then, so it already shows what earlier views added;
the picture model only fills what is still unknown there and never moves the camera; the new parts get their distance and become points of the world.
python grow.py <clip> <world in> <world out> <folder> [part=n] [every=6] [steps=240] [last=3000]    part: stop after the first n places, so that others can use the card
<work>/<clip>/<folder>/views.json: camera places from plan.py. Drawing, hiding and fitting happen in growgl.py. Interrupted runs go on after the last finished view."""
import sys, os, json, time, math, subprocess, types, numpy as np, torch, cv2
from PIL import Image
from common import *
from paint import Painter
from houses import Houses
from film import Film
c,world,out,folder=sys.argv[1:5]; o=dict(views=10**6,every=6,steps=240,last=3000,seed=3,far=70.,part=0,cap=6e6,wait=4,floor=3,lay=3)
for a in sys.argv[5:]: k,v=a.split('='); o[k]=type(o[k])(float(v))
D=WORK+c+'/'; Q=D+folder+'/'; w,h,FX=1248,704,850.; K=np.array([[FX,0,w/2],[0,FX,h*.44],[0,0,1.]]); z=np.load(D+'scene.npz'); g=np.load(D+'ground.npz'); keys,C,R=z['keys'],z['C'],z['R']; views=json.load(open(Q+'views.json'))[:o['part'] or o['views']]; Hg=g['height']; st=float(g['step']); dev='cuda'
def gz(x,y): i=np.clip((np.asarray(x)-g['x0'])/st,0,Hg.shape[1]-1.001).astype(np.float32); j=np.clip((np.asarray(y)-g['y0'])/st,0,Hg.shape[0]-1.001).astype(np.float32); return cv2.remap(Hg.astype(np.float32),np.atleast_2d(i),np.atleast_2d(j),cv2.INTER_LINEAR).reshape(np.shape(x))
def camera(v):
    a,p=math.radians(v['yaw']),math.radians(v.get('pitch',-4)); f=np.array([math.cos(a)*math.cos(p),math.sin(a)*math.cos(p),math.sin(p)]); r=np.array([math.sin(a),-math.cos(a),0]); d=np.cross(f,r); M=np.stack([r,d,f]); X=np.array([v['x'],v['y'],v['z'] if v.get('z') is not None else float(gz(v['x'],v['y']))+v.get('up',float(g['camera']))]); V=np.eye(4); V[:3,:3]=M; V[:3,3]=-M@X; return V,X
cams=[camera(v) for v in views]
# distance to the middle of the nearest lane, for the height of the road
from scipy.ndimage import distance_transform_edt
L=[C[:,:2]]+[np.array(l['p'])[:,:2] for l in json.load(open(D+('lanes-plan.json' if os.path.exists(D+'lanes-plan.json') else 'lanes.json')))]; m=np.ones(Hg.shape,bool)
for p in L:
    s=np.r_[0,np.cumsum(np.linalg.norm(np.diff(p,axis=0),axis=1))]; t=np.arange(0,s[-1],.2); m[np.clip(((np.interp(t,s,p[:,1])-g['y0'])/st).astype(int),0,Hg.shape[0]-1),np.clip(((np.interp(t,s,p[:,0])-g['x0'])/st).astype(int),0,Hg.shape[1]-1)]=False
lane=(distance_transform_edt(m)*st).astype(np.float32)
# ground plan: 1 road, 2 pavement, 3 front garden. The painter gets it as a sketch in flat colours, so that it does not invent roads where there are none
from scipy.ndimage import binary_closing, binary_opening
road=binary_closing(np.pad(lane<1.9,20),iterations=int(1.4/st))[20:-20,20:-20]; far=distance_transform_edt(~road)*st; flat=binary_opening(g['mask'],iterations=int(.8/st))&~road; edge=cv2.GaussianBlur((far-distance_transform_edt(road)*st).astype(np.float32),(0,0),3.); side_=cv2.GaussianBlur(np.where(flat,np.minimum(far,1.4),far).astype(np.float32),(0,0),2.)  # metres from the edge of the road; to the end of the pavement
TONE=dict(village=[(128,128,128),(72,73,76),(114,112,107),(126,133,104)],city=[(128,128,128),(78,80,84),(122,122,120),(98,106,66)])[c]; FILMED={1:dict(village=(84,85,85),city=(102,107,110))[c],2:dict(village=(98,95,89),city=(103,106,101))[c]}  # sketch; colours of the filmed road and pavement (median over the film, without the reflection in the windscreen)
smooth=lambda A,x,y: cv2.remap(A,((x-g['x0'])/st-.5).astype(np.float32),((y-g['y0'])/st-.5).astype(np.float32),cv2.INTER_LINEAR,borderMode=cv2.BORDER_REPLICATE)
uu,vv=np.meshgrid(np.arange(w)+.5,np.arange(h)+.5); ray0=np.stack([(uu-K[0,2])/FX,(vv-K[1,2])/FX,np.ones_like(uu)],-1)
def ground(V,X):
    """distance along the view axis to the measured ground, how far from a lane that spot is, what lies there after the ground plan, and where the kerb is"""
    d=ray0@V[:3,:3]; zz=np.full((h,w),1e4,np.float32); low=d[...,2]<-.01; t=np.where(low,(X[2]-gz(X[0],X[1]))/np.maximum(-d[...,2],.01),200.)
    for _ in range(6): x,y=X[0]+d[...,0]*t,X[1]+d[...,1]*t; t=np.where(low,np.clip(.5*t+.5*(X[2]-gz(x,y))/np.maximum(-d[...,2],.01),.5,200),t)
    zz[low]=t[low]; x,y=X[0]+d[...,0]*t,X[1]+d[...,1]*t; ij=np.clip(((y-g['y0'])/st).astype(int),0,Hg.shape[0]-1),np.clip(((x-g['x0'])/st).astype(int),0,Hg.shape[1]-1); return zz,np.where(low&(t<90),lane[ij],99.),np.where(low&(t<60),np.select([smooth(edge,x,y)<0,smooth(side_,x,y)<1.9,smooth(side_,x,y)<6.],[1,2,3],0),0),low&(t<45)&(np.abs(smooth(edge,x,y)-.02)<np.maximum(.09,t*1.6/FX))
class Server:
    def __init__(self):
        self.p=subprocess.Popen(['F:/tmp/tanitsim/gsenv/Scripts/python.exe','-W','ignore','growgl.py',c,world],stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.STDOUT,text=True,encoding='utf8',errors='replace'); print('drawing',self.read(),flush=True)
    def read(self):
        for l in self.p.stdout:
            if l.startswith('@'):
                a=json.loads(l[1:])
                if 'error' in a: raise RuntimeError(a['error'])
                return a
            print('  ',l.rstrip()[:300],flush=True)
        raise RuntimeError('the drawing program ended')
    def ask(self,**q): self.p.stdin.write(json.dumps(q)+'\n'); self.p.stdin.flush(); return self.read()
sys.modules['depth_anything_3.utils.export']=types.SimpleNamespace(export=None)
from depth_anything_3.api import DepthAnything3
DEPTH=os.environ.get('REAL_DEPTH','F:/tmp/tanitsim/hf/hub'); import logging; logging.disable(logging.INFO)
net=DepthAnything3.from_pretrained('depth-anything/DA3-LARGE-1.1',cache_dir=DEPTH).eval(); gl=Server(); film=Film(c,world); film.road=(torch.from_numpy(np.stack([lane,Hg.astype(np.float32)])),float(g['x0']),float(g['y0']),st); painter=None; done=[]; tmp=Q+'tmp.npz'
def near(V,X,Cs,Fs,k): 
    if not len(Cs): return []
    e=np.linalg.norm(np.array(Cs)-X,axis=1)+18*(1-(np.array(Fs)@V[2,:3])); return [int(i) for i in np.argsort(e)[:k] if e[i]<45]
def distance(im,V,X,raw,keep,zg,ld,pl,real,fd):
    """distances of the new picture: together with its neighbours, then fitted to the known parts and to the measured road"""
    files,E,Ks=[im],[V],[K]
    for i in near(V,X,C,R[:,2],2): f=cv2.cvtColor(cv2.imread(f'{D}u/{keys[i]:05d}.jpg'),cv2.COLOR_BGR2RGB)[:960]; s=w/W; f=cv2.resize(f,(w,int(960*s))); f=cv2.copyMakeBorder(f,0,h-f.shape[0],0,0,cv2.BORDER_REPLICATE); e=np.eye(4); e[:3,:3]=R[i]; e[:3,3]=z['t'][i]; k2=z['K'].copy(); k2[:2]*=s; files.append(f); E.append(e); Ks.append(k2)
    for i in near(V,X,[cams[j][1] for j in done],[cams[j][0][2,:3] for j in done],3): files.append(np.asarray(Image.open(Q+views[done[i]]['name']+'-join.png'))); E.append(cams[done[i]][0]); Ks.append(K)
    net.to(dev)
    with torch.inference_mode(): q=net.inference([Image.fromarray(f) for f in files],extrinsics=np.array(E,np.float32),intrinsics=np.array(Ks,np.float32),process_res=756)
    net.to('cpu'); torch.cuda.empty_cache(); d=cv2.resize(np.asarray(q.depth[0],np.float32),(w,h),interpolation=cv2.INTER_NEAREST); r=np.where(real,fd,raw['depth'].astype(np.float32)); 
    ok=(keep&(raw['alpha']>.95)|real)&(r>1.2)&(r<90); G=(pl==1)&(zg<30)&~keep&~real;
    # inverse distance: factor and shift from the known parts and the measured road, without outliers
    sel=np.flatnonzero((ok|G).ravel()); A_,B_=1.,0.
    if len(sel)>800:
        sel=sel[::max(1,len(sel)//40000)]; tr=np.where(ok,r,zg).ravel()[sel]; di=d.ravel()[sel]; pw=np.where(ok.ravel()[sel],2.,1.); A_=A0=float(np.median(di/tr)); fits=lambda a,b: float((pw*(np.abs(tr*(a/di+b)-1)<.15)).sum()); 
        for wd in np.geomspace(.6,.08,12): e=tr*(A_/di+B_)-1; wt=pw/(1+(e/wd)**2); u1,u2=tr/di,tr; M=np.array([[np.sum(wt*u1*u1),np.sum(wt*u1*u2)],[np.sum(wt*u1*u2),np.sum(wt*u2*u2)+1e-3*wt.sum()*900]]); A_,B_=np.linalg.solve(M,[np.sum(wt*u1),np.sum(wt*u2)])
        if A_<=.05*A0 or fits(A_,B_)<fits(A0,0.): A_,B_=A0,0.  # one view once ran away to a factor of 20000 and vanished
    d1=1/np.clip(A_/np.maximum(d,.05)+B_,1/250,2.); y=np.log(np.maximum(r,.1)/d1); yg=np.log(np.maximum(zg,.1)/d1)
    a1=ok&(np.abs(y)<.6); a2=G&(np.abs(yg)<.35); e=np.where(a1,y,np.where(a2,yg,0)).astype(np.float32); wt=np.where(a1,1,np.where(a2,.7,0)).astype(np.float32); f=np.zeros((h,w),np.float32); have=np.zeros((h,w),np.float32); sm=lambda a,s: cv2.resize(cv2.GaussianBlur(cv2.resize(a,(w//4,h//4),interpolation=cv2.INTER_AREA),(0,0),s/4),(w,h))
    for s in (10,30,90): n=sm(wt,s); q_=sm(e*wt,s)/np.maximum(n,1e-6); k=np.clip(n/.15,0,1)*(1-have); f+=q_*k; have+=k
    d2=d1*np.exp(f); up=(X[2]+(ray0@V[:3,:3])[...,2]*d2)-(X[2]+(ray0@V[:3,:3])[...,2]*zg); road=np.maximum(np.maximum(np.clip((3.4-ld)/1.,0,1),(pl==1)|(pl==2))*np.clip((.4-np.abs(up))/.2,0,1),(pl==3)*np.clip((.3-np.abs(up))/.15,0,1))*(zg<60);  # road, pavement and lawn lie in the measured ground
    d2=np.exp(np.log(d2)*(1-road)+np.log(np.maximum(zg,.1))*road); d2=np.where(keep&(raw['alpha']>.9)&~real,r,d2); rest=float(np.median(np.abs(np.log(r[ok]/d1[ok])))) if ok.any() else None; return d2.astype(np.float32),dict(factor=round(float(1/A_),3),shift=round(float(B_),4),known_differs=None if rest is None else round(rest,3),anchors=[round(float(a1.mean()),2),round(float(a2.mean()),2)])
def spots(im,m):
    """places on the road that differ from the asphalt around them: dirt, leaves and grass that wrong distances of earlier views have put there"""
    s=4; hs,ws=h//s,w//s; a=cv2.GaussianBlur(im.astype(np.float32),(0,0),1.6); b=cv2.resize(a,(ws,hs),interpolation=cv2.INTER_AREA); k=cv2.resize(cv2.erode(m.astype(np.uint8),np.ones((5,5))),(ws,hs),interpolation=cv2.INTER_NEAREST)>0
    if k.sum()<200: return m&False
    t=np.where(k[...,None],b,np.median(b[k],0)); t=np.dstack([cv2.medianBlur(np.clip(t[...,i],0,255).astype(np.uint8),41) for i in range(3)]).astype(np.float32); q=a-cv2.resize(t,(w,h)); q=((np.abs(q).max(2)>13)|(np.abs(q-q.mean(2,keepdims=True)).max(2)>4.5))&m
    return (cv2.dilate(cv2.morphologyEx(q.astype(np.uint8),cv2.MORPH_OPEN,np.ones((3,3))),cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(17,17)))>0)&m
def around(im,have):
    """fills everything outside have with the colours around it, near ones first"""
    a=have.astype(np.float32); f=None; s4=lambda q: cv2.resize(q,(w//4,h//4),interpolation=cv2.INTER_AREA)
    if have.mean()<.002: return im
    for s in (330,110,36,12,5):
        b=cv2.GaussianBlur(s4(a),(0,0),s/4); q=cv2.GaussianBlur(s4(im*a[...,None]),(0,0),s/4)/np.maximum(b,1e-6)[...,None]; k=np.clip(b/.3,0,1)[...,None]; f=q if f is None else f*(1-k)+q*k
    return np.where(have[...,None],im,cv2.resize(f,(w,h)))
def scraps(m,kn,V):
    """pieces of earlier views that hang in the air: they touch neither the ground nor the border of the picture"""
    m=cv2.morphologyEx((m|(kn>.3)).astype(np.uint8),cv2.MORPH_CLOSE,np.ones((5,5))); n,lab,stat,_=cv2.connectedComponentsWithStats(m,connectivity=8); hor=K[1,2]+FX*math.tan(math.asin(np.clip(V[2,2],-1,1))); out=np.zeros((h,w),bool)
    for i in range(1,n):
        x,y,a,b,s=stat[i]
        if y+b<hor+4 and x>1 and y>1 and x+a<w-1: q=lab==i; out|=q if kn[q].mean()<.3 else False
    return cv2.dilate(out.astype(np.uint8),np.ones((7,7)))>0
def skyof(im,V,raw,kn):
    """sky of the finished picture: calm, pale, like the sky of the world, above the horizon, and connected to sky that is known or to the upper edge (a white wall reaches below the horizon)"""
    q=cv2.GaussianBlur(im,(0,0),1.5).astype(np.float32); e=np.maximum(np.abs(cv2.Sobel(q,cv2.CV_32F,1,0,ksize=3)).max(2),np.abs(cv2.Sobel(q,cv2.CV_32F,0,1,ksize=3)).max(2))/4; y,x=np.mgrid[0:h,0:w]; hor=K[1,2]+FX*math.tan(math.asin(np.clip(V[2,2],-1,1))); back=cv2.GaussianBlur(raw['sky'].astype(np.float32),(0,0),5); calm=(e<3.2)&(q.max(2)-q.min(2)<62)&(q.mean(2)>112)&(y<hor+6); n,lab,stat,_=cv2.connectedComponentsWithStats(calm.astype(np.uint8),connectivity=4); own=(raw['alpha']<.12)&(kn>.6); size=np.bincount(lab.ravel(),minlength=n); hit=np.bincount(lab[own],minlength=n); top=np.bincount(lab[:3].ravel(),minlength=n); low=np.bincount(lab[int(hor)-14:].ravel(),minlength=n); dif=np.bincount(lab.ravel(),weights=np.abs(q-back).mean(2).ravel(),minlength=n)/np.maximum(size,1); good=((hit>.15*size)|(top>40))&(low<.15*size)&(dif<60); good[0]=False; good&=size>60; s=good[lab]
    # a pale wall below a roof can touch the sky at one spot: nothing thicker than a branch may stand above a piece of sky
    run=np.zeros(w,np.int32); block=np.zeros(w,bool)
    for i in range(h): run=np.where(s[i],0,run+1); block|=run>28; block&=i>28; s[i]&=~block
    s[max(0,int(hor)-8):]=False; s=cv2.morphologyEx(s.astype(np.uint8),cv2.MORPH_CLOSE,np.ones((3,3)))>0; return s|(own&(e<6))
np.savez(D+'ground.npz',**{**dict(g),'mask2':(edge<0)|(side_<1.9)&~g['mask']})  # road and pavement outside the film, for scene.py and pack.py
t0=time.time(); since=0; old=json.load(open(Q+'state.json')) if os.path.exists(Q+'state.json') and os.path.exists(Q+'state.pt') else []
if old and old==[v['name'] for v in views if os.path.exists(Q+v['name']+'-new.npz') and not os.path.exists(Q+v['name']+'-skip')][:len(old)]: print('state',gl.ask(do='state',file=Q+'state.pt',put=False),flush=True)
else: old=[]
def ready(i):
    """is every view from here to the next painted one finished or left out?"""
    while i<len(views) and os.path.exists(Q+views[i]['name']+'-skip'): i+=1
    return i<len(views) and os.path.exists(Q+views[i]['name']+'-new.npz')
def keep_state(): a=gl.ask(do='state',file=Q+'state.pt',put=True); json.dump([views[i]['name'] for i in done],open(Q+'state.json','w')); return a
for n,v in enumerate(views):  # a view that is painted again must fit to its finished neighbours, also to later ones
    if ready(n) and not os.path.exists(Q+v['name']+'-skip'): film.add(Q+v['name']+'-new.npz',*cams[n],K,w,h)
for n,v in enumerate(views):
    V,X=cams[n]; N=Q+v['name']; cam=dict(V=V.tolist(),K=K.tolist(),w=w,h=h); f=N+'-new.npz'
    if os.path.exists(N+'-skip'): continue
    if os.path.exists(f):
        done.append(n); known_=v['name'] in old; gl.ask(do='again' if known_ else 'add',cam=cam,file=f); since+=1
        if not known_ and (since%36==0 or n+1<len(views) and not ready(n+1) or n+1==len(views)):  # finished views are only added again: one longer training for many
            r_=list(range(max(0,len(done)-36-o['every']),len(done))); print('again',n+1,gl.ask(do='mend',ids=r_),gl.ask(do='fit',steps=3*o['steps'],ids=r_),flush=True)
            if n+1<len(views) and not ready(n+1): keep_state()  # a new start from here is quick
        continue
    t1=time.time(); a=gl.ask(do='view',cam=cam,out=tmp); raw=dict(np.load(tmp)); im=raw['im']; kn=raw['known'].astype(np.float32)/255; ko=raw['own'].astype(np.float32)/255; cv2.imwrite(N+'-known.png',np.maximum(raw['known'],raw['own']//2)); cv2.imwrite(N+'-raw.jpg',cv2.cvtColor(im,cv2.COLOR_RGB2BGR),[1,90])
    if (np.maximum(kn,ko)>.6).mean()>.985: open(N+'-skip','w').close(); print(v['name'],'known already',flush=True); continue
    if painter is None: painter=Painter(); houses=Houses()
    e=np.linalg.norm(C-X,axis=1); ok=np.flatnonzero((e>o['far'])&(e<o['far']*2.2)); i=int(ok[(n*37)%len(ok)]) if len(ok) else int(np.argmax(e)); ref=Image.open(f'{D}u/{keys[i]:05d}.jpg').crop((0,0,1920,800)).resize((1152,480),Image.LANCZOS); ta=time.time(); zg,ld,pl,kerb=ground(V,X); rd_=raw['depth'].astype(np.float32); low=(pl>0)&(pl<3)&~((rd_<zg*.72)&(raw['alpha']>.6)&((kn>.5)|(pl==2)&(ko>.6))); firm=cv2.morphologyEx(((kn>=.72)&low).astype(np.uint8),cv2.MORPH_OPEN,np.ones((72,72)))>0; mine=(ko>.45)&(ko>kn)&~low&(cv2.morphologyEx(((ko>.45)|(kn>.3)).astype(np.uint8),cv2.MORPH_OPEN,np.ones((40,40)))>0); mine&=False; sh_=None  # earlier views come as pictures through film.view, not as points
    kn=np.where(low&~(firm&(kn>=.72)),np.minimum(kn,.2),kn)  # ground that the film saw badly, or only in small islands, is painted anew: its colour is wrong as well
    # what the film pictures show from here: right content in the right place, only stretched. It replaces smears, and parts of earlier views unless these are finer
    fim,ftr,fd=film.view(V,X,K,w,h); sh_=film.share; torch.cuda.empty_cache()
    # the same wall must have the same colour in both: the film pictures take the tone of the world where both show the same surface
    q=(kn>.6)&(fd>0)&(np.abs(rd_/np.maximum(fd,.1)-1)<.06)&(raw['alpha']>.9)
    if q.sum()>2500:
        a_,b_=cv2.GaussianBlur(im.astype(np.float32),(0,0),4),cv2.GaussianBlur(fim.astype(np.float32),(0,0),4); r_=np.clip(np.log(np.maximum(a_,8)/np.maximum(b_,8)),-.5,.5); all_=np.median(r_[q],0); m_=q.astype(np.float32); b_=cv2.resize(cv2.GaussianBlur(cv2.resize(m_,(w//4,h//4),interpolation=cv2.INTER_AREA),(0,0),12),(w,h)); l_=cv2.resize(cv2.GaussianBlur(cv2.resize(r_*m_[...,None],(w//4,h//4),interpolation=cv2.INTER_AREA),(0,0),12),(w,h))/np.maximum(b_,1e-4)[...,None]; k_=np.clip(b_/.25,0,1)[...,None]; fim=np.clip(fim*np.exp(l_*k_+all_*(1-k_)),0,255).astype(np.float32)
    fine=lambda a: (lambda y: cv2.GaussianBlur(np.abs(y-cv2.GaussianBlur(y,(0,0),1.3)),(0,0),9))(np.clip(a,0,255).astype(np.float32).mean(2))
    dull=cv2.morphologyEx(((fine(im)<.7*fine(fim))&(fd>0)&(ftr>.22)).astype(np.uint8),cv2.MORPH_CLOSE,np.ones((61,61)))>0  # the film shows clearly more detail than the points: a wall can count as known and still be blurry
    real=(fd>0)&(ftr>.09)&((kn<.72)|dull)&~(mine&((ftr<.45)|(ko>.62)|(rd_<fd*.85))); real=cv2.morphologyEx(cv2.morphologyEx(real.astype(np.uint8),cv2.MORPH_CLOSE,np.ones((9,9))),cv2.MORPH_OPEN,np.ones((21,21)))>0; mine&=~real
    kn=np.where(real,np.minimum(kn,.6),kn)
    # small gaps between filmed parts are closed with what lies around them
    gap=(cv2.morphologyEx(real.astype(np.uint8),cv2.MORPH_CLOSE,np.ones((33,33)))>0)&~(real&(fd>0))&(kn<.72)&~mine; have_=(real&(fd>0)).astype(np.float32)
    for s_ in (3,8,16): b_=cv2.GaussianBlur(have_,(0,0),s_); q=gap&(b_>.15); fim[q]=(cv2.GaussianBlur(fim*have_[...,None],(0,0),s_)/np.maximum(b_,1e-3)[...,None])[q]; fd[q]=1/np.maximum(cv2.GaussianBlur(np.where(have_>0,1/np.maximum(fd,.3),0).astype(np.float32),(0,0),s_)/np.maximum(b_,1e-3),1e-3)[q]; real|=q; gap&=~q
    real&=(fd>0)&(kn<.72); t_=cv2.GaussianBlur(fim*film.light(X)[0]+film.light(X)[1],(0,0),4).astype(np.float32); q_=t_-np.array(FILMED[1],np.float32); q_=((q_.min(2)<-24)|(t_[...,1]-t_[...,[0,2]].mean(2)>5)|(sh_>.5)&(q_.max(2)>24))&(pl==1)&low; real&=~(cv2.dilate(q_.astype(np.uint8),np.ones((9,9)))>0);  # earth, grass and shadow on the road are leftovers; white lines of the film stay
    im=np.where(real[...,None],fim,im.astype(np.float32))  # hard border: a soft one mixed the bright sky behind into the edge
    # ground of earlier views and the ground around filmed ground: one kind with it, so that no borders show in the road
    own_=low&~real&(kn<.72)&(ko>.5); im=np.where((own_)[...,None],raw['im'].astype(np.float32),im)
    # painted in the exposure of the film; unknown parts start from the colours around them, not from the sky behind
    lg,lo_=film.light(X); im=im*lg+lo_; tone_=cv2.GaussianBlur(im.astype(np.float32),(0,0),6); green_=tone_[...,1]-tone_[...,[0,2]].mean(2); own_&=~((pl==1)&((np.abs(tone_-np.array(FILMED[1],np.float32)).max(2)>24)|(green_>5)))  # grass or a kerb of an earlier view that now lies on the road is not kept
    solid=(real&low&(np.abs(fd/np.maximum(zg,.1)-1)<.12))|own_|(kn>=.72)&low; rl=cv2.GaussianBlur(im.astype(np.float32).mean(2),(0,0),3); rs_=solid&(pl==1); dark=cv2.dilate(cv2.morphologyEx((rs_&(rl<.8*np.median(rl[rs_]))).astype(np.uint8),cv2.MORPH_OPEN,np.ones((25,25))),np.ones((21,21)))>0 if rs_.sum()>4000 else solid&False; solid&=~dark; real&=~(dark&low); own_&=~dark; kn=np.where(dark&low,0,kn); near_=lambda m,s_: cv2.resize(cv2.GaussianBlur(cv2.resize(m.astype(np.float32),(w//4,h//4),interpolation=cv2.INTER_AREA),(0,0),s_/4),(w,h)); gr_=low&(kn<.72)&~real; im=np.where(low[...,None],im,around(im,(kn>.3)&~low|mine|real&~low))
    # beyond the film nothing tells the painter where the road runs, and it put grass islands into it: road, pavement and kerb are laid out after the ground plan, in the colours around them
    for q_,rgb in FILMED.items(): s_=solid&(pl==q_); im=np.where((gr_&~own_&(pl==q_))[...,None],around(np.where(s_[...,None],im,0),s_) if s_.mean()>.006 else np.array(rgb,np.float32),im)
    im=np.where((kerb&gr_&~own_)[...,None],np.float32([134,132,126]),im); rn=np.random.RandomState(n+7); im=im+((rn.normal(0,3.,(h,w))+cv2.resize(rn.normal(0,2.,(h//6+1,w//6+1)),(w,h)))*gr_*~own_)[...,None]  # grain of asphalt
    m_=(pl==1)&low&(kn<.72)&~(real&~gr_&(sh_<=.5))&~(cv2.dilate(kerb.astype(np.uint8),np.ones((7,7)))>0); q_=spots(im,m_)  # only what earlier views brought; manholes and lines of the film stay
    if q_.any(): im=np.where(q_[...,None],around(np.where((m_&~q_)[...,None],im,0).astype(np.float32),m_&~q_),im); gr_=gr_|q_; real&=~q_
    fd=np.where(gr_,zg,fd); real=real|gr_; im=np.clip(im,0,255).astype(np.uint8); cv2.imwrite(N+'-film.jpg',cv2.cvtColor(im,cv2.COLOR_RGB2BGR),[1,90])
    guide=np.array(TONE,np.float32)[pl]; guide=np.where(kerb[...,None],np.float32([176,174,168]),guide); guide+=np.random.RandomState(n).normal(0,3,guide.shape[:2])[...,None]*(pl>0)[...,None]; p,keep,soft,own,part=painter.fill(im,kn,'grow-'+c,None if (real|mine|(kn>.72)).mean()>.72 else ref,o['seed'],steps=6,first=1,free=4,guide=guide,plan=pl,late=mine,real=np.where(real,np.where((pl>0)&(np.abs(fd/np.maximum(zg,.1)-1)<.12)&~gr_,o['floor'],np.where(gr_,o['lay'],np.where((sh_>.5)&(ftr>.6),2,o['wait']))),0)); torch.cuda.empty_cache(); tb=time.time(); up=lambda a: cv2.resize(a.astype(np.float32),(w,h),interpolation=cv2.INTER_LINEAR)
    # the painter likes bright pictures: one gain per colour for everything but the sky, measured on the parts from the film
    hs,up_=houses.find(p); p=p.astype(np.float32); pp=up(part)>.95; big=lambda a: cv2.GaussianBlur(a,(0,0),8)
    if pp.mean()>.04: a_,b_=big(im.astype(np.float32))[pp],big(p)[pp]; gn=np.clip([np.median(a_[:,q]/np.maximum(b_[:,q],12)) for q in range(3)],.6,1.25); p=p*(1+(gn-1)*(1-cv2.GaussianBlur(up_.astype(np.float32),(0,0),3))[...,None])
    # painted road and pavement get the colour of the filmed ones
    for q,rgb in FILMED.items():
        mf=real&(pl==q)&(np.abs(fd/np.maximum(zg,.1)-1)<.12); rgb=np.median(im[mf],0) if mf.sum()>6000 else rgb
        m1=low&(pl==q)&(up(keep|own|part)<.05); fr=np.clip(np.array(rgb)/np.maximum(np.median(p[m1],0),1),.6,1.35) if m1.sum()>3000 else np.ones(3); p=np.clip(p*(1+(fr-1)*cv2.GaussianBlur(m1.astype(np.float32),(0,0),3)[...,None]),0,255)
    # rough parts got new detail; where these agree with the film in the large, they get its colours (a big difference means that the film was smeared there)
    sf=up(soft); b=cv2.GaussianBlur(sf,(0,0),12); q=cv2.GaussianBlur((im.astype(np.float32)-p)*sf[...,None],(0,0),12)/np.maximum(b,1e-3)[...,None]; p=np.clip(p+q*np.exp(-(np.abs(q).max(2)/40)**2)[...,None]*cv2.GaussianBlur(sf,(0,0),4)[...,None],0,255)
    # parts from the film keep its tone in the large
    sf=up(part); q=im.astype(np.float32)-p; rb=sf/(1+(np.abs(q).max(2)/45)**2); b=cv2.GaussianBlur(rb,(0,0),45); q=np.clip(cv2.GaussianBlur(q*rb[...,None],(0,0),45)/np.maximum(b,.02)[...,None],-30,30); p=np.clip(p+q*cv2.GaussianBlur(sf,(0,0),20)[...,None],0,255)
    # join: known parts keep their own pixels, the rest is pulled to them in brightness and colour
    k=np.clip((cv2.GaussianBlur(up(keep),(0,0),4)-.5)*2.5,0,1); e=im.astype(np.float32)-p; wt=(up(keep)>.95).astype(np.float32); fld=np.zeros_like(e); have=np.zeros((h,w),np.float32)
    for s in (16,60,200): b=cv2.GaussianBlur(cv2.resize(wt,(w//4,h//4),interpolation=cv2.INTER_AREA),(0,0),s/4); q=cv2.GaussianBlur(cv2.resize(np.clip(e,-40,40)*wt[...,None],(w//4,h//4),interpolation=cv2.INTER_AREA),(0,0),s/4)/np.maximum(b,1e-5)[...,None]; kk=cv2.resize(np.clip(b/.2,0,1),(w,h))*(1-have); fld+=cv2.resize(q,(w,h))*kk[...,None]; have+=kk
    j=np.clip(k[...,None]*im+(1-k[...,None])*(p+fld),0,255).astype(np.uint8); j=np.clip((j-lo_)/lg,0,255).astype(np.uint8); Image.fromarray(j).save(N+'-join.png'); k2=np.clip((cv2.GaussianBlur(up(keep|own),(0,0),4)-.5)*2.5,0,1); hole=(k2<.5)&~(low&(ko>.6)&(raw['alpha']>.9)&(np.abs(rd_/np.maximum(zg,.1)-1)<.06)); df_=np.abs(cv2.GaussianBlur(raw['im'].astype(np.float32),(0,0),3)-cv2.GaussianBlur(j.astype(np.float32),(0,0),3)).max(2); hole&=~((ko>.6)&(raw['alpha']>.9)&(df_<10)); kp=(k2>.9)&((k>.9)|(raw['alpha']>.9)); d,info=distance(j,V,X,raw,kp,zg,ld,pl,real,fd); sk=(skyof(j,V,raw,np.maximum(kn,ko))|up_)&~hs&~real&((d>14)|(raw['alpha']<.12)&(ko>.6)); fs=cv2.GaussianBlur((cv2.erode(sk.astype(np.uint8),np.ones((3,3)))*(raw['alpha']<.5)).astype(np.float32),(0,0),1.5)[...,None]; j=(j*(1-fs)+raw['sky']*fs).astype(np.uint8); Image.fromarray(j).save(N+'-join.png'); cv2.imwrite(N+'-photo.jpg',cv2.cvtColor(np.clip(j*lg+lo_,0,255).astype(np.uint8),cv2.COLOR_RGB2BGR),[1,93]); np.savez(f,im=j,depth=d.astype(np.float16),hole=hole.astype(np.uint8),sky=sk.astype(np.uint8)); t2=time.time(); b=gl.ask(do='add',cam=cam,file=f); done.append(n); film.add(f,V,X,K,w,h); since+=1; print(v['name'],'known',round(float(keep.mean()),2),'rough',round(float(soft.mean()),2),'own',round(float(own.mean()),2),'film',round(float(part.mean()),2),info,{q:b[q] for q in ('new','hidden_side','hidden_near','kept','points')},'seconds: draw',round(ta-t1,1),'paint',round(tb-ta,1),'distance',round(t2-tb,1),'add',round(time.time()-t2,1),'peak',round(torch.cuda.max_memory_reserved()/1e9,1),'GB',flush=True); torch.cuda.reset_peak_memory_stats()
    if since%o['every']==0: print('  ',gl.ask(do='mend',ids=list(range(max(0,len(done)-3*o['every']),len(done)))),gl.ask(do='fit',steps=o['steps'],ids=list(range(max(0,len(done)-3*o['every']),len(done)))),round((time.time()-t0)/60,1),'min',flush=True)
del painter; torch.cuda.empty_cache(); print(gl.ask(do='clear'),gl.ask(do='thin',cap=1.3e6+22e3*len(done)),keep_state(),flush=True)
if o['part'] and o['part']<len(json.load(open(Q+'views.json'))): print(gl.ask(do='film'),gl.ask(do='save',out=out+'-part'),flush=True); gl.p.stdin.write('{"do":"end"}\n'); gl.p.stdin.flush(); open(f"{Q}part-{o['part']}",'w').close(); print('part ready',round((time.time()-t0)/60,1),'min'); sys.exit()
if os.path.exists(tmp): os.remove(tmp)
if o['last']:
    print(gl.ask(do='mend'),gl.ask(do='fit',steps=o['last']//2),flush=True); print(gl.ask(do='mend'),gl.ask(do='fit',steps=o['last']//2),gl.ask(do='clear'),gl.ask(do='thin',cap=o['cap']),gl.ask(do='fit',steps=o['last']),gl.ask(do='clear'),flush=True)
print(gl.ask(do='film'),flush=True); print(gl.ask(do='save',out=out),flush=True)
for n in done:
    gl.ask(do='view',cam=dict(V=cams[n][0].tolist(),K=K.tolist(),w=w,h=h),out=tmp); cv2.imwrite(Q+views[n]['name']+'-end.jpg',cv2.cvtColor(np.load(tmp)['im'],cv2.COLOR_RGB2BGR),[1,90])
os.remove(tmp); gl.p.stdin.write('{"do":"end"}\n'); gl.p.stdin.flush(); print('ready',round((time.time()-t0)/60,1),'min')
