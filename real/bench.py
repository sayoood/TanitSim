"""All numbers of the paper that compare methods. Every method gets the same pictures, camera places and masks; test pictures were used for nothing.
python bench.py <clip> <our world> [name=world ...] [part=left,between,far,side] [out=<file.json>]
 left     pictures left out of every training (every 16th): the nearest used picture is one step away in both directions (about 0.1 s and 1.2 m)
 between  film pictures between the used ones (30 per second)
 far      as left, but the film detail may only come from pictures at least 2.5, 5, 10 or 15 m away
 side     views 1, 2 and 3 m beside the filmed way, written as pictures for real/side.py (there is no true picture)
Places and brightness of a test picture are interpolated from its neighbours; no method may look at the test picture."""
import sys, os, json, math, numpy as np, torch, cv2, torch.nn.functional as F, lpips
from gsplat import rasterization
from common import *
from tones import fit, smooth
c,ours,*rest=sys.argv[1:]; o=dict(q.split('=') for q in rest); parts=o.pop('part','left,between').split(','); out=o.pop('out',WORK+c+'/bench.json'); PLAIN=o.pop('plain','0')=='1'; TONES=o.pop('tones','1')=='1'; SAVE=o.pop('save',''); SHIFT=[int(v) for v in o.pop('shift','0,1,2,3').split(',')]; worlds={'ours':ours,**o}; dev='cuda'; D=WORK+c+'/'; z=np.load(D+'scene.npz'); keys=z['keys']; n=len(keys); C=z['C']; test=[i for i in range(n) if i%16==4 and i+1<n]; PARK=np.array(REVIEW[c]['parked']+[q['id'] for q in json.load(open(D+'objects.json')) if q['still'] and q['kind']!='person'])
K=torch.tensor(z['K'],dtype=torch.float32,device=dev); hood=torch.tensor(cv2.imread(D+'uhood.png',0)>0,device=dev); LP=lpips.LPIPS(net='alex',verbose=False).to(dev); yy,xx=torch.meshgrid(torch.arange(H,device=dev)+.5,torch.arange(W,device=dev)+.5,indexing='ij'); ray=torch.stack([(xx-K[0,2])/K[0,0],(yy-K[1,2])/K[1,1],torch.ones_like(xx)],-1); ray=ray/ray.norm(dim=-1,keepdim=True)
g1=torch.exp(-(torch.arange(11,device=dev)-5.)**2/4.5); g1=g1/g1.sum(); blur=lambda x: F.conv2d(F.conv2d(x,g1.view(1,1,1,11).expand(3,1,1,11),padding=(0,5),groups=3),g1.view(1,1,11,1).expand(3,1,11,1),padding=(5,0),groups=3)
def ssim(a,b): ma,mb=blur(a),blur(b); return ((2*ma*mb+1e-4)*(2*(blur(a*b)-ma*mb)+9e-4)/((ma*ma+mb*mb+1e-4)*(blur(a*a)-ma*ma+blur(b*b)-mb*mb+9e-4)))
def picture(f): return torch.tensor(cv2.cvtColor(cv2.imread(D+f),cv2.COLOR_BGR2RGB),device=dev).float()/255
film=lambda i: picture(f'u/{keys[i]:05d}.jpg')
def free(i,k=(15,11)): l=label(c,keys[i]); l[np.isin(l,PARK)]=0; return ~hood&~torch.tensor(cv2.dilate((l>0).astype(np.uint8),np.ones(k))>0,device=dev)
def rod(v): a=v.norm()+1e-12; q=v/a; Z=v.new_zeros(()); Kx=torch.stack([torch.stack([Z,-q[2],q[1]]),torch.stack([q[2],Z,-q[0]]),torch.stack([-q[1],q[0],Z])]); return torch.eye(3,device=dev)+torch.sin(a)*Kx+(1-torch.cos(a))*Kx@Kx
class World:
    def __init__(s,name):
        q=torch.load(D+name+'/world.pt',map_location=dev,weights_only=False); s.s=q['splats']; s.lim={k:v.to(dev) for k,v in q['limit'].items()} if q.get('limit') else None; s.rule=name not in ('gs','mcmc') and not PLAIN; s.sky=q['sky']; s.look=q['look'].clone(); s.pose=q['pose'].clone(); s.deg=int(round(math.sqrt(s.s['shN'].shape[1]+1)))-1; s.T=F.interpolate(torch.sigmoid(q['glassT']-4),(H,W),mode='bilinear')[0].permute(1,2,0); s.G=F.interpolate(torch.sigmoid(q['glassV']),(H,W),mode='bilinear')[0].permute(1,2,0); s.cache={}
        for i in test: s.look[i]=(s.look[i-1]+s.look[i+1])/2; s.pose[i]=(s.pose[i-1]+s.pose[i+1])/2
        # brightness of the phone in closed form from the used pictures, for every method in the same way
        if TONES:
            used=[i for i in range(n) if i not in test]; new=s.look.clone()
            for i in used:
                q=fit(s.draw(s.view(i))[0],(film(i)-s.G)/(1-s.T),free(i))
                if q is not None: new[i]=q
            s.look=smooth(new,used)
    def cam(s,R,t,p): r=rod(p[:3]); V=torch.eye(4,device=dev); V[:3,:3]=r@torch.tensor(R,dtype=torch.float32,device=dev); V[:3,3]=r@torch.tensor(t,dtype=torch.float32,device=dev)+p[3:]*20; return V
    def view(s,i): return s.cam(z['R'][i],z['t'][i],s.pose[i])
    def draw(s,V,rule=None):
        # 3DGS and 3DGS-MCMC are judged with the drawing they were trained with; beside the filmed way all get our rule for near points, otherwise they are grey there
        q=s.s; oa=torch.sigmoid(q['opacities']); oa=oa*front(q['means'],V,K,W,H) if (s.rule if rule is None else rule) else oa; oa=oa*limit(q['means'],V,s.lim); r,a,_=rasterization(q['means'],q['quats'],torch.exp(q['scales']),oa,torch.cat([q['sh0'][:,None],q['shN']],1),V[None],K[None],W,H,sh_degree=s.deg,packed=False,near_plane=.2,far_plane=1e4,render_mode='RGB+ED',rasterize_mode='antialiased'); d=ray@V[:3,:3]; sky=F.grid_sample(s.sky,torch.stack([torch.atan2(d[...,0],d[...,1])/math.pi,-torch.asin(d[...,2].clamp(-1,1))/(math.pi/2)],-1)[None],align_corners=False,padding_mode='border')[0].permute(1,2,0); return r[0][...,:3]+(1-a[0])*sky.clamp(0,1.2),r[0][...,3],a[0][...,0]
    def seen(s,im,lk): return ((im*torch.exp(lk[:3])+lk[3:])*(1-s.T)+s.G).clamp(0,1)
    def neutral(s,im,lk): return ((im-s.G)/(1-s.T)-lk[3:])/torch.exp(lk[:3])
    def source(s,k,plain=False):
        if (k,plain) not in s.cache:
            V=s.view(k); a,d,al=s.draw(V); ok=free(k)&(al>.5); f=s.neutral(film(k),s.look[k]); r=f if plain else (f-a.clamp(0,1)).clamp(-.5,.5); s.cache[k,plain]=(V,-(V[:3,:3].T@V[:3,3]),r*ok[...,None],d,ok)
        return s.cache[k,plain]
    def carry(s,V,d,ks,plain=False,feather=120.):
        """what the film pictures ks show, moved to the view V through the distances d; plain: the pictures themselves instead of the missing part"""
        X=ray/ray[...,2:]*d[...,None]; X=(X-V[:3,3])@V[:3,:3]; E=-(V[:3,:3].T@V[:3,3]); de=(X-E).norm(dim=-1); num=0; den=torch.zeros_like(d); top=torch.zeros_like(d)
        for k in ks:
            Vk,Ek,res,dk,ok=s.source(k,plain); Y=X@Vk[:3,:3].T+Vk[:3,3]; zz=Y[...,2].clamp(min=.05); u=Y[...,0]/zz*K[0,0]+K[0,2]; v=Y[...,1]/zz*K[1,1]+K[1,2]; q=torch.stack([u/W*2-1,v/H*2-1],-1)[None]; smp=lambda t: F.grid_sample(t[None],q,mode='bilinear',align_corners=False)[0]
            r=smp(res.permute(2,0,1)).permute(1,2,0); dd=smp(dk[None])[0]; m=smp(ok[None].float())[0]; e0=torch.minimum(torch.minimum(u,W-u),torch.minimum(v,H-v)); edge=(torch.minimum(torch.minimum(u,W-u),torch.minimum(v+feather*.6,H-v))/feather).clamp(.02,1)*(e0>0); vis=1-((zz-dd).abs()/(zz*.03+.04)-1).clamp(0,1); ds=(X-Ek).norm(dim=-1); ang=torch.acos((((X-E)*(X-Ek)).sum(-1)/(de*ds).clamp(min=1e-3)).clamp(-1,1)); w=((m-.9)*10).clamp(0,1)*(e0/8).clamp(0,1)*vis*(Y[...,2]>.3)*(1-ang/.6).clamp(0,1)*(1.35-.35*(ds/de.clamp(min=1e-3)).clamp(1,3)).clamp(0,1); wn=w/(.15+(E-Ek).norm()+ang*de*.5)*edge; num=num+r*wn[...,None]; den=den+wn; top=torch.maximum(top,w)
        return num/den.clamp(min=1e-6)[...,None],top[...,None]
FLOW=cv2.DISOpticalFlow_create(cv2.DISOPTICAL_FLOW_PRESET_MEDIUM)
def flowmix(a,b,u):
    """picture between a and b by optical flow in both directions (no 3D)"""
    A,B=[(q.cpu().numpy()*255).astype(np.uint8) for q in (a,b)]; ga,gb=[cv2.cvtColor(q,cv2.COLOR_RGB2GRAY) for q in (A,B)]; fab,fba=FLOW.calc(ga,gb,None),FLOW.calc(gb,ga,None); y,x=np.mgrid[0:H,0:W].astype(np.float32); p=cv2.remap(A,x-u*fab[...,0],y-u*fab[...,1],cv2.INTER_LINEAR,borderMode=cv2.BORDER_REPLICATE); q=cv2.remap(B,x-(1-u)*fba[...,0],y-(1-u)*fba[...,1],cv2.INTER_LINEAR,borderMode=cv2.BORDER_REPLICATE); return torch.tensor(p*(1-u)+q*u,device=dev).float()/255
def score(q,gt,ok,dist):
    q=q.clamp(0,1); m=ok[...,None]; e2=((q-gt)**2).mean(-1); a=(q*m+gt*(~m)).permute(2,0,1)[None]; b=gt.permute(2,0,1)[None]; S=ssim(a,b)[0].mean(0); r=dict(psnr=-10*math.log10(e2[ok].mean().item()),ssim=S[ok].mean().item(),lpips=LP(a*2-1,b*2-1).item())
    for k,(lo,hi) in dict(near=(0,10),middle=(10,30),distant=(30,1e9)).items():
        g=ok&(dist>=lo)&(dist<hi)
        if g.sum()>4000: r['psnr_'+k]=-10*math.log10(e2[g].mean().item()); r['ssim_'+k]=S[g].mean().item()
    return {k:round(v,5) for k,v in r.items()}
def before(i,far,ban=()):
    """used pictures at least so many metres before and after picture i"""
    e=np.linalg.norm(C-C[i],axis=1); a=[k for k in range(i-1,-1,-1) if e[k]>=far and k not in test and k not in ban][:1]; b=[k for k in range(i+1,n) if e[k]>=far and k not in test and k not in ban][:1]; return a,b
def main():
    res=json.load(open(out)) if os.path.exists(out) else {}
    # one world after the other: the card is small. Methods without a world are measured with ours.
    for name,w in worlds.items():
        A=World(w); T=res.setdefault('world:'+name,{})
        for part in parts:
            jobs=[]
            if part in ('left','far'): jobs=[(f'{keys[i]}',A.view(i),A.look[i],i-1,i+1,.5,(lambda i=i: film(i)),(lambda i=i: free(i)),i) for i in test]
            if part=='between':
                Q=np.load(D+'between.npz'); qs=[j for j in range(4,len(Q['keys']),max(1,len(Q['keys'])//40)) if int(Q['left'][j]) not in test and int(Q['left'][j])+1 not in test and int(Q['left'][j])+1<n]
                for j in qs: i,u=int(Q['left'][j]),float(Q['u'][j]); jobs.append((f"{Q['keys'][j]}",A.cam(Q['R'][j],Q['t'][j],A.pose[i]*(1-u)+A.pose[i+1]*u),A.look[i]*(1-u)+A.look[i+1]*u,i,i+1,u,(lambda j=j: picture(f"ub/{Q['keys'][j]:05d}.jpg")),(lambda j=j: ~hood&(torch.tensor(cv2.imread(f"{D}umb/{Q['keys'][j]:05d}.png",0),device=dev)<128)),i))
            for id_,V,lk,a,b,u,gt,ok,i in jobs:
                gt,ok=gt(),ok(); im,d,al=A.draw(V); dist=torch.where(al>.5,d,torch.full_like(d,1e3)); r=T.setdefault(part,{}).setdefault(id_,{}); base=A.seen(im,lk); more=[k for k in (a-2,a-7) if k>=0 and k not in test]; add=lambda ks: (lambda q,t: A.seen(im+q*t,lk))(*A.carry(V,d,ks))
                if part=='far':
                    for far in (2.5,5,10,15): pa,pb=before(i,far); r[f'fine {far}']=score(add(pa+pb),gt,ok,dist)
                else:
                    r['points']=score(base,gt,ok,dist); full=add([a,b]+more); r['fine']=score(full,gt,ok,dist)
                    if SAVE and part=='left':   # pictures for figures
                        os.makedirs(SAVE,exist_ok=True); [cv2.imwrite(f'{SAVE}/{id_}-{nm}.jpg',cv2.cvtColor((p_.clamp(0,1)*255).byte().cpu().numpy(),cv2.COLOR_RGB2BGR),[1,97]) for nm,p_ in ((name,base),(name+'-fine',full),('film',gt))]
                    if name=='ours':
                        r['nearest picture']=score(film(a if u<=.5 else b),gt,ok,dist); r['optical flow']=score(flowmix(film(a),film(b),u),gt,ok,dist); q,t=A.carry(V,d,[a,b]+more,True); warp=A.seen(q,lk); r['depth warping']=score(torch.where(t>.02,warp,film(a)),gt,ok,dist)
                for k in list(A.cache):
                    if k[0]<i-12: del A.cache[k]
            if part=='side':
                for m in SHIFT:
                    for sg in ((1,) if m==0 else (1,-1)):
                        os.makedirs(f'{D}side/{name}-{m*sg}',exist_ok=True); os.makedirs(f'{D}side/{name}-fine-{m*sg}',exist_ok=True)
                        for i in range(6,n-2,max(1,n//110)):
                            if i in test: continue
                            V=A.view(i).clone(); V[0,3]-=m*sg; im,d,al=A.draw(V,True); ks=[k for k in (i,i+1,i-2,i-5,i-9) if k>=0 and k not in test]; q,t=A.carry(V,d,ks)
                            for nm,p in ((name,im),(name+'-fine',im+q*t)): cv2.imwrite(f'{D}side/{nm}-{m*sg}/{keys[i]:05d}.jpg',cv2.cvtColor((A.seen(p,A.look[i])*255).byte().cpu().numpy(),cv2.COLOR_RGB2BGR),[1,96])
                            for k in list(A.cache):
                                if k[0]<i-12: del A.cache[k]
            json.dump(res,open(out,'w'))
            assert not any(math.isnan(v) for x in T.get(part,{}).values() for y in x.values() for v in y.values()),'a score is not a number'
            if part in T:
                m=T[part]; names=sorted({q for v in m.values() for q in v}); 
                for q in names: v=[x[q] for x in m.values() if q in x]; print(c,name.ljust(8),part.ljust(8),q.ljust(16),f'n {len(v)}','  '.join(f'{k} {np.mean([x[k] for x in v if k in x]):.4f}' for k in ('psnr','ssim','lpips','psnr_near','psnr_middle','psnr_distant')),flush=True)
        del A; torch.cuda.empty_cache()
with torch.no_grad(): main()
