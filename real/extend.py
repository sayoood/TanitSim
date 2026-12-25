"""Extends a filmed street by imagination, in rounds that build on each other. One round = four steps:
 views  render the world from places the film never had, and mark what is not really known there (never seen, or only from far away)
 paint  the picture model repairs those pictures; a real picture of the same street is the pattern for light, materials and style
 depth  distances for the new pictures, together with real pictures around them, fitted to the known parts
 fuse   the new parts become points of the world; a short training joins them with the film; what was filmed keeps its colours
python extend.py <step> <clip> <world in> <round name> [<world out>]
<work>/<clip>/<round>/views.json: list of {name, x, y, yaw, pitch, z?}  (map metres, yaw in degrees counter-clockwise from east)"""
import sys, os, json, time, math, random, numpy as np, torch, cv2, torch.nn.functional as F
from common import *
step,c,world,rnd=sys.argv[1:5]; D=WORK+c+'/'; Q=D+rnd+'/'; dev='cuda'; w,h=1248,704; FX=850.
z=np.load(D+'scene.npz'); g=np.load(D+'ground.npz'); keys=z['keys']; C=z['C']; R=z['R']; views=json.load(open(Q+'views.json')); K=np.array([[FX,0,w/2],[0,FX,h*.44],[0,0,1.]])
def gz(x,y): i=np.clip((x-g['x0'])/g['step'],0,g['height'].shape[1]-2); j=np.clip((y-g['y0'])/g['step'],0,g['height'].shape[0]-2); return float(g['height'][int(j),int(i)])
def camera(v):
    a,p=math.radians(v['yaw']),math.radians(v.get('pitch',-4)); f=np.array([math.cos(a)*math.cos(p),math.sin(a)*math.cos(p),math.sin(p)]); r=np.array([math.sin(a),-math.cos(a),0]); d=np.cross(f,r); Rv=np.stack([r,d,f]); X=np.array([v['x'],v['y'],v['z'] if v.get('z') is not None else gz(v['x'],v['y'])+v.get('up',float(g['camera']))]); V=np.eye(4); V[:3,:3]=Rv; V[:3,3]=-Rv@X; return V,X
cams=[camera(v) for v in views]
if step in('views','fuse'):
    from gsplat import rasterization
    W0=torch.load(D+world+'/world.pt',map_location=dev,weights_only=False); s=W0['splats']; sky=W0['sky']; shd=int(round(math.sqrt(s['shN'].shape[1]+1)))-1; Kt=torch.tensor(K,dtype=torch.float32,device=dev); yy,xx=torch.meshgrid(torch.arange(h,device=dev)+.5,torch.arange(w,device=dev)+.5,indexing='ij')
    def raydir(Kq,ww,hh): y,x=torch.meshgrid(torch.arange(hh,device=dev)+.5,torch.arange(ww,device=dev)+.5,indexing='ij'); r=torch.stack([(x-Kq[0,2])/Kq[0,0],(y-Kq[1,2])/Kq[1,1],torch.ones_like(x)],-1); return r/r.norm(dim=-1,keepdim=True)
    ray=raydir(Kt,w,h)
    def skyof(V,r=None): d=(ray if r is None else r)@V[:3,:3]; return F.grid_sample(sky,torch.stack([torch.atan2(d[...,0],d[...,1])/math.pi,-torch.asin(d[...,2].clamp(-1,1))/(math.pi/2)],-1)[None],align_corners=False,padding_mode='border')[0].permute(1,2,0)
    def draw(S,V,Kq=None,ww=w,hh=h,mode='RGB+ED'): r,a,i=rasterization(S['means'],S['quats'],torch.exp(S['scales']),torch.sigmoid(S['opacities'])*front(S['means'],V,Kt if Kq is None else Kq,ww,hh),torch.cat([S['sh0'][:,None],S['shN']],1),V[None],(Kt if Kq is None else Kq)[None],ww,hh,sh_degree=shd,packed=False,near_plane=.2,far_plane=1e4,render_mode=mode,rasterize_mode='antialiased'); return r[0],a[0],i
if step=='views':
    # what is known: a pixel counts as filmed when a picture of the drive saw the same point from a similar side and not from much farther away
    Cn=torch.tensor(C,dtype=torch.float32,device=dev); Rn=torch.tensor(R,dtype=torch.float32,device=dev); fr=float(z['K'][0,0]); known=W0.get('known')
    with torch.no_grad():
        for v,(V,X) in zip(views,cams):
            Vt=torch.tensor(V,dtype=torch.float32,device=dev); r,a,_=draw(s,Vt); im=(r[...,:3]+(1-a)*skyof(Vt).clamp(0,1)).clamp(0,1); d=r[...,3]; q=8; dd=d[q//2::q,q//2::q]; rr=ray[q//2::q,q//2::q]; zc=rr[...,2:]; P=(rr/zc*dd[...,None])@Vt[:3,:3]+torch.tensor(X,dtype=torch.float32,device=dev); hh,ww=dd.shape; P=P.reshape(-1,3); dv=(P-torch.tensor(X,dtype=torch.float32,device=dev)).norm(dim=1); u=(P-torch.tensor(X,dtype=torch.float32,device=dev))/dv[:,None]; best=torch.zeros(len(P),device=dev)
            for i in range(0,len(C),2):
                e=P-Cn[i]; de=e.norm(dim=1); pc=e@Rn[i].T; ok=(pc[:,2]>1)&((pc[:,0]/pc[:,2]*fr).abs()<W/2-20)&(pc[:,1]/pc[:,2]*fr>-H/2)&(pc[:,1]/pc[:,2]*fr<230); cs=(e/de[:,None]*u).sum(1); sc=(1-((de/dv).clamp(min=1)-1)/2.2).clamp(0,1)*((cs-.80)/.12).clamp(0,1); best=torch.maximum(best,sc*ok)
            t=best.reshape(hh,ww)*(a[q//2::q,q//2::q,0]>.8); t=torch.where((a[q//2::q,q//2::q,0]<.15)&(rr[...,2]>0)&((rr@Vt[:3,:3])[...,2]>.03),torch.ones_like(t),t); t=F.interpolate(t[None,None],(h,w),mode='bilinear')[0,0]
            n=Q+v['name']; cv2.imwrite(n+'-raw.png',cv2.cvtColor((im*255).byte().cpu().numpy(),cv2.COLOR_RGB2BGR)); cv2.imwrite(n+'-known.png',(t*255).byte().cpu().numpy()); np.savez_compressed(n+'-raw.npz',depth=d.half().cpu().numpy(),alpha=a[...,0].half().cpu().numpy()); print(v['name'],'known',round(float((t>.5).float().mean()),2),flush=True)
def nearest(V,X,k=1,ang=.5):
    f=V[2,:3]; e=np.linalg.norm(C-X,axis=1)+18*(1-(R[:,2]@f)); return np.argsort(e)[:k]
if step=='paint':
    from PIL import Image
    from paint import Painter
    p=Painter(); t0=time.time()
    for v,(V,X) in zip(views,cams):
        n=Q+v['name']; i=int(nearest(V,X)[0]) if v.get('like') is None else int(np.argmin(np.abs(keys-v['like']))); im=Image.open(n+'-raw.png'); ref=Image.open(f'{D}u/{keys[i]:05d}.jpg').crop((0,0,1920,790)).resize((1248,512),Image.LANCZOS); p.paint([im,ref],v.get('text','fix'),w,h,v.get('seed',3)).save(n+'-new.png')
    print(len(views),'pictures repaired',round(time.time()-t0),'s')
if step=='depth':
    import types; sys.modules['depth_anything_3.utils.export']=types.SimpleNamespace(export=None)
    from depth_anything_3.api import DepthAnything3
    net=DepthAnything3.from_pretrained('depth-anything/DA3-LARGE-1.1').to(dev).eval(); met=None; Kr=z['K']; N=8
    for a in range(0,len(views),N):
        ids=list(range(a,min(a+N,len(views)))); real=sorted({int(q) for i in ids for q in nearest(*cams[i],2)})[:10]; files=[]; E=[]; Ks=[]
        for i in ids: files.append(Q+views[i]['name']+'-new.png'); E.append(cams[i][0]); Ks.append(K)
        for q in real:
            f=Q+f'real-{keys[q]:05d}.png'; im=cv2.imread(f'{D}u/{keys[q]:05d}.jpg'); s=w/W; cv2.imwrite(f,cv2.copyMakeBorder(cv2.resize(im,(w,int(H*s))),0,h-int(H*s) if h>int(H*s) else 0,0,0,cv2.BORDER_REPLICATE)[:h]); files.append(f); V=np.eye(4); V[:3,:3]=R[q]; V[:3,3]=z['t'][q]; E.append(V); k2=Kr.copy(); k2[:2]*=s; Ks.append(k2)
        with torch.inference_mode(): q=net.inference(files,extrinsics=np.array(E,np.float32),intrinsics=np.array(Ks,np.float32),process_res=756)
        for j,i in enumerate(ids):
            n=Q+views[i]['name']; d=cv2.resize(np.asarray(q.depth[j]),(w,h),interpolation=cv2.INTER_NEAREST); raw=np.load(n+'-raw.npz'); kn=cv2.imread(n+'-known.png',0)>150; r=raw['depth'].astype(np.float32); ok=kn&(raw['alpha']>.95)&(r>1.5)&(r<60)
            # factor against the known parts, then a smooth fine correction
            y=np.log(r[ok]/d[ok]) if ok.sum()>800 else None
            if y is None: Gh=gz(views[i]['x'],views[i]['y']); rows=np.arange(int(h*.75),h-20,8); zz=(cams[i][1][2]-Gh)*FX/np.maximum(rows-(h*.44+FX*math.tan(math.radians(-views[i].get('pitch',-4)*-1)))*1.0,1); m=0. if not np.isfinite(zz).all() else float(np.median(np.log(np.clip(zz,1,80)/d[rows,w//2])))
            else:
                m=float(np.median(y));
                for t in (.4,.2,.1): m=float(np.median(y[np.abs(y-m)<t])) if (np.abs(y-m)<t).sum()>300 else m
            d2=d*np.exp(m); e=np.where(ok&(np.abs(np.log(np.maximum(r,.1)/np.maximum(d2,.1)))<.25),np.log(np.maximum(r,.1)/np.maximum(d2,.1)),0).astype(np.float32); wt=((e!=0)|(ok&(np.abs(e)<1e-9))).astype(np.float32)*ok; f=cv2.GaussianBlur(e*wt,(0,0),40)/(cv2.GaussianBlur(wt.astype(np.float32),(0,0),40)+.05); d2=d2*np.exp(f); np.savez_compressed(n+'-new.npz',depth=d2.astype(np.float16)); print(views[i]['name'],'factor',round(math.exp(m),3),'known part differs by',None if y is None else round(float(np.median(np.abs(np.log(r[ok]/d2[ok])))),3),flush=True)
    for f in os.listdir(Q):
        if f.startswith('real-'): os.remove(Q+f)
if step=='fuse':
    out=sys.argv[5]; os.makedirs(D+out,exist_ok=True); import lpips; LP=lpips.LPIPS(net='vgg',verbose=False).to(dev); new,tr,al,D2=[],[],[],[]; add=[[],[],[]]; hood=torch.tensor(cv2.imread(D+'uhood.png',0)>0,device=dev)
    for v,(V,X) in zip(views,cams):
        n=Q+v['name']; im=cv2.cvtColor(cv2.imread(n+'-new.png'),cv2.COLOR_BGR2RGB); raw=cv2.cvtColor(cv2.imread(n+'-raw.png'),cv2.COLOR_BGR2RGB); kn=cv2.imread(n+'-known.png',0).astype(np.float32)/255; a=np.load(n+'-raw.npz')['alpha'].astype(np.float32); d=np.load(n+'-new.npz')['depth'].astype(np.float32); rd=np.load(n+'-raw.npz')['depth'].astype(np.float32)
        # colours of the painter are pulled to the known parts
        m=(kn>.8)&(a>.9)
        if m.sum()>5000: A=np.c_[im[m].astype(np.float32),np.ones(m.sum())]; T=np.linalg.lstsq(A,raw[m].astype(np.float32),rcond=None)[0]; im=np.clip(im.astype(np.float32)@(.5*T[:3]+.5*np.eye(3))+.5*T[3],0,255).astype(np.uint8)
        cv2.imwrite(n+'-join.png',cv2.cvtColor(im,cv2.COLOR_RGB2BGR)) # for the fine structure (extra.py)
        new.append(torch.from_numpy(im)); tr.append(torch.from_numpy(kn)); D2.append(torch.from_numpy(d)); up=(cams[len(new)-1][0][:3,:3].T@np.array([0,0,1.])); q=3; y0,x0=np.mgrid[0:h:q,0:w:q]; dz=d[y0,x0]; miss=((a[y0,x0]<.6)|((kn[y0,x0]<.25)&(np.abs(rd[y0,x0]-dz)>.12*dz)))&(dz<110); p=np.c_[(x0[miss]+.5-K[0,2])/FX*dz[miss],(y0[miss]+.5-K[1,2])/FX*dz[miss],dz[miss]]; P=(p-V[:3,3])@V[:3,:3]; sk=(im[y0,x0][miss].min(1)>0); high=(P-X)[:,2]/np.linalg.norm(P-X,axis=1)
        # sky stays sky: far, high and bright pixels do not become points
        L=im[y0,x0][miss].astype(np.float32); keep=~((high>.05)&(dz[miss]>60))&~((high>.12)&(np.ptp(L,axis=1)<26)&(L.mean(1)>150)&(dz[miss]>25)); add[0].append(P[keep]); add[1].append(L[keep]/255); add[2].append(dz[miss][keep]*q/FX*.62)
    P,L,Sc=[np.concatenate(a).astype(np.float32) for a in add]; cell=np.maximum(Sc,.03); _,u=np.unique(np.c_[np.floor(P/cell[:,None]).astype(np.int64),np.round(np.log2(cell)*2).astype(np.int64)],axis=0,return_index=True); P,L,Sc=P[u],L[u],Sc[u]; k=len(P); print('new points',k,flush=True); q=torch.zeros(k,4,device=dev); q[:,0]=1
    S={a:torch.cat([s[a],b.to(dev)]) for a,b in dict(means=torch.tensor(P),scales=torch.tensor(np.log(Sc))[:,None].repeat(1,3),quats=q,opacities=torch.full((k,),.4),sh0=torch.tensor((L-.5)/.28209479),shN=torch.zeros(k,s['shN'].shape[1],3)).items()}; n0=len(s['means']); S={a:torch.nn.Parameter(b.float()) for a,b in S.items()}; own=torch.cat([torch.full((n0,),.12,device=dev),torch.ones(k,device=dev)]); real0=S['sh0'].detach().clone()
    op={a:torch.optim.Adam([{'params':S[a],'lr':l}],eps=1e-15) for a,l in dict(means=6e-4,scales=5e-3,quats=1e-3,opacities=2e-2,sh0=5e-3,shN=2e-4).items()}; Kr=torch.tensor(z['K'],dtype=torch.float32,device=dev); look,pose,gT,gV=[W0[a].to(dev) for a in ('look','pose','glassT','glassV')]; ray2=raydir(Kr,W,H); GT_=F.interpolate(torch.sigmoid(gT-4),(H,W),mode='bilinear')[0].permute(1,2,0); GV_=F.interpolate(torch.sigmoid(gV),(H,W),mode='bilinear')[0].permute(1,2,0)
    def rod(v): a=v.norm()+1e-12; q=v/a; Kx=torch.stack([torch.stack([v.new_zeros(()),-q[2],q[1]]),torch.stack([q[2],v.new_zeros(()),-q[0]]),torch.stack([-q[1],q[0],v.new_zeros(())])]); return torch.eye(3,device=dev)+torch.sin(a)*Kx+(1-torch.cos(a))*Kx@Kx
    near=sorted({int(q) for V,X in cams for q in nearest(V,X,14)}); N=min(3500,700+90*len(views)); order=[]; t0=time.time(); gh=torch.tensor(g['height'],device=dev)[None,None]; Vt=[torch.tensor(V,dtype=torch.float32,device=dev) for V,_ in cams]
    for it in range(1,N+1):
        if random.random()<.6:
            if not order: order=list(range(len(views))); random.shuffle(order)
            i=order.pop(); V=Vt[i]; r,a,_=draw(S,V); im=r[...,:3]+(1-a)*skyof(V).clamp(0,1.2); gt=new[i].to(dev).float()/255; wt=(1.05-tr[i].to(dev))[...,None].clamp(0,1); l=((im-gt).abs()*wt).mean(); y0=random.randint(0,h-448); x0=random.randint(0,w-640); m=wt[y0:y0+448,x0:x0+640]; pa=im[y0:y0+448,x0:x0+640]; pb=gt[y0:y0+448,x0:x0+640]; pb=pb*m+pa.detach()*(1-m); loss=l+.10*LP(pa.permute(2,0,1)[None]*2-1,pb.permute(2,0,1)[None]*2-1).mean(); dt=D2[i].to(dev); mk=(wt[...,0]>.5)&(a[...,0]>.5)&(dt<100); loss=loss+.25*((1/r[...,3].clamp(min=1)-1/dt.clamp(min=1)).abs()*5*mk).mean()
        else:
            i=random.choice(near); V=torch.eye(4,device=dev); ro=rod(pose[i,:3]); V[:3,:3]=ro@torch.tensor(R[i],dtype=torch.float32,device=dev); V[:3,3]=ro@torch.tensor(z['t'][i],dtype=torch.float32,device=dev)+pose[i,3:]*20; r,a,_=draw(S,V,Kr,W,H,'RGB'); im=(r+(1-a)*skyof(V,ray2).clamp(0,1.2))*torch.exp(look[i,:3])+look[i,3:]; im=im*(1-GT_)+GV_; gt=torch.from_numpy(cv2.cvtColor(cv2.imread(f'{D}u/{keys[i]:05d}.jpg'),cv2.COLOR_BGR2RGB)).to(dev).float()/255; m=((~hood)&(torch.from_numpy(cv2.dilate((label(c,keys[i])>0).astype(np.uint8),np.ones((41,25)))).to(dev)==0))[...,None]; loss=1.5*((im-gt).abs()*m).mean()
        loss=loss+.004*torch.sigmoid(S['opacities'][n0:]).mean()+.02*torch.exp(S['scales'][n0:]).mean(); loss.backward()
        with torch.no_grad():
            for a,b in S.items(): b.grad*=own.reshape(-1,*([1]*(b.dim()-1)))
        for a in op.values(): a.step(); a.zero_grad(set_to_none=True)
        if it%700==0: print(it,'loss',round(loss.item(),4),round(time.time()-t0),'s',flush=True)
    with torch.no_grad():
        keep=torch.sigmoid(S['opacities'])>.02; keep[:n0]=True; W0['splats']={a:b.detach()[keep].cpu() for a,b in S.items()}; W0={a:(b.cpu() if torch.is_tensor(b) else b) for a,b in W0.items()}; W0['filmed']=min(int(W0.get('filmed',n0)),n0); torch.save(W0,D+out+'/world.pt'); print('points',n0,'+',int(keep[n0:].sum()))
        S={a:b.detach()[keep] for a,b in S.items()}
        for v,V in list(zip(views,Vt)): r,a,_=draw(S,V); im=(r[...,:3]+(1-a)*skyof(V).clamp(0,1)).clamp(0,1); cv2.imwrite(Q+v['name']+'-end.jpg',cv2.cvtColor((im*255).byte().cpu().numpy(),cv2.COLOR_RGB2BGR),[1,92])
