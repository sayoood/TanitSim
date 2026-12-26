"""The still world of a drive as 3D Gaussians (gsplat, MCMC strategy), made for driving: learns glass reflections, brightness per picture, small camera
corrections and a sky map; road points lie flat on a smooth ground.
python train.py <clip> <name> [key=value ...]  ->  <work>/<clip>/<name>/ (world.pt, report.json, pictures)"""
import sys, os, json, time, math, random, numpy as np, torch, cv2, torch.nn.functional as F
from gsplat import rasterization, MCMCStrategy
from common import *
c,name=sys.argv[1:3]; o=dict(steps=15000,cap=1500000,test=8,sh=1,ground=1.,depth=.2,scale=1.,seed=1,size=1.,flat=1.,look=1,glass=1,pose=1,free=1,dense=1,rows=0,solid=.1,dead=.005,skytv=.05,extra='',init='',noise=2e5,opa=.01,sreg=.01,lp=0.,dlog=0.,polish=0,need=0,weak=0.,first=0,last=10**9)
for a in sys.argv[3:]: k,v=a.split('='); o[k]=type(o[k])(float(v)) if not isinstance(o[k],str) else v
random.seed(o['seed']); np.random.seed(o['seed']); torch.manual_seed(o['seed']); dev='cuda'; D=WORK+c+'/'; out=D+name+'/'; os.makedirs(out,exist_ok=True)
z=np.load(D+'scene.npz'); sel=np.arange(len(z['keys']))[int(o['first']):int(min(o['last'],len(z['keys'])))]; keys=z['keys'][sel]; n=len(keys); w,h=int(W*o['size']),int(H*o['size'])
K0=torch.tensor(z['K'],dtype=torch.float32,device=dev); K0[:2]*=o['size']; R=torch.tensor(z['R'][sel],dtype=torch.float32,device=dev); t=torch.tensor(z['t'][sel],dtype=torch.float32,device=dev); Cc=z['C'][sel]
hood=cv2.imread(D+'uhood.png',0)>0
# parked vehicles belong to the still world; only what moves (or was seen too shortly to know) is left out
PARK=[q['id'] for q in json.load(open(D+'objects.json')) if q['still'] and q['kind']!='person'] if os.path.exists(D+'objects.json') else []
PARK+=REVIEW[c]['parked']
def load(i):
    im=cv2.cvtColor(cv2.imread(f'{D}u/{keys[i]:05d}.jpg'),cv2.COLOR_BGR2RGB); lab=label(c,keys[i]); lab[np.isin(lab,PARK)]=0; mv=(lab>0).astype(np.uint8); mv=cv2.dilate(mv,np.ones((9,9),np.uint8))
    # soft shadow under a vehicle: the outline is stretched downwards
    for q in np.unique(lab):
        if q:
            y,x=np.nonzero(lab==q); 
            if len(y)<40: continue
            y1,hh=y.max(),y.max()-y.min(); a=int(max(3,.16*hh)); mv[max(0,y1-int(.12*hh)):min(H,y1+a),max(0,x.min()-a//2):min(W,x.max()+a//2)]=1
    m=((mv==0)&~hood); g=np.load(f'{D}depth/{keys[i]:05d}.npz'); d,cf,sk,df=[g[k].astype(np.float32) for k in ('depth','conf','sky','differ')]
    if o['size']!=1: im=cv2.resize(im,(w,h),interpolation=cv2.INTER_AREA); m=cv2.resize(m.astype(np.uint8),(w,h),interpolation=cv2.INTER_NEAREST)>0
    return im,m,d,np.where((sk>.5)|(d>300),1,0).astype(np.uint8),np.where(df<.12,1.,0).astype(np.float32)
t0=time.time()
from concurrent.futures import ThreadPoolExecutor
with ThreadPoolExecutor(12) as ex: data=list(ex.map(load,range(n)))
I=torch.from_numpy(np.stack([d[0] for d in data])); M=torch.from_numpy(np.stack([d[1] for d in data])); Dp=torch.from_numpy(np.stack([d[2] for d in data])); Sk=torch.from_numpy(np.stack([d[3] for d in data])); Tr=torch.from_numpy(np.stack([d[4] for d in data])); del data
print('pictures loaded',n,round(time.time()-t0),'s',flush=True); dh,dw=Dp.shape[1:]
test=[i for i in range(n) if o['test'] and i%int(o['test'])==4]; train=[i for i in range(n) if i not in test]
# ---- the film pictures between the used ones: kept as files in memory, opened by helpers while the card works
B=np.load(D+'between.npz') if o['dense'] and os.path.exists(D+'between.npz') else None; between=[]
if B is not None:
    pos={int(q):j for j,q in enumerate(sel)}; between=[j for j in range(len(B['keys'])) if int(B['left'][j]) in pos and int(B['left'][j])+1 in pos and pos[int(B['left'][j])] not in test and pos[int(B['left'][j])+1] not in test]; bR=torch.tensor(B['R'],dtype=torch.float32,device=dev); bt=torch.tensor(B['t'],dtype=torch.float32,device=dev)
    files={j:(open(f"{D}ub/{B['keys'][j]:05d}.jpg",'rb').read(),open(f"{D}umb/{B['keys'][j]:05d}.png",'rb').read()) for j in between}; import queue, threading; waiting=queue.Queue(12); print('pictures between',len(between),flush=True)
    def opener(seed):
        r=random.Random(seed)
        while True:
            j=r.choice(between); a=cv2.cvtColor(cv2.imdecode(np.frombuffer(files[j][0],np.uint8),1),cv2.COLOR_BGR2RGB); m=cv2.imdecode(np.frombuffer(files[j][1],np.uint8),0)==0
            if o['size']!=1: a=cv2.resize(a,(w,h),interpolation=cv2.INTER_AREA); m=cv2.resize(m.astype(np.uint8),(w,h),interpolation=cv2.INTER_NEAREST)>0
            waiting.put((j,torch.from_numpy(a),torch.from_numpy(m)))
    for q in range(3): threading.Thread(target=opener,args=(o['seed']*10+q,),daemon=True).start()
# ---- ground: smooth height over the map, from the depth pictures (road seen from the own lane), then points
ground=None
def lift(i,step,near=0,far=1e9):
    yy,xx=np.mgrid[0:dh:step,0:dw:step]; d=Dp[i].numpy()[yy,xx]; ux=(xx+.5)*W/dw; uy=(yy+.5)*H/dh; ok=(d>near)&(d<far)&(Sk[i].numpy()[yy,xx]==0)&(Tr[i].numpy()[yy,xx]>0)
    mm=M[i].numpy(); ok&=mm[np.clip((uy*o['size']).astype(int),0,h-1),np.clip((ux*o['size']).astype(int),0,w-1)]>0
    k=z['K']; p=np.c_[(ux[ok]-W/2)/k[0,0]*d[ok],(uy[ok]-H/2)/k[1,1]*d[ok],d[ok]]; X=(p-z['t'][sel][i])@z['R'][sel][i]; col=I[i].numpy()[np.clip((uy[ok]*o['size']).astype(int),0,h-1),np.clip((ux[ok]*o['size']).astype(int),0,w-1)]
    return X,col,d[ok]
gm=np.load(D+'ground.npz') if os.path.exists(D+'ground.npz') else None
if gm is not None: ground=torch.tensor(gm['height'],dtype=torch.float32,device=dev)[None,None]; gmask=torch.tensor(gm['mask'].astype(np.float32),device=dev)[None,None]; gx0,gy0,gs=gm['x0'],gm['y0'],gm['step']
def gsample(g,xy):
    H2,W2=g.shape[2:]; q=torch.stack([(xy[:,0]-float(gx0))/float(gs)/(W2-1)*2-1,(xy[:,1]-float(gy0))/float(gs)/(H2-1)*2-1],-1)[None,None]; return F.grid_sample(g,q,align_corners=True,padding_mode='border')[0,0,0]
X,Cl=[],[]
# ---- known empty air: where this car and all other moving vehicles drove, nothing can stand
def freemap():
    a=np.zeros(gm['height'].shape,np.float32); px=lambda p: np.round((p-np.array([float(gx0),float(gy0)]))/float(gs)*16).astype(np.int32)
    def lay(xy,ya,L,W_,top,fwd=0): u=np.array([math.cos(ya),math.sin(ya)]); v=np.array([-u[1],u[0]]); m=np.zeros_like(a); q=np.array([xy+u*(fwd+x*L/2)+v*y*W_/2 for x,y in((1,1),(1,-1),(-1,-1),(-1,1))]); cv2.fillConvexPoly(m,px(q)[:,None],top,cv2.LINE_8,4); np.maximum(a,m,out=a)
    for i in range(len(z['C'])): r=z['R'][i][2]; lay(z['C'][i,:2],math.atan2(r[1],r[0]),3.2,1.7,1.35,.6)
    for q in json.load(open(D+'objects.json')) if os.path.exists(D+'objects.json') else []:
        if q['still'] or q['kind']=='person': continue
        for (x,y),w_ in zip(q['xy'],q['yaw']): lay(np.array([x,y]),w_,q['size'][0]*.9+1,q['size'][1]*.86,q['size'][2]*.85)
    return a
FREE=torch.tensor(freemap(),device=dev)[None,None] if o['free'] and gm is not None else None
# distance of every place from the filmed way: points that float beside or above the camera, outside of its view, would hang like a veil in front of a turned eye
def waymap(): a=np.ones(gm['height'].shape,np.uint8); q=np.round((z['C'][:,:2]-np.array([float(gx0),float(gy0)]))/float(gs)).astype(np.int32); cv2.polylines(a,[q[:,None]],False,0,1); return cv2.distanceTransform(a,cv2.DIST_L2,5).astype(np.float32)*float(gs)
WAY=torch.tensor(waymap(),device=dev)[None,None] if FREE is not None else None; UP=float(gm['camera']) if gm is not None else 0.
if o['init']: Wi=torch.load(D+o['init']+'/world.pt',map_location=dev,weights_only=False); S=Wi['splats']
else:
    P=[z['points']]; Q=[z['color']]; Z=[np.full(len(z['points']),20.)]
    for i in train[::2]: a,b,d=lift(i,5,1.5,160); r=np.random.rand(len(a))<np.clip(.02+.10*np.minimum(1,12/d),0,1); P.append(a[r]);Q.append(b[r]);Z.append(d[r])
    P,Q,Z=np.concatenate(P),np.concatenate(Q),np.concatenate(Z); 
    # one point per cell; cells grow with the distance from the path
    from scipy.spatial import cKDTree
    far=cKDTree(Cc).query(P)[0]; cell=np.clip(far*.008,.06,2.); key=np.floor(P/cell[:,None]).astype(np.int64); key=np.c_[key,np.round(np.log2(cell)*2)]; _,u=np.unique(key,axis=0,return_index=True); P,Q=P[u],Q[u]
    if len(P)>o['cap']*.6: r=np.random.choice(len(P),int(o['cap']*.6),False); P,Q=P[r],Q[r]
    dn=cKDTree(P).query(P,k=4)[0][:,1:].mean(1).clip(.01,3); print('start points',len(P),flush=True)
    S=dict(means=torch.tensor(P,dtype=torch.float32),scales=torch.tensor(np.log(dn*.8),dtype=torch.float32)[:,None].repeat(1,3),quats=F.normalize(torch.randn(len(P),4),dim=1),opacities=torch.full((len(P),),math.log(.5/.5)),sh0=torch.tensor((Q/255-.5)/.28209479,dtype=torch.float32),shN=torch.zeros(len(P),(int(o['sh'])+1)**2-1,3))
splats=torch.nn.ParameterDict({k:torch.nn.Parameter(v.to(dev).contiguous()) for k,v in S.items()})
lr=dict(means=3e-3,scales=5e-3,quats=1e-3,opacities=3e-2,sh0=2.5e-3,shN=2.5e-3/20); opt={k:torch.optim.Adam([{'params':splats[k],'lr':v}],eps=1e-15,betas=(.9,.999)) for k,v in lr.items()}
# ---- picture model: brightness and colour per picture, glass layer, camera corrections, sky
look=torch.nn.Parameter(torch.zeros(n,6,device=dev)); glassT=torch.nn.Parameter(torch.zeros(1,1,68,120,device=dev)); glassV=torch.nn.Parameter(torch.full((1,3,135,240),-7.,device=dev)); pose=torch.nn.Parameter(torch.zeros(n,6,device=dev)); sky=torch.nn.Parameter(torch.full((1,3,512,2048),1.,device=dev)); bpose=torch.nn.Parameter(torch.zeros(len(B['keys']) if B is not None else 1,6,device=dev)); rows=torch.nn.Parameter(torch.zeros(1,device=dev))  # rows: seconds between the first and the last picture row
if o['init']:
    for k_,v_ in dict(look=look,glassT=glassT,glassV=glassV,sky=sky,pose=pose).items(): v_.data.copy_(Wi[k_].to(dev))
    del Wi
tm=z['time'][sel]; Vel=torch.tensor(np.gradient(Cc,tm,axis=0),dtype=torch.float32,device=dev)
ol=torch.optim.Adam([{'params':[look],'lr':2e-3},{'params':[glassT],'lr':2e-3},{'params':[glassV],'lr':2e-2},{'params':[pose],'lr':2e-5},{'params':[sky],'lr':1e-2},{'params':[rows],'lr':2e-5 if o['rows'] else 0.},{'params':[bpose],'lr':2e-5}],eps=1e-15)
NEED=None
if o['need']:
    # points that contribute nothing move to where the picture is still wrong (by the pull on the place of each point), not to where much is solid already
    import gsplat.strategy.ops as gops
    def by_need(op): v=NEED[0]/NEED[1].clamp(min=1); v=v/v[v>0].quantile(.98).clamp(min=1e-12) if len(v)<16e6 and (v>0).any() else v; return (v.clamp(0,1)+.02)*op.clamp(min=.05)
    def moved(params,opts,dead,binoms,low,extra=0):
        global NEED
        op_=torch.sigmoid(params['opacities']); pr=by_need(op_); 
        if dead is not None: di=dead.nonzero()[:,0]; pr=pr.masked_fill(dead,0); k=len(di)
        else: k=extra
        # a real split: two smaller points side by side within the old one
        si=torch.multinomial(pr,k); qn=F.normalize(params['quats'][si],dim=-1); a_,b_,c_,d_=qn.unbind(-1); Rq=torch.stack([1-2*(c_*c_+d_*d_),2*(b_*c_-a_*d_),2*(b_*d_+a_*c_),2*(b_*c_+a_*d_),1-2*(b_*b_+d_*d_),2*(c_*d_-a_*b_),2*(b_*d_-a_*c_),2*(c_*d_+a_*b_),1-2*(b_*b_+c_*c_)],-1).reshape(-1,3,3); off=(Rq@(torch.exp(params['scales'][si])*torch.randn(k,3,device=dev).clamp(-1.5,1.5)*.7)[...,None])[...,0]
        def pf(name,p):
            if name=='scales': p[si]=p[si]-math.log(1.5)
            low_=p[si].clone()
            if name=='means': p[si]=low_+off; low_=low_-off
            if dead is not None: p[di]=low_
            else: p=torch.cat([p,low_])
            return torch.nn.Parameter(p,requires_grad=p.requires_grad)
        def of(key,v):
            if dead is not None: v[si]=0; v[di]=0; return v
            return torch.cat([v,torch.zeros((k,*v.shape[1:]),device=v.device)])
        gops._update_param_with_optimizer(pf,of,params,opts); m=len(params['means']); NEED=[torch.zeros(m,device=dev),torch.zeros(m,device=dev)]
    class Need(MCMCStrategy):
        @torch.no_grad()
        def _relocate_gs(self,params,opts,binoms):
            dead=torch.sigmoid(params['opacities'].flatten())<=self.min_opacity; n_=int(dead.sum()); 
            if n_: moved(params,opts,dead,binoms,self.min_opacity)
            return n_
        @torch.no_grad()
        def _add_new_gs(self,params,opts,binoms):
            now=len(params['means']); n_=max(0,min(self.cap_max,int(1.05*now))-now)
            if n_: moved(params,opts,None,binoms,self.min_opacity,n_)
            return n_
    NEED=[torch.zeros(len(splats['means']),device=dev),torch.zeros(len(splats['means']),device=dev)]
strat=(Need if o['need'] else MCMCStrategy)(cap_max=int(o['cap']),noise_lr=o['noise'],refine_start_iter=500,refine_stop_iter=int(o['steps']*.8),refine_every=100,min_opacity=o['dead']); state=strat.initialize_state(); strat.check_sanity(splats,opt)
yy,xx=torch.meshgrid(torch.arange(h,device=dev)+.5,torch.arange(w,device=dev)+.5,indexing='ij'); ray=torch.stack([(xx-w/2)/K0[0,0],(yy-h/2)/K0[1,1],torch.ones_like(xx)],-1); ray=ray/ray.norm(dim=-1,keepdim=True)
def rod(v):
    a=v.norm()+1e-12; k=v/a; Kx=torch.stack([torch.stack([v.new_zeros(()),-k[2],k[1]]),torch.stack([k[2],v.new_zeros(()),-k[0]]),torch.stack([-k[1],k[0],v.new_zeros(())])]); return torch.eye(3,device=dev)+torch.sin(a)*Kx+(1-torch.cos(a))*Kx@Kx
def view(i,on=True):
    V=torch.eye(4,device=dev); q=pose[i] if on and o['pose'] else pose[i].detach()*0; r=rod(q[:3]) if on and o['pose'] else torch.eye(3,device=dev); V=torch.cat([torch.cat([r@R[i],(r@t[i]+q[3:]*20)[:,None]],1),V[3:]],0); return V
under=torch.full((3,),.4,device=dev)
def skyof(V):
    # there is no sky below the horizon: a changing plain colour stands there, so the training cannot hide the street in it
    d=ray@V[:3,:3]; u=torch.atan2(d[...,0],d[...,1])/math.pi; v=(-torch.asin(d[...,2].clamp(-1,1))/(math.pi/2)); q=F.grid_sample(sky,torch.stack([u,v],-1)[None],align_corners=False,padding_mode='border')[0].permute(1,2,0); return torch.where(d[...,2:]<-.02,under,q)
def draw(V,mode='RGB+ED',deg=None,KK=None,vel=None):
    X=splats['means']
    if vel is not None and o['rows']: p=X.detach()@V[:3,:3].T+V[:3,3]; row=(p[:,1]/p[:,2].clamp(min=.2)*K0[1,1]/h).clamp(-.5,.5)*(p[:,2]>.2); X=X-(rows*row)[:,None]*vel
    r,a,info=rasterization(X,splats['quats'],torch.exp(splats['scales']),torch.sigmoid(splats['opacities'])*front(X,V,K0 if KK is None else KK,w,h),torch.cat([splats['sh0'][:,None],splats['shN']],1),V[None],(K0 if KK is None else KK)[None],w,h,sh_degree=int(o['sh']) if deg is None else deg,packed=False,near_plane=.2,far_plane=1e4,render_mode=mode,rasterize_mode='antialiased',absgrad=bool(o['need'])); return r[0],a[0],info
def picture(rgb,a,V,i,lk=None):
    im=rgb+(1-a)*skyof(V).clamp(0,1.2)
    if lk is None: lk=look[i]
    if o['look']: im=im*torch.exp(lk[:3])+lk[3:]
    if o['glass']: im=im*(1-F.interpolate(torch.sigmoid(glassT-4),(h,w),mode='bilinear')[0].permute(1,2,0))+F.interpolate(torch.sigmoid(glassV),(h,w),mode='bilinear')[0].permute(1,2,0)
    return im
from tones import fit as fit_tone, smooth
def tone(i,base,gt,m):
    if o['glass']: gt=(gt-F.interpolate(torch.sigmoid(glassV),(h,w),mode='bilinear')[0].permute(1,2,0))/(1-F.interpolate(torch.sigmoid(glassT-4),(h,w),mode='bilinear')[0].permute(1,2,0))
    q=fit_tone(base,gt,m[...,0]); return look[i].detach().clone() if q is None else q
@torch.no_grad()
def tones():
    """all used pictures at once, then smooth over time"""
    global under
    under=torch.full((3,),.4,device=dev); new=look.detach().clone(); old=(look[1:]-look[:-1]).abs().mean().item()
    for i in train: V=view(i); r,a,_=draw(V); new[i]=tone(i,(r[...,:3]+(1-a)*skyof(V).clamp(0,1.2)),I[i].to(dev).float()/255,M[i].to(dev)[...,None].float())
    look.data.copy_(smooth(new,train)); print('tones in closed form, mean jump',round(old,4),'->',round((look[1:]-look[:-1]).abs().mean().item(),4),flush=True)
g1=torch.tensor([math.exp(-(x-5)**2/4.5) for x in range(11)],device=dev); g1=(g1/g1.sum()); 
def blur(x): q=x.shape[1]; return F.conv2d(F.conv2d(x,g1.view(1,1,1,11).expand(q,1,1,11),padding=(0,5),groups=q),g1.view(1,1,11,1).expand(q,1,11,1),padding=(5,0),groups=q)
def ssim(a,b): ma,mb=blur(a),blur(b); sa=blur(a*a)-ma*ma; sb=blur(b*b)-mb*mb; sab=blur(a*b)-ma*mb; return ((2*ma*mb+1e-4)*(2*sab+9e-4)/((ma*ma+mb*mb+1e-4)*(sa+sb+9e-4)))
import lpips; LP=None; LV=lpips.LPIPS(net='vgg',verbose=False).to(dev).eval() if o['lp'] else None
if LV is not None: LV.requires_grad_(False)
from concurrent.futures import ThreadPoolExecutor; POOL=ThreadPoolExecutor(6); gray=lambda x: cv2.cvtColor(x,cv2.COLOR_RGB2GRAY)
@torch.no_grad()
def polish(i,lk=None,later=None):
    """camera place of one picture from the displacement drawn -> film: the small movement that explains it is measured, not learned"""
    V=view(i); r_,a_,_=draw(V); im=(picture(r_[...,:3],a_,V,i,lk).clamp(0,1)*255).byte().cpu().numpy(); d=r_[...,3].cpu().numpy(); gt=I[i].numpy(); ok=M[i].numpy()>0
    if later is not None: later.append((i,V,POOL.submit(fit,im,d,gt,ok))); return None
    return place_(i,V,fit(im,d,gt,ok))
def fit(im,d,gt,ok):
    # which small movement of the camera explains the displacement
    dis=cv2.DISOpticalFlow_create(cv2.DISOPTICAL_FLOW_PRESET_MEDIUM); A_,B_=gray(im),gray(gt); f=dis.calc(A_,B_,None); b=dis.calc(B_,A_,None); fl=B_.astype(np.float32); tex=cv2.GaussianBlur((fl-cv2.GaussianBlur(fl,(0,0),3))**2,(0,0),6)>30
    v,u=np.mgrid[4:h-4:6,4:w-4:6]; m=(ok&tex)[v,u]&(d[v,u]<90)&(d[v,u]>1.5); u,v=u[m],v[m]; F_=f[v,u]; back=b[np.clip((v+F_[:,1]).round().astype(int),0,h-1),np.clip((u+F_[:,0]).round().astype(int),0,w-1)]; good=np.linalg.norm(F_+back,axis=1)<.7; u,v,F_=u[good],v[good],F_[good]
    if len(u)<400: return None
    f0=float(K0[0,0]); Z=d[v,u]; x,y=(u-w/2)/f0,(v-h/2)/f0; e0=np.zeros_like(x); A=np.stack([np.stack([1/Z,e0,-x/Z,-x*y,1+x*x,-y],1),np.stack([e0,1/Z,-y/Z,-(1+y*y),x*y,x],1)],1)*f0; wt=np.ones(len(u)); reg=np.diag([30.,30.,30.,300.,300.,300.])
    for _ in range(12): q=np.linalg.lstsq(np.r_[(A*wt[:,None,None]).reshape(-1,6),reg],np.r_[(F_*wt[:,None]).reshape(-1),np.zeros(6)],rcond=None)[0]; e=np.linalg.norm(F_-A@q,axis=1); wt=1/np.sqrt(1+(e/.7)**2)
    return float(np.median(np.linalg.norm(F_,axis=1))),float(np.median(e)),q*min(1,.04/max(1e-9,np.abs(q[:3]).max()),.003/max(1e-9,np.abs(q[3:]).max()))
@torch.no_grad()
def place_(i,V,res):
    if res is None: return None
    before,after,q=res; T=torch.tensor(q,dtype=torch.float32,device=dev); Rn=rod(T[3:])@V[:3,:3]; tn=rod(T[3:])@V[:3,3]+T[:3]; dR=(Rn@R[i].T).double(); an=torch.acos(((dR.trace()-1)/2).clamp(-1,1)); ax=torch.stack([dR[2,1]-dR[1,2],dR[0,2]-dR[2,0],dR[1,0]-dR[0,1]])/2*(an/torch.sin(an) if an>1e-6 else 1); pose.data[i,:3]=ax.float(); pose.data[i,3:]=(tn-rod(pose.data[i,:3])@t[i])/20; return before,after
def polish_all(s):
    q=[]; later=[]
    for i in train:
        polish(i,later=later)
        if len(later)>=12: a,V_,b=later.pop(0); q.append(place_(a,V_,b.result()))
    q+=[place_(a,V_,b.result()) for a,V_,b in later]; q=np.array([a for a in q if a]); print('step',s,'camera places measured: displacement',np.round(np.median(q[:,0]),2),'->',np.round(np.median(q[:,1]),2),'pixels',flush=True); st=ol.state.get(pose); 
    if st: st['exp_avg'].zero_(); st['exp_avg_sq'].zero_()
@torch.no_grad()
def check(ids,save=None,own=False):
    global LP
    if LP is None: LP=lpips.LPIPS(net='alex',verbose=False).to(dev)
    P=[];Sm=[];L=[]
    for i in ids:
        # an unseen picture gets the brightness of its neighbours
        if not own: a,b=max(0,i-1),min(n-1,i+1); keep=look[i].clone(); look[i]=(look[a]+look[b])/2; kp=pose[i].clone(); pose[i]=(pose[a]+pose[b])/2; [polish(i) for _ in range(2 if o['polish'] else 0)]
        V=view(i); r,a,_=draw(V,vel=Vel[i]); im=picture(r[...,:3],a,V,i).clamp(0,1); gt=I[i].to(dev).float()/255; m=M[i].to(dev)[...,None]; mse=((im-gt)**2*m).sum()/m.sum()/3; P.append(-10*math.log10(mse.item())); q=im*m+gt*(~m); Sm.append((ssim(q.permute(2,0,1)[None],gt.permute(2,0,1)[None])[0].mean(0)[M[i].to(dev)]).mean().item()); L.append(LP(q.permute(2,0,1)[None]*2-1,gt.permute(2,0,1)[None]*2-1).item())
        if not own: look[i]=keep; pose[i]=kp
        if save and ids.index(i)%save==0: cv2.imwrite(f'{out}test-{keys[i]:05d}.jpg',cv2.cvtColor((torch.cat([gt,im],1)*255).byte().cpu().numpy(),cv2.COLOR_RGB2BGR),[1,92])
    return dict(psnr=round(float(np.mean(P)),2),ssim=round(float(np.mean(Sm)),4),lpips=round(float(np.mean(L)),4))
order=[]; N=int(o['steps']); hist=[]; t0=time.time(); report=dict(options=o,clip=c,pictures=n,held=len(test))
# save point: a stopped training goes on from here
PART=out+'part.pt'; begin=1; shared=dict(look=look,glassT=glassT,glassV=glassV,pose=pose,sky=sky,bpose=bpose,rows=rows)
if os.path.exists(PART):
    q=torch.load(PART,map_location=dev,weights_only=False)
    for k in list(splats.keys()): splats[k]=torch.nn.Parameter(q['splats'][k]); opt[k]=torch.optim.Adam([{'params':[splats[k]],'lr':lr[k]}],eps=1e-15,betas=(.9,.999)); opt[k].load_state_dict(q['opt'][k])
    for k,v in shared.items(): v.data.copy_(q['shared'][k])
    ol.load_state_dict(q['ol']); begin=q['step']+1; t0=time.time()-q['time']; print('goes on after step',q['step'],flush=True); del q
if o['look']:
    ol.param_groups[0]['lr']=0.   # not learned: tones() and tone()
    if begin>1 or o['init']: tones()
for s in range(begin,N+1):
    # two of three steps use a picture between: colour only, no distances
    extra=B is not None and s%3!=0
    if extra:
        j,gt,mm=waiting.get(); i=pos[int(B['left'][j])]; u=float(B['u'][j]); q=bpose[j]; r=rod(q[:3]); V=torch.cat([torch.cat([r@bR[j],(r@bt[j]+q[3:]*20)[:,None]],1),torch.tensor([[0,0,0,1.]],device=dev)],0); lk=look[i]*(1-u)+look[i+1]*u
    elif not order: order=train[:]; random.shuffle(order)
    if not extra: i=order.pop(); V=view(i); lk=None; gt,mm=I[i],M[i]
    if o['polish'] and not extra and s in (1 if o['init'] else -1,N*3//10,N*6//10,N*85//100): under=torch.full((3,),.4,device=dev); polish_all(s); V=view(i)
    under=torch.rand(3,device=dev); r,a,info=draw(V,deg=int(o['sh']) if o['init'] else min(int(o['sh']),s//1500),vel=Vel[i]); im=picture(r[...,:3],a,V,i,lk); gt=gt.to(dev,non_blocking=True).float()/255; m=mm.to(dev)[...,None].float()
    if o['look'] and not extra and s>200:
        with torch.no_grad(): look.data[i]=look.data[i]*.6+.4*tone(i,(r[...,:3]+(1-a)*skyof(V).clamp(0,1.2)).detach(),gt,m)
    l1=((im-gt).abs()*m).sum()/m.sum()/3; ss=(1-ssim((im*m).permute(2,0,1)[None],(gt*m).permute(2,0,1)[None])).mean(); loss=.8*l1+.2*ss
    if LV is not None and (o['init'] or s>N*.3):
        y0=random.randint(0,max(0,min(h-512,int(h*.27)))); x0=random.choice((0,w-512,random.randint(0,w-512),random.randint(0,w-512))); cut=(slice(y0,y0+512),slice(x0,x0+512)); mc=m[cut]; loss=loss+o['lp']*LV((im[cut]*mc+gt[cut]*(1-mc)).permute(2,0,1)[None]*2-1,gt[cut].permute(2,0,1)[None]*2-1).mean()
    if NEED is not None: info['means2d'].retain_grad()
    if not extra: sk=F.interpolate(Sk[i].to(dev).float()[None,None],(h,w),mode='bilinear')[0,0][...,None]; loss=loss+.05*((a*(sk>.98)*m).sum()/m.sum())+o['solid']*(((1-a)*(sk<.02)*m).sum()/m.sum())
    if o['depth'] and not extra:
        d=F.interpolate(r[...,3:].permute(2,0,1)[None],(dh,dw),mode='area')[0,0]; dt=Dp[i].to(dev).float(); mk=(F.interpolate(m.permute(2,0,1)[None],(dh,dw),mode='area')[0,0]>.99)&(Sk[i].to(dev)==0)&(dt<150)&(Tr[i].to(dev)>0); al=F.interpolate(a.permute(2,0,1)[None],(dh,dw),mode='area')[0,0]>.5; mk&=al
        if mk.any():
            loss=loss+o['depth']*max(.15,1-s/(N*.6))*((1/d.clamp(min=1)-1/dt)[mk].abs()*5).mean()
            # the distance itself, to the end of the training: the fine structure of the film is laid on it
            if o['dlog']: e_=(torch.log(d.clamp(min=.3))-torch.log(dt.clamp(min=.3)))[mk].abs(); loss=loss+o['dlog']*e_.clamp(max=.25).mean()
    op=torch.sigmoid(splats['opacities']); sc=torch.exp(splats['scales']); loss=loss+o['opa']*op.mean()+o['sreg']*sc.mean()
    if ground is not None and o['ground']:
        gh=gsample(ground,splats['means'][:,:2]); on=(gsample(gmask,splats['means'][:,:2])>.5); dz=splats['means'][:,2]-gh; near=on&(dz.abs()<.25)
        if near.any():
            # flat plates: normal along the vertical, thin, on the ground
            q=F.normalize(splats['quats'][near],dim=-1); ww,x,y,zz=q.unbind(-1); r3=torch.stack([2*(x*zz-ww*y),2*(y*zz+ww*x),1-2*(x*x+y*y)],-1); vert=((sc[near]*r3)**2).sum(-1).sqrt()
            loss=loss+o['ground']*(.5*dz[near].abs().clamp(max=.25).mean()+2*(vert-.004).clamp(min=0).mean())
        below=on&(dz<-.25)&(dz>-30); 
        if below.any(): loss=loss+.02*op[below].mean()
    if o['flat']: loss=loss+o['flat']*.02*(sc.min(1).values/ sc.max(1).values.clamp(min=1e-4)).mean()
    if o['skytv']: loss=loss+o['skytv']*((sky[...,1:]-sky[...,:-1]).abs().mean()+(sky[...,1:,:]-sky[...,:-1,:]).abs().mean())
    gv=torch.sigmoid(glassV); loss=loss+.02*gv.mean()+.05*((gv[...,1:]-gv[...,:-1]).abs().mean()+(gv[...,1:,:]-gv[...,:-1,:]).abs().mean())+.05*((glassT[...,1:]-glassT[...,:-1]).abs().mean()+(glassT[...,1:,:]-glassT[...,:-1,:]).abs().mean())+.02*(look**2).mean()+.05*((look[1:]-look[:-1])**2).mean()+1.*(pose**2).mean()+1.*(bpose**2).mean()
    loss.backward()
    if NEED is not None:
        with torch.no_grad(): ga=info['means2d'].absgrad if hasattr(info['means2d'],'absgrad') else info['means2d'].grad; gn=ga[0].norm(dim=-1); vis=gn>0; NEED[0][vis]+=gn[vis]; NEED[1][vis]+=1
    if o['weak']: strat.min_opacity=o['dead']+(o['weak']-o['dead'])*min(1,s/(N*.45))
    fac=(.12*.1**(s/N)) if o['init'] else .01**(s/N); ol.param_groups[3]['lr']=2e-5*(.1**(s/N) if o['polish'] else 1); fine=.3**(s/N) if o['init'] else 1.
    for k_ in ('scales','opacities','sh0','shN','quats'): opt[k_].param_groups[0]['lr']=lr[k_]*fine
    opt['means'].param_groups[0]['lr']=lr['means']*fac; ol.param_groups[4]['lr']=1e-2*.05**(s/N); ol.param_groups[2]['lr']=2e-2*.05**(s/N)
    for q in opt.values(): q.step(); q.zero_grad(set_to_none=True)
    if s>300: ol.step()
    ol.zero_grad(set_to_none=True)
    if FREE is not None and s%100==50:
        with torch.no_grad(): p=splats['means']; dz=p[:,2]-gsample(ground,p[:,:2]); bad=(dz>.12)&(dz<gsample(FREE,p[:,:2])); e=torch.sqrt(gsample(WAY,p[:,:2])**2+(dz-UP)**2); bad|=(dz>.18)&((e<1.7)|(e-2*torch.exp(splats['scales']).max(1).values<.9)); splats['opacities'][bad]=-7.
    strat.step_post_backward(splats,opt,state,s,info,lr=opt['means'].param_groups[0]['lr'])
    if s%2000==0 and s<N: torch.save(dict(splats={k:v.detach() for k,v in splats.items()},opt={k:v.state_dict() for k,v in opt.items()},shared={k:v.detach() for k,v in shared.items()},ol=ol.state_dict(),step=s,time=time.time()-t0),PART+'.new'); os.replace(PART+'.new',PART)
    if s%500==0: hist.append((s,round(loss.item(),4),len(splats['means']))); 
    if s%2500==0 or s==N: under=torch.full((3,),.4,device=dev); e=check(test[::4] or train[::40],own=not test); print(s,'loss',round(loss.item(),4),'points',len(splats['means']),e,round(time.time()-t0),'s',round(torch.cuda.max_memory_allocated()/2**30,2),'GB',flush=True)
under=torch.full((3,),.4,device=dev)
if o['look']: tones()   # also gives the left-out pictures the tone of their neighbours
if o['polish'] and test:
    # pictures that were left out get their brightness from the neighbours and a measured place; they never change the world
    with torch.no_grad():
        for i in test: a,b=max(0,i-1),min(n-1,i+1); pose[i]=(pose[a]+pose[b])/2; polish(i); polish(i)
torch.save(dict(splats={k:v.detach().cpu() for k,v in splats.items()},look=look.detach().cpu(),pose=pose.detach().cpu(),glassT=glassT.detach().cpu(),glassV=glassV.detach().cpu(),sky=sky.detach().cpu(),rows=rows.detach().cpu(),keys=keys,options=o),out+'world.pt')
if os.path.exists(PART): os.remove(PART)
report.update(rows=float(rows),seconds=round(time.time()-t0),points=len(splats['means']),unseen=check(test,save=6) if test else None,seen=check(train[::20],own=True)); json.dump(report,open(out+'report.json','w'),indent=1); print(report)
# the same places from other lanes: 1.5 and 3 m to the side, and turned
with torch.no_grad():
    for i in range(20,n,max(1,n//8)):
        row=[]
        for dx,ya in ((-3,0),(-1.5,0),(1.5,0),(3,0),(0,25)):
            V=view(i).clone(); V[0,3]-=dx; q=rod(torch.tensor([0,-math.radians(ya),0],device=dev)); V[:3]=q@V[:3]; r,a,_=draw(V); im=r[...,:3]+(1-a)*skyof(V).clamp(0,1); row.append(cv2.resize((im.clamp(0,1)*255).byte().cpu().numpy(),(w//2,h//2),interpolation=cv2.INTER_AREA))
        cv2.imwrite(f'{out}side-{keys[i]:05d}.jpg',cv2.cvtColor(np.concatenate([np.concatenate(row[:2],1),np.concatenate(row[2:4],1),np.concatenate([row[4],row[4]*0],1)],0),cv2.COLOR_RGB2BGR),[1,90])
