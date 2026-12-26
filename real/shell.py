"""Solid surface of a filmed street for everything that needs real distances: LiDAR, collisions, shadows of added objects. Depth pictures of the finished
world, taken all along the lanes, are merged in a voxel field; its surface becomes a light mesh with colours, and what stands higher than a kerb becomes boxes.
python shell.py <clip> <world> [cell=0.15] [faces=260000]  ->  public/real/<clip>/shell.bin, <work>/<clip>/solids.json, shell.jpg"""
import sys, os, json, math, time, struct, numpy as np, torch, cv2, torch.nn.functional as F
from gsplat import rasterization
from common import *
c,world=sys.argv[1:3]; o=dict(cell=.15,faces=260000,wide=32.,high=13.)
for a in sys.argv[3:]: k,v=a.split('='); o[k]=type(o[k])(float(v))
D=WORK+c+'/'; OUT='G:/Meine Ablage/SayBouBase/raw/Projects/TanitSimA/public/real/'+c+'/'; dev='cuda'; g=np.load(groundfile(c)); z=np.load(D+'scene.npz'); Wd=torch.load(D+world+'/world.pt',map_location='cpu',weights_only=False); s={k:v.to(dev) for k,v in Wd['splats'].items()}; lim={k:v.to(dev) for k,v in Wd['limit'].items()} if Wd.get('limit') else None
# parked vehicles that are objects of their own (cut.py) are bodies, not part of the street
if os.path.exists(D+world+'/parked.pt'): own=torch.load(D+world+'/parked.pt',map_location=dev,weights_only=False)['owner'][:len(s['means'])]>0; own=torch.cat([own,own.new_zeros(len(s['means'])-len(own))]); s={k:v[~own] for k,v in s.items()}; lim={k:(v[~own] if len(v)==len(own) else v) for k,v in lim.items()} if lim else None  # gates: one row per street, not per point
Hg=torch.tensor(g['height'],dtype=torch.float32,device=dev)[None,None]; gx,gy,gs=float(g['x0']),float(g['y0']),float(g['step']); up=float(g['camera'])
def gz(x,y): q=torch.stack([(x-gx)/gs/(Hg.shape[3]-1)*2-1,(y-gy)/gs/(Hg.shape[2]-1)*2-1],-1); return F.grid_sample(Hg,q.reshape(1,1,-1,2),align_corners=True,padding_mode='border').reshape(x.shape)
# ---- viewpoints: the film, and every lane in four directions
P=[(x,y,math.atan2(r[2,1],r[2,0]),0.) for (x,y,_),r in list(zip(z['C'],z['R']))[::2]]
for l in json.load(open(D+'lanes.json')): P+=[(x,y,h,t) for x,y,h in l['p'][::4] for t in (0,90,180,270)]
w,h=640,480; fx=360.; K=torch.tensor([[fx,0,w/2],[0,fx,h*.5],[0,0,1.]],device=dev); sh0=s['sh0'][:,None]; op=torch.sigmoid(s['opacities']); sc=torch.exp(s['scales'])
@torch.no_grad()
def shoot(x,y,a,t):
    a=a+math.radians(t); p=math.radians(3.); f=np.array([math.cos(a)*math.cos(p),math.sin(a)*math.cos(p),math.sin(p)]); r=np.array([math.sin(a),-math.cos(a),0]); V=np.eye(4); V[:3,:3]=np.stack([r,np.cross(f,r),f]); zz=float(gz(torch.tensor([x],device=dev,dtype=torch.float32),torch.tensor([y],device=dev,dtype=torch.float32)))+up; V[:3,3]=-V[:3,:3]@np.array([x,y,zz]); V=torch.tensor(V,dtype=torch.float32,device=dev)
    q,al,_=rasterization(s['means'],s['quats'],sc,op*limit(s['means'],V,lim),sh0,V[None],K[None],w,h,sh_degree=0,packed=False,near_plane=.3,far_plane=200,render_mode='RGB+ED'); q,al=q[0],al[0,...,0]; d=q[...,3]
    # edges between near and far are no surface
    dx=F.max_pool2d(d[None,None],3,1,1)[0,0]+F.max_pool2d(-d[None,None],3,1,1)[0,0]; d=torch.where((al>.92)&(dx<.06*d+.12)&(d<55),d,torch.zeros_like(d)); return V,d,q[...,:3].clamp(0,1)
t0=time.time(); xy=np.array([p[:2] for p in P]); tile=24.; cells=sorted({(int(math.floor(a/tile)),int(math.floor(b/tile))) for x,y in xy for a in np.arange(x-o['wide'],x+o['wide']+.1,tile/2) for b in np.arange(y-o['wide'],y+o['wide']+.1,tile/2)}); S=o['cell']; n=int(round(tile/S)); nz=int(o['high']/S); tr=4*S; print(len(P),'viewpoints',len(cells),'tiles',flush=True)
shots=[]
for p in P: V,d,q=shoot(*p); shots.append((V.cpu(),d.half().cpu(),(q*255).byte().cpu()))
print('pictures',round(time.time()-t0),'s',flush=True); VV,FF,CC=[],[],[]; base=0; solid=[]
@torch.no_grad()
def surface(sd,wt,col,org,zb):
    """naive surface nets"""
    ok=wt>1.5; neg=sd<0; m=[slice(None,-1),slice(1,None)]; cs=[(i,j,k) for i in(0,1) for j in(0,1) for k in(0,1)]; cnt=sum(neg[m[i],m[j],m[k]].int() for i,j,k in cs); al=torch.stack([ok[m[i],m[j],m[k]] for i,j,k in cs]).all(0); act=al&(cnt>0)&(cnt<8); I=act.nonzero()
    if len(I)<10: return None
    pos=torch.zeros(len(I),3,device=dev); num=torch.zeros(len(I),1,device=dev); cc=torch.zeros(len(I),3,device=dev)
    val=lambda a,q: a[I[:,0]+q[0],I[:,1]+q[1],I[:,2]+q[2]]
    for a in cs:
        cc+=val(col,a)/8
        for ax in range(3):
            if a[ax]: continue
            b=list(a); b[ax]=1; va,vb=val(sd,a),val(sd,b); hit=(va<0)!=(vb<0); u=(va/(va-vb+1e-9)).clamp(0,1); q=torch.tensor(a,device=dev,dtype=torch.float32).repeat(len(I),1); q[:,ax]=u; pos+=q*hit[:,None]; num+=hit[:,None]
    pos=pos/num.clamp(min=1)+I; idx=torch.full(act.shape,-1,device=dev,dtype=torch.long); idx[act]=torch.arange(len(I),device=dev); fs=[]
    for ax in range(3):
        o1,o2=[(1,2),(2,0),(0,1)][ax]; a=neg; sl0=[slice(1,-1)]*3; sl0[ax]=slice(None,-1); sl1=[slice(1,-1)]*3; sl1[ax]=slice(1,None); fl=a[tuple(sl0)]!=a[tuple(sl1)]; E=fl.nonzero(); off=torch.ones(3,dtype=torch.long,device=dev); off[ax]=0; E=E+off; d1=torch.zeros(3,dtype=torch.long,device=dev); d1[o1]=1; d2=torch.zeros(3,dtype=torch.long,device=dev); d2[o2]=1; g4=[idx[tuple((E-u).T)] for u in (d1+d2,d2,torch.zeros_like(d1),d1)]; good=torch.stack(g4).min(0)[0]>=0; g4=[q[good] for q in g4]; nn=neg[tuple(E[good].T)]; A,B,C_,D_=g4; B2=torch.where(nn,B,D_); D2=torch.where(nn,D_,B); fs+=[torch.stack([A,B2,C_],1),torch.stack([A,C_,D2],1)]
    X=pos*S; X=torch.stack([org[0]+X[:,0],org[1]+X[:,1],X[:,2]+zb],1); return X,torch.cat(fs),cc
for q,(a,b) in enumerate(cells):
    x0,y0=a*tile,b*tile; ax=torch.arange(-2,n+3,device=dev)*S; X,Y=torch.meshgrid(x0+ax,y0+ax,indexing='ij'); zb=float(gz(X,Y).min())-.45; Z=torch.arange(nz,device=dev)*S+zb; m=len(ax); near=[i for i,p in enumerate(P) if abs(p[0]-x0-tile/2)<tile/2+42 and abs(p[1]-y0-tile/2)<tile/2+42]
    if not near: continue
    G=torch.stack([X[...,None].expand(m,m,nz),Y[...,None].expand(m,m,nz),Z.expand(m,m,nz)],-1).reshape(-1,3); sd=torch.zeros(len(G),device=dev); wt=torch.zeros(len(G),device=dev); col=torch.zeros(len(G),3,device=dev)
    for i in near:
        V,d,im=[k.to(dev) for k in shots[i]]; d=d.float(); pc=G@V[:3,:3].T+V[:3,3]; zc=pc[:,2]; u=(pc[:,0]/zc.clamp(min=.1)*fx+w/2).long(); v=(pc[:,1]/zc.clamp(min=.1)*fx+h*.5).long(); ok=(zc>.4)&(zc<50)&(u>=0)&(u<w)&(v>=0)&(v<h); k=ok.nonzero()[:,0]; dv=d[v[k],u[k]]; e=dv-zc[k]; good=(dv>0)&(e>-tr); k,e,dv=k[good],e[good],dv[good]; we=1/(1+(dv/12)**2); f=(e/tr).clamp(max=1); sd[k]+=f*we; wt[k]+=we; nearby=f.abs()<1; k2=k[nearby]; col[k2]+=im[v[k2],u[k2]].float()/255*we[nearby][:,None]; 
    sd=(sd/wt.clamp(min=1e-6)).reshape(m,m,nz); cw=col.sum(1,keepdim=True); wtn=wt.reshape(m,m,nz)*4; col=(col/wt[:,None].clamp(min=1e-6)).reshape(m,m,nz,3); r=surface(sd,wtn,col,(x0-2*S,y0-2*S),zb)
    if r is None: continue
    X,fa,cc=r; keep=((X[:,0]>=x0-S)&(X[:,0]<=x0+tile+S)&(X[:,1]>=y0-S)&(X[:,1]<=y0+tile+S)); fa=fa[keep[fa].all(1)]; VV.append(X.cpu().numpy()); FF.append(fa.cpu().numpy()+base); CC.append(cc.cpu().numpy()); base+=len(X)
V=np.concatenate(VV); T=np.concatenate(FF); Co=np.concatenate(CC); used=np.unique(T); re=np.full(len(V),-1); re[used]=np.arange(len(used)); V,T,Co=V[used],re[T],Co[used]; print('surface',len(V),'points',len(T),'faces',round(time.time()-t0),'s',flush=True)
np.savez(D+'shell-raw.npz',v=V.astype(np.float32),f=T.astype(np.int32),c=Co.astype(np.float32))
