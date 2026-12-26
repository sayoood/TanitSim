"""Streets beyond the film, sewn together from 3D pieces of the filmed street (cpp/street.cpp does the work).
python quilt.py <clip> <world> <street> <out.bin> [name=value ...]   street: a key of STREETS below
python quilt.py export <clip> <world> <out.bin>                       all points near the roads in the format of the C++ program
python quilt.py join <clip> <base.bin> <out.bin> <street=points.bin> ...   the old points without what the new pieces replace, plus the pieces (for photo.py)"""
import sys, os, json, math, struct, subprocess, ctypes, numpy as np
from common import *
EXE=os.environ.get('STREET_EXE',WORK+'street.exe'); HALF=dict(main=3.4,small=2.65,ring=6.3,north=3.6,wide=8.)
def smooth(p,step=.25,keep=2.):
    """middle line every quarter metre, without corners"""
    from scipy.ndimage import gaussian_filter1d
    s=np.r_[0,np.cumsum(np.linalg.norm(np.diff(p[:,:2],axis=0),axis=1))]; t=np.arange(0,s[-1],step); q=np.stack([np.interp(t,s,p[:,i]) for i in (0,1)],1); q=np.stack([gaussian_filter1d(q[:,i],keep/step,mode='nearest') for i in (0,1)],1); h=np.gradient(q,axis=0); h/=np.linalg.norm(h,axis=1,keepdims=True); return q,h
class Ground:
    def __init__(self,D): g=np.load(D+'ground.npz'); self.H=g['height'].astype(np.float32); self.st,self.x,self.y,self.cam=[float(g[k]) for k in ('step','x0','y0','camera')]
    def __call__(self,p):
        p=np.atleast_2d(p); i=np.clip((p[:,0]-self.x)/self.st,0,self.H.shape[1]-1.01); j=np.clip((p[:,1]-self.y)/self.st,0,self.H.shape[0]-1.01); a,b=i.astype(int),j.astype(int); u,v=(i-a).astype(np.float32),(j-b).astype(np.float32); H=self.H; return (H[b,a]*(1-u)+H[b,a+1]*u)*(1-v)+(H[b+1,a]*(1-u)+H[b+1,a+1]*u)*v
def road(p,G,half,flat=None):
    q,h=smooth(np.asarray(p,float)); from scipy.ndimage import gaussian_filter1d; z=gaussian_filter1d(G(q).astype(float),8,mode='nearest')
    if flat is not None:  # beyond the measured ground the road goes on with the slope it had
        i=int(flat/.25); k=(z[i]-z[max(0,i-80)])/20.; e=np.arange(len(z)-i)*.25; z[i:]=z[i]+k*40*(1-np.exp(-e/40))
    return dict(half=half,nodes=np.c_[q,z,h].astype(np.float32))
def lanes(D,a,b): L={l['index']:np.array(l['p'])[:,:2] for l in json.load(open(D+('lanes-plan.json' if os.path.exists(D+'lanes-plan.json') else 'lanes.json')))}; u,v=L[a],L[b][::-1]; t=np.linspace(0,1,len(u)); f=lambda w: np.stack([np.interp(t,np.linspace(0,1,len(w)),w[:,i]) for i in (0,1)],1); return (f(u)+f(v))/2
def save(f,P): open(f,'wb').write(struct.pack('<I',len(P))+P.astype('<f4').tobytes())
def read(f): n=struct.unpack('<I',open(f,'rb').read(4))[0]; return np.fromfile(f,'<f4',offset=4).reshape(n,-1)
C1=.48860251
def points(world):
    import torch; W=torch.load(world,map_location='cpu',weights_only=False); s={k:v.numpy() for k,v in W['splats'].items()}; l={k:v.numpy() for k,v in W['limit'].items()}; n=len(s['means']); c=s['shN']  # (n,3 coefficients,3 colours)
    v=np.stack([-C1*c[:,2],-C1*c[:,0],C1*c[:,1]],1)  # change of colour along x, y, z
    return np.c_[s['means'],s['quats'],s['scales'],s['opacities'],s['sh0']*.28209479+.5,v[:,:,0],v[:,:,1],v[:,:,2],l['dir'],l['cone'],l['near'],np.arange(n)>=W.get('filmed',n)].astype(np.float32),W
# streets that get new pieces: middle line, half width, where the pieces begin, how far they reach, where the measured ground ends
# must: (side, filmed road, from, side there, length): the first piece of a side is fixed, because the film shows a house like it from far away
STREETS=dict(village=dict(
    west=dict(lanes=(5,4),more=[[-300,-65.2],[-400,-65.8]],half='main',start=22,start2=8,length=150,flat=45,must=[(0,2,22,1,28)]),
    nord=dict(lanes=(7,6),more=[[-20,130],[-14,200]],half='small',start=14,start2=14,length=120,flat=20)),
 city=dict(ost=dict(lanes=(14,12),more=[[200,-24.5],[270,-26.6]],half='wide',start=16,start2=16,length=115,flat=10,roadsrc=62)))
SOURCES=dict(village=[(1,0,'main'),(3,2,'main'),(9,8,'small')],city=[(2,1,'ring'),(17,16,'north')])
BAN=dict(village=[(0,-1,0,22),(0,1,22,44),(0,-1,78,128),(0,1,268,300),(0,-1,284,300),(1,-1,0,3),(1,1,38,64),(1,1,70,84),(1,-1,98,110),(2,-1,0,6),(2,-1,60,80)],city=[(0,-1,0,12),(0,0,156,232),(0,1,140,232),(1,0,34,68),(1,0,132,150),(1,1,104,150),(1,-1,0,8)])  # (road, side or -1, from, to): signs, adverts, bus stop
HEAD=dict(seed=1,jump=.5,reuse=1.,shortest=9,longest=32,roadsrc=158,roadpiece=24,reach=34,match=5)
def plan(c,street,**o):
    D=WORK+c+'/'; G=Ground(D); T=STREETS[c][street]; S=[road(lanes(D,a,b),G,HALF[w]) for a,b,w in SOURCES[c]]; m=lanes(D,*T['lanes']); N=road(np.r_[m,np.array(T['more'],float)],G,HALF[T['half']],T['flat']); q={**HEAD,**{k:T[k] for k in ('start','start2','length','roadsrc') if k in T},**o}
    b=struct.pack('<13f',q['start'],q['length'],len(S),q['seed'],q['jump'],q['reuse'],q['shortest'],q['longest'],q['roadsrc'],q['roadpiece'],q['reach'],q['start2'],q['match'])
    for r in S+[N]: b+=struct.pack('<2f',r['half'],len(r['nodes']))+r['nodes'].tobytes()
    
    for l,f in ((q.get('ban',BAN[c]),'<4f'),(T.get('must',[]),'<5f')): b+=struct.pack('<f',len(l))+b''.join(struct.pack(f,*x) for x in l)
    return b,S,N
def view(N,s,o=1.7,turn=0.,pitch=-3.,up=1.32):
    """camera on the new road: metres along it, metres to the right, turned to the left by degrees"""
    n=N['nodes']; i=min(len(n)-1,max(0,int(s/.25))); x,y,z,hx,hy=n[i]; k=s-i*.25; X=np.array([x+hx*k+hy*o,y+hy*k-hx*o,z+up]); a=math.atan2(hy,hx)+math.radians(turn); p=math.radians(pitch); f=np.array([math.cos(a)*math.cos(p),math.sin(a)*math.cos(p),math.sin(p)]); r=np.array([math.sin(a),-math.cos(a),0]); return np.stack([r,np.cross(f,r),f]),X
LIB=None
def lib():
    global LIB
    if LIB is None: LIB=ctypes.CDLL(EXE[:-4]+'.dll')
    return LIB
ptr=lambda a: a.ctypes.data_as(ctypes.c_void_p)
def camera(M,X,w=1248,h=704,f=None,cy=.44): f=f or VF; return np.r_[np.asarray(M).ravel(),X,f,f,w/2,h*cy,w,h].astype(np.float32)
def draw(P,cams):
    """pictures by the C++ program without a graphics card. P: array of points or file, cams: list of camera(). One array each: red, green, blue, distance x cover, cover, piece"""
    P=np.ascontiguousarray(read(P) if isinstance(P,str) else P,np.float32); r=[]
    for c in cams: o=np.empty((int(c[17]),int(c[16]),6),np.float32); lib().street_draw(ptr(P),len(P),ptr(c),ptr(o)); r.append(o)
    return r
if __name__=='__main__':
    a=[x for x in sys.argv[1:] if '=' not in x]; o_names=dict(x.split('=') for x in sys.argv[1:] if '=' in x); o={} if a[0]=='join' else {k:float(v) for k,v in o_names.items()}
    if a[0]=='export':
        c,w,out=a[1:]; P,W=points(WORK+c+'/'+w+'/world.pt'); import torch; q=torch.load(WORK+c+'/'+w+'/parked.pt',map_location='cpu',weights_only=False); P[np.asarray(q['owner'])>0,28]=2; D=WORK+c+'/'; G=Ground(D); from scipy.spatial import cKDTree
        t=cKDTree(np.concatenate([road(lanes(D,a_,b_),G,3)['nodes'][:,:2] for a_,b_,_ in SOURCES[c]]+[road(lanes(D,*T['lanes']),G,3)['nodes'][:,:2] for T in STREETS[c].values()])); d,_=t.query(P[:,:2],workers=8); k=(d<62)&(P[:,10]>-3.9)&(P[:,2]-G(P[:,:2])<26)&(np.exp(P[:,7:10]).max(1)<4); save(out,P[k]); np.save(out+'.kept.npy',np.flatnonzero(k)); print('points',len(P),'near the roads',int(k.sum()))
    elif a[0]=='join':
        from scipy.spatial import cKDTree
        c,base,out=a[1:]; D=WORK+c+'/'; G=Ground(D); X=read(base).copy(); new=list(o_names.items()); R=[road(lanes(D,a_,b_),G,3)['nodes'] for a_,b_,_ in SOURCES[c]]; N=[plan(c,s)[2]['nodes'] for s,_ in new]; d=np.stack([cKDTree(r[:,:2]).query(X[:,:2],workers=8)[0] for r in R+N],1); near=d.argmin(1); keep=np.ones(len(X),bool); parts=[]
        for i,(s,f) in enumerate(new):
            n=N[i]; T=STREETS[c][s]; j=cKDTree(n[:,:2]).query(X[:,:2],workers=8)[1]; ah=((X[:,:2]-n[j,:2])*n[j,3:5]).sum(1)+j*.25; side=(X[:,0]-n[j,0])*n[j,4]-(X[:,1]-n[j,1])*n[j,3]; t1=min(T['start'],T['start2']); lane=np.abs(side)<HALF[T['half']]+.05; me=near==len(R)+i; keep&=~(me&(ah>np.where(lane,t1+3.5,np.where(side>0,T['start2'],T['start']))))
            m=me&lane&(ah>t1)&(ah<=t1+3.5); q=1/(1+np.exp(-X[m,10]))*np.clip(1-(ah[m]-t1)/3.5,1e-4,1); X[m,10]=np.log(q/(1-q)); q=read(f).copy(); q[:,28]+=1000*(i+1); parts.append(q)
        J=np.concatenate([X[keep]]+parts); save(out,J); print('old points kept',int(keep.sum()),'of',len(X),'together',len(J))
    else:
        c,w,street,out=a; b,S,N=plan(c,street,**o); open(out+'.plan','wb').write(b); r=subprocess.run([EXE,'quilt',w,out+'.plan',out,out+'.json'],capture_output=True,text=True); print(r.stdout,r.stderr)
        for p in json.load(open(out+'.json'))['pieces']: print(p)
