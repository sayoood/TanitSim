"""Paints the walls and roofs of the modelled houses (blender/houses.py) only with parts of the film. A wall in the straightened film picture is half hidden by hedges, fences and cars.
What was free stays; the rest is continued from the same wall, patch by patch with the best fitting piece (after Efros and Freeman, image quilting), and windows are copies of windows of the house.
python dress.py <folder with tex/, houses.json, dress.json> [names]   -> full/<house>-<part>.png
dress.json: {"L1-near": {film:[[u0,v0,u1,v1],..] where film pixels stay (metres from the corner and from the top), hide:[..], src:[..] or "L4-roofnear:u0,v0,u1,v1" plain wall to continue,
 copy:[["part:u0,v0,u1,v1" or [..], [u,v],..],..], pull:[[u0,v0,u1,v1,v2],..] rows continued down to v2, base: v where the wall ends, plinth:[height, darker], verge: width of the strip under the roof edge that is not taken,
 panels: [least, largest distance of the joints in metres] for a wall of straight panels: hidden parts continue the measured joints in the colour of the wall around them, instead of patches}}"""
import sys, os, json, math, zlib, numpy as np, cv2
from concurrent.futures import ThreadPoolExecutor
DOT=.02
px=lambda v: int(round(v/DOT))
def blank(k):
    """a wall or roof that no picture of the film shows: same size as tex.py would give it, nothing known"""
    n,part=k.split('-'); h=HS[n]; t=math.tan(math.radians(h['tilt'])); c=math.cos(math.radians(h['tilt'])); hip=h.get('roof')=='hip'; ry=h['ridge']=='y'; ov=h.get('over',.5); L,D,g=h['Lx'],h['Ly'],h['ground']
    w,v=dict(near=(D,h['eaves']-g+(0 if hip or ry else D/2*t)),street=(L,h['eaves']-g+(L/2*t if ry and not hip else 0)),roofnear=(D+2*ov,L/2/c+ov),roofstreet=(L+2*ov,D/2/c+ov))[part]; return np.zeros((int(v/DOT),int(w/DOT),4),np.uint8)
def read(k): a=cv2.imread(f'{B}tex/{k}.png',-1) if os.path.exists(f'{B}tex/{k}.png') else blank(k); return a[...,:3].astype(np.float32),a[...,3]
def box(m,r,v=True): m[max(0,px(r[1])):max(0,px(r[3])),max(0,px(r[0])):max(0,px(r[2]))]=v
def piece(ref,own):
    """film piece 'part:u0,v0,u1,v1' (part of any house) or [u0,v0,u1,v1] of this wall"""
    if isinstance(ref,str): k,r=ref.split(':'); r=[float(v) for v in r.split(',')]; a,_=read(k)
    else: a,r=own,ref
    return a[max(0,px(r[1])):px(r[3]),max(0,px(r[0])):px(r[2])]
def even(a,known,roof,want=None):
    """slow changes of brightness (reflections, two pictures side by side) go, what is fine stays"""
    L=cv2.cvtColor(np.clip(a,0,255).astype(np.uint8),cv2.COLOR_BGR2LAB).astype(np.float32); q=known
    if q.sum()<500: return a,np.median(a.reshape(-1,3),0)
    mid=np.median(L[q],0); like=q&((np.abs(L[...,1:]-mid[1:]).max(-1)<(14 if roof else 9)))&(np.abs(L[...,0]-mid[0])<(90 if roof else 45)); w=like.astype(np.float32); s=(45,70) if roof else (22,22); g=lambda v: cv2.GaussianBlur(v,(0,0),s[0],sigmaY=s[1],borderType=cv2.BORDER_REPLICATE); n=g(w); loc=np.stack([g(a[...,k]*w) for k in range(3)],-1)/np.maximum(n,1e-4)[...,None]; tone=np.median(a[like],0) if like.any() else np.median(a[q],0); tone=tone if want is None else want; f=np.clip(tone/np.maximum(loc,8),.6,1.7); t=np.clip(n*4,0,1)[...,None]*(.8 if roof else .9); return a*(1+(f-1)*t),tone
def quilt(a,known,src,seed,block=46,lap=14,pick=1.12):
    """fills what is not known with pieces of src; every piece fits to what already lies around it"""
    h,w=known.shape; out=a.copy(); done=known.copy(); rng=np.random.default_rng(seed); sh,sw=src.shape[:2]; block=min(block,sh-2,sw-2); lap=min(lap,block//3); step=block-lap; f=src.astype(np.float32); flat=cv2.GaussianBlur(f,(0,0),1.)
    if done.all(): return out
    todo=[(y,x) for y in range(-lap,h,step) for x in range(-lap,w,step)]; dist=cv2.distanceTransform((~done).astype(np.uint8),cv2.DIST_L2,5); mid=lambda y,x: dist[np.clip(y+block//2,0,h-1),np.clip(x+block//2,0,w-1)]; todo.sort(key=lambda q: (round(mid(*q)/step),q)) if done.any() else None
    for y,x in todo:
        y0,x0,y1,x1=max(y,0),max(x,0),min(y+block,h),min(x+block,w)
        if y1-y0<3 or x1-x0<3 or done[y0:y1,x0:x1].all(): continue
        m=done[y0:y1,x0:x1]; bh,bw=y1-y0,x1-x0
        if m.sum()>30:
            t=cv2.GaussianBlur(out[y0:y1,x0:x1],(0,0),1.)*m[...,None]; k=np.repeat(m[...,None].astype(np.float32),3,2); c=cv2.matchTemplate(flat,t.astype(np.float32),cv2.TM_SQDIFF,mask=k); c=np.nan_to_num(c,nan=1e18,posinf=1e18)/m.sum(); lo=c.min(); ys,xs=np.nonzero(c<=lo*pick+1e-3); j=rng.integers(len(ys)); sy,sx=ys[j],xs[j]
        else: sy,sx=rng.integers(0,sh-bh+1),rng.integers(0,sw-bw+1)
        p=f[sy:sy+bh,sx:sx+bw]
        if m.any():
            # cut along the way of least difference, with a soft edge of two pixels
            e=((p-out[y0:y1,x0:x1])**2).sum(-1); d=cv2.distanceTransform(np.pad(m.astype(np.uint8),1,constant_values=0)[1:-1,1:-1],cv2.DIST_L2,5); al=np.clip(1-d/max(lap,1),0,1); g=np.where(m,al*al*(3-2*al),1.); s=np.clip((g-.5)*3+.5-.25*np.clip(e/(e.mean()+1)-1,-1,1)*m,0,1); s=np.where(m,cv2.GaussianBlur(s.astype(np.float32),(0,0),1.2),1.)[...,None]
        else: s=1.
        out[y0:y1,x0:x1]=out[y0:y1,x0:x1]*(1-s)+p*s; done[y0:y1,x0:x1]=True
    return out
def panels(a,known,tone,lo,hi,seed):
    """a wall of straight panels: distance, slope and look of the joints are measured where the wall is free, and drawn on where it was hidden"""
    H,W=known.shape; v,u=np.mgrid[0:H,0:W].astype(np.float32)
    if known.mean()<.02:   # no picture shows this wall: straight joints at the given distance
        e=np.abs((v+.5)%(lo/DOT)-lo/DOT/2); soft_=cv2.GaussianBlur(np.random.default_rng(seed).normal(0,1,(H,W)).astype(np.float32),(0,0),60); soft_/=soft_.std(); return np.ones((H,W,3),np.float32)*tone*(1-.13*np.exp(-(e/1.3)**2)+.012*soft_)[...,None]
    like=known&(np.abs(a-cv2.GaussianBlur(a,(0,0),6)).max(-1)<40)&(np.abs(a/np.maximum(a.sum(-1,keepdims=True),1)-tone/tone.sum()).max(-1)<.03)&(np.abs(a.mean(-1)/tone.mean()-1)<.22); like=cv2.erode(like.astype(np.uint8),np.ones((3,9)))>0
    g=lambda x,s: cv2.GaussianBlur(x,(0,0),s,borderType=cv2.BORDER_REPLICATE); w=like.astype(np.float32); n=g(w,12); fine=a.mean(-1)-g(a.mean(-1)*w,12)/np.maximum(n,1e-3); y,x=np.nonzero(like&(n>.5)); rng=np.random.default_rng(seed); j=rng.choice(len(y),min(len(y),400000),False); y,x=y[j].astype(np.float32),x[j].astype(np.float32); f=np.clip(fine[y.astype(int),x.astype(int)],-30,30)
    def score(p,s,B=24): b=((y-s*x)/p%1*B).astype(int); c=np.bincount(b,minlength=B); m=np.bincount(b,f,B)/np.maximum(c,1); return float((m*m*c).sum()/c.sum())
    best=max(((score(p,s),p,s) for p in np.arange(lo/DOT,hi/DOT,.12) for s in np.arange(-.02,.0201,.002))); best=max(((score(p,s),p,s) for p in best[1]+np.arange(-.12,.121,.01) for s in best[2]+np.arange(-.002,.0021,.0004)))
    _,p,s=best; B=int(p*2); move=np.zeros((H,W),np.float32); Fx=f; yi,xi=y.astype(int),x.astype(int); fold=lambda e: np.array([np.median(Fx[e==i]) if (e==i).sum()>20 else 0 for i in range(B)])
    # the lines bend a little along the wall: in every piece of 3 x 2 m their place is found again, against the look of a joint
    for turn in range(4):
        b=((y-s*x-move[yi,xi])/p%1*B).astype(int); prof=fold(b); prof=prof-prof.mean(); bx,by=int(3/DOT),int(2/DOT); nx,ny=W//bx+1,H//by+1; cell=(yi//by)*nx+xi//bx; M_=np.zeros((ny,nx),np.float32); G_=np.zeros((ny,nx),np.float32)
        for c in np.unique(cell):
            q=cell==c
            if q.sum()<900: continue
            n_=np.maximum(np.bincount(b[q],minlength=B),1); m_=np.bincount(b[q],Fx[q],B)/n_; k_=np.arange(-B//4,B//4+1); v_=[float((np.roll(prof,int(e))*m_).sum()) for e in k_]; j_=int(np.argmax(v_)); M_[c//nx,c%nx]=k_[j_]*p/B; G_[c//nx,c%nx]=max(v_[j_],0)
        up=lambda e: cv2.resize(e,(nx*bx,ny*by),interpolation=cv2.INTER_LINEAR)[:H,:W]; sm=lambda e: cv2.GaussianBlur(e,(0,0),.8,borderType=cv2.BORDER_REPLICATE)+.02*cv2.GaussianBlur(e,(0,0),4,borderType=cv2.BORDER_REPLICATE); move=move+up(sm(M_*G_)/np.maximum(sm(G_),1e-6))
    b=((y-s*x-move[yi,xi])/p%1*B).astype(int); prof=np.array([np.median(f[b==i]) if (b==i).sum()>20 else 0 for i in range(B)]); ph=(v-s*u-move)/p%1*B; i0=np.floor(ph).astype(int)%B; fr=ph-np.floor(ph); line=prof[i0]*(1-fr)+prof[(i0+1)%B]*fr
    out=np.zeros_like(a); rest=np.ones((H,W,1),np.float32)
    for sg in (25,60,150,400): n_=g(w,sg); q=np.stack([g(a[...,k]*w,sg) for k in range(3)],-1)/np.maximum(n_,1e-6)[...,None]; t=np.clip(n_/.06,0,1)[...,None]*rest; out+=q*t; rest=rest-t
    out+=tone*rest; grain=g(rng.normal(0,1,(H,W)).astype(np.float32),.9); grain*=np.std(fine[like&(np.abs(fine)<10)])*.3/grain.std(); print('  panels: joints every',round(p*DOT,3),'m, slope',round(s,4),'depth',round(float(np.ptp(prof)),1)); full=out+(line+grain)[...,None]*(tone/tone.mean())
    soft=g(cv2.erode(known.astype(np.uint8),np.ones((9,9)),borderValue=1).astype(np.float32),2.)[...,None]; return full*(1-soft)+a*soft
def paint(k):
    n,part=k.split('-'); h=HS[n]; roof=part.startswith('roof'); q=DR.get(k,{})
    if not os.path.exists(f'{B}tex/{k}.png') and not isinstance(q.get('src'),str): return   # never seen and nothing named to take its place
    a,al=read(k); H,W=al.shape; seen=al==255; v,u=np.mgrid[0:H,0:W]; seed=zlib.crc32(k.encode())
    known=np.zeros((H,W),bool)
    for r in q.get('film',[] if 'src' in q else [[0,0,99,99]]): box(known,r)
    known&=seen if not q.get('all') else al>0
    for r in q.get('hide',[]): box(known,r,False)
    slope=math.tan(math.radians(h['tilt'])); gable=not roof and h.get('roof')!='hip' and ((part=='street')==(h['ridge']=='y'))
    if gable: known&=v*DOT>np.abs((u+.5)*DOT-W*DOT/2)*slope+q.get('verge',.55)
    for r in q.get('force',[]): box(known,r)
    base=q.get('base',H*DOT); known&=v*DOT<base-.03
    known=cv2.morphologyEx(known.astype(np.uint8),cv2.MORPH_OPEN,np.ones((7,7)))>0; known=cv2.erode(known.astype(np.uint8),np.ones((5,5)),borderValue=1)>0; sr=q.get('src'); own=(sr if not isinstance(sr[0],list) else sr[0]) if sr and not isinstance(sr,str) else None; want=np.median(piece(own,a).reshape(-1,3),0) if own and not roof else None   # tone of the plain wall
    a,tone=even(a,known,roof,want) if q.get('even',1) else (a,want if want is not None else np.median(a[known],0) if known.any() else np.zeros(3))
    sr=q.get('src'); S=[]
    for r in ([sr] if isinstance(sr,str) or (sr and not isinstance(sr[0],list)) else sr or []):
        p=piece(r,a).copy()
        if isinstance(r,str): p,_=even(p,np.ones(p.shape[:2],bool),roof); 
        S.append(p)
    if not S: raise SystemExit(k+': src is missing')
    p=max(S,key=lambda s: s.shape[0]*s.shape[1])
    if not known.any(): tone=np.median(p.reshape(-1,3),0)
    if q.get('tint'): tone=np.median(piece(q['tint'],read(k)[0]).reshape(-1,3),0)
    if q.get('tone'): tone=np.array(q['tone'][::-1],np.float32)
    if not roof: p=p-cv2.GaussianBlur(p,(0,0),9)+np.median(p.reshape(-1,3),0)   # only what is fine: slow changes would show as a pattern
    if not roof or q.get('tint') or q.get('tone'): p=p*(tone/np.maximum(np.median(p.reshape(-1,3),0),5))
    out=panels(a,known,np.asarray(tone,np.float32),*q['panels'],seed) if q.get('panels') else quilt(a,known,p,seed,block=q.get('block',60 if roof else 40),lap=q.get('lap',20 if roof else 14),pick=1.05 if roof else 1.3)
    for u0,v0,u1,v1,b0,b1 in q.get('pull',[]):
        s=out[px(v0):px(v1),px(u0):px(u1)]; m=min(px(b1),H)-px(b0); s=np.vstack([s,s[::-1]]); s=np.vstack([s]*(m//len(s)+1))[:m]; out[px(b0):px(b0)+m,px(u0):px(u1)]=s
    for ref,*to in q.get('copy',[]):
        c=piece(ref,out if not isinstance(ref,str) else None).copy(); ch,cw=c.shape[:2]
        for t in to:
            t=dict(zip(('u','v','flip','scale'),t+[0,1][len(t)-2:])) if not isinstance(t,dict) else t; d=c[:,::-1] if t.get('flip') else c; sc=t.get('scale',1); d=cv2.resize(d,None,fx=sc,fy=sc,interpolation=cv2.INTER_AREA if sc<1 else cv2.INTER_CUBIC) if sc!=1 else d; y,x=px(t['v']),px(t['u']); hh,ww=min(d.shape[0],H-y),min(d.shape[1],W-x)
            if hh<4 or ww<4: continue
            d=d[:hh,:ww]; ring=np.ones((hh,ww),bool); ring[3:-3,3:-3]=False; soft=np.ones((hh,ww),np.float32); soft[[0,-1]]=0; soft[:,[0,-1]]=0; soft=cv2.GaussianBlur(soft,(0,0),1.5,borderType=cv2.BORDER_CONSTANT)[...,None]; g=np.clip(np.median(out[y:y+hh,x:x+ww][ring],0)/np.maximum(np.median(d[ring],0),8),.75,1.35) if t.get('fit',True) else 1; out[y:y+hh,x:x+ww]=out[y:y+hh,x:x+ww]*(1-soft)+d*g*soft
    if not roof:
        # plinth, dirt above the ground, shade below the roof
        z=(base-v*DOT); ph,dk=q.get('plinth',[0,1.]); out=out*(1-.22*np.clip(-z/.25,0,1)[...,None]) if 'plinth' not in q else out   # below the film the wall simply goes on, a little darker 
        if ph>0 and not q.get('ownplinth'): m=np.clip((ph-z)/.02,0,1)[...,None]; grey=out.mean(-1,keepdims=True); low=(grey*.75+out*.25)*dk if not q.get('rgb') else np.array(q['rgb'][::-1],np.float32)*grey/max(float(np.median(grey)),5)*dk; out=out*(1-m)+low*m
        out*=(1-.10*np.clip(1-z/1.2,0,1)**2)[...,None]; e=(v*DOT-(np.abs((u+.5)*DOT-W*DOT/2)*slope if gable else 0)); out*=(1-.28*np.clip(1-e/.45,0,1)**1.5)[...,None]
    alpha=np.where(gable&(v*DOT<np.abs((u+.5)*DOT-W*DOT/2)*slope-.05),0,255).astype(np.uint8); cv2.imwrite(f'{B}full/{k}.png',np.dstack([np.clip(out,0,255).astype(np.uint8),alpha])); print(k,'from the film',round(float(known.mean()),2),flush=True)
if __name__=='__main__':
    B=sys.argv[1]+'/'; HS={h['name']:h for h in json.load(open(B+'houses.json'))}; DR=json.load(open(B+'dress.json')); names=sys.argv[2].split(',') if len(sys.argv)>2 else list(HS); os.makedirs(B+'full',exist_ok=True)
    with ThreadPoolExecutor(8) as ex: list(ex.map(paint,[k for k in DR if k.split('-')[0] in names]))
