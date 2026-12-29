# calm.py <folder with scene.json, ground.bin> [plan.json] [road=<folder with the ground.bin of street.py>]
# Calm ways for road users that the film saw from far away. One camera measures the direction to a person very well (about 0.2 degrees) and the distance
# badly (10 percent and more), so a raw track jumps along the line of sight: a walker runs 5 m/s, a waiting queue creeps.
# Here every track is solved again: directions count much, the distance comes from the true height of a person, a cyclist or a car, and the movement must be possible for its kind.
# A road user that can have stood still did stand still. Only seconds in which the film saw it count.
# The raw way stays in the file, the exact replay needs it. The new one is actor.calm {t,x,y,z,h}; the page uses it as soon as somebody else than the film drives.
import json,sys,numpy as np
from scipy.optimize import least_squares
import scipy.sparse as sparse
from scipy.sparse.linalg import spsolve
from scipy.ndimage import gaussian_filter1d,maximum_filter1d
KIND={'person':dict(acc=.35,vmax=1.6,over=.10,still=.0065),'bike':dict(acc=.5,vmax=5.5,over=.3,still=.0065),'motorbike':dict(acc=1.5,vmax=15,over=.5,still=.006),'car':dict(acc=1.0,vmax=15,over=.5,still=.0055)}
SB,SR=.0035,.06 # one sigma: direction (rad), distance (share)
TALL={'person':1.72,'bike':1.72,'motorbike':1.6,'car':1.46,'van':1.95}
def ground(folder,g):
    n=g['nx']*g['ny']; H=np.fromfile(folder+'/ground.bin',np.int16,n).reshape(g['ny'],g['nx'])/500.
    def at(x,z,o=(0,0)):
        u=np.clip((x-g['x0'])/g['step'],0,g['nx']-1.001); v=np.clip((-z-g['y0'])/g['step'],0,g['ny']-1.001); i,j=u.astype(int),v.astype(int); a,b=u-i,v-j
        return (H[j,i]*(1-a)+H[j,i+1]*a)*(1-b)+(H[j+1,i]*(1-a)+H[j+1,i+1]*a)*b
    return at
def solve(p,eye,K,more=1.):
    t=np.array(p['t'],float); X=np.c_[p['x'],p['z']].astype(float); E=np.c_[np.interp(t,eye['t'],eye['x']),np.interp(t,eye['t'],eye['z'])]
    d=np.linalg.norm(X-E,axis=1); u=(X-E)/d[:,None]; n=np.c_[-u[:,1],u[:,0]]; w=np.ones(len(t)); d=d*more; X=E+u*d[:,None]
    # 1. did it stand? one place for all pictures
    f=lambda q:np.r_[w*np.arctan2(((q-E)*n).sum(1),((q-E)*u).sum(1))/SB,w*np.log(np.maximum(((q-E)*u).sum(1),1)/d)/SR*.3]
    s=least_squares(f,np.median(X,0),loss='soft_l1'); turn=np.arctan2(((s.x-E)*n).sum(1),((s.x-E)*u).sum(1)); r=np.sqrt(np.average(turn**2,weights=w)); side=np.degrees(np.ptp(np.unwrap(np.arctan2(u[:,1],u[:,0]))))
    far=np.log(np.maximum(((s.x-E)*u).sum(1),1)/d); far=np.sqrt(np.average(far**2,weights=w))
    if r<K['still'] and far<.09: return np.repeat(s.x[None],len(t),0),dict(still=True,off=float(r),wide=float(side))
    # 2. a smooth way through knots every 0.8 s
    m=max(3,int(np.ceil((t[-1]-t[0])/.8))+1); tk=np.linspace(t[0],t[-1],m); dt=tk[1]-tk[0]
    A=np.zeros((len(t),m)); j=np.clip(((t-tk[0])/dt).astype(int),0,m-2); a=(t-tk[0])/dt-j; A[np.arange(len(t)),j]=1-a; A[np.arange(len(t)),j+1]+=a
    def g(q):
        Q=q.reshape(m,2); P=A@Q; D=P-E; al=(D*u).sum(1); v=np.diff(Q,axis=0)/dt; sp=np.linalg.norm(v,axis=1); ac=np.diff(v,axis=0)/dt
        dens=np.sqrt(m/len(t)*4)
        return np.r_[dens*w*np.arctan2((D*n).sum(1),al)/SB,dens*w*np.log(np.maximum(al,1)/d)/SR,(ac/K['acc']).ravel(),np.maximum(0,sp-K['vmax'])/K['over']*3]
    q0=np.stack([np.interp(tk,t,gaussian_filter1d(X[:,k],8)) for k in (0,1)],1); s=least_squares(g,q0.ravel(),loss='soft_l1',max_nfev=300); Q=s.x.reshape(m,2)
    P=np.stack([gaussian_filter1d(np.interp(t,tk,Q[:,k]),3,mode='nearest') for k in (0,1)],1); D=P-E; off=np.arctan2((D*n).sum(1),(D*u).sum(1)); return P,dict(still=False,off=float(np.sqrt((off**2).mean())),wide=float(side))
def heading(t,P,h0):
    v=np.gradient(P,t,axis=0); sp=np.hypot(*v.T); h=np.arctan2(v[:,0],-v[:,1]); out=np.array(h0,float); ok=sp>.35
    if ok.any():
        i=np.flatnonzero(ok); near=i[np.abs(np.arange(len(t))[:,None]-i[None]).argmin(1)]; out=np.unwrap(h[near]); out=gaussian_filter1d(out,4,mode='nearest')
    return out,sp
def even(p,eye,seen,acc=.9):
    """A car that came near is well measured there, and badly far away. The way that fits each place as well as it was known, with the least change of speed and direction."""
    t=np.array(p['t'],float); X=np.c_[p['x'],p['z']].astype(float); E=np.c_[np.interp(t,eye['t'],eye['x']),np.interp(t,eye['t'],eye['z'])]; d=np.linalg.norm(X-E,axis=1); u=(X-E)/d[:,None]; k=np.c_[-u[:,1],u[:,0]]; n=len(t); R=[]; y=[]; far=np.where((t<seen[0]-.05)|(t>seen[1]+.05),3.,1.) # what the file holds outside the seen seconds is a guess
    for q,s in ((u,.06+.035*d*np.minimum(1,d/25)),(k,.05+.0035*d)): s=s*far; R.append(sparse.hstack([sparse.diags(q[:,0]/s),sparse.diags(q[:,1]/s)])); y.append((X*q).sum(1)/s)
    a,b=np.diff(t)[:-1],np.diff(t)[1:]; D=sparse.diags([2/a/(a+b),-2/a/b,2/b/(a+b)],[0,1,2],shape=(n-2,n))*(np.sqrt(.1)/acc); O=sparse.csr_matrix((n-2,n)); R+=[sparse.hstack([D,O]),sparse.hstack([O,D])]; y+=[np.zeros(n-2)]*2
    A=sparse.vstack(R).tocsr(); y=np.concatenate(y); w=np.ones(len(y))
    for _ in range(6): W=sparse.diags(w); q=spsolve((A.T@W@A).tocsc(),A.T@W@y); e=np.abs(A@q-y); w[:2*n]=1/np.maximum(1,e[:2*n]/1.5) # single wrong places count less
    return np.c_[q[:n],q[n:]],d
def axle(t,P,back):
    """Direction of a car on this way: the rear axle, so many metres behind the middle, always runs where the nose points. In bends this fits the measured directions better than the movement of the middle."""
    T=np.arange(t[0],t[-1]+.02,.02); v=np.stack([gaussian_filter1d(np.gradient(np.interp(T,t,P[:,k]),.02),6) for k in (0,1)],1); s=np.hypot(*v.T); f=np.arctan2(v[:,0],-v[:,1]); i=int(np.argmax(s>.5)); h=np.full(len(T),f[i])
    for k in range(i+1,len(T)): h[k]=h[k-1]+s[k]/back*np.sin(f[k]-h[k-1])*.02
    return np.interp(t,T,h)
def aside(t,P,h,size,still,gap=.3):
    """Never through a parked car: a little to the side in time, and back."""
    n=np.c_[np.cos(h),np.sin(h)]; f=np.c_[np.sin(h),-np.cos(h)]; push=np.zeros(len(t)); L=[]
    for x,z,H,l,w in still:
        q=np.array([x,z])-P; al,la=(q*f).sum(1),(q*n).sum(1); C,S=np.abs(np.cos(H-h)),np.abs(np.sin(H-h)); near=np.abs(al)<size[0]/2+C*l/2+S*w/2+.5; need=size[1]/2+C*w/2+S*l/2+gap; near&=np.abs(la)<need
        if near.any(): L.append((la,need,near))
    if not L: return P,0.
    g=-np.sign(sum(la[m].sum() for la,_,m in L)) # to the side on which most of the way lies already
    for la,need,m in L: push[m]=g*np.maximum(np.abs(push[m]),need[m]+g*la[m])
    if not push.any(): return P,0.
    k=int(round(1./max(.02,np.median(np.diff(t))))); top=maximum_filter1d(np.maximum(push,0),2*k+1)-maximum_filter1d(np.maximum(-push,0),2*k+1); return P+n*gaussian_filter1d(top,k*.4,mode='nearest')[:,None],float(np.abs(push).max())
def carriage(folder,g):
    """Which places are carriageway (kind 1 in the ground.bin of street.py)."""
    n=g['nx']*g['ny']; K=np.fromfile(folder+'/ground.bin',np.uint8,n,offset=2*n).reshape(g['ny'],g['nx'])
    return lambda x,z: K[np.clip(np.round((-z-g['y0'])/g['step']).astype(int),0,g['ny']-1),np.clip(np.round((x-g['x0'])/g['step']).astype(int),0,g['nx']-1)]==1
def onroad(t,P,h,size,still,road,most=2.2):
    """Wheels stay on the carriageway: where a wheel would run over a kerb or an island, the way moves aside by the least amount that also keeps clear of parked cars.
    Stretches where no such place exists (a drive into a yard, the end of the plan) stay as they are."""
    f=np.c_[np.sin(h),-np.cos(h)]; n=np.c_[np.cos(h),np.sin(h)]; O=np.arange(-most,most+.01,.1); O=O[np.argsort(np.abs(O),kind='stable')]; ax,w=min(size[0]*.31,2.2),size[1]/2-.1; good=np.ones((len(O),len(t)),bool)
    for i,o in enumerate(O):
        Q=P+n*o
        for a in (-ax,0,ax):
            for s in (-w,w): B=Q+f*a+n*s; good[i]&=road(B[:,0],B[:,1])
        for x,z,H,l,b in still:
            q=np.array([x,z])-Q; C,S=np.abs(np.cos(H-h)),np.abs(np.sin(H-h)); good[i]&=~((np.abs((q*f).sum(1))<size[0]/2+C*l/2+S*b/2+.3)&(np.abs((q*n).sum(1))<size[1]/2+C*b/2+S*l/2+.2))
    bad=~good[0]; push=np.zeros(len(t))
    if not bad.any(): return P,0.
    dt=float(np.median(np.diff(t))); k=max(1,int(round(1.6/dt))); i=np.flatnonzero(bad)
    for part in np.split(i,np.flatnonzero(np.diff(i)>k)+1): # one stretch goes to one side
        L=[]
        for g in (-1,1): m=O*g>=0; q=good[m][:,part]; L.append((np.where(q.any(0),np.abs(O[m])[q.argmax(0)],np.nan),g))
        v,g=min(L,key=lambda q:(np.isnan(q[0]).sum(),np.nan_to_num(q[0]).max()))
        if np.isnan(v).mean()>.5: continue
        push[part]=g*np.nan_to_num(v,nan=0.)
    if not push.any(): return P,0.
    top=maximum_filter1d(np.maximum(push,0),2*k+1)-maximum_filter1d(np.maximum(-push,0),2*k+1); return P+n*gaussian_filter1d(top,k*.45,mode='nearest')[:,None],float(np.abs(push).max())
if __name__=='__main__':
    F=sys.argv[1]; S=json.load(open(F+'/scene.json',encoding='utf8')); A=[q for q in sys.argv[2:] if not q.startswith('road=')]; plan=json.load(open(A[0],encoding='utf8')) if A else {}; road=next((carriage(q[5:],S['ground']) for q in sys.argv[2:] if q.startswith('road=')),None); G=ground(F,S['ground']); eye=S['ego']; rep=[]
    TRUE={'van':(5.6,2.),'hatch':(4.2,1.78),'small':(4.,1.75),'sedan':(4.7,1.83),'wagon':(4.75,1.84)}; still=[(a['x'],a['z'],a['h'],a['size'][0],a['size'][1]) for a in S['actors'] if a.get('still') and a['kind']!='person']
    for a in S['actors']:
        a.pop('calm',None); p=a.get('path'); q=plan.get('actors',{}).get(str(a['id']),{})
        if not p or len(p['t'])<4: continue
        k=[i for i,v in enumerate(p['t']) if a['seen'][0]-.05<=v<=a['seen'][1]+.05]
        if len(k)<4: continue
        p={q:[p[q][i] for i in k] for q in ('t','x','y','z','h')}; t=np.array(p['t']); E=np.c_[np.interp(t,eye['t'],eye['x']),np.interp(t,eye['t'],eye['z'])]; d=np.hypot(np.array(p['x'])-E[:,0],np.array(p['z'])-E[:,1]); kind=a['kind'] if a['kind'] in KIND else 'car'
        if kind=='car' and d.min()<30 and not set(q)-{'kerb'}: # kerb: the film shows that this car leaves the road
            if a.get('still') or np.hypot(np.ptp(p['x']),np.ptp(p['z']))<4: continue
            p=a['path']; t=np.array(p['t']); P,D=even(p,eye,a['seen']); h,v=heading(t,P,p['h']); T=TRUE.get(a.get('form'),a['size'][:2]) if a['kind']!='truck' else (max(6.,a['size'][0]),2.3); P,out=aside(t,P,h,T,still); h,v=heading(t,P,p['h']); kerb=0.
            for _ in range(3 if road and 'kerb' not in q else 0): h=axle(t,P,1.35); P,k1=onroad(t,P,h,T,still,road); kerb=max(kerb,k1)
            h,v=heading(t,P,p['h']); X=np.c_[p['x'],p['z']]; w=D<25
            h=axle(t,P,2. if a['kind']=='truck' else 1.35)
            a['calm']=dict(t=[round(float(v),2) for v in t],x=[round(float(v),3) for v in P[:,0]],y=[round(float(v),3) for v in G(P[:,0],P[:,1])],z=[round(float(v),3) for v in P[:,1]],h=[round(float(v),4) for v in h])
            rep.append((a['id'],a['kind'],'near',f'nearest {D.min():.0f} m, moved below 25 m: {np.median(np.linalg.norm(P-X,axis=1)[w]) if w.any() else 0:.2f} m, most {np.linalg.norm(P-X,axis=1)[w].max() if w.any() else 0:.2f}',f'heading changed most {np.degrees(np.abs(np.arctan2(np.sin(h-p["h"]),np.cos(h-p["h"])))).max():.0f} deg',f'aside {out:.2f} m, kerb {kerb:.2f} m')); continue
        P,info=solve(p,eye,KIND[kind]|q.get('limits',{}),q.get('tall',TALL.get(a.get('form')) or TALL.get(a['kind'],1.46))/a['size'][2]); h,sp=heading(t,P,p['h']); raw=np.hypot(np.gradient(p['x'],t),np.gradient(p['z'],t))
        if info['still']: h=np.full(len(t),float(np.median(np.unwrap(p['h'])))); sp=np.zeros(len(t))
        if 'h' in q: h=np.full(len(t),np.radians(q['h']))
        if 'at' in q: P=np.repeat([q['at']],len(t),0); sp=np.zeros(len(t)) # the lane of the map is the last word on where a queue stands
        if 'way' in q: # a way along the map: [[second,x,z],...]
            W=np.array(q['way'],float); t=np.arange(W[0,0],W[-1,0]+.01,.1).round(2); P=np.stack([np.interp(t,W[:,0],W[:,c]) for c in (1,2)],1); P=gaussian_filter1d(np.pad(P,((24,24),(0,0)),mode='reflect',reflect_type='odd'),6,axis=0)[24:-24]; h,sp=heading(t,P,np.zeros(len(t))); h=axle(t,P,1.35) if kind not in('person','bike') else h
        if road and kind not in('person','bike') and np.ptp(P,axis=0).max()>3:
            T=TRUE.get(a.get('form'),a['size'][:2])
            for _ in range(3): P,_k=onroad(t,P,h,T,still,road); h=axle(t,P,1.35)
        a['calm']=dict(t=[round(float(v),2) for v in t],x=[round(float(v),3) for v in P[:,0]],y=[round(float(v),3) for v in G(P[:,0],P[:,1])],z=[round(float(v),3) for v in P[:,1]],h=[round(float(v),4) for v in h])
        rep.append((a['id'],a['kind'],info['still'],round(np.degrees(info['off']),2),round(info['wide'],1),f'{np.median(raw):.1f}/{raw.max():.1f} > {np.median(sp):.1f}/{sp.max():.1f}',f'nearest {d.min():.0f} m',f'at {P[0].round(0)} {P[-1].round(0)}'))
        if 'wait' in q: a['wait']=q['wait']
    S['signals']=[s for s in S.get('signals',[]) if s.get('junction')]+plan.get('signals',[])
    json.dump(S,open(F+'/scene.json','w',encoding='utf8'),separators=(',',':'),ensure_ascii=False)
    for r in rep: print(*r)
