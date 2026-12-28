"""Where does a parked car really stand, and how is it turned? The box from the outlines alone (objects.py) can be metres off along the line of sight and some 30 degrees turned.
Here place, angle and height of every parked vehicle are fitted together: a simple car shape (body and cabin) must cover the outline of the car in up to twelve film pictures from different places
(what stands in front of it does not count), and the points of the trained world that lie inside the outline must lie on its surface.
python parkfit.py <clip> <world> <out.json> [sheet.jpg]     {id: {x, y, yaw, up, cover before and now}}; the direction of the nose is decided by eye (common.py: REVIEW nose)
python parkfit.py <clip> hubs <that json>     where wheel hubs were read from near pictures (hubs.json), place and angle follow from them together with the outline fit
python parkfit.py <clip> write <that json>     takes the places of the cars named in REVIEW nose into objects.json (the old list stays as objects-boxes.json); then cut.py, pack.py, scene.py, net.mjs, sides.py, ends.py"""
import os; os.environ['OPENBLAS_NUM_THREADS']=os.environ['OMP_NUM_THREADS']='1'
import sys, json, math, numpy as np, cv2
from concurrent.futures import ProcessPoolExecutor
from scipy.optimize import minimize
from common import *
c,world,outf=sys.argv[1:4]; assert c in REVIEW; sheet=sys.argv[4] if len(sys.argv)>4 else None; D=WORK+c+'/'
def load():
    z=np.load(D+'scene.npz'); return z,np.load(D+'ground.npz'),np.load(outf+'.npy')
def boxes(L,Wd,Hh):
    """body and cabin of a car, along, across, up; the cabin sits in the middle, so the shape fits both directions of the nose"""
    b=[(u*L/2,v*Wd/2,h) for u in(-1,1) for v in(-1,1) for h in(.14,.52*Hh)]+[(u*(L/2-.12),v*(Wd/2-.05),.6*Hh) for u in(-1,1) for v in(-1,1)]; k=[(u*L*.36,v*Wd*.46,.6*Hh) for u in(-1,1) for v in(-1,1)]+[(u*L*.2,v*Wd*.36,Hh) for u in(-1,1) for v in(-1,1)]; return np.array(b),np.array(k)
def one(q):
    z,g,P=load(); K,R,t,k,C=z['keys'],z['R'],z['t'],z['K'],z['C']; S=float(g['step']); Hg=g['height'].astype(np.float32); cv2.setNumThreads(1)
    gz=lambda x,y: float(cv2.remap(Hg,np.float32([[(x-g['x0'])/S]]),np.float32([[(y-g['y0'])/S]]),cv2.INTER_LINEAR,borderMode=cv2.BORDER_REPLICATE)[0,0])
    p0=np.array(q['xy'][0]); a0=REVIEW[c].get('nose',{}).get(q['id'],q['yaw'][0]); L,Wd,Hh=REVIEW[c]['size'].get(q['id'],q['size']); up0=float(q.get('up',[0])[0]); V=[i for i in range(len(K)) if q['first']<=K[i]<=q['last']]; M=[]
    for i in V[::max(1,len(V)//40)]:
        lab=label(c,K[i])[::2,::2]; m=lab==q['id']; n=int(m.sum())
        if n>120: M.append((n,i,m,(lab>0)&~m))
    if len(M)<2: return q['id'],None
    M=sorted(M,key=lambda v:-v[0])[:24]; M=sorted(M,key=lambda v:v[1]); M=M[::max(1,len(M)//12)][:12]; view=[]
    for n,i,m,o in M:
        ys,xs=np.nonzero(m); e=int(max(24,.6*max(np.ptp(xs),np.ptp(ys)))); x0,x1,y0,y1=max(0,xs.min()-e),min(960,xs.max()+e),max(0,ys.min()-e),min(540,ys.max()+e); f=min(1.,220/max(x1-x0,y1-y0)); w,h=int((x1-x0)*f),int((y1-y0)*f); r=lambda v: cv2.resize(v[y0:y1,x0:x1].astype(np.uint8),(w,h),interpolation=cv2.INTER_AREA if f<1 else cv2.INTER_NEAREST)>0; view.append((i,m,x0,y0,f,w,h,r(m),r(o)))
    B,Cb=boxes(L,Wd,Hh)
    def place(v): x,y,a,u=v; return x,y,a,gz(x,y)+u
    def draw(v,w_):
        x,y,a,b=place(v); i,_,x0,y0,f,w,h,m,o=w_; im=np.zeros((h,w),np.uint8); ca,sa=math.cos(a),math.sin(a)
        for Q in (B,Cb):
            X=np.c_[x+Q[:,0]*ca-Q[:,1]*sa,y+Q[:,0]*sa+Q[:,1]*ca,b+Q[:,2]]@R[i].T+t[i]
            if X[:,2].min()<.6: return None
            uv=np.c_[(X[:,0]/X[:,2]*k[0,0]+W/2)/2-x0,(X[:,1]/X[:,2]*k[1,1]+H/2)/2-y0]*f; cv2.fillConvexPoly(im,cv2.convexHull(uv.clip(-4000,4000).astype(np.float32)).round().astype(np.int32),1)
        return im>0
    def cover(v):
        r=[]
        for w_ in view:
            d=draw(v,w_)
            if d is None: r.append(0); continue
            m,free=w_[7],~w_[8]; r.append((d&m).sum()/max(1,((d&free)|m).sum()))
        return float(np.mean(r))
    d=np.hypot(*(P[:,:2]-p0).T); near=P[d<7.5]; hit=np.zeros(len(near)); seen=np.zeros(len(near))
    for i,m,*_ in view:
        x=near@R[i].T+t[i]; u=((x[:,0]/x[:,2]*k[0,0]+W/2)/2).astype(int); v=((x[:,1]/x[:,2]*k[1,1]+H/2)/2).astype(int); see=(x[:,2]>.5)&(u>=0)&(u<960)&(v>=0)&(v<540); seen+=see; hit[see]+=m[v[see],u[see]]
    own=near[(seen>=max(2,len(view)*.4))&(hit/np.maximum(seen,1)>.7)]
    def surface(v):
        if len(own)<60: return 0
        x,y,a,b=place(v); e=own-[x,y,b]; f=e[:,0]*math.cos(a)+e[:,1]*math.sin(a); l=-e[:,0]*math.sin(a)+e[:,1]*math.cos(a); j=(e[:,2]>.2)&(e[:,2]<.55*Hh)
        if j.sum()<40: return 0
        x_,y_=np.abs(f[j])-L/2,np.abs(l[j])-Wd/2; out=np.hypot(np.maximum(x_,0),np.maximum(y_,0)); dist=np.where(out>0,out,-np.maximum(x_,y_)); return float(np.exp(-(dist/.22)**2).mean())
    n_=int(np.hypot(*(C[:,:2]-p0).T).argmin()); w_=C[min(n_+15,len(C)-1),:2]-C[max(n_-15,0),:2]; road=math.atan2(w_[1],w_[0])   # most cars stand along or across the street
    cost=lambda v: -(cover(v)+.45*surface(v))+.15*abs(v[3]-up0)+.6*max(0,abs(v[3])-.7)+.07*abs(math.sin(2*(v[2]-road)))+(.5*max(0,abs(math.remainder(v[2]-a0,2*math.pi))-.6) if q['id'] in REVIEW[c].get('nose',{}) else 0)
    rs=np.random.RandomState(q['id']); starts=[np.array([*p0,q['yaw'][0],up0]),np.array([*p0,a0,up0])]; cam=C[[w_[0] for w_ in view]].mean(0)[:2]-p0; ray=cam/np.hypot(*cam); T=[]
    for n in range(420): T.append(np.array([*(p0+ray*rs.uniform(-3.5,4.5)+np.array([-ray[1],ray[0]])*rs.normal(0,.7)),[a0+rs.normal(0,.25),rs.uniform(-1.57,1.57)+a0,road+rs.normal(0,.08)][n%3],up0]))
    T=sorted(T,key=cost)[:4]+starts; best=min((minimize(cost,v,method='Nelder-Mead',options=dict(maxiter=260,initial_simplex=np.array([v]+[v+np.eye(4)[j]*[.35,.35,.12,.08][j] for j in range(4)]),xatol=.004,fatol=2e-4)) for v in T),key=lambda r:r.fun); v=best.x; s=starts[0]
    im=[]
    for w_ in (view[-1],view[len(view)//2]):
        i,m,x0,y0,f,w,h,*_=w_; pic=cv2.imread(f'{D}u/{K[i]:05d}.jpg'); pic=cv2.resize(pic,(960,540),interpolation=cv2.INTER_AREA)[y0:y0+int(h/f),x0:x0+int(w/f)]; pic=cv2.resize(pic,(w,h))
        for st,cl in ((s,(60,60,255)),(v,(60,255,60))):
            e=draw(st,w_)
            if e is not None: cv2.drawContours(pic,cv2.findContours(e.astype(np.uint8),cv2.RETR_EXTERNAL,cv2.CHAIN_APPROX_NONE)[0],-1,cl,1)
        a=np.zeros((230,300,3),np.uint8); a[:min(230,h),:min(300,w)]=pic[:230,:300]; im.append(a)
    im=np.hstack(im); cv2.putText(im,f"{q['id']} {cover(s):.2f} > {cover(v):.2f}",(5,224),0,.55,(255,255,255),1)
    return q['id'],dict(kind=q['kind'],x=round(float(v[0]),3),y=round(float(v[1]),3),yaw=round(float(v[2]),4),up=round(float(v[3]),3),pictures=len(view),cover=[round(cover(s),3),round(cover(v),3)],surface=[round(surface(s),3),round(surface(v),3)],moved=round(float(np.hypot(*(v[:2]-p0))),2),turned=round(math.degrees(math.remainder(v[2]-q['yaw'][0],2*math.pi)),1),street=round((math.degrees(v[2]-road)+90)%180-90,1)),im
if __name__=='__main__' and world=='hubs':
    from scipy.optimize import least_squares
    HB=json.load(open(os.path.dirname(os.path.abspath(__file__))+'/hubs.json')).get(c,{}); F=json.load(open(outf)); z=np.load(D+'scene.npz'); p=np.load(D+'pose.npz'); K=[int(k) for k in z['keys']]; R,C,k=p['R'],p['C'],z['K']; g=np.load(D+'ground.npz'); S=float(g['step']); Hg=g['height'].astype(np.float32)
    gz=lambda x,y: float(cv2.remap(Hg,np.float32([[(x-g['x0'])/S]]),np.float32([[(y-g['y0'])/S]]),cv2.INTER_LINEAR,borderMode=cv2.BORDER_REPLICATE)[0,0])
    for i,h in HB.items():
        f=F[i]; first=f.get('outline',[f['x'],f['y'],f['yaw']])
        eye=np.mean([C[K.index(int(q)),:2] for q in h['views']],0)-first[:2]; eye/=np.hypot(*eye)
        def miss(v):
            x,y,a,u,tilt=v; ca,sa=math.cos(a),math.sin(a); r=[]
            for key,two in h['views'].items():
                j=K.index(int(key))
                for s,q in zip((1,-1),two):
                    if q is None: continue
                    l,t=s*h['wheelbase']/2,h['side']*h['width']/2; X,Y=x+l*ca-t*sa,y+l*sa+t*ca; V=k@(R[j]@(np.array([X,Y,gz(X,Y)+u+tilt*l+.335])-C[j])); r+=list(V[:2]/V[2]-q)
            return np.array(r)
        # what each measurement knows: a hub is read to 1.5 px, the ground map is good to 8 cm and .02 in slope, the outline knows the place to .6 m along the line of sight and .25 m across.
        # So the hubs decide for a car that shows its side near by, and the outline for one that is far away or stands head-on
        def cost(v): d=np.array([v[0]-first[0],v[1]-first[1]]); return np.r_[miss(v)/1.5,v[3]/.08,v[4]/.02,math.remainder(v[2]-first[2],2*math.pi)/math.radians(6),d@eye/.6,(d[1]*eye[0]-d[0]*eye[1])/.25]
        best=min((least_squares(cost,[first[0]+dx,first[1]+dy,first[2],0,0],loss='soft_l1') for dx in (-1,0,1) for dy in (-1.5,0,1.5)),key=lambda q:q.cost); v=best.x
        f.update(outline=first,x=round(float(v[0]),3),y=round(float(v[1]),3),yaw=round(float(v[2]),4),up=round(float(v[3]),3),hubs=round(float(np.abs(miss(v)).mean()),2)); print(i,'from the outline fit',round(float(np.hypot(v[0]-first[0],v[1]-first[1])),2),'m, turned',round(math.degrees(v[2]-first[2]),1),'up',f['up'],'error',f['hubs'],'px, place',(f['x'],f['y'],f['yaw']))
    json.dump(F,open(outf,'w'),indent=1); sys.exit()
if __name__=='__main__' and world=='write':
    A=json.load(open(D+'objects.json')); old=D+'objects-boxes.json'; F=json.load(open(outf))
    if not os.path.exists(old): json.dump(A,open(old,'w'))
    for q in A:
        f=F.get(str(q['id']))
        if f and q['still'] and q['id'] in REVIEW[c].get('nose',{}): n=len(q['xy']); q['xy']=[[f['x'],f['y']]]*n; q['yaw']=[f['yaw']]*n; q['up']=[f['up'] if 'hubs' in f else 0.]*n; q['size']=list(REVIEW[c]['size'].get(q['id'],q['size'])); print(q['id'],'moved',f['moved'],'turned',f['turned'])
    for q in A:
        if q['id'] in REVIEW[c].get('stands',{}): x_,y_,a_,u_=REVIEW[c]['stands'][q['id']]; n=len(q['xy']); q.update(xy=[[x_,y_]]*n,yaw=[a_]*n,up=[u_]*n,size=list(REVIEW[c]['size'][q['id']]),last=max([q['last']]+[p['last'] for p in A if REVIEW[c]['same'].get(p['id'])==q['id']])); print(q['id'],'as read by eye',x_,y_,'until picture',q['last'])
    json.dump(A,open(D+'objects.json','w')); sys.exit()
if __name__=='__main__':
    only=[int(i) for i in os.environ.get('ONLY','').split(',') if i]   # ONLY=77,115: these cars again, the others stay as they are in the json
    O=[q for q in json.load(open(D+'objects.json')) if (not only or q['id'] in only) and q['still'] and q['kind']!='person' and not q.get('drop') and q['id'] not in REVIEW[c].get('ghosts',[])]; res={}; pics=[]; import torch
    s={k:v.numpy() for k,v in torch.load(D+world+'/world.pt',map_location='cpu',weights_only=False)['splats'].items() if k in('means','opacities','scales')}; ok=(s['opacities']>-.62)&(np.exp(s['scales']).max(1)<.3); xy=np.array([q['xy'][0] for q in O]); m=s['means'][ok]; m=m[np.min([np.hypot(*(m[:,:2]-v).T) for v in xy],0)<8]; np.save(outf+'.npy',m); del s
    with ProcessPoolExecutor(5) as ex:
        for r in ex.map(one,O):
            if r[1] is None: print(r[0],'never large enough'); continue
            res[r[0]]=r[1]; pics.append(r[2]); print(r[0],r[1],flush=True)
    if only: res={**json.load(open(outf)),**{str(k):v for k,v in res.items()}}
    json.dump(res,open(outf,'w'),indent=1); os.remove(outf+'.npy')
    if sheet: pics+=[np.zeros_like(pics[0])]*(-len(pics)%3); cv2.imwrite(sheet,np.vstack([np.hstack(pics[i:i+3]) for i in range(0,len(pics),3)]),[1,88])
