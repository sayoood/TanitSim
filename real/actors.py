"""Road users of a drive as 3D Gaussians, each in its own frame (forward, left, up; origin on the road below its middle), moved along its path and trained
together in the full pictures with the finished still world. Learned per road user: shape, colour, a shadow on the road, small corrections of the path, and one
number per moment that changes its colours (brake lights, indicators, sun and shade). Parked vehicles belong to the still world (see pack.py). Vehicles are symmetric, so the side that was not filmed is known too.
People and cyclists also get two directions per point in which it swings and two curves over time, so arms and legs move as filmed.
python actors.py <clip> <world name> <name> [key=value ...]  ->  <work>/<clip>/<name>/actors.pt, report.json, pictures"""
import sys, os, json, time, math, random, numpy as np, torch, cv2, torch.nn.functional as F
from gsplat import rasterization, MCMCStrategy
from common import *
c,world,name=sys.argv[1:4]; o=dict(lp=0.,steps=12000,cap=500000,test=8,seed=1,mirror=.35,per=9000,still=1)
for a in sys.argv[4:]: k,v=a.split('='); o[k]=type(o[k])(float(v)) if not isinstance(o[k],str) else v
random.seed(o['seed']); np.random.seed(o['seed']); torch.manual_seed(o['seed']); dev='cuda'; D=WORK+c+'/'; out=D+name+'/'; os.makedirs(out,exist_ok=True)
z=np.load(D+'scene.npz'); keys=z['keys']; n=len(keys); idx={int(k):i for i,k in enumerate(keys)}; Wd=torch.load(D+world+'/world.pt',map_location=dev,weights_only=False); g=np.load(D+'ground.npz'); O=[q for q in json.load(open(D+'objects.json')) if not q.get('drop') and not (q['still'] and q['kind']!='person')]; h,w=H,W
K0=torch.tensor(z['K'],dtype=torch.float32,device=dev); R=torch.tensor(z['R'],dtype=torch.float32,device=dev); t=torch.tensor(z['t'],dtype=torch.float32,device=dev); hood=torch.tensor(cv2.imread(D+'uhood.png',0)>0,device=dev)
still={k:v.to(dev) for k,v in Wd['splats'].items()}; look,pose,glassT,glassV,sky=[Wd[k].to(dev) for k in ('look','pose','glassT','glassV','sky')]; shd=int(round(math.sqrt(still['shN'].shape[1]+1)))-1
S=float(g['step']); Hg=g['height']
def gz(x,y): i=np.clip((np.asarray(x)-g['x0'])/S,0,Hg.shape[1]-1.001); j=np.clip((np.asarray(y)-g['y0'])/S,0,Hg.shape[0]-1.001); a,b=np.floor(i).astype(int),np.floor(j).astype(int); u,v=i-a,j-b; return Hg[b,a]*(1-u)*(1-v)+Hg[b,a+1]*u*(1-v)+Hg[b+1,a]*(1-u)*v+Hg[b+1,a+1]*u*v
# ---- place of every road user in every picture where it can be seen
m=len(O); seen=np.zeros((m,n),bool); XY=np.zeros((m,n,3)); YA=np.zeros((m,n)); PI_=np.zeros((m,n)); fixed=np.zeros(m,bool); size=np.array([q['size'] for q in O])
for j,q in enumerate(O):
    ks=np.array(q['keys']); xy=np.array(q['xy']); ya=np.unwrap(np.array(q['yaw'])); up=np.interp(keys,ks,q.get('up',[0]*len(ks))); fixed[j]=q['still']; a=[i for i,k in enumerate(keys) if q['first']<=k<=q['last']]; kk=keys[a]
    if q['still']: x=np.full(len(a),xy[0,0]); y=np.full(len(a),xy[0,1]); yw=np.full(len(a),ya[0])
    else:
        # before the first and after the last good box: on with the same speed
        def ext(v):
            r=np.interp(kk,ks,v); d=max(1,min(6,len(ks)-1)); s0=(v[d]-v[0])/(ks[d]-ks[0]); s1=(v[-1]-v[-1-d])/(ks[-1]-ks[-1-d]); r=np.where(kk<ks[0],v[0]+s0*(kk-ks[0]),r); return np.where(kk>ks[-1],v[-1]+s1*(kk-ks[-1]),r)
        x,y=ext(xy[:,0]),ext(xy[:,1]); yw=np.interp(kk,ks,ya)
    L=size[j,0]*.4; seen[j,a]=True; XY[j,a]=np.c_[x,y,gz(x,y)+up[a]]; YA[j,a]=yw; PI_[j,a]=np.arctan2(gz(x+L*np.cos(yw),y+L*np.sin(yw))-gz(x-L*np.cos(yw),y-L*np.sin(yw)),2*L) if q['kind'] not in('person',) else 0
seen=torch.tensor(seen,device=dev); XY,YA,PT=[torch.tensor(v,dtype=torch.float32,device=dev) for v in (XY,YA,PI_)]; stl=torch.tensor(fixed,device=dev); Sz=torch.tensor(size,dtype=torch.float32,device=dev); person=torch.tensor([q['kind']=='person' for q in O],device=dev); alive=torch.tensor([q['kind'] in('person','bike') for q in O],device=dev)
# ---- start points: depth pictures cut by the outlines, plus points on the box, plus a dark sheet on the road
P0,C0,I0,S0,A0=[],[],[],[],[]
labs={}
def local(j,i,X): a=float(YA[j,i]); p=X-XY[j,i].cpu().numpy(); f=p[:,0]*math.cos(a)+p[:,1]*math.sin(a); l=-p[:,0]*math.sin(a)+p[:,1]*math.cos(a); pt=float(PT[j,i]); return np.c_[f*math.cos(pt)+p[:,2]*math.sin(pt),l,-f*math.sin(pt)+p[:,2]*math.cos(pt)]
kinv=1/z['K'][0,0]
for j,q in enumerate(O):
    V=[i for i in range(n) if bool(seen[j,i])]; pts,cols=[],[]
    for i in V[::max(1,len(V)//14)]:
        lab=label(c,keys[i]); y,x=np.nonzero(cv2.erode((lab==q['id']).astype(np.uint8),np.ones((3,3))));
        if len(y)<30: continue
        s=np.random.permutation(len(y))[:2500]; y,x=y[s],x[s]; im=cv2.cvtColor(cv2.imread(f'{D}u/{keys[i]:05d}.jpg'),cv2.COLOR_BGR2RGB); d=np.load(f'{D}depth/{keys[i]:05d}.npz')['depth'].astype(np.float32); dv=d[(y*d.shape[0]/H).astype(int),(x*d.shape[1]/W).astype(int)]
        # the depth of moving things is only right in its shape: move it to the known distance
        ctr=z['R'][i]@XY[j,i].cpu().numpy()+z['t'][i]; dv=dv*np.clip((ctr[2]-size[j,0]*.18)/np.median(dv),.3,3); X=np.c_[(x+.5-W/2)*kinv*dv,(y+.5-H/2)*kinv*dv,dv]; X=(X-z['t'][i])@z['R'][i]; l=local(j,i,X); ok=(np.abs(l[:,0])<size[j,0]*.56)&(np.abs(l[:,1])<size[j,1]*.6)&(l[:,2]>-.05)&(l[:,2]<size[j,2]*1.1); pts.append(l[ok]); cols.append(im[y[ok],x[ok]]/255)
    a=np.concatenate(pts) if pts else np.zeros((0,3)); b=np.concatenate(cols) if cols else np.zeros((0,3)); nb=int(np.clip(q['pixels']/6,500,o['per']));
    if len(a)>nb: s=np.random.permutation(len(a))[:nb]; a,b=a[s],b[s]
    r=int(max(250,nb*.35)); bx=(np.random.rand(r,3)-.5)*size[j]*.96; ax=np.random.randint(0,3,r); bx[np.arange(r),ax]=np.sign(bx[np.arange(r),ax])*size[j][ax]*.47; bx[:,2]+=size[j,2]/2; mean=b.mean(0) if len(b) else np.full(3,.4)
    ns=int(max(120,nb*.12)); sh=np.c_[(np.random.rand(ns,2)-.5)*(size[j,:2]+(.7 if q['kind']!='person' else .4)),np.full(ns,.012)]
    P0+=[a,bx,sh]; C0+=[b,np.tile(mean,(r,1))*np.random.uniform(.7,1.2,(r,1)),np.full((ns,3),.12)]; I0.append(np.full(len(a)+r+ns,j)); lv=math.log(max(.012,(size[j].prod()**(1/3))*.028)); S0+=[np.full((len(a),3),lv),np.full((r,3),lv+.3),np.tile([math.log(.12),math.log(.12),math.log(.006)],(ns,1))]; A0+=[np.full(len(a),.0),np.full(r,-1.5),np.full(ns,-1.2)]
P0,C0,S0,A0=[np.concatenate(v).astype(np.float32) for v in (P0,C0,S0,A0)]; I0=np.concatenate(I0).astype(np.float32); print(m,'road users,',int(fixed.sum()),'still,',len(P0),'start points',flush=True)
q0=np.zeros((len(P0),4),np.float32); q0[:,0]=1; T=lambda a: torch.nn.Parameter(torch.tensor(a,device=dev))
splats=torch.nn.ParameterDict(dict(means=T(P0),scales=T(S0),quats=T(q0),opacities=T(A0),sh0=T((np.clip(C0,.02,.98)-.5)/.28209479),glow=T(np.zeros_like(C0)),bend1=T(np.zeros_like(C0)),bend2=T(np.zeros_like(C0)),oid=T(I0)))
lr=dict(means=8e-4,scales=5e-3,quats=1e-3,opacities=3e-2,sh0=4e-3,glow=2e-3,bend1=8e-4,bend2=8e-4,oid=0.); opt={k:torch.optim.Adam([{'params':splats[k],'lr':v}],eps=1e-15) for k,v in lr.items()}
dxy=torch.nn.Parameter(torch.zeros(m,n,3,device=dev)); dya=torch.nn.Parameter(torch.zeros(m,n,device=dev)); lit=torch.nn.Parameter(torch.zeros(m,n,device=dev))
# start of the curves: about one double step per second for who moves, a slow drift for who waits
tm=z['time']-z['time'][0]; sw=np.zeros((m,n,2),np.float32)
for j,q in enumerate(O):
    if q['kind'] in('person','bike'): a=np.interp([q['first'],q['last']],keys,tm); sw[j]=np.stack([np.sin(2*np.pi*.95*tm),np.cos(2*np.pi*.95*tm)],1) if not q['still'] else np.stack([(tm-a.mean())/max(.5,np.ptp(a))*2,np.sin(2*np.pi*.3*tm)],1)
swing=torch.nn.Parameter(torch.tensor(sw,device=dev)); op=torch.optim.Adam([{'params':[dxy],'lr':8e-4},{'params':[dya],'lr':3e-4},{'params':[lit],'lr':1e-2},{'params':[swing],'lr':1.2e-2}],eps=1e-15)
strat=MCMCStrategy(cap_max=int(max(o['cap'],len(P0))),noise_lr=5e4,refine_start_iter=500,refine_stop_iter=int(o['steps']*.75),refine_every=100,min_opacity=.005); state=strat.initialize_state()
yy,xx=torch.meshgrid(torch.arange(h,device=dev)+.5,torch.arange(w,device=dev)+.5,indexing='ij'); ray=torch.stack([(xx-w/2)/K0[0,0],(yy-h/2)/K0[1,1],torch.ones_like(xx)],-1); ray=ray/ray.norm(dim=-1,keepdim=True)
def rod(v): a=v.norm()+1e-12; k=v/a; Kx=torch.stack([torch.stack([v.new_zeros(()),-k[2],k[1]]),torch.stack([k[2],v.new_zeros(()),-k[0]]),torch.stack([-k[1],k[0],v.new_zeros(())])]); return torch.eye(3,device=dev)+torch.sin(a)*Kx+(1-torch.cos(a))*Kx@Kx
views=[]
for i in range(n): r=rod(pose[i,:3]); V=torch.eye(4,device=dev); V[:3,:3]=r@R[i]; V[:3,3]=r@t[i]+pose[i,3:]*20; views.append(V)
GT_=F.interpolate(torch.sigmoid(glassT-4),(h,w),mode='bilinear')[0].permute(1,2,0); GV_=F.interpolate(torch.sigmoid(glassV),(h,w),mode='bilinear')[0].permute(1,2,0)
def skyof(V): d=ray@V[:3,:3]; return F.grid_sample(sky,torch.stack([torch.atan2(d[...,0],d[...,1])/math.pi,-torch.asin(d[...,2].clamp(-1,1))/(math.pi/2)],-1)[None],align_corners=False,padding_mode='border')[0].permute(1,2,0)
def qmul(a,b): w1,x1,y1,z1=a.unbind(-1); w2,x2,y2,z2=b.unbind(-1); return torch.stack([w1*w2-x1*x2-y1*y2-z1*z2,w1*x2+x1*w2+y1*z2-z1*y2,w1*y2-x1*z2+y1*w2+z1*x2,w1*z2+x1*y2-y1*x2+z1*w2],-1)
def lift(i,flip=False,only=None):
    """points of all visible road users of picture i in the world"""
    j=splats['oid'].detach().round().long(); on=seen[j,i] if only is None else (j==only); s=torch.nonzero(on)[:,0]; j=j[s]; p=splats['means'][s]+(splats['bend1'][s]*swing[j,i,:1]+splats['bend2'][s]*swing[j,i,1:])*alive[j][:,None]; q=F.normalize(splats['quats'][s],dim=-1)
    # a mirror image of the vehicle must look right as well
    if flip: k=~person[j]; sg=torch.where(k[:,None],torch.tensor([1.,-1.,1.],device=dev),torch.ones(3,device=dev)); p=p*sg; q=torch.where(k[:,None],q*torch.tensor([1.,-1.,1.,-1.],device=dev),q)
    f=stl[j].float(); d=dxy[j,i]*(1-f)[:,None]+dxy[j].mean(1)*f[:,None] if False else torch.where(stl[j][:,None],dxy.mean(1)[j],dxy[j,i]); a=YA[j,i]+torch.where(stl[j],dya.mean(1)[j],dya[j,i])*2; pt=PT[j,i]; ca,sa,cp,sp=torch.cos(a),torch.sin(a),torch.cos(pt),torch.sin(pt)
    x=p[:,0]*cp-p[:,2]*sp; zz=p[:,0]*sp+p[:,2]*cp; X=torch.stack([x*ca-p[:,1]*sa,x*sa+p[:,1]*ca,zz],-1)+XY[j,i]+d*2
    qz=torch.stack([torch.cos(a/2),a*0,a*0,torch.sin(a/2)],-1); qp=torch.stack([torch.cos(pt/2),pt*0,-torch.sin(pt/2),pt*0],-1); col=splats['sh0'][s]+splats['glow'][s]*lit[j,i][:,None]
    return X,qmul(qmul(qz,qp),q),torch.exp(splats['scales'][s]),torch.sigmoid(splats['opacities'][s]),col,s
def draw(i,V,flip=False,with_still=True):
    X,q,sc,oa,col,s=lift(i,flip); k=(shd+1)**2-1; A=[X,q,sc,oa,torch.cat([col[:,None],col.new_zeros(len(col),k,3)],1)]
    if with_still: A=[torch.cat([b,a]) for a,b in zip(A,(still['means'],still['quats'],torch.exp(still['scales']),torch.sigmoid(still['opacities']),torch.cat([still['sh0'][:,None],still['shN']],1)))]
    A[3]=A[3]*front(A[0],V,K0,w,h)
    r,a,info=rasterization(*A,V[None],K0[None],w,h,sh_degree=shd,packed=False,near_plane=.2,far_plane=1e4,render_mode='RGB',rasterize_mode='antialiased'); return r[0],a[0],info,s
def picture(rgb,a,V,i): im=rgb+(1-a)*skyof(V).clamp(0,1.2); im=im*torch.exp(look[i,:3])+look[i,3:]; return im*(1-GT_)+GV_
g1=torch.tensor([math.exp(-(x-5)**2/4.5) for x in range(11)],device=dev); g1=g1/g1.sum()
def blur(x): q=x.shape[1]; return F.conv2d(F.conv2d(x,g1.view(1,1,1,11).expand(q,1,1,11),padding=(0,5),groups=q),g1.view(1,1,11,1).expand(q,1,11,1),padding=(5,0),groups=q)
def ssim(a,b): ma,mb=blur(a),blur(b); sa=blur(a*a)-ma*ma; sb=blur(b*b)-mb*mb; sab=blur(a*b)-ma*mb; return ((2*ma*mb+1e-4)*(2*sab+9e-4)/((ma*ma+mb*mb+1e-4)*(sa+sb+9e-4)))
from concurrent.futures import ThreadPoolExecutor
def load(i): lab=label(c,keys[i]); return cv2.cvtColor(cv2.imread(f'{D}u/{keys[i]:05d}.jpg'),cv2.COLOR_BGR2RGB),np.isin(lab,[q['id'] for q in O]).astype(np.uint8)+2*((lab>0)&~np.isin(lab,[q['id'] for q in O])).astype(np.uint8)
with ThreadPoolExecutor(12) as ex: data=list(ex.map(load,range(n)))
I=torch.from_numpy(np.stack([d[0] for d in data])); M=torch.from_numpy(np.stack([d[1] for d in data])); del data
test=[i for i in range(n) if o['test'] and i%int(o['test'])==4]; train=[i for i in range(n) if i not in test and bool(seen[:,i].any())]
for i in test:  # unseen pictures: brightness and camera between their neighbours
    a,b=max(0,i-1),min(n-1,i+1); look[i]=(look[a]+look[b])/2
import lpips; LP=lpips.LPIPS(net='alex',verbose=False).to(dev); LV=lpips.LPIPS(net='vgg',verbose=False).to(dev).eval().requires_grad_(False) if o['lp'] else None
@torch.no_grad()
def check(ids,save=None):
    full,ob,Sm,L=[],[],[],[]
    keep=dxy.clone(),dya.clone(),lit.clone(),swing.clone()
    for i in ids:
        a,b=max(0,i-1),min(n-1,i+1)
        for v in (dxy,dya,lit,swing): sa,sb=seen[:,a],seen[:,b]; both=sa&sb; v[both,i]=(v[both,a]+v[both,b])/2; v[sa&~sb,i]=v[sa&~sb,a]; v[sb&~sa,i]=v[sb&~sa,b]
        r,a_,_,_=draw(i,views[i]); im=picture(r,a_,views[i],i).clamp(0,1); gt=I[i].to(dev).float()/255; ok=(~hood)&(M[i].to(dev)<2); e=((im-gt)**2).mean(-1); full.append(-10*math.log10(e[ok].mean().item())); mo=ok&(M[i].to(dev)==1)
        if mo.sum()>500: ob.append(-10*math.log10(e[mo].mean().item()))
        q=im*ok[...,None]+gt*(~ok[...,None]); Sm.append(ssim(q.permute(2,0,1)[None],gt.permute(2,0,1)[None])[0].mean(0)[ok].mean().item()); L.append(LP(q.permute(2,0,1)[None]*2-1,gt.permute(2,0,1)[None]*2-1).item())
        if save and ids.index(i)%save==0: cv2.imwrite(f'{out}test-{keys[i]:05d}.jpg',cv2.cvtColor((torch.cat([gt,im],1)*255).byte().cpu().numpy(),cv2.COLOR_RGB2BGR),[1,92])
    for v,k in zip((dxy,dya,lit,swing),keep): v.copy_(k)
    return dict(psnr=round(float(np.mean(full)),2),road_users=round(float(np.mean(ob)),2),ssim=round(float(np.mean(Sm)),4),lpips=round(float(np.mean(L)),4))
cv_near=lambda m_: (F.max_pool2d(m_.permute(2,0,1)[None],17,1,8)[0].permute(1,2,0)>0).float()
N=int(o['steps']); order=[]; t0=time.time(); PART=out+'part.pt'; begin=1; shared=dict(dxy=dxy,dya=dya,lit=lit,swing=swing)
if os.path.exists(PART):
    q=torch.load(PART,map_location=dev,weights_only=False)
    for k in list(splats.keys()): splats[k]=torch.nn.Parameter(q['splats'][k]); opt[k]=torch.optim.Adam([{'params':[splats[k]],'lr':lr[k]}],eps=1e-15); opt[k].load_state_dict(q['opt'][k])
    for k,v in shared.items(): v.data.copy_(q['shared'][k])
    op.load_state_dict(q['op']); begin=q['step']+1; print('goes on after step',q['step'],flush=True); del q
for s in range(begin,N+1):
    if not order: order=train[:]; random.shuffle(order)
    i=order.pop(); fl=random.random()<o['mirror']; r,a,info,ids=draw(i,views[i],fl); im=picture(r,a,views[i],i); gt=I[i].to(dev,non_blocking=True).float()/255; mk=((~hood)&(M[i].to(dev)<2)).float()[...,None]; mo=(M[i].to(dev)==1).float()[...,None]
    # pixels of road users count more; a mirrored vehicle is only a hint
    wt=mk*(.15+mo) ; e=((im-gt).abs()*wt).sum()/wt.sum()/3; q=(ssim((im*mk).permute(2,0,1)[None],(gt*mk).permute(2,0,1)[None])[0].mean(0)[...,None]*wt).sum()/wt.sum(); loss=(.8*e+.2*(1-q))*(.35 if fl else 1.)
    if LV is not None and s>N*.15:
        # fine structure: a window around one road user of the picture, everything else as in the film
        at=(mo[::8,::8,0]>0).nonzero()
        if len(at)>12: yc,xc=[int(v)*8 for v in at[random.randrange(len(at))]]; y0,x0=max(0,min(H-384,yc-192)),max(0,min(W-384,xc-192)); cut=(slice(y0,y0+384),slice(x0,x0+384)); mc=mk[cut]*(cv_near(mo)[cut]); loss=loss+o['lp']*(.35 if fl else 1.)*LV((im[cut]*mc+gt[cut]*(1-mc)).permute(2,0,1)[None]*2-1,gt[cut].permute(2,0,1)[None]*2-1).mean()
    j=splats['oid'].detach().round().long(); p=splats['means']; half=Sz[j]/2; ov=(p[:,:2].abs()-half[:,:2]*1.03-(p[:,2:]<.06)*.5).clamp(min=0).sum(-1)+(p[:,2]-Sz[j,2]*1.05).clamp(min=0)+(-.02-p[:,2]).clamp(min=0); sc=torch.exp(splats['scales']); loss=loss+.5*ov.mean()+.01*torch.sigmoid(splats['opacities']).mean()+.02*sc.mean()+.2*(sc.max(1).values-.35).clamp(min=0).mean()+.002*splats['glow'].abs().mean()
    sm=lambda v: (((v[:,2:]-2*v[:,1:-1]+v[:,:-2])**2)*(seen[:,2:]&seen[:,1:-1]&seen[:,:-2]).float().reshape(m,n-2,*([1]*(v.dim()-2)))).sum()/n
    loss=loss+3*sm(dxy)+3*sm(dya)+.004*sm(swing)+.02*(splats['bend1'].abs().mean()+splats['bend2'].abs().mean())+.0005*(swing**2).mean()+.02*(dxy**2).mean()*m+.002*(lit**2).mean()
    loss.backward(); fac=.02**(s/N); opt['means'].param_groups[0]['lr']=lr['means']*fac
    for k,q in opt.items():
        if k!='oid': q.step()
        q.zero_grad(set_to_none=True)
    if s>800: op.step()
    op.zero_grad(set_to_none=True); splats['oid'].grad=None
    if len(splats['means'])==len(j): strat.step_post_backward(splats,opt,state,s,info,lr=opt['means'].param_groups[0]['lr'])
    if s%1500==0 and s<N: torch.save(dict(splats={k:v.detach() for k,v in splats.items()},opt={k:v.state_dict() for k,v in opt.items()},shared={k:v.detach() for k,v in shared.items()},op=op.state_dict(),step=s),PART+'.new'); os.replace(PART+'.new',PART)
    if s%2000==0 or s==N: print(s,'loss',round(loss.item(),4),'points',len(splats['means']),check(test[::4]),round(time.time()-t0),'s',round(torch.cuda.max_memory_allocated()/2**30,2),'GB',flush=True)
with torch.no_grad():
    dx=torch.where(stl[:,None,None],dxy.mean(1,keepdim=True),dxy)*2; dy=torch.where(stl[:,None],dya.mean(1,keepdim=True),dya)*2
    torch.save(dict(splats={k:v.detach().cpu() for k,v in splats.items()},place=(XY+dx).cpu(),yaw=(YA+dy).cpu(),pitch=PT.cpu(),lit=lit.detach().cpu(),swing=swing.detach().cpu(),alive=alive.cpu(),seen=seen.cpu(),ids=[q['id'] for q in O],keys=keys),out+'actors.pt')
if os.path.exists(PART): os.remove(PART)
rep=dict(options=o,clip=c,world=world,road_users=m,still=int(fixed.sum()),points=len(splats['means']),seconds=round(time.time()-t0),unseen=check(test,save=5)); json.dump(rep,open(out+'report.json','w'),indent=1); print(rep)
