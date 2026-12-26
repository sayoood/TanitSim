"""The drawing half of real/grow.py (own program, because the drawing library lives in another Python). Reads one command per line, answers with one line.
Keeps the filmed world untouched and adds imagined points around it, under three rules:
 1. A filmed point may be hidden only in directions from which the film never saw it, or from much nearer than the film ever was. So the filmed way looks the same as before.
 2. An imagined point never stands in front of something that the film saw.
 3. What a later view shows wrong from an earlier one is hidden there, not mixed with the new picture.
python growgl.py <clip> <world in>"""
import sys, json, math, time, random, numpy as np, torch, cv2, torch.nn.functional as F
from gsplat import rasterization
from common import *
from sky import filled
c,world=sys.argv[1:3]; D=WORK+c+'/'; dev='cuda'; say=lambda **k: print('@'+json.dumps(k),flush=True); rad=math.radians
import os; GATES=torch.tensor(json.load(open(WORK+c+'/gates.json')),device=dev).float() if os.path.exists(WORK+c+'/gates.json') else None  # entrances of streets that the film never entered (streets.py)
W0=torch.load(D+world+'/world.pt',map_location='cpu',weights_only=False); s={k:v.to(dev).float() for k,v in W0['splats'].items()}; n0=len(s['means']); assert s['shN'].shape[1]==3
# the larger ground: new streets go beyond the measured one, and there the rule 'nothing stands on the road' had removed the road itself
z=np.load(D+'scene.npz'); g={k:v for k,v in np.load(groundfile(c)).items()}; keys=z['keys']; SKY,SEEN=filled(W0['sky'],c,z); SKY=torch.tensor(SKY,device=dev).permute(2,0,1)[None]; SEEN=torch.tensor(SEEN,device=dev)[None,None]
def rod(v): a=v.norm()+1e-12; q=v/a; o=v.new_zeros(()); Kx=torch.stack([torch.stack([o,-q[2],q[1]]),torch.stack([q[2],o,-q[0]]),torch.stack([-q[1],q[0],o])]); return torch.eye(3,device=v.device)+torch.sin(a)*Kx+(1-torch.cos(a))*Kx@Kx
pose=W0['pose'].to(dev).float(); FV=torch.eye(4,device=dev).repeat(len(keys),1,1)
for i in range(len(keys)): ro=rod(pose[i,:3]); FV[i,:3,:3]=ro@torch.tensor(z['R'][i],dtype=torch.float32,device=dev); FV[i,:3,3]=ro@torch.tensor(z['t'][i],dtype=torch.float32,device=dev)+pose[i,3:]*20
place=lambda V: -V[:3,:3].T@V[:3,3]; FK=torch.tensor(z['K'],dtype=torch.float32,device=dev)
# all points; the first n0 are filmed and never change
P=dict(means=s['means'],quats=s['quats'],scales=s['scales'],opacities=s['opacities'],sh0=s['sh0']); sh1=s['shN']; L=None
def ease(a,b,x): t=((x-a)/(b-a)).clamp(0,1); return t*t*(3-2*t)
def allowed(X,M,L):
    """how much of each point is drawn from place X: 1 or less where its limits say so (same rule as in src/real-splats.js)"""
    u=X-M; d=u.norm(dim=1); an=torch.acos(((u/d[:,None].clamp(min=1e-6))*L['dir']).sum(1).clamp(-1,1)); return (1-ease(L['cone']-rad(4),L['cone']+rad(4),an)*(L['cone']<3.1))*torch.where(L['near']>0,ease(.85,1.1,d/L['near'].clamp(min=1e-3)),torch.ones_like(d))*zones(X,L['zone'],GATES),an,d
def draw(P,V,K,w,h,mode='RGB+ED',boost=None,colour=None):
    X=place(V); M=P['means']; col=P['sh0']*.28209479+.5; d=(M[:n0].detach()-X); d=d/d.norm(dim=1,keepdim=True).clamp(min=1e-6)
    if colour is None: e=.48860251*(-d[:,1:2]*sh1[:,0]+d[:,2:3]*sh1[:,1]-d[:,0:1]*sh1[:,2]); col=torch.cat([(col[:n0]+e),col[n0:]]).clamp(min=0)
    else: col=colour
    o=torch.sigmoid(P['opacities'])*front(M,V,K,w,h)
    if L is not None: o=o*allowed(X,M.detach(),L)[0]
    r,a,_=rasterization(M,P['quats'],torch.exp(P['scales']),o,col,V[None],K[None],w,h,packed=False,near_plane=.2,far_plane=1e4,render_mode=mode,rasterize_mode='antialiased'); return r[0],a[0,...,0]
rays={}
def ray(K,w,h):
    k=(w,h,float(K[0,0]),float(K[1,2]))
    if k not in rays: y,x=torch.meshgrid(torch.arange(h,device=dev)+.5,torch.arange(w,device=dev)+.5,indexing='ij'); r=torch.stack([(x-K[0,2])/K[0,0],(y-K[1,2])/K[1,1],torch.ones_like(x)],-1); rays[k]=r/r.norm(dim=-1,keepdim=True)
    return rays[k]
def sky(V,K,w,h,of=None): d=ray(K,w,h)@V[:3,:3]; return F.grid_sample(SKY if of is None else of,torch.stack([torch.atan2(d[...,0],d[...,1])/math.pi,-torch.asin(d[...,2].clamp(-1,1))/(math.pi/2)],-1)[None],align_corners=False,padding_mode='border')[0].permute(1,2,0),d
def share(P,V,K,w,h,masks):
    """how many pixels of each mask every point fills"""
    one=torch.zeros(len(P['means']),1,device=dev,requires_grad=True)
    with torch.enable_grad(): r,_=draw({k:v.detach() for k,v in P.items()},V,K,w,h,'RGB',colour=one); return [torch.autograd.grad((r[...,0]*m).sum(),one,retain_graph=True)[0][:,0] for m in masks]
# ---- what the film saw of each point: mean direction, widest angle, smallest distance
t0=time.time(); SEE=list(range(0,len(keys),2)); K2=FK.clone(); K2[:2]*=.5; w2,h2=W//2,H//2; full=torch.ones(h2,w2,device=dev); Dn=torch.zeros(n0,3,device=dev); Wn=torch.zeros(n0,device=dev); vis=[]; near=torch.full((n0,),1e3,device=dev); CAM=[]
look,GT2,GV2=W0['look'].to(dev).float(),*[F.interpolate(torch.sigmoid(a.to(dev).float()),(h2,w2),mode='bilinear')[0].permute(1,2,0) for a in (W0['glassT'].float()-4,W0['glassV'])]; hood2=torch.tensor(cv2.resize((cv2.imread(D+'uhood.png',0)>0).astype(np.uint8),(w2,h2),interpolation=cv2.INTER_NEAREST),device=dev)>0; bare=W0['sky'].to(dev).float()
def right(i,r,a):
    """where the filmed points alone already show this film picture well (135 x 240)"""
    im=((r[...,:3]+(1-a[...,None])*sky(FV[i],K2,w2,h2,bare)[0].clamp(0,1.2))*torch.exp(look[i,:3])+look[i,3:])*(1-GT2)+GV2; gt=torch.tensor(cv2.resize(cv2.imread(f'{D}u/{keys[i]:05d}.jpg')[...,::-1],(w2,h2),interpolation=cv2.INTER_AREA).copy(),device=dev).float()/255; e=F.avg_pool2d((im-gt).permute(2,0,1)[None],9,1,4)[0].abs().amax(0); hide=hood2|(torch.tensor(cv2.resize(cv2.dilate((label(c,keys[i])>0).astype(np.uint8),np.ones((41,25))),(w2,h2),interpolation=cv2.INTER_NEAREST),device=dev)>0)
    return F.interpolate(((a>.9)&((e<.06)|hide)).float()[None,None],(135,240),mode='area')[0,0]>.6
for i in SEE:
    wi,=share(P,FV[i],K2,w2,h2,[full]); u=place(FV[i])-P['means']; d=u.norm(dim=1); u=u/d[:,None]; Dn+=u*wi[:,None]; Wn+=wi; m=wi>.2; near[m]=torch.minimum(near[m],d[m]); vis.append(m.cpu())
    with torch.no_grad(): r,a=draw(P,FV[i],K2,w2,h2); dz=r[...,3]; dz[a<.5]=1e4; CAM.append(dict(V=FV[i],K=FK,w=W,h=H-60,D=F.interpolate(dz[None,None],(135,240),mode='nearest')[0,0],film=True,good=right(i,r,a)))
Dn=Dn/Dn.norm(dim=1,keepdim=True).clamp(min=1e-9); wide=torch.zeros(n0,device=dev)
for m,i in zip(vis,SEE): m=m.to(dev); u=place(FV[i])-P['means'][m]; u=u/u.norm(dim=1,keepdim=True); wide[m]=torch.maximum(wide[m],torch.acos((u*Dn[m]).sum(1).clamp(-1,1)))
del vis; idle=near>=1e3
gh=torch.tensor(g['height'],dtype=torch.float32,device=dev)[None,None]
def gz(x,y): return F.grid_sample(gh,torch.stack([(x-float(g['x0']))/float(g['step'])/(gh.shape[3]-1)*2-1,(y-float(g['y0']))/float(g['step'])/(gh.shape[2]-1)*2-1],-1)[None,None],align_corners=True,padding_mode='border')[0,0,0]
# limits now in use, and the bounds below which they may never go. More than 37 degrees beside every film picture that saw it, a filmed point counts as unknown (see known) and is only a smear: it lay like a grey veil over the new parts
L=dict(dir=Dn,cone=torch.where(idle,torch.zeros_like(wide),torch.where(wide+rad(37)>3.05,torch.full_like(wide,3.2),wide+rad(37))),near=torch.zeros(n0,device=dev),zone=torch.zeros(n0,dtype=torch.int8,device=dev)); low=dict(cone=wide+rad(6),near=near*.75)
flat=((P['means'][:,2]-gz(P['means'][:,0],P['means'][:,1])).abs()<.12); say(ready=True,points=n0,never_seen=int(idle.sum()),widest=round(math.degrees(float(wide[~idle].median())),1),seconds=round(time.time()-t0),memory=round(torch.cuda.max_memory_allocated()/1e9,2))
from scipy.ndimage import distance_transform_edt
def lanes():
    """distance to the middle of the nearest lane, on the grid of the ground"""
    st=float(g['step']); m=np.ones(g['height'].shape,bool)
    for p in [z['C'][:,:2]]+[np.array(l['p'])[:,:2] for l in json.load(open(D+('lanes-plan.json' if os.path.exists(D+'lanes-plan.json') else 'lanes.json')))]: s_=np.r_[0,np.cumsum(np.linalg.norm(np.diff(p,axis=0),axis=1))]; t=np.arange(0,s_[-1],.2); m[np.clip(((np.interp(t,s_,p[:,1])-g['y0'])/st).astype(int),0,m.shape[0]-1),np.clip(((np.interp(t,s_,p[:,0])-g['x0'])/st).astype(int),0,m.shape[1]-1)]=False
    return torch.tensor(distance_transform_edt(m)*st,dtype=torch.float32,device=dev)
LANE=lanes()
def standing(p):
    """imagined things never stand on the road"""
    st=float(g['step']); i,j=((p[:,0]-float(g['x0']))/st).long().clamp(0,LANE.shape[1]-1),((p[:,1]-float(g['y0']))/st).long().clamp(0,LANE.shape[0]-1); up=p[:,2]-gz(p[:,0],p[:,1]); return (LANE[j,i]<2.4)&(up>.3)&(up<5)
def swept():
    global P,L,low
    kk=~standing(P['means']); kk[:n0]=True; k_=len(kk)-int(kk.sum()); P={k:v[kk].detach() for k,v in P.items()}; L={k:v[kk] for k,v in L.items()}; low={k:v[kk] for k,v in low.items()}; return k_
VIEWS=[]; loose=torch.zeros(n0,dtype=torch.bool,device=dev)  # filmed points that stand in the way and may not be hidden: the fit may change them, watched by the film
def cam(q): return torch.tensor(q['V'],dtype=torch.float32,device=dev),torch.tensor(q['K'],dtype=torch.float32,device=dev),q['w'],q['h']
@torch.no_grad()
def known(V,K,w,h,d,a):
    """0 to 1: was this spot of the picture seen from a similar side and not from much farther away, with nothing in between; by several pictures of the film, or by
    one imagined view; coarse points count as rough"""
    q=4; d=torch.where(d>.05,d,torch.full_like(d,1e4)); r=ray(K,w,h)[q//2::q,q//2::q]; dd=d[q//2::q,q//2::q];  # no point, no distance
    X=place(V); M=((r/r[...,2:]*dd[...,None])@V[:3,:3]+X).reshape(-1,3); u=M-X; dv=u.norm(dim=1); u=u/dv[:,None]; best=torch.zeros(len(M),device=dev); many=torch.zeros(len(M),device=dev); own=torch.zeros(len(M),device=dev)
    for k in CAM:
        x=M@k['V'][:3,:3].T+k['V'][:3,3]; zc=x[:,2]; px=(x[:,0]/zc.clamp(min=.1)*k['K'][0,0]+k['K'][0,2])/k['w']; py=(x[:,1]/zc.clamp(min=.1)*k['K'][1,1]+k['K'][1,2])/k['h']; ok=(zc>.8)&(px>.01)&(px<.99)&(py>.01)&(py<.99)
        if ok.sum()<20: continue
        e=M[ok]-place(k['V']); de=e.norm(dim=1); m=k['D']; H1,W1=m.shape; hh=k['h']/(H if k['film'] else k['h']); near_=m[(py[ok]*hh*H1).long().clamp(0,H1-1),(px[ok]*W1).long().clamp(0,W1-1)]; free=(zc[ok]<near_*1.07+.2); cs=(e/de[:,None]*u[ok]).sum(1); fr=k['K'][0,0]/k['w']*1920/1299; sc=((1-((de/dv[ok]/fr).clamp(min=1)-1)/2.4).clamp(0,1)*((cs-.80)/.12).clamp(0,1) if k['film'] else (1-((de/dv[ok]/fr).clamp(min=1)-1)/1.6).clamp(0,1)*((cs-.86)/.09).clamp(0,1))*free; 
        if k['film']: best[ok]=torch.maximum(best[ok],sc); many[ok]+=(sc>.4).float()
        else: own[ok]=torch.maximum(own[ok],sc)
    # size of the points in the picture
    si=torch.exp(P['scales']).sort(1).values[:,1:].prod(1).sqrt()/(P['means']-X).norm(dim=1).clamp(min=.3)*K[0,0]; sz,al=draw(P,V,K,w,h,'RGB',colour=si.clamp(max=60)[:,None]); sz=(sz[...,0]/al.clamp(min=.05))[q//2::q,q//2::q].reshape(-1); best=best*(.45+.55*(many/5).clamp(max=1)*(1-.5*ease(6.,16.,sz)))*(many/2).clamp(max=1)
    t,to=[F.interpolate(b.reshape(1,1,*dd.shape),(h,w),mode='bilinear')[0,0] for b in (best,own)]; _,dr=sky(V,K,w,h); up=F.grid_sample(SEEN,torch.stack([torch.atan2(dr[...,0],dr[...,1])/math.pi,-torch.asin(dr[...,2].clamp(-1,1))/(math.pi/2)],-1)[None],align_corners=False)[0,0]; up=(up>.5).float()
    # a direction in which the film saw sky is sky from here only if somebody really looked through the air on this way: beside the filmed street an unseen house may stand there
    s=((up[q//2::q,q//2::q]>.5)&(a[q//2::q,q//2::q]<.5)).reshape(-1).nonzero()[:,0]
    if len(s):
        e=dr[q//2::q,q//2::q].reshape(-1,3)[s]; clear=torch.ones(len(s),dtype=torch.bool,device=dev); near_=[k for i,k in enumerate(CAM) if (not k['film'] or i%2==0) and float((place(k['V'])-X).norm())<120]
        for far_ in (5.,9.,15.,24.,38.,60.):
            seen=torch.zeros(len(s),dtype=torch.bool,device=dev); M=X+e*far_
            for k in near_:
                x=M@k['V'][:3,:3].T+k['V'][:3,3]; zc=x[:,2]; px=(x[:,0]/zc.clamp(min=.1)*k['K'][0,0]+k['K'][0,2])/k['w']; py=(x[:,1]/zc.clamp(min=.1)*k['K'][1,1]+k['K'][1,2])/(H if k['film'] else k['h']); ok=(zc>.6)&(px>0)&(px<1)&(py>0)&(py<.9); m=k['D']; H1,W1=m.shape; seen|=ok&(zc<m[(py*H1).long().clamp(0,H1-1),(px*W1).long().clamp(0,W1-1)]*.95)
            clear&=seen
        z_=torch.zeros(dd.numel(),device=dev); z_[s]=clear.float(); up=up*(F.interpolate(z_.reshape(1,1,*dd.shape),(h,w),mode='bilinear')[0,0]>.5)
    return t*a,to*a+up*(1-a)*(a<.5)  # known from the film; known from an imagined view, or sky
@torch.no_grad()
def view(q,out):
    V,K,w,h=cam(q); r,a=draw(P,V,K,w,h); bg=sky(V,K,w,h)[0]; im=r[...,:3]+(1-a[...,None])*bg; k,ko=known(V,K,w,h,r[...,3],a); assert max(float(k.max()),float(ko.max()))<=1.001,f'known must lie between 0 and 1: {float(k.max())} {float(ko.max())}, empty {int(torch.isnan(k).sum())} {int(torch.isnan(ko).sum())}, cover {float(a.max())}'; k,ko=k.clamp(0,1),ko.clamp(0,1); np.savez(out,own=(ko*255).byte().cpu().numpy(),sky=(bg.clamp(0,1)*255).byte().cpu().numpy(),im=(im.clamp(0,1)*255).byte().cpu().numpy(),depth=r[...,3].half().cpu().numpy(),alpha=a.half().cpu().numpy(),known=(k*255).byte().cpu().numpy()); say(known=round(float((k>.5).float().mean()),3),own=round(float((ko>.5).float().mean()),3))
def remember(V,K,w,h,f,d,sk,zone=0): dd=d.clone(); dd[sk]=1e4; CAM.append(dict(V=V,K=K,w=w,h=h,D=F.interpolate(dd[None,None],(h//8,w//8),mode='nearest')[0,0],film=False)); VIEWS.append(dict(V=V,K=K,w=w,h=h,im=f['im'],d=f['depth'],sky=f['sky'],hole=f['hole'],zone=zone,sure=f['w'] if 'w' in f else None))
def state(file,put):
    """keeps all points between two runs, or takes them back"""
    global P,L,low,loose
    if put: torch.save(dict(P=P,L=L,low=low,loose=loose,views=len(VIEWS)),file); say(state=len(P['means']))
    else: q=torch.load(file,map_location=dev,weights_only=False); P,L,low,loose=q['P'],q['L'],q['low'],q['loose']; L.setdefault('zone',torch.zeros(len(P['means']),dtype=torch.int8,device=dev)); k_=swept(); say(state=len(P['means']),views=q['views'],off_the_road=k_)
def again(q,file):
    """a view whose points are already there (state): only what it saw is noted"""
    V,K,w,h=cam(q); f=np.load(file); remember(V,K,w,h,f,torch.tensor(f['depth'].astype(np.float32),device=dev),torch.tensor(f['sky'],device=dev)>0,q.get('zone',0)); say(again=len(VIEWS))
def add(q,file,new=True,hide=True):
    """q: camera; file: im (joined picture), depth, hole, sky. Hides what stands in the way, then adds the new parts as flat points on their surfaces"""
    global P,L,low,loose
    V,K,w,h=cam(q) if new else (q['V'],q['K'],q['w'],q['h']); f=np.load(file) if new else file; im=torch.tensor(f['im'],device=dev).float()/255; d=torch.tensor(f['depth'].astype(np.float32),device=dev); hole=torch.tensor(f['hole'],device=dev)>0; sk=torch.tensor(f['sky'],device=dev)>0; X=place(V); zone=q.get('zone',0)
    wa,wh=share(P,V,K,w,h,[torch.ones(h,w,device=dev),hole.float()])
    with torch.no_grad():
        bad=(wa>.05)&(wh/wa.clamp(min=1e-6)>.5); bad=bad if hide else bad&(L['zone']==0); _,an,di=allowed(X,P['means'],L); gone=bad&(L['zone']==0)&(zone>0); L['zone'][gone]=-zone; bad=bad&~gone; side=bad&(an-rad(6)>low['cone']); L['cone'][side]=torch.minimum(L['cone'][side],an[side]-rad(6)); close=bad&~side&(di*1.25<low['near']); L['near'][close]=torch.maximum(L['near'][close],di[close]*1.25); stay=bad&~side&~close; kept=int(stay.sum()); loose|=stay[:n0]
        # new points: fine where the picture has detail, coarse on plain walls and on the road
        grey=im.mean(2)[None,None]; hi=(F.max_pool2d(grey,7,1,3)+F.max_pool2d(-grey,7,1,3))[0,0]; yy,xx=torch.meshgrid(torch.arange(h,device=dev),torch.arange(w,device=dev),indexing='ij'); fine=hi>.12; pick=((yy%4==1)&(xx%4==1)&fine)|((yy%10==4)&(xx%10==4)&~fine); step=torch.where(fine,4.,10.)  # the last bit of detail comes from the pictures themselves (real/extra.py)
        R=ray(K,w,h); R=R/R[...,2:]; M=(R*d[...,None])@V[:3,:3]+X; k=2; gx=torch.zeros_like(M); gy=torch.zeros_like(M); gx[:,k:-k]=M[:,2*k:]-M[:,:-2*k]; gy[k:-k]=M[2*k:]-M[:-2*k]; N=torch.cross(gx,gy,dim=-1); N=N/N.norm(dim=-1,keepdim=True).clamp(min=1e-9); vd=(M-X); vd=vd/vd.norm(dim=-1,keepdim=True); cs=(N*vd).sum(-1).abs()
        jump=torch.maximum((gx[...]*V[2,:3]).sum(-1).abs(),(gy*V[2,:3]).sum(-1).abs())/d.clamp(min=.1)>.12; pick&=hole&~sk&(d>.6)&(d<160); m=pick.reshape(-1).nonzero()[:,0]; p=M.reshape(-1,3)[m]; dm=d.reshape(-1)[m]; st=step.reshape(-1)[m]
        # rule 2: never in front of what the film saw; and in front of what an earlier imagined view saw only from another side
        front_=torch.zeros(len(p),device=dev); less=torch.full((len(p),),9.,device=dev); must=torch.zeros(len(p),dtype=torch.bool,device=dev); shown=torch.zeros(len(p),dtype=torch.bool,device=dev); here=torch.full((len(p),),9.,device=dev); level=(p[:,2]-gz(p[:,0],p[:,1])).abs()<.15;  # the road hides nothing: seen flat from far away, a few centimetres would count as 'in front'
        me=(X-p); me=me/me.norm(dim=1,keepdim=True)
        for k in CAM if zone==0 else []:  # what stands in a street of its own is not there for the film
            x=p@k['V'][:3,:3].T+k['V'][:3,3]; zc=x[:,2]; ok=(zc>.6); px=(x[:,0]/zc.clamp(min=.1)*k['K'][0,0]+k['K'][0,2])/k['w']; py=(x[:,1]/zc.clamp(min=.1)*k['K'][1,1]+k['K'][1,2])/(H if k['film'] else k['h']); ok&=(px>0)&(px<1)&(py>0)&(py<(.93 if k['film'] else 1)); j=ok.nonzero()[:,0]
            if len(j)==0: continue
            m1=k['D']; H1,W1=m1.shape; dn=m1[(py[j]*H1).long().clamp(0,H1-1),(px[j]*W1).long().clamp(0,W1-1)]
            if k['film']:  # rule 3: on a surface that the film shows well, an imagined point is no help for the film: it is there only for the other sides
                q=j[(zc[j]<dn*1.08+.25)&k['good'][(py[j]*H1).long().clamp(0,H1-1),(px[j]*W1).long().clamp(0,W1-1)]]; e=place(k['V'])-p[q]; de=e.norm(dim=1); t=de<2.5*dm[q]; q=q[t]; shown[q]=True; here[q]=torch.minimum(here[q],torch.acos(((e[t]/de[t][:,None])*me[q]).sum(1).clamp(-1,1)))
            inf=zc[j]<dn*(.94 if k['film'] else .85)-(.15 if k['film'] else .5); j=j[inf&~level[j]]; e=place(k['V'])-p[j]; e=e/e.norm(dim=1,keepdim=True); front_[j]+=1; must[j]|=k['film']; less[j]=torch.minimum(less[j],torch.acos((e*me[j]).sum(1).clamp(-1,1)))
        clash=front_>0; keep=(~clash|(less>torch.where(must,rad(20),rad(9))))&(~shown|(here>rad(18)))&~standing(p); wide_=torch.minimum(torch.where(clash,less*.6,torch.full_like(less,3.2)),torch.where(shown,here-rad(8),torch.full_like(less,3.2))); p,dm,st,m,wide_,me=[a[keep] for a in (p,dm,st,m,wide_,me)]; n=len(p); Nn=N.reshape(-1,3)[m]; cz=cs.reshape(-1)[m]; edge=jump.reshape(-1)[m]; f0=float(K[0,0]); foot=dm*st/f0*.55
        vv=vd.reshape(-1,3)[m]; ref=torch.where(Nn[:,2:].abs()<.9,torch.tensor([0,0,1.],device=dev).expand(n,3),torch.tensor([1.,0,0],device=dev).expand(n,3)); t1=torch.cross(ref,Nn,dim=1); t0_=vv-(vv*Nn).sum(1,keepdim=True)*Nn; t1=torch.where(t0_.norm(dim=1,keepdim=True)>.05,t0_,t1); t1=t1/t1.norm(dim=1,keepdim=True).clamp(min=1e-9); t2=torch.cross(Nn,t1,dim=1);  # long side along the view: a flat road has wide gaps between two picture rows
        A=torch.stack([t1,t2,Nn],2); edge=edge|~torch.isfinite(A).all(2).all(1)|(Nn.norm(dim=1)<.5)|(torch.linalg.det(torch.nan_to_num(A))<.5); A[edge]=torch.eye(3,device=dev)
        s1,s2=[torch.minimum(foot/(1-(vv*q).sum(1)**2).clamp(min=.0015).sqrt(),(foot*4).clamp(min=1.2)) for q in (t1,t2)]; s3=foot*.12; Sc=torch.stack([torch.where(edge,foot,s1),torch.where(edge,foot,s2),torch.where(edge,foot,s3)],1)
        from scipy.spatial.transform import Rotation; Q=Rotation.from_matrix(A.double().cpu().numpy()).as_quat(); Q=torch.tensor(np.c_[Q[:,3],Q[:,:3]],dtype=torch.float32,device=dev); col=F.avg_pool2d(im.permute(2,0,1)[None],3,1,1)[0].permute(1,2,0).reshape(-1,3)[m]
        P={a:torch.cat([P[a].detach(),b]) for a,b in dict(means=p,quats=Q,scales=torch.log(Sc),opacities=torch.full((n,),3.5,device=dev),sh0=(col-.5)/.28209479).items()}
        L={a:torch.cat([L[a],b]) for a,b in dict(dir=me,cone=wide_,near=torch.zeros(n,device=dev),zone=torch.full((n,),zone,dtype=torch.int8,device=dev)).items()}; low={a:torch.cat([low[a],b]) for a,b in dict(cone=torch.full((n,),rad(14),device=dev),near=(p-X).norm(dim=1)*.6).items()}
        if new: remember(V,K,w,h,f,d,sk,zone)
    if not new: return n
    say(new=n,hidden_side=int(side.sum()),hidden_near=int(close.sum()),kept=kept,points=len(P['means']),memory=round(torch.cuda.max_memory_allocated()/1e9,2))
def clear():
    """after a fit points have moved and grown: those that still show in a film picture where the filmed points are good get a narrower limit; the film stays as it was"""
    global P,L,low
    swept(); n=len(P['means']); was=0; made=low['near'][n0:]/.6
    for q in range(2):
        for i,k in zip(SEE,[k for k in CAM if k['film']]):
            go=F.interpolate(k['good'].float()[None,None],(h2,w2),mode='nearest')[0,0]; wa,wg=share(P,FV[i],K2,w2,h2,[full,go]); _,an,di=allowed(place(FV[i]),P['means'],L); b=(wg[n0:]>.02)&(wg[n0:]>.5*wa[n0:])&(di[n0:]<2.5*made); j=n0+b.nonzero()[:,0]; was+=len(j) if q==0 else 0; L['cone'][j]=torch.minimum(L['cone'][j],an[j]-rad(8))
    kk=L['cone']>rad(9); kk[:n0]=True; P={k:v[kk].detach() for k,v in P.items()}; L={k:v[kk] for k,v in L.items()}; low={k:v[kk] for k,v in low.items()}; say(cleared=was,dropped=n-int(kk.sum()),points=len(P['means']))
def thin(cap,least=.12,zones=False):
    """zones: only in streets of their own (the pictures at hand do not show the rest). Drops imagined points that fill almost nothing in every picture; above cap (all points together) the smallest ones go as well"""
    global P,L,low
    n=len(P['means']); best=torch.zeros(n,device=dev)
    for i in range(len(VIEWS)): v=VIEWS[i]; Kh=v['K'].clone(); Kh[:2]*=.5; best=torch.maximum(best,share(P,v['V'],Kh,v['w']//2,v['h']//2,[torch.ones(v['h']//2,v['w']//2,device=dev)])[0])
    for i in range(0,len(keys),6): best=torch.maximum(best,share(P,FV[i],K2,w2,h2,[full])[0])
    w_=best[n0:]; old=L['zone'][n0:]<=0 if zones else torch.zeros_like(w_,dtype=torch.bool); room=int(cap)-int((L['cone'][:n0]>0).sum())-int(old.sum()); w_=w_[~old]; t=max(least,float(w_.sort(descending=True).values[room]) if len(w_)>room else 0.); kk=torch.ones(n,dtype=torch.bool,device=dev); kk[n0:][~old]=w_>t; P={k:v[kk].detach() for k,v in P.items()}; L={k:v[kk] for k,v in L.items()}; low={k:v[kk] for k,v in low.items()}; say(thin=n-int(kk.sum()),limit=round(t,3),points=len(P['means']))
def mend(ids,hide=True):
    """looks at the world from finished views: what is missing or wrong there, because a later view hid it, is added again for this side"""
    much=[]; new=0
    for i in ids:
        v=VIEWS[i]
        with torch.no_grad():
            r,a=draw(P,v['V'],v['K'],v['w'],v['h']); gt=torch.tensor(v['im'],device=dev).float()/255; e=F.avg_pool2d((r[...,:3]+(1-a[...,None])*sky(v['V'],v['K'],v['w'],v['h'])[0]-gt).permute(2,0,1)[None],13,1,6)[0].abs().amax(0); m=((e>.07)|(a<.7))&(torch.tensor(v['sky'],device=dev)==0)&(torch.tensor(v['d'].astype(np.float32),device=dev)<90)&(torch.tensor(v['sure'],device=dev)>60 if v['sure'] is not None else True); m=F.max_pool2d(-F.max_pool2d(-m.float()[None,None],5,1,2),11,1,5)[0,0]>0
        much.append(float(m.float().mean()))
        if much[-1]>.004: new+=add(v,dict(im=v['im'],depth=v['d'],hole=m.cpu().numpy(),sky=v['sky']),False,hide)
    say(mended=len(ids),wrong=round(float(np.mean(much)),3),worst=round(max(much),3),new=new,points=len(P['means']))
G1=torch.exp(-(torch.arange(11,device=dev)-5.)**2/4.5); G1=G1/G1.sum()
def blur(x): q=x.shape[1]; return F.conv2d(F.conv2d(x,G1.view(1,1,1,11).expand(q,1,1,11),padding=(0,5),groups=q),G1.view(1,1,11,1).expand(q,1,11,1),padding=(5,0),groups=q)
def ssim(a,b): a,b=a.permute(2,0,1)[None],b.permute(2,0,1)[None]; ma,mb=blur(a),blur(b); sa=blur(a*a)-ma*ma; sb=blur(b*b)-mb*mb; sab=blur(a*b)-ma*mb; return (((2*ma*mb+1e-4)*(2*sab+9e-4)/((ma*ma+mb*mb+1e-4)*(sa+sb+9e-4))))[0].mean(0)
class Seen:
    """Adam that moves only the points which the picture of this step sees. The usual one also moves all others, by their momentum and by the terms that keep points small: a street that no picture watched any more crumbled into dots"""
    def __init__(self,T,rates): self.T,self.rates=T,rates; self.m={k:torch.zeros_like(v) for k,v in T.items()}; self.v={k:torch.zeros_like(v) for k,v in T.items()}; self.n=torch.zeros(len(T['means']),device=dev)
    @torch.no_grad()
    def step(self,seen):
        i=seen.nonzero()[:,0]; self.n[i]+=1; n=self.n[i]
        for k,p in self.T.items():
            g=p.grad[i]; q=n.view(-1,*[1]*(p.dim()-1)); m=self.m[k][i]*.9+g*.1; v=self.v[k][i]*.999+g*g*.001; self.m[k][i]=m; self.v[k][i]=v; p[i]-=self.rates[k]*(m/(1-.9**q))/((v/(1-.999**q)).sqrt()+1e-15); p.grad=None
def fit(ids,steps,film=.35,rate=1.,thick=0.):
    """only imagined points move; the filmed ones stand still, so the filmed way cannot get worse than by what stands in front of it"""
    global P,L,low
    n=len(P['means']); vis=torch.zeros(n,dtype=torch.bool,device=dev)
    for i in ids: v=VIEWS[i]; Kh=v['K'].clone(); Kh[:2]*=.5; wi,=share(P,v['V'],Kh,v['w']//2,v['h']//2,[torch.ones(v['h']//2,v['w']//2,device=dev)]); vis|=wi>.05
    j0=(loose&vis[:n0]).nonzero()[:,0]; J=torch.cat([j0,n0+vis[n0:].nonzero()[:,0]]); nl=len(j0); fixed={k:v.detach() for k,v in P.items()}; T={k:torch.nn.Parameter(v[J].clone()) for k,v in fixed.items()}; op=Seen(T,{k:l*rate for k,l in dict(means=8e-4,quats=1e-3,scales=5e-3,opacities=2.5e-2,sh0=4e-3).items()}); order=[]; tot=[]; t0=time.time(); hood=torch.tensor(cv2.imread(D+'uhood.png',0)>0,device=dev); start=T['means'].detach().clone()
    X_=torch.stack([place(VIEWS[i]['V']) for i in ids]); FX_=torch.stack([place(v) for v in FV]); by=[i for i in range(len(keys)) if float((X_-FX_[i]).norm(dim=1).min())<45] or list(range(len(keys)))
    look,gT,gV=[W0[a].to(dev).float() for a in ('look','glassT','glassV')]; GT_=F.interpolate(torch.sigmoid(gT-4),(H,W),mode='bilinear')[0].permute(1,2,0); GV_=F.interpolate(torch.sigmoid(gV),(H,W),mode='bilinear')[0].permute(1,2,0); own=W0['sky'].to(dev).float()
    for it in range(steps):
        Pn={k:fixed[k].index_copy(0,J,T[k]) for k in T}
        if random.random()>=film:
            if not order: order=list(ids); random.shuffle(order)
            v=VIEWS[order.pop()]; gt=torch.tensor(v['im'],device=dev).float()/255; r,a=draw(Pn,v['V'],v['K'],v['w'],v['h']); im=r[...,:3]+(1-a[...,None])*sky(v['V'],v['K'],v['w'],v['h'])[0]; dt=torch.tensor(v['d'].astype(np.float32),device=dev); sk=torch.tensor(v['sky'],device=dev)>0; wt=.35+.65*(torch.tensor(v['hole'],device=dev)>0).float(); wt=torch.where(sk,torch.full_like(wt,.6),wt); wt=wt if v['sure'] is None else torch.tensor(v['sure'],device=dev).float()/255; mk=(a>.5)&~sk&(dt<90)&(wt>.2)
            l=((im-gt).abs().mean(2)*wt).mean(); tot.append(l.item()); loss=.8*l+.2*((1-ssim(im,gt))*wt).mean()+.3*((1/r[...,3].clamp(min=1)-1/dt.clamp(min=1)).abs()*mk).mean()+.05*(a*sk).mean()
        else:
            i=random.choice(by); r,a=draw(Pn,FV[i],FK,W,H,'RGB'); im=(r+(1-a[...,None])*sky(FV[i],FK,W,H,own)[0].clamp(0,1.2))*torch.exp(look[i,:3])+look[i,3:]; im=im*(1-GT_)+GV_; gt=torch.tensor(cv2.cvtColor(cv2.imread(f'{D}u/{keys[i]:05d}.jpg'),cv2.COLOR_BGR2RGB),device=dev).float()/255; m=((~hood)&(torch.tensor(cv2.dilate((label(c,keys[i])>0).astype(np.uint8),np.ones((41,25))),device=dev)==0))[...,None]; loss=1.5*((im-gt).abs()*m).mean()
        loss.backward(); seen=T['opacities'].grad.abs()>0; m_=seen.float()/len(seen); (.002*(torch.sigmoid(T['opacities'][nl:])*m_[nl:]).sum()+.02*(torch.exp(T['scales']).mean(1)*m_).sum()+.02*((T['means']-start).abs().mean(1)*m_).sum()).backward(); op.step(seen)
        with torch.no_grad():
            T['scales'].clamp_(max=math.log(1.5))
            if thick and it%10==9: q_=T['scales'][nl:]; q_.copy_(torch.minimum(q_,q_.sort(1).values[:,1:2]+math.log(thick)))  # no needles: they look good from one place only
    with torch.no_grad():
        P={k:fixed[k].index_copy(0,J,T[k].detach()) for k in T}; kk=(torch.sigmoid(P['opacities'])>.04)&(L['cone']>rad(9)); kk[:n0]=True; P={k:v[kk] for k,v in P.items()}; L={k:v[kk] for k,v in L.items()}; low={k:v[kk] for k,v in low.items()}
    say(fit=steps,moved=len(J),first=round(float(np.mean(tot[:10] or [0])),4),last=round(float(np.mean(tot[-10:] or [0])),4),points=len(P['means']),seconds=round(time.time()-t0,1),memory=round(torch.cuda.max_memory_allocated()/1e9,2))
def rank():
    """for the page, which cannot carry every point: the most picture points (at half size) that each point fills in any picture, from the filmed way, 1.5 m beside it, turned 30 degrees aside, and in the views at hand"""
    best=torch.zeros(len(P['means']),device=dev)
    for q,i in enumerate(range(0,len(keys),3)):
        k=q%5; V=FV[i].clone(); a=rad((0,0,0,30,-30)[k]); X=place(V)+V[0,:3]*(0,1.5,-1.5,0,0)[k]; T=torch.tensor([[math.cos(a),0,-math.sin(a)],[0,1,0],[math.sin(a),0,math.cos(a)]],device=dev,dtype=torch.float32); V[:3,:3]=T@V[:3,:3]; V[:3,3]=-V[:3,:3]@X; best=torch.maximum(best,share(P,V,K2,w2,h2,[full])[0])
    for v in VIEWS: Kh=v['K'].clone(); Kh[:2]*=.5; best=torch.maximum(best,share(P,v['V'],Kh,v['w']//2,v['h']//2,[torch.ones(v['h']//2,v['w']//2,device=dev)])[0])
    return best
def save(out):
    import os; sh_=rank(); os.makedirs(D+out,exist_ok=True); n=len(P['means'])-n0; kk=(L['cone']>0).cpu(); m0=int(kk[:n0].sum()); q=dict(W0); q['splats']={k:v[kk].clone() for k,v in {**{k:v.detach().cpu() for k,v in P.items()},'shN':torch.cat([sh1.cpu(),torch.zeros(n,3,3)])}.items()}; q['limit']={k:v.detach().cpu()[kk].clone() for k,v in L.items()}; q['limit']['gates']=GATES.cpu() if GATES is not None else torch.zeros(0,6); q['filmed']=m0; q['share']=sh_.cpu()[kk].clone(); torch.save(q,D+out+'/world.pt'); say(saved=int(kk.sum()),imagined=n,never_seen_dropped=n0-m0)
@torch.no_grad()
def film(step=12):
    """how much the imagined points change the filmed way: picture with them against picture without them"""
    e=[]; A={k:s[k] for k in P};
    for i in range(0,len(keys),step):
        global L; al=L; r,a=draw(P,FV[i],K2,w2,h2,'RGB'); x=r+(1-a[...,None])*sky(FV[i],K2,w2,h2)[0]; L=None; r,a=draw(A,FV[i],K2,w2,h2,'RGB'); y=r+(1-a[...,None])*sky(FV[i],K2,w2,h2)[0]; L=al; q=int(h2*.72); e.append(-10*math.log10(float(((x-y)[:q]**2).mean())+1e-10))
    say(film_same=round(float(np.median(e)),1),film_low=round(float(np.quantile(e,.1)),1),film_worst=round(float(min(e)),1),all=[round(q) for q in e])
def world(name):
    """a finished world again, with its limits"""
    global P,L,low
    q=torch.load(D+name+'/world.pt',map_location='cpu',weights_only=False); m=int(q['filmed']); keep=~idle; assert int(keep.sum())==m,(int(keep.sum()),m); pad=lambda a,b: torch.cat([b,a[m:].to(dev)])
    P={k:pad(q['splats'][k],s[k]) for k in P}; full_=dict(dir=Dn,cone=torch.where(idle,torch.zeros_like(wide),torch.where(wide+rad(37)>3.05,torch.full_like(wide,3.2),wide+rad(37))),near=torch.zeros(n0,device=dev),zone=torch.zeros(n0,dtype=torch.int8,device=dev)); L={}
    for k in full_: a=full_[k].clone(); a[keep]=q['limit'][k][:m].to(dev).to(a.dtype); L[k]=torch.cat([a,q['limit'][k][m:].to(dev).to(a.dtype)])
    low={k:torch.cat([v[:n0],torch.zeros(len(P['means'])-n0,device=dev)]) for k,v in low.items()}; say(world=name,points=len(P['means']))
for line in sys.stdin:
    q=json.loads(line); k=q.pop('do')
    try:
        if k=='end': break
        dict(world=lambda: world(q['name']),view=lambda: view(q['cam'],q['out']),add=lambda: add(q['cam'],q['file']),again=lambda: again(q['cam'],q['file']),mend=lambda: mend(q.get('ids') or list(range(len(VIEWS))),q.get('hide',True)),thin=lambda: thin(q['cap'],zones=q.get('zones',False)),clear=lambda: clear(),state=lambda: state(q['file'],q['put']),fit=lambda: fit(q.get('ids') or list(range(len(VIEWS))),q['steps'],q.get('film',.35),q.get('rate',1.),q.get('thick',0.)),save=lambda: save(q['out']),film=lambda: film())[k]()
        torch.cuda.empty_cache()
    except Exception as e:
        import traceback; traceback.print_exc(); say(error=repr(e)[:300])
