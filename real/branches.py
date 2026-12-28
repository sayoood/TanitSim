"""Streets that no film shows (side streets, the way before the first and after the last picture) are laid out from pieces of the filmed street: ground, walls, plants and houses together, turned and moved, never mirrored.
branches.json: {branches:[{name, line:[[x,y],..] middle of the street, pieces:[[s0,s1,reverse],..] one after the other, paint?: metres to both sides that also fill the main ground picture, flat?: metres after which a slope that is not measured ends}],
 middle:[[s,d],..] middle of the filmed street beside the way of the camera, fill?: [[like, s, d, turn],..] houses of the second row}
Used by yard.py, yardfill.py, street3d.py and clones() below (houses).    python branches.py <clip> <folder>   -> clones.json"""
import sys, os, json, math, numpy as np
from scipy.ndimage import gaussian_filter1d
from scipy.spatial import cKDTree
class Main:
    """the filmed street: way, ground heights"""
    def __init__(m,B,y=None,film=False):
        film=film or y is not None; y=y or np.load(B+'yard.npz'); m.even=None if film or not os.path.exists(B+'even.npz') else np.load(B+'even.npz'); m.Z=np.asarray(y['Z'] if m.even is None else m.even['Z']).astype(np.float32); m.s0=float(y['s0']); m.CE=float(y['cell']); m.WD=float(y['wide']); m.ws,m.wp,m.wt=y['ws'],y['wp'],y['wt']; m.s1=float(y['s1']); m.T=cKDTree(m.wp); J=json.load(open(B+'branches.json')) if os.path.exists(B+'branches.json') else dict(branches=[]); m.J=J; mi=np.array(J.get('middle',[[0,0],[1,0]]),float); m.middle=lambda s: np.interp(s,mi[:,0],mi[:,1])
    def frame(m,s): p=np.stack([np.interp(s,m.ws,m.wp[:,k]) for k in (0,1)],-1); t=np.stack([np.interp(s,m.ws,m.wt[:,k]) for k in (0,1)],-1); return p,t/np.linalg.norm(t,axis=-1,keepdims=True)
    def place(m,s,d): p,t=m.frame(np.asarray(s,float)); return p+np.stack([-t[...,1],t[...,0]],-1)*np.asarray(d,float)[...,None]
    def at(m,p):
        """street coordinates of places, and whether they lie on the ground picture"""
        p=np.asarray(p,float); l,k=m.T.query(p.reshape(-1,2)); r=p.reshape(-1,2)-m.wp[k]; t=m.wt[k]; d=t[:,0]*r[:,1]-t[:,1]*r[:,0]; al=(r*t).sum(1); s=m.ws[k]+np.clip(al,-1,1); inside=(np.abs(al)<1.2)&(l<m.WD-.05)&~((k==0)&(al<-.02))&~((k==len(m.ws)-1)&(al>.02)); return s.reshape(p.shape[:-1]),d.reshape(p.shape[:-1]),inside.reshape(p.shape[:-1])
    def height(m,s,d):
        import cv2
        s,d=np.broadcast_arrays(np.asarray(s,float),np.asarray(d,float)); x=((d.ravel()+m.WD)/m.CE).astype(np.float32); y=((s.ravel()-m.s0)/m.CE).astype(np.float32); n=len(x); k=int(math.ceil(n/16000)); r=[cv2.remap(m.Z,a.reshape(1,-1),b.reshape(1,-1),cv2.INTER_LINEAR,borderMode=cv2.BORDER_REPLICATE)[0] for a,b in zip(np.array_split(x,k),np.array_split(y,k))]; return np.concatenate(r).reshape(s.shape)
class Branch:
    def __init__(b,m,q,g):
        b.m,b.name,b.q=m,q['name'],q; L=np.array(q['line'],float); e=np.r_[0,np.cumsum(np.hypot(*np.diff(L,axis=0).T))]; b.u=np.arange(0,e[-1],.5); p=np.stack([np.interp(b.u,e,L[:,k]) for k in (0,1)],1); b.p=gaussian_filter1d(p,8,axis=0,mode='nearest') if len(L)>2 else p; b.p[0]=p[0]; t=np.gradient(b.p,axis=0); b.t=t/np.linalg.norm(t,axis=1,keepdims=True); b.T=cKDTree(b.p)
        # height of the middle: measured where the ground map knows it, then the slope runs out
        G=float(g['step']); i=np.clip(((b.p[:,1]-g['y0'])/G).astype(int),0,g['height'].shape[0]-1); j=np.clip(((b.p[:,0]-g['x0'])/G).astype(int),0,g['height'].shape[1]-1); z=g['height'][i,j].astype(float); ok=(g['mask2'] if 'mask2' in g else g['mask'])[i,j]>0; S_,D_,In=m.at(b.p); zi=m.height(S_,np.clip(D_,-m.WD,m.WD)); onroad=In&(np.abs(D_)<4); z=np.where(onroad,zi,z); ok|=onroad
        last=int(np.flatnonzero(ok)[-1]) if ok.any() else 0; z=np.interp(b.u,b.u[ok],z[ok]) if ok.any() else np.full(len(b.u),z[0]); a=max(0,last-24); sl=(z[last]-z[a])/max(b.u[last]-b.u[a],1) if last>a else q.get('slope',0.); fl=q.get('flat',35.); r=b.u[last:]-b.u[last]; z[last:]=z[last]+sl*fl*(1-np.exp(-r/fl)); b.z=gaussian_filter1d(z,6,mode='nearest'); b.known=b.u[last]
        b.pieces=[]; at=0.
        for sa,sb,rev in q['pieces']: b.pieces.append((at,sa,sb,bool(rev))); at+=sb-sa
        b.end=min(at,b.u[-1])
        # pieces have different cross slopes: at a joint both meet in the middle of their heights, and take 9 m to come back to their own
        G_=np.arange(-m.WD,m.WD+.1,.25); b.side=G_; b.joint=[]; own=lambda k,first: (lambda s,rev: m.height(np.full(len(G_),s),m.middle(s)+(-G_ if rev else G_))-m.height(s,m.middle(s)))((b.pieces[k][2] if first else b.pieces[k][1]) if b.pieces[k][3] else (b.pieces[k][1] if first else b.pieces[k][2]),b.pieces[k][3])
        for k in range(1,len(b.pieces)): a_,c_=gaussian_filter1d(own(k-1,False),1.5),gaussian_filter1d(own(k,True),1.5); b.joint.append((b.pieces[k][0],(c_-a_)/2))
        b.lean=b.shape=None
        if m.even is not None and b.name+'_z' in m.even: b.z,b.lean=np.interp(b.u,m.even[b.name+'_u'],m.even[b.name+'_z']),np.interp(b.u,m.even[b.name+'_u'],m.even[b.name+'_lean']); b.even_out()
    def cross(b,lat):
        """height beside the middle as the pieces bring it: one row for every b.u, one column for every lat"""
        out=np.zeros((len(b.u),len(lat)))
        for k,(at,sa,sb,rev) in enumerate(b.pieces):
            q=(b.u>=at)&(b.u<=at+sb-sa) if k==len(b.pieces)-1 else (b.u>=at)&(b.u<at+sb-sa); u=b.u[q]; s=(sb-(u-at)) if rev else (sa+(u-at)); c=b.m.middle(s); L=np.broadcast_to(lat,(len(u),len(lat))); out[q]=b.m.height(np.repeat(s[:,None],len(lat),1),c[:,None]+(-L if rev else L))-b.m.height(s,c)[:,None]+b.even(k,np.repeat(u[:,None],len(lat),1),L)
        return out
    def even_out(b):
        """the road becomes flat across with the lean of evenroad.py; the pavements keep their height over its edge"""
        h=float(b.q.get('half',3.4)); R=b.cross(b.side); T=b.lean[:,None]*b.side[None]; b.shape=flat_road(R,T,b.side,h)-R
    def frame(b,u): p=np.stack([np.interp(u,b.u,b.p[:,k]) for k in (0,1)],-1); t=np.stack([np.interp(u,b.u,b.t[:,k]) for k in (0,1)],-1); return p,t/np.linalg.norm(t,axis=-1,keepdims=True)
    def even(b,k,u,lat):
        """what is added to the height of piece k at u along the street and lat beside its middle"""
        u,lat=np.broadcast_arrays(np.asarray(u,float),np.asarray(lat,float)); out=np.zeros(u.shape); n=b.pieces[k][2]-b.pieces[k][1]; far=min(9.,n/2.1); w=lambda q: (lambda t: t*t*(3-2*t))(np.clip(1-np.abs(q)/far,0,1))
        if k>0: at,h=b.joint[k-1]; out-=w(np.maximum(u-at,0))*np.interp(lat,b.side,h)
        if k<len(b.pieces)-1: at,h=b.joint[k]; out+=w(np.maximum(at-u,0))*np.interp(lat,b.side,h)
        if b.shape is not None:
            import cv2
            x=((lat.ravel()-b.side[0])/.25).astype(np.float32); y=(u.ravel()/.5).astype(np.float32); n=int(math.ceil(len(x)/16000)); out+=np.concatenate([cv2.remap(b.shape.astype(np.float32),p.reshape(1,-1),q.reshape(1,-1),cv2.INTER_LINEAR,borderMode=cv2.BORDER_REPLICATE)[0] for p,q in zip(np.array_split(x,n),np.array_split(y,n))]).reshape(out.shape) if len(x) else 0
        return out
    def rise(b,s,d,lat,u):
        """height above the middle of the branch for places from source()"""
        h=b.m.height(s,d)-b.m.height(s,b.m.middle(s))
        for k,(at,sa,sb,_) in enumerate(b.pieces): q=(u>=at)&(u<at+sb-sa); h=np.where(q,h+b.even(k,u,lat),h)
        return h
    def put(b,k,s,d,z=None):
        """place of a point of the filmed street (s,d, height z) within piece k: position, height"""
        at,sa,sb,rev=b.pieces[k]; s,d=np.asarray(s,float),np.asarray(d,float); c=b.m.middle(s); u=at+((sb-s) if rev else (s-sa)); lat=(c-d) if rev else (d-c); p,t=b.frame(u); x=p+np.stack([-t[...,1],t[...,0]],-1)*lat[...,None]; h=np.interp(u,b.u,b.z)-b.m.height(s,c); return x,(b.m.height(s,d) if z is None else z)+h+b.even(k,u,lat)
    def turn(b,k,s):
        """angle by which a piece is turned"""
        at,sa,sb,rev=b.pieces[k]; u=at+((sb-s) if rev else (s-sa)); _,t=b.frame(np.asarray(u,float)); _,t0=b.m.frame(np.asarray(s,float)); return math.atan2(t[1],t[0])-math.atan2(t0[1],t0[0])+(math.pi if rev else 0)
    def source(b,p):
        """for places: does the branch reach them, and which place of the filmed street lies there"""
        p=np.asarray(p,float); f=p.reshape(-1,2); l,i=b.T.query(f); r=f-b.p[i]; t=b.t[i]; lat=t[:,0]*r[:,1]-t[:,1]*r[:,0]; al=(r*t).sum(1); u=b.u[i]+np.clip(al,-.5,.5); s=np.full(len(f),np.nan); d=np.zeros(len(f))
        for at,sa,sb,rev in b.pieces: q=(u>=at)&(u<at+sb-sa); s_=(sb-(u-at)) if rev else (sa+(u-at)); s=np.where(q,s_,s); d=np.where(q,b.m.middle(s_)+np.where(rev,-lat,lat),d)
        ok=np.isfinite(s)&(np.abs(al)<.9)&(u<=b.end); return ok.reshape(p.shape[:-1]),np.nan_to_num(s).reshape(p.shape[:-1]),d.reshape(p.shape[:-1]),lat.reshape(p.shape[:-1]),u.reshape(p.shape[:-1])
def road_part(lat,half):
    """how much of a place is road (up to 30 cm before its edge), and how much of the change at the edge its surroundings follow"""
    f=lambda a,b,v: (lambda t: t*t*(3-2*t))(np.clip((v-a)/(b-a),0,1)); return 1-f(half-.3,half+.05,np.abs(lat)),1-f(half+1.5,half+9,np.abs(lat))
def flat_road(R,T,lat,half):
    """heights R across a street (rows along it every half metre) with the road part replaced by T; beside it the ground follows the edge and comes back to its own height after 9 m"""
    w,fade=road_part(lat,half)
    e=[np.argmin(np.abs(lat-s*(half-.3))) for s in (-1,1)]; d=[gaussian_filter1d((T-R)[:,k],4,mode='nearest') for k in e]; side=np.where(lat[None]<0,d[0][:,None],d[1][:,None])*fade
    return R+w*(T-R)+(1-w)*side
def load(c,B,y=None):
    from common import evenfile
    m=Main(B,y); g=np.load(evenfile(c)); return m,[Branch(m,q,g) for q in m.J['branches']]
def corners(h,g=0.): o,X,Y=[np.array(h[k],float) for k in ('o','X','Y')]; return np.array([o+X*a+Y*b for a,b in ((-g,-g),(h['Lx']+g,-g),(h['Lx']+g,h['Ly']+g),(-g,h['Ly']+g))])
def meet(a,b):
    """do two rectangles overlap (separating axes)"""
    for P,Q in ((a,b),(b,a)):
        for i in (0,1): n=P[i+1]-P[i]; n=n/np.linalg.norm(n); u,v=P@n,Q@n; 
        for i in (0,1):
            n=P[i+1]-P[i]; n=n/np.linalg.norm(n); u,v=P@n,Q@n
            if u.max()<v.min() or v.max()<u.min(): return False
    return True
def clones(c,B):
    m,BR=load(c,B); HS=json.load(open(B+'houses.json')); by={h['name']:h for h in HS}; out=[]; have=[corners(h,.6) for h in HS]
    def free(h,way): 
        k=corners(h,.8); e=np.concatenate([np.linspace(k[i],k[(i+1)%4],9) for i in range(4)]+[k.mean(0)[None]]); s,d,_=m.at(e); l=m.T.query(e)[0]
        if (l<way).any() or any(meet(k,q) for q in have): return False
        return all((b.T.query(e)[0]>5.6).all() for b in BR)
    def put(h,x,ang,dz,name):
        R=np.array([[math.cos(ang),-math.sin(ang)],[math.sin(ang),math.cos(ang)]]); return {**h,'name':name,'like':h['name'],'o':[float(v) for v in x],'X':(R@np.array(h['X'])).tolist(),'Y':(R@np.array(h['Y'])).tolist(),'eaves':h['eaves']+float(dz),'ground':h['ground']+float(dz)-.25}
    for b in BR:
        for k,(at,sa,sb,rev) in enumerate(b.pieces):
            for h in HS:
                mid=corners(h).mean(0); s,d,_=m.at(mid[None]); s,d=float(s[0]),float(d[0])
                if not sa<=s<=sb: continue
                x,z=b.put(k,s,d); ang=b.turn(k,s); R=np.array([[math.cos(ang),-math.sin(ang)],[math.sin(ang),math.cos(ang)]]); o=x+R@(np.array(h['o'])-mid); q=put(h,o,ang,z-m.height(s,d),f"{h['name']}@{b.name}{k}")
                if free(q,9.): out.append(q); have.append(corners(q,.6))
    for i,(like,s,d,turn) in enumerate(m.J.get('fill',[])):
        h=by[like]; p=m.place(np.array([s]),np.array([d]))[0]; _,t=m.frame(np.array([s])); a0=math.atan2(h['X'][1],h['X'][0]); ang=math.atan2(t[0,1],t[0,0])+math.radians(turn)-a0; R=np.array([[math.cos(ang),-math.sin(ang)],[math.sin(ang),math.cos(ang)]]); mid=corners(h).mean(0); s_,d_,_=m.at(mid[None]); z=float(m.height(s,np.sign(d)*(m.WD-.5)))-float(m.height(s_,np.clip(d_,-m.WD,m.WD))[0]); q=put(h,p+R@(np.array(h['o'])-mid),ang,z,f'{like}@f{i}')
        if free(q,22.): out.append(q); have.append(corners(q,.6))
    json.dump(out,open(B+'clones.json','w'),indent=0); return out
if __name__=='__main__':
    c,B=sys.argv[1:3]; B+='/'; r=clones(c,B); m,BR=load(c,B); print('houses again',len(r),[h['name'] for h in r]); [print(b.name,'length',round(float(b.end)),'height known to',round(float(b.known)),'heights',b.z[::60].round(1)) for b in BR]
