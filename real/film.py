"""What the film pictures show from a place where the camera never was. The filmed points are smears when they are seen from the side, but the pictures themselves
hold the house fronts beside the road, only flat and narrow. Every film picture has a measured distance for each pixel, so its content can be placed in space and looked
at from the new side: first the distances of many pictures are joined to one surface, then every pixel of the new view fetches its colour from the film picture that
saw this spot best. Moving things, the bonnet, the reflection in the windscreen and the exposure of each picture are taken out before.
python film.py <clip> <world> <folder> <out.jpg> <view names>    shows some views (test)"""
import sys, os, json, math, time, numpy as np, torch, cv2, torch.nn.functional as F
from collections import OrderedDict
from common import *
from dots import undot
CORNER=[(0,560),(215,575),(500,880),(500,1080),(0,1080)]  # lower left corner of both films: the brightest reflection of the dashboard, with a hard edge
class Film:
    def __init__(self,c,world,dev='cuda',keep=90):
        D=WORK+c+'/'; z=np.load(D+'scene.npz'); q=torch.load(D+world+'/world.pt',map_location='cpu',weights_only=False); self.c,self.D,self.dev,self.keep=c,D,dev,keep; self.keys=z['keys']; self.R=torch.tensor(z['R'],dtype=torch.float32); self.t=torch.tensor(z['t'],dtype=torch.float32); self.C=z['C']; self.f=float(z['K'][0,0]); self.look=q['look'].float(); g=lambda a: F.interpolate(torch.sigmoid(a),(H,W),mode='bilinear')[0]
        self.T=1-g(q['glassT'].float()-4); self.G=g(q['glassV'].float()); self.hood=cv2.dilate((cv2.imread(D+'uhood.png',0)>0).astype(np.uint8),np.ones((9,9))); cv2.fillPoly(self.hood,[np.array(CORNER,np.int32)],1); self.store=OrderedDict(); self.painted=[]; self.road=None; self.dots=np.load(D+'dots.npy',mmap_mode='r'); self.still=torch.zeros(3,H,W); self.still=self.fixed(D+world+'/glass.npy')
    def fixed(self,file):
        """edges of the reflection that stand still in the picture while the street moves: the middle value of all edges over the whole drive, put together to a picture again"""
        if not os.path.exists(file):
            from concurrent.futures import ThreadPoolExecutor
            from scipy.fft import dctn, idctn
            y0=H//2; n=len(self.keys)
            def one(i):
                a=self.clean(i)[:,y0:]; a=F.avg_pool2d(a[None],2)[0].numpy(); a=cv2.GaussianBlur(a.transpose(1,2,0),(0,0),1.5).transpose(2,0,1); m=cv2.resize((label(self.c,int(self.keys[i]))>0).astype(np.uint8),(W,H),interpolation=cv2.INTER_NEAREST)[y0::2,::2]>0; g=np.stack([np.diff(a,axis=2,append=a[:,:,-1:]),np.diff(a,axis=1,append=a[:,-1:])]); g[:,:,m]=0; return np.clip(np.rint(g*6000),-32000,32000).astype(np.int16)
            with ThreadPoolExecutor(8) as ex: G_=np.stack(list(ex.map(one,range(0,n,3))))
            g=np.zeros(G_.shape[1:],np.float32)
            for r in range(0,G_.shape[3],30): g[:,:,r:r+30]=np.median(G_[:,:,:,r:r+30],axis=0)
            g/=6000; g[np.abs(g)<.0002]=0; _,k,h,w=g.shape; dv=np.diff(g[0],axis=2,prepend=0)+np.diff(g[1],axis=1,prepend=0); a,b=np.meshgrid(np.arange(w),np.arange(h)); q=2*(np.cos(np.pi*a/w)+np.cos(np.pi*b/h)-2); q[0,0]=1; out=[]
            for c in range(k): f=dctn(dv[c],norm='ortho')/q; f[0,0]=0; p=idctn(f,norm='ortho').astype(np.float32); p-=cv2.GaussianBlur(p,(0,0),110); p*=np.clip((np.arange(h)-6)/50,0,1)[:,None]; out.append(cv2.resize(p,(W,H-y0)))
            np.save(file,np.concatenate([np.zeros((k,y0,W),np.float32),np.stack(out)],1).astype(np.float16))
        return torch.from_numpy(np.load(file).astype(np.float32))
    def strength(self,im,i):
        """how strong the still edges are in this picture (the reflection follows the light outside): fitted where the pattern has edges, without outliers"""
        if not hasattr(self,'edge'):
            s=cv2.GaussianBlur(self.still.mean(0).numpy(),(0,0),2)[::3,::3]; self.sx,self.sy=np.gradient(s,axis=1),np.gradient(s,axis=0); m=np.hypot(self.sx,self.sy); ok=self.hood[::3,::3]==0; ok[:H//6+8]=False; self.edge=ok&(m>np.quantile(m[ok],.8))
        g=cv2.GaussianBlur(im.mean(0).numpy(),(0,0),2)[::3,::3]; e=self.edge&(cv2.resize(cv2.dilate((label(self.c,int(self.keys[i]))>0).astype(np.uint8),np.ones((15,15))),(W,H),interpolation=cv2.INTER_NEAREST)[::3,::3]==0); a=np.r_[self.sx[e],self.sy[e]]; b=np.r_[np.gradient(g,axis=1)[e],np.gradient(g,axis=0)[e]]; k=1.
        if len(a)<500: return 1.
        for _ in range(15): w_=1/(1+((b-k*a)/.0012)**2); k=float((w_*a*b).sum()/max((w_*a*a).sum(),1e-9))
        return min(max(k,0.),2.5)
    def clean(self,i):
        im=torch.from_numpy(undot(cv2.cvtColor(cv2.imread(f'{self.D}u/{int(self.keys[i]):05d}.jpg'),cv2.COLOR_BGR2RGB).astype(np.float32),self.dots[i])).permute(2,0,1)/255; im=((im-self.G)/self.T.clamp(min=.35)-self.look[i,3:,None,None])/torch.exp(self.look[i,:3,None,None]); return (im-self.still*self.strength(im,i) if float(self.still.abs().max()) else im).clamp(0,1)
    def load(self,i):
        """one film picture without reflection and exposure (3,H,W), its distances (1,h,w), and what may be used (1,h,w)"""
        if i in self.store: self.store.move_to_end(i); return self.store[i]
        if isinstance(i,str):  # a painted view of real/grow.py
            q=np.load(i); d=cv2.resize(q['depth'].astype(np.float32),(756,420),interpolation=cv2.INTER_NEAREST); sk=cv2.resize(q['sky'],(756,420),interpolation=cv2.INTER_NEAREST)>0; inv=1/np.maximum(d,.3); jump=cv2.dilate((np.abs(cv2.morphologyEx(inv,cv2.MORPH_GRADIENT,np.ones((3,3))))*d>.09).astype(np.uint8),np.ones((3,3)))>0; ok=~sk&(d<60)&(d>.5)&~jump; ok[:4]=ok[-4:]=False; ok[:,:4]=ok[:,-4:]=False
            self.store[i]=(torch.from_numpy(q['im']).permute(2,0,1).contiguous(),torch.from_numpy(d)[None],torch.from_numpy(ok)[None],self.normal(torch.from_numpy(d),self.lens))
            while len(self.store)>self.keep: self.store.popitem(last=False)
            return self.store[i]
        k=int(self.keys[i]); im=self.clean(i); g=np.load(f'{self.D}depth/{k:05d}.npz'); d,cf,sk=[g[a].astype(np.float32) for a in ('depth','conf','sky')]; h,w=d.shape; small=lambda m: cv2.resize(m.astype(np.uint8),(w,h),interpolation=cv2.INTER_NEAREST)>0
        inv=1/np.maximum(d,.3); jump=cv2.dilate((np.abs(cv2.morphologyEx(inv,cv2.MORPH_GRADIENT,np.ones((3,3))))*d>.09).astype(np.uint8),np.ones((3,3)))>0; ok=(sk<.3)&(cf>1.15)&(d<90)&~jump&~small(self.moving(k))&~small(self.hood); ok[:4]=ok[-3:]=False; ok[:,:4]=ok[:,-4:]=False
        self.store[i]=((im*255).byte(),torch.from_numpy(d)[None],torch.from_numpy(ok)[None],self.normal(torch.from_numpy(d)))
        while len(self.store)>self.keep: self.store.popitem(last=False)
        return self.store[i]
    def light(self,X):
        """exposure of the film around this place: gain and offset per colour. The world keeps the colours without it"""
        d=np.linalg.norm(self.C-np.asarray(X),axis=1); q=np.exp(-((d-d.min())/25)**2); q/=q.sum(); l=self.look.numpy(); return np.exp((l[:,:3]*q[:,None]).sum(0)),(l[:,3:]*q[:,None]).sum(0)*255
    def moving(self,k):
        """moving things with a margin, and the soft shadow under vehicles: it lies on the road like a stain where the vehicle was"""
        lab=label(self.c,k); m=(lab>0).astype(np.uint8)
        for q in np.unique(lab):
            if q:
                y,x=np.nonzero(lab==q)
                if len(y)>40: h=int(y.max()-y.min()); a=int(max(4,.17*h)); m[max(0,int(y.max()-.15*h)):y.max()+a,max(0,x.min()-a//3):x.max()+a//3]=1
        return cv2.dilate(m,np.ones((31,31)))
    def add(self,file,V,X,K,w,h):
        """a painted view is a picture like those of the film: later views fetch their content from it, not from the coarser points that it left in the world"""
        self.lens=(float(K[0,0]),float(K[0,2]),float(K[1,2]),w,h); self.painted.append((file,torch.tensor(V[:3,:3],dtype=torch.float32),torch.tensor(V[:3,3],dtype=torch.float32),np.asarray(X,np.float64)))
    def standing(self,M):
        """does a point stand on the road (above it and below the height of a lorry)? Only for painted views: a wrong distance puts a house of the roadside there"""
        if self.road is None: return torch.zeros(len(M),dtype=torch.bool,device=M.device)
        L,x0,y0,st=self.road; L=L.to(M.device); i,j=((M[:,0]-x0)/st).long().clamp(0,L.shape[2]-1),((M[:,1]-y0)/st).long().clamp(0,L.shape[1]-1); up=M[:,2]-L[1,j,i]; return (L[0,j,i]<2.4)&(up>.3)&(up<5)
    def rays(self,h,w,I=None): f,cx,cy,w0,h0=I or (self.f,W/2,H/2,W,H); y,x=torch.meshgrid(torch.arange(h)+.5,torch.arange(w)+.5,indexing='ij'); return torch.stack([(x*w0/w-cx)/f,(y*h0/h-cy)/f,torch.ones_like(x)],-1)
    def normal(self,d,I=None):
        """|cosine| between the surface and the line of sight, 0 where it is seen edge-on"""
        h,w=d.shape; r=self.rays(h,w,I); p=r*F.avg_pool2d(F.pad(d[None,None],(2,)*4,mode='replicate'),5,1)[0,0][...,None]; a=torch.zeros_like(p); b=torch.zeros_like(p); a[:,3:-3]=p[:,6:]-p[:,:-6]; b[3:-3]=p[6:]-p[:-6]; n=torch.cross(a,b,dim=-1); return ((n*r).sum(-1).abs()/(n.norm(dim=-1)*r.norm(dim=-1)).clamp(min=1e-9))[None]
    @torch.no_grad()
    def view(self,V,X,K,w,h,most=44,reach=50.):
        """V: 4x4 world to camera, X: place, K: 3x3 -> picture (h,w,3) 0..255, trust (h,w): film pixels per new pixel in the worse direction, distance (h,w); trust 0 where the film saw nothing"""
        dev=self.dev; V=torch.tensor(np.asarray(V),dtype=torch.float32,device=dev); X=np.asarray(X,np.float64); f0=float(K[0,0]); cx,cy=float(K[0,2]),float(K[1,2]); e=self.C-X; far=np.linalg.norm(e,axis=1); fv=self.R[:,2].numpy()
        # film pictures whose field of view meets the field of this view: tested with points along both
        s=np.stack([(np.array([(a-cx)/f0,-.05,1.])@V[:3,:3].cpu().numpy())*d+X for a in np.linspace(0,w,9) for d in (4,8,14,24)]); see=np.zeros(len(far))
        for q in s: v=q-self.C; dep=(v*fv).sum(1); side=np.abs((v*self.R[:,0].numpy()).sum(1)); see+=(dep>2)&(side<dep*W/2/self.f)&(dep<reach)
        near=np.flatnonzero((see>0)&(far<reach+20)); mine=[]; self.share=np.zeros((h,w),np.float32)
        for file,Ro,to,Xo in self.painted:
            v=s-Xo; dep=(v*Ro[2].numpy()).sum(1); side=np.abs((v*Ro[0].numpy()).sum(1)); q=int(((dep>1.5)&(side<dep*self.lens[3]/2/self.lens[0])&(dep<36)).sum()); a=np.linalg.norm(Xo-X)
            if q>1 and a<30: mine.append((a-1.2*q,file,Ro,to))
        mine=sorted(mine,key=lambda m: m[0])[:14]
        if not len(near) and not mine: z=np.zeros((h,w),np.float32); return np.zeros((h,w,3),np.float32),z,z
        if len(near)>most: near=near[np.linspace(0,len(near)-1,most).astype(int)]
        D=[self.load(int(i)) for i in near]+[self.load(m[1]) for m in mine]; S=[(self.R[i].to(dev),self.t[i].to(dev)) for i in near]+[(m[2].to(dev),m[3].to(dev)) for m in mine]; nf=len(near); I=[(self.f,W/2,H/2,W,H)]*nf+[getattr(self,'lens',None)]*len(mine); dep=torch.stack([d[1] for d in D]).to(dev); ok=torch.stack([d[2] for d in D]).to(dev); cs=torch.stack([d[3] for d in D]).to(dev); hh,ww=dep.shape[2:]
        # surface: all pictures put their points into the new view; the front layer wins, inside it the flat-on and near pictures count most
        up=3; sh,sw=h//2,w//2; R_=[self.rays(hh*up,ww*up,q).to(dev) for q in ([I[0]] if nf else [])+([I[-1]] if mine else [])]; far_=1e6; zb=torch.full((sh*sw,),far_,device=dev); P=[]
        for n,(R,t) in enumerate(S):
            r=R_[0 if n<nf else -1]; inv=F.interpolate(1/dep[n][None],scale_factor=up,mode='bilinear')[0,0]; m=(F.interpolate(ok[n][None].float(),scale_factor=up,mode='bilinear')[0,0]>.99)&(F.interpolate(cs[n][None],scale_factor=up,mode='bilinear')[0,0]>.035); c_=F.interpolate(cs[n][None],scale_factor=up,mode='bilinear')[0,0][m]; d=1/inv[m]; M=((r[m]*d[:,None])-t)@R
            # a point that another picture looks through is no surface
            bad=torch.zeros(len(M),device=dev); 
            for j in ([n+o_ for o_ in (-9,-4,4,9) if 0<=n+o_<nf] if n<nf else [n+o_ for o_ in (-2,-1,1,2) if nf<=n+o_<len(S)]+[int(q) for q in np.linspace(0,nf-1,4)]*(nf>3)):
                f_,cx_,cy_,w_,h_=I[j]; x=M@S[j][0].T+S[j][1]; z=x[:,2].clamp(min=.1); u=(x[:,0]/z*f_+cx_)*ww/w_; v=(x[:,1]/z*f_+cy_)*hh/h_; q=(x[:,2]>1)&(u>=0)&(v>=0)&(u<ww)&(v<hh); a=u.long().clamp(0,ww-1),v.long().clamp(0,hh-1); bad+=(q&ok[j][0][a[1],a[0]]&(z<dep[j][0][a[1],a[0]]*(.93 if n<nf else .88)-.1)&((n<nf)|(z<30))).float()
            g=(bad<1)&~self.standing(M) if n>=nf else bad<1; M,d,c_=M[g],d[g],c_[g]; x=M@V[:3,:3].T+V[:3,3]; z=x[:,2]; u=(x[:,0]/z.clamp(min=.1)*f0+cx)/2; v=(x[:,1]/z.clamp(min=.1)*f0+cy)/2; q=(z>.8)&(u>=0)&(v>=0)&(u<sw)&(v<sh); ix=v[q].long()*sw+u[q].long(); P.append((ix,z[q],(c_[q]/d[q]*10)**2*(1 if n<nf else .25))); zb.scatter_reduce_(0,ix,z[q],'amin')
        zb=zb.view(1,1,sh,sw); a=-F.max_pool2d(-zb,5,1,2); zb=a.reshape(-1); N=torch.zeros(sh*sw,device=dev); Z=torch.zeros(sh*sw,device=dev)
        for ix,z,wt in P: g=z<zb[ix]*1.05+.12; N.index_add_(0,ix[g],wt[g]); Z.index_add_(0,ix[g],wt[g]/z[g])
        del P; N,Z=N.view(1,1,sh,sw),Z.view(1,1,sh,sw); out=torch.zeros_like(Z); have=torch.zeros_like(Z)
        def blur(x,s): k=int(3*s)*2+1; q=torch.exp(-(torch.arange(k,device=dev)-k//2.)**2/2/s/s); q=q/q.sum(); return F.conv2d(F.conv2d(x,q.view(1,1,1,k),padding=(0,k//2)),q.view(1,1,k,1),padding=(k//2,0))
        for s_ in (.8,2.,4.):
            b=blur(N,s_); cover=blur((N>0).float(),s_); g=(have<1)&(b>1e-7)&(cover>.12); out=torch.where(g,blur(Z,s_)/b.clamp(min=1e-9),out); have=torch.maximum(have,g.float())
        # walls and fences are flat: the inverse distance of a plane is a straight ramp in the picture, so it is smoothed along surfaces and not across edges
        for _ in range(260):
            tol=.010*out+1e-4; step=torch.zeros_like(out)
            for ax,sh_ in ((2,1),(2,-1),(3,1),(3,-1)): n_=torch.roll(out,sh_,ax); hn=torch.roll(have,sh_,ax); df=n_-out; step+=df*torch.exp(-(df/tol)**2)*hn
            out=torch.where(have>0,out+.22*step,out)
        have=-F.max_pool2d(-F.max_pool2d(have,7,1,3),9,1,4); g=(have>0)&(out>0); inv=F.interpolate(out,(h,w),mode='bilinear')[0,0]; got=F.interpolate(g.float(),(h,w),mode='bilinear')[0,0]>.99; d0=torch.where(got,1/inv.clamp(min=1e-4),torch.zeros_like(inv))
        # colour: from the film picture that saw the spot best; the choice changes softly
        y,x=torch.meshgrid(torch.arange(h,device=dev)+.5,torch.arange(w,device=dev)+.5,indexing='ij'); rr=torch.stack([(x-cx)/f0,(y-cy)/f0,torch.ones_like(x)],-1); M=(rr*d0[...,None])@V[:3,:3]+torch.tensor(X,dtype=torch.float32,device=dev); k=3; a=torch.zeros_like(M); b=torch.zeros_like(M); a[:,k:-k]=M[:,2*k:]-M[:,:-2*k]; b[k:-k]=M[2*k:]-M[:-2*k]; nn=torch.cross(a,b,dim=-1); nn=nn/nn.norm(dim=-1,keepdim=True).clamp(min=1e-9); nn=torch.stack([blur(nn[None,None,...,i],3.)[0,0] for i in range(3)],-1); nn=nn/nn.norm(dim=-1,keepdim=True).clamp(min=1e-9); Q=[]
        for n,(R,t) in enumerate(S):
            f_,cx_,cy_,w_,h_=I[n]; x=M@R.T+t; z=x[...,2]; zc=z.clamp(min=.1); u=(x[...,0]/zc*f_+cx_)/w_*2-1; v=(x[...,1]/zc*f_+cy_)/h_*2-1; uv=torch.stack([u,v],-1)[None]; dn=F.grid_sample(dep[n][None],uv,mode='nearest',align_corners=False)[0,0]; m=F.grid_sample(ok[n][None].float(),uv,mode='bilinear',align_corners=False)[0,0]; l=x.norm(dim=-1).clamp(min=.1); c_=((x/l[...,None])*(nn@R.T)).sum(-1).abs(); Q.append(torch.where(got&(z>1)&(m>.9)&((z-dn).abs()<.05*z+.12),f_*c_/zc*(1 if n<nf else .6),torch.zeros_like(z)))
        Q=torch.stack(Q); use=[n for n in range(len(S)) if float((Q[n]>0).float().mean())>.002]
        if not use: z=np.zeros((h,w),np.float32); return np.zeros((h,w,3),np.float32),z,z
        Q=Q[use]; J=[]
        for n in use: R,t=S[n]; f_,cx_,cy_,w_,h_=I[n]; x=M@R.T+t; zc=x[...,2].clamp(min=.1); uv=torch.stack([(x[...,0]/zc*f_+cx_)/w_*2-1,(x[...,1]/zc*f_+cy_)/h_*2-1],-1)[None]; J.append(F.grid_sample(D[n][0][None].to(dev).float(),uv,mode='bicubic',align_corners=False)[0].clamp(0,255))
        J=torch.stack(J); soft=blur(Q[:,None],6.)[:,0]*(Q>0); best=soft.max(0).values; wt=(soft/best.clamp(min=1e-6))**14*(Q>0); ws=wt.sum(0); self.share=(sum([wt[a] for a,n in enumerate(use) if n>=nf],torch.zeros_like(ws))/ws.clamp(min=1e-6)).cpu().numpy(); wide=soft**1.5; wn=wide.sum(0).clamp(min=1e-6)
        # one brightness and colour for all pictures, from the places that several of them saw
        gain=torch.ones(len(use),3,1,1,device=dev); s4=(slice(None),slice(None),slice(1,None,4),slice(1,None,4)); Js=J[s4]; Ws=wide[:,None][s4]; Wm=Ws.sum(0).clamp(min=1e-6)
        for _ in range(12): mean=(Js*gain*Ws).sum(0)/Wm; gain=((Js*mean*Ws).sum((2,3))+3e3*Ws.mean((2,3)))/((Js*Js*Ws).sum((2,3))+3e3*Ws.mean((2,3))).clamp(min=1e-6); gain=(gain/gain.mean(0,keepdim=True)).clamp(.6,1.6)[...,None,None]
        J=J*gain; mean=(J*wide[:,None]).sum(0)/wn; im=(J*wt[:,None]).sum(0)/ws.clamp(min=1e-6); level=((nn[...,2].abs()-.93)/.05).clamp(0,1)*((X[2]-.8-M[...,2])/.3).clamp(0,1); level=blur(level[None,None],3.)[0]; im=im*(1-level)+mean*level; seen=(ws>0).float()[None,None]
        # level ground is the mean of all pictures, so that the last traces of the reflection fade; elsewhere: fine detail from the best picture, tone in the large from all of them
        for s_ in (24.,): b=blur(seen,s_); im=im+(blur(((mean-im)*seen[0])[:,None],s_)/b.clamp(min=1e-3))[:,0]*seen[0]
        # small gaps are closed with what lies around them
        done=seen.clone(); 
        for s_ in (1.5,3.,6.): b=blur(seen,s_); g=(done<1)&(b>.22); im=torch.where(g[0],(blur((im*seen[0])[:,None],s_)/b.clamp(min=1e-3))[:,0],im); d0=torch.where(g[0,0]&(d0<=0),blur((d0*seen[0,0])[None,None],s_)[0,0]/b[0,0].clamp(min=1e-3),d0); done=torch.maximum(done,g.float())
        trust=blur((Q.max(0).values*d0/f0)[None,None],4.)[0,0]/blur(done,4.)[0,0].clamp(min=.2)*done[0,0]; return (im*done[0]).clamp(0,255).permute(1,2,0).cpu().numpy(),trust.cpu().numpy(),(d0*done[0,0]).cpu().numpy()
if __name__=='__main__':
    c,world,folder,target,*names=sys.argv[1:]; dev=os.environ.get('DEV','cpu'); D=WORK+c+'/'; t0=time.time(); A=Film(c,world,dev); g=np.load(D+'ground.npz'); K=np.array([[VF,0,VW/2],[0,VF,VH*.44],[0,0,1.]]); O=[]; print('ready',round(time.time()-t0,1),'s')
    for v in json.load(open(D+folder+'/views.json')):
        if v['name'] not in names: continue
        M,X=imagined(v,g); V=np.eye(4); V[:3,:3]=M; V[:3,3]=-M@X; t0=time.time(); im,tr,d=A.view(V,X,K,VW,VH); print(v['name'],'seen',round(float((tr>0).mean()),2),'fine',round(float((tr>.4).mean()),2),round(time.time()-t0,1),'s',flush=True); bar=lambda a: cv2.cvtColor((np.clip(a,0,1)*255).astype(np.uint8),cv2.COLOR_GRAY2BGR); O.append(np.hstack([cv2.resize(q,(832,470),interpolation=cv2.INTER_AREA) for q in (cv2.cvtColor(im.astype(np.uint8),cv2.COLOR_RGB2BGR),bar(tr),bar(np.where(d>0,3/np.maximum(d,1),0)))]))
    cv2.imwrite(target,np.vstack(O))
