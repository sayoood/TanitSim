"""Puts finished pictures of new streets into the world: the 3D pieces of quilt.py are the start, every picture brings what is missing, sharper or different there.
python build.py start <clip> <filmed world> <last world> <old state> <folder> <street=points.bin> ...   the start: filmed points, the imagined ones that stay, and the pieces
python build.py run <clip> <filmed world> <world out> <folder> [every=6] [steps=300] [last=3000] [cap=6e6]
<folder>/views.json: name, street, camera (M rows right, down, forward; X), f, cy, picture. Works with growgl.py, like grow.py"""
import sys, os, json, math, time, subprocess, types, numpy as np, torch, cv2
from common import *
from quilt import read, plan, STREETS, HALF, Ground, road, lanes, SOURCES
cmd,c=sys.argv[1:3]; D=WORK+c+'/'
if cmd=='start':
    from scipy.spatial import cKDTree
    base,last,state,folder,*new=sys.argv[3:]; Q=D+folder+'/'; os.makedirs(Q,exist_ok=True); s=torch.load(D+state,map_location='cpu',weights_only=False); W1=torch.load(D+last+'/world.pt',map_location='cpu',weights_only=False); n0=len(s['loose']); f=W1['filmed']; seen=s['L']['cone'][:n0]>0; assert int(seen.sum())==f; P={k:v[:n0].clone() for k,v in s['P'].items()}; L={k:v[:n0].clone() for k,v in s['L'].items() if k!='zone'}; low={k:v[:n0].clone() for k,v in s['low'].items()}; w=W1['splats']; wl=W1['limit']
    for k in P: P[k][seen]=w[k][:f]
    for k in L: L[k][seen]=wl[k][:f]
    zone=torch.zeros(n0,dtype=torch.int8); im={k:w[k][f:].clone() for k in P}; il={k:wl[k][f:].clone() for k in L}; iz=torch.zeros(len(im['means']),dtype=torch.int8)
    # what stood in the new streets before: imagined points go, filmed ones show only from outside
    G=Ground(D); rs=[road(lanes(D,a,b),G,3)['nodes'] for a,b,_ in SOURCES[c]]; names=[a.split('=') for a in new]; N=[plan(c,q)[2]['nodes'] for q,_ in names]; T=[cKDTree(r[:,:2]) for r in rs+N]
    def inside(X):
        """number of the new street in whose rebuilt part a point stands, 0: none; and how much of the asphalt at its beginning stays"""
        X=X.numpy(); d=np.stack([t.query(X[:,:2],workers=8)[0] for t in T],1); at=d.argmin(1); z=np.zeros(len(X),int); fade=np.ones(len(X),np.float32)
        for i,(q,_) in enumerate(names):
            n=N[i]; _,j=T[len(rs)+i].query(X[:,:2],workers=8); a=((X[:,:2]-n[j,:2])*n[j,3:5]).sum(1)+j*.25; o=(X[:,0]-n[j,0])*n[j,4]-(X[:,1]-n[j,1])*n[j,3]; S_=STREETS[c][q]; t1=min(S_['start'],S_['start2']); lane=np.abs(o)<HALF[S_['half']]+.05; me=(at==len(rs)+i)&(d[:,len(rs)+i]<62); z[me&(a>np.where(lane,t1+3.5,np.where(o>0,S_['start2'],S_['start'])))]=i+1; m=me&lane&(a>t1)&(a<=t1+3.5); fade[m]=np.clip(1-(a[m]-t1)/3.5,1e-3,1)
        return z,fade
    z,_=inside(P['means']); zone=torch.tensor(-z,dtype=torch.int8); z,fade=inside(im['means']); keep=torch.tensor(z==0); o=torch.sigmoid(im['opacities'])*torch.tensor(fade); im['opacities']=torch.logit(o.clamp(1e-4,.9999)); im={k:v[keep] for k,v in im.items()}; il={k:v[keep] for k,v in il.items()}; iz=iz[keep]; A=[(im,il,iz)]
    for i,(q,file) in enumerate(names):
        p=torch.tensor(read(D+file).copy()); A.append((dict(means=p[:,:3],quats=p[:,3:7],scales=p[:,7:10],opacities=p[:,10],sh0=(p[:,11:14]-.5)/.28209479),dict(dir=p[:,23:26],cone=p[:,26],near=p[:,27]*0),torch.full((len(p),),i+1,dtype=torch.int8)))
    P={k:torch.cat([P[k]]+[a[0][k].float() for a in A]) for k in P}; L={k:torch.cat([L[k]]+[a[1][k].float() for a in A]) for k in L}; n=len(P['means']); m=n-n0; low=dict(cone=torch.cat([low['cone'],torch.full((m,),math.radians(14))]),near=torch.cat([low['near'],torch.full((m,),.6)])); L['zone']=torch.cat([zone]+[a[2] for a in A]); torch.save(dict(P=P,L=L,low=low,loose=s['loose'],views=0),Q+'start.pt'); print('filmed',n0,'only from outside',int((zone<0).sum()),'imagined kept',int(keep.sum()),'of',len(keep),'pieces',[len(a[2]) for a in A[1:]],'all',n); sys.exit()
base,out,folder=sys.argv[3:6]; Q=D+folder+'/'; o=dict(every=6,steps=300,last=3000,cap=6e6,tone=1)
for a in sys.argv[6:]: k,v=a.split('='); o[k]=type(o[k])(float(v))
views=json.load(open(Q+'views.json')); gz=Ground(D); ZONE={q:i+1 for i,q in enumerate(STREETS[c])}; ROAD={q:plan(c,q)[2] for q in STREETS[c]}
class Server:
    def __init__(s): s.p=subprocess.Popen(['F:/tmp/tanitsim/gsenv/Scripts/python.exe','-W','ignore','growgl.py',c,base],stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.STDOUT,text=True,encoding='utf8',errors='replace'); print('drawing',s.read(),flush=True)
    def read(s):
        for l in s.p.stdout:
            if l.startswith('@'):
                a=json.loads(l[1:])
                if 'error' in a: raise RuntimeError(a['error'])
                return a
            print('  ',l.rstrip()[:300],flush=True)
        raise RuntimeError('the drawing program ended')
    def ask(s,**q): s.p.stdin.write(json.dumps(q)+'\n'); s.p.stdin.flush(); return s.read()
sys.modules['depth_anything_3.utils.export']=types.SimpleNamespace(export=None)
from depth_anything_3.api import DepthAnything3
from PIL import Image
import logging; logging.disable(logging.INFO)
net=DepthAnything3.from_pretrained('depth-anything/DA3-LARGE-1.1',cache_dir=os.environ.get('REAL_DEPTH','F:/tmp/tanitsim/hf/hub')).eval().to('cuda')
for v in views:
    im=cv2.imread(v['picture'])[...,::-1]; v['w'],v['h']=v.get('w',1344),v.get('h',576); v['im']=im if im.shape[:2]==(v['h'],v['w']) else cv2.resize(im,(v['w'],v['h']),interpolation=cv2.INTER_AREA); v['K']=np.array([[v['f'],0,v['w']/2],[0,v['f'],v['h']*v['cy']],[0,0,1.]]); V=np.eye(4); V[:3,:3]=v['M']; V[:3,3]=-V[:3,:3]@np.array(v['X']); v['V']=V
# distances of all pictures of one direction of a street together, so that they agree with each other
groups={}
for i,v in enumerate(views): groups.setdefault((v['street'],v['name'][1]),[]).append(i)
for g in groups.values():
    with torch.inference_mode(): q=net.inference([Image.fromarray(views[i]['im'].copy()) for i in g],extrinsics=np.array([views[i]['V'] for i in g],np.float32),intrinsics=np.array([views[i]['K'] for i in g],np.float32),process_res=1008)
    for i,d in zip(g,q.depth): views[i]['d']=cv2.resize(np.asarray(d,np.float32),(views[i]['w'],views[i]['h']),interpolation=cv2.INTER_LINEAR)
del net; torch.cuda.empty_cache(); gl=Server(); print('start',gl.ask(do='state',file=Q+'start.pt',put=False),flush=True); tmp=Q+'tmp.npz'
def ground(v,ray):
    """distance to the new road and its pavement, and where they are"""
    n=ROAD[v['street']]['nodes']; from scipy.spatial import cKDTree
    t=cKDTree(n[:,:2]); X=np.array(v['X']); low=ray[...,2]<-.01; z=np.where(low,1.4/np.maximum(-ray[...,2],.01),200.)
    for _ in range(5): p=X+ray*z[...,None]; e,j=t.query(p[::4,::4,:2].reshape(-1,2),workers=8); h_=cv2.resize(n[j,2].reshape(p[::4,::4,0].shape).astype(np.float32),(v['w'],v['h']),interpolation=cv2.INTER_LINEAR); z=np.where(low,np.clip(.5*z+.5*(X[2]-h_)/np.maximum(-ray[...,2],.01),.5,200),z)
    p=X+ray*z[...,None]; e,_=t.query(p[::2,::2,:2].reshape(-1,2),workers=8); e=cv2.resize(e.reshape(p[::2,::2,0].shape).astype(np.float32),(v['w'],v['h']),interpolation=cv2.INTER_LINEAR); return z.astype(np.float32),low&(z<90)&(e<HALF[STREETS[c][v['street']]['half']]-.1)
def sky_of(im,d,alpha,hor):
    """sky: calm, pale, far, above the horizon and connected to the upper edge without anything standing above it"""
    q=cv2.GaussianBlur(im,(0,0),1.5).astype(np.float32); h,w=d.shape; e=np.maximum(np.abs(cv2.Sobel(q,cv2.CV_32F,1,0,ksize=3)).max(2),np.abs(cv2.Sobel(q,cv2.CV_32F,0,1,ksize=3)).max(2))/4; y=np.mgrid[0:h,0:w][0]; top=np.median(q[:6].reshape(-1,3)[q[:6].reshape(-1,3).min(1)>150],0) if (q[:6].min(2)>150).any() else np.array([205,208,214.]); calm=(e<5)&(np.abs(q-top).max(2)<34)&(y<hor+4)&((d>np.quantile(d,.5))|(alpha<.3)); n,lab=cv2.connectedComponents(calm.astype(np.uint8),connectivity=4); hit=np.bincount(lab[:3].ravel(),minlength=n)>25; hit[0]=False; size=np.bincount(lab.ravel(),minlength=n); far=np.bincount(lab.ravel(),weights=(alpha<.3).ravel(),minlength=n)/np.maximum(size,1); s=(hit|(far>.6)&(size>40))[lab]&calm
    return cv2.morphologyEx(s.astype(np.uint8),cv2.MORPH_CLOSE,np.ones((3,3)))>0
def tone(v,im):
    """the picture gets the brightness and colour of the film: slow correction from the places where real film pixels are known (npz: real), their median elsewhere"""
    if not v.get('film'): return im,None
    R=cv2.imread(v['film']+'.png')[...,::-1].astype(np.float32)+4; g=(np.load(v['film']+'.npz')['real'].astype(np.float32)>.97); N=im.astype(np.float32)+4; e=np.log(cv2.GaussianBlur(R,(0,0),6)/cv2.GaussianBlur(N,(0,0),6)); g&=np.abs(e).max(2)<.45
    if g.mean()<.05: return im,None
    m=np.median(e[g],0); k=cv2.GaussianBlur(g.astype(np.float32),(0,0),45)[...,None]; q=(cv2.GaussianBlur(((e-m)*g[...,None]).astype(np.float32),(0,0),45)+0*k)/np.maximum(k,.25)+m; return np.clip(N*np.exp(q)-4,0,255),np.exp(m)
bl=lambda a,s: cv2.GaussianBlur(a.astype(np.float32),(0,0),s); fine=lambda a: bl(np.abs(a.astype(np.float32).mean(2)-bl(a,1.3).mean(2)),7); t0=time.time()
for n,v in enumerate(views):
    w,h,K=v['w'],v['h'],v['K']; cam=dict(V=v['V'].tolist(),K=K.tolist(),w=w,h=h,zone=ZONE[v['street']]); gl.ask(do='view',cam=cam,out=tmp); raw=dict(np.load(tmp)); toned,g0=tone(v,v['im']); v['im']=toned.astype(np.float32); a=raw['alpha'].astype(np.float32); r=raw['depth'].astype(np.float32); y,x=np.mgrid[0:h,0:w].astype(np.float32); ray=np.stack([(x+.5-K[0,2])/K[0,0],(y+.5-K[1,2])/K[1,1],np.ones_like(x)],-1)@v['V'][:3,:3]; hor=K[1,2]+K[1,1]*math.tan(math.asin(np.clip(v['V'][2,2],-1,1)))
    A_,B_=bl(raw['im'],3),bl(v['im'],3); same=(a>.9)&(np.abs(A_-B_).max(2)<34)&(r>1); g=np.array([np.median(A_[same][:,i]/np.maximum(B_[same][:,i],12)) for i in range(3)]) if same.sum()>9000 and o['tone'] and g0 is None else np.ones(3); g=np.clip(g,.75,1.3); im=np.clip(v['im']*g,0,255); same=(a>.9)&(np.abs(A_-bl(im,3)).max(2)<24)&(r>1)&(r<90); zg,rd=ground(v,ray)
    # inverse distance of the picture fitted to what the world already shows there and to the road, without outliers
    ok=same|rd; tr=np.where(rd,zg,r); d=np.maximum(v['d'],.05); s=np.flatnonzero(ok.ravel()); s=s[::max(1,len(s)//50000)]; di,t=d.ravel()[s],tr.ravel()[s]; f,b=float(np.median(di/t)),0.; f0=f; wt=lambda e,q: 1/(1+(e/q)**2)
    for q in np.geomspace(.6,.06,14): e=t*(f/di+b)-1; k=wt(e,q); u1,u2=t/di,t; f,b=np.linalg.solve([[np.sum(k*u1*u1),np.sum(k*u1*u2)],[np.sum(k*u1*u2),np.sum(k*u2*u2)+1e-3*k.sum()*900]],[np.sum(k*u1),np.sum(k*u2)])
    if f<.05*f0: f,b=f0,0.
    d1=1/np.clip(f/d+b,1/250,2.); e=np.log(np.maximum(tr,.1)/d1); m=(ok&(np.abs(e)<.4)).astype(np.float32); e=np.where(m>0,e,0).astype(np.float32); fld=np.zeros((h,w),np.float32); have=np.zeros((h,w),np.float32)
    for q in (8,24,70): k=bl(m,q); u=bl(e*m,q)/np.maximum(k,1e-6); k=np.clip(k/.15,0,1)*(1-have); fld+=u*k; have+=k
    d2=d1*np.exp(fld); sk=sky_of(v['im'],v['d'],a,hor); d2=np.where(rd&(np.abs(np.log(d2/zg))<.35),zg,d2); fits=same&(np.abs(np.log(np.maximum(r,.1)/d2))<.12); dull=(fine(raw['im'])<.62*fine(im))&(r<28)&~rd; dull=cv2.morphologyEx(dull.astype(np.uint8),cv2.MORPH_OPEN,np.ones((15,15)))>0; wrong=~same&~sk&(a>=0); wrong=cv2.morphologyEx(cv2.morphologyEx(wrong.astype(np.uint8),cv2.MORPH_OPEN,np.ones((3,3))),cv2.MORPH_CLOSE,np.ones((9,9))); hole=((cv2.dilate(wrong,np.ones((5,5)))>0)|dull)&~sk; d2=np.where(fits&~dull&~rd,r,d2); blue=cv2.GaussianBlur(cv2.erode(sk.astype(np.uint8),np.ones((3,3))).astype(np.float32),(0,0),1.)[...,None]; im=im*(1-blue)+raw['sky'].astype(np.float32)*blue; np.savez(Q+v['name']+'-new.npz',im=np.clip(im,0,255).astype(np.uint8),depth=d2.astype(np.float16),hole=hole.astype(np.uint8),sky=sk.astype(np.uint8)); j=gl.ask(do='add',cam=cam,file=Q+v['name']+'-new.npz'); near=np.clip(255-1.6*d2,0,255).astype(np.uint8); cv2.imwrite(Q+v['name']+'-check.jpg',np.vstack([np.hstack([raw['im'][...,::-1],np.clip(im,0,255).astype(np.uint8)[...,::-1]]),np.hstack([cv2.applyColorMap(near,cv2.COLORMAP_TURBO),cv2.merge([(sk*200).astype(np.uint8),(same*200).astype(np.uint8),(hole*200).astype(np.uint8)])])])[::2,::2],[1,88]); print(v['name'],'same',round(float(same.mean()),2),'new',round(float(hole.mean()),2),'sky',round(float(sk.mean()),2),'gain',(g if g0 is None else g0).round(2),'factor',round(1/f,3),'off',round(float(np.median(np.abs(e[m>0]))),3),{q:j[q] for q in ('new','hidden_side','hidden_near','kept','points')},flush=True)
    if (n+1)%o['every']==0: l=list(range(max(0,n+1-2*o['every']),n+1)); print('  ',gl.ask(do='mend',ids=l),gl.ask(do='fit',steps=o['steps'],ids=l),round((time.time()-t0)/60,1),'min',flush=True)
for q in range(2): print(gl.ask(do='mend'),gl.ask(do='fit',steps=o['last']//3),flush=True)
print(gl.ask(do='clear'),gl.ask(do='thin',cap=o['cap'],zones=True),gl.ask(do='fit',steps=o['last']//3),gl.ask(do='clear'),gl.ask(do='film'),gl.ask(do='save',out=out),flush=True)
for v in views: gl.ask(do='view',cam=dict(V=v['V'].tolist(),K=v['K'].tolist(),w=v['w'],h=v['h']),out=tmp); cv2.imwrite(Q+v['name']+'-end.jpg',np.load(tmp)['im'][...,::-1],[1,92])
def between(a,b,f):
    M=np.array(a['M'])*(1-f)+np.array(b['M'])*f; u,_,w_=np.linalg.svd(M); V=np.eye(4); V[:3,:3]=u@w_; V[:3,3]=-V[:3,:3]@(np.array(a['X'])*(1-f)+np.array(b['X'])*f); return V
os.makedirs(Q+'mid',exist_ok=True)  # places between the painted pictures: nobody painted them, so they show how good the world itself is
for g in groups.values():
    for i,j in zip(g,g[1:]): a,b=views[i],views[j]; gl.ask(do='view',cam=dict(V=between(a,b,.5).tolist(),K=a['K'].tolist(),w=a['w'],h=a['h']),out=tmp); cv2.imwrite(f"{Q}mid/{a['name']}.png",np.load(tmp)['im'][...,::-1])
os.remove(tmp); gl.p.stdin.write('{"do":"end"}\n'); gl.p.stdin.flush(); print('ready',round((time.time()-t0)/60,1),'min')
