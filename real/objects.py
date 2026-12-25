"""Vehicles and people in metres: size, path and direction of every tracked road user, all fitted together on the graphics card.
Measured are the edges of the outline boxes (an edge cut by the picture border or the bonnet does not count) and the distance from the depth pictures.
Known are the road surface, usual sizes, and physics: limited acceleration, and a moving vehicle drives where it points. Parked or moving is decided by which
of the two explains the pictures better.   python objects.py <clip> [cuda|cpu] [name=objects]  ->  <work>/<clip>/<name>.json, <name>.jpg"""
import sys, json, math, time, numpy as np, torch, cv2, torch.nn.functional as F
from concurrent.futures import ThreadPoolExecutor
from common import *
c=sys.argv[1]; D=WORK+c+'/'; z=np.load(D+'scene.npz'); g=np.load(D+'ground.npz'); K=[int(k) for k in z['keys']]; n=len(K); T=json.load(open(D+'tracks.json')); R,t,C,Km,tk=z['R'],z['t'],z['C'],z['K'],z['time']; f=Km[0,0]; Hg=g['height']; S=float(g['step']); ho=cv2.imread(D+'uhood.png',0)>0; top=500+np.argmax(ho[500:],0); dev='cuda' if len(sys.argv)<3 else sys.argv[2]; NAME=sys.argv[3] if len(sys.argv)>3 else 'objects'
SIZE=dict(car=(4.4,1.82,1.5),van=(5.1,1.98,2.0),truck=(7.5,2.45,3.1),bus=(11.5,2.55,3.1),bike=(1.75,.6,1.65),motorbike=(2.1,.75,1.5),person=(.5,.55,1.72)); TIGHT=dict(car=(.08,.05,.07),van=(.09,.05,.12),truck=(.3,.06,.18),bus=(.15,.03,.05),bike=(.08,.15,.08),motorbike=(.08,.15,.1),person=(.2,.15,.06))
def gz(x,y): i=np.clip((np.asarray(x)-g['x0'])/S,0,Hg.shape[1]-1.001); j=np.clip((np.asarray(y)-g['y0'])/S,0,Hg.shape[0]-1.001); a,b=np.floor(i).astype(int),np.floor(j).astype(int); u,v=i-a,j-b; return Hg[b,a]*(1-u)*(1-v)+Hg[b,a+1]*u*(1-v)+Hg[b+1,a]*(1-u)*v+Hg[b+1,a+1]*u*v
# how well the height of the ground is known: 3 cm on the measured road, less and less beyond it (there the usual size of a road user decides its distance)
from scipy.ndimage import distance_transform_edt
UN=np.minimum(.03+.07*distance_transform_edt(~g['mask'])*S,1.6).astype(np.float32)
def unsure(x,y): return UN[np.clip(((np.asarray(y)-g['y0'])/S).astype(int),0,UN.shape[0]-1),np.clip(((np.asarray(x)-g['x0'])/S).astype(int),0,UN.shape[1]-1)]
# ---- outlines: box, which edges are real, median distance
def look(i):
    lab=label(c,K[i]); d=np.load(f'{D}depth/{K[i]:05d}.npz')['depth'].astype(np.float32); d=cv2.resize(d,(W//2,H//2),interpolation=cv2.INTER_NEAREST); r=[]
    for q in np.unique(lab):
        if not q: continue
        m=(lab==q).astype(np.uint8); _,_,st,_=cv2.connectedComponentsWithStats(m); big=st[1:,4].max(); keep=[s for s in st[1:] if s[4]>.12*big]; x0=min(s[0] for s in keep); y0=min(s[1] for s in keep); x1=max(s[0]+s[2] for s in keep); y1=max(s[1]+s[3] for s in keep); a=int(m.sum())
        if a<60: continue
        # an edge that touches another outline may be hidden behind it
        by=[]
        def hid(ys,xs):
            p=lab[np.clip(ys,0,H-1),np.clip(xs,0,W-1)]; o=(p>0)&(p!=q); by.extend(p[o].tolist() if o.sum()>=4 else []); return o.mean()>.3
        yy=np.arange(y0+(y1-y0)//5,y1-(y1-y0)//6+1); xx=np.arange(x0,x1); e=[x0>4 and not hid(yy,np.full(len(yy),x0-5)),y0>4,x1<W-5 and not hid(yy,np.full(len(yy),x1+4)),y1<top[min(max((x0+x1)//2,0),W-1)]-3 and y1<H-3 and not hid(np.full(len(xx),y1+4),xx)]; ds=d[m[::2,::2][:H//2,:W//2]>0]; r.append((int(q),[x0,y0,x1,y1],e,a,float(np.median(ds)) if len(ds) else 0.,sorted(set(by))))
    return r
with ThreadPoolExecutor(12) as ex: L=list(ex.map(look,range(n)))
ids=sorted({r[0] for q in L for r in q}); ids=[q for q in ids if q not in FIXED[c] and q not in REVIEW[c].get('skip',[]) and T.get(str(q),{}).get('kind') and sum(r[0]==q for l in L for r in l)>=4]; B=len(ids); pos={q:j for j,q in enumerate(ids)}; Y=np.zeros((B,n,4)); E=np.zeros((B,n,4),bool); A=np.zeros((B,n)); Dm=np.zeros((B,n)); COVER=[]
for i,l in enumerate(L):
    low={q[0]:q[1][3] for q in l}
    for q,b,e,a,d,by in l:
        if q in pos: j=pos[q]; Y[j,i]=b; E[j,i]=e; A[j,i]=a; Dm[j,i]=d; COVER+=[(pos[h],j,i) for h in by if h in pos and low[h]>b[3]+2] # the one that stands lower in the picture is nearer
on=A>0; RV=REVIEW[c]; kind=[RV['kind'].get(q,T[str(q)]['kind']) for q in ids]; SZ=[RV['size'].get(q) for q in ids]; print(B,'road users',flush=True)
# ---- first guess of the distance in every picture: foot point on the road, height, depth picture, each with its own accuracy
hc=float(g['camera']); P0=np.zeros((B,n,2)); s0=np.full((B,n),1e6); PM=P0.copy(); sM=s0.copy()  # PM, sM: without the depth pictures, which believe that everything stands still
for j in range(B):
    hs=[]
    for turnr in range(2):
        for i in np.flatnonzero(on[j]):
            x0,y0,x1,y1=Y[j,i]; u=(x0+x1)/2; M=[]; hk=(SZ[j] or SIZE[kind[j]])[2]
            if E[j,i,3]:
                d=R[i].T@np.array([(u-W/2)/f,(y1-H/2)/f,1.]); s=np.arange(2,160,.25); Q=C[i]+d*s[:,None]; k=np.flatnonzero(Q[:,2]-gz(Q[:,0],Q[:,1])<0)
                if len(k) and k[0]>0: M.append((s[k[0]],max(.4,s[k[0]]**2/(hc*f)*2.5)+s[k[0]]*float(unsure(Q[k[0],0],Q[k[0],1]))/hc))
            if E[j,i,1] and E[j,i,3] and turnr: s=f*hk/max(4,y1-y0); M.append((s,max(.5,s*((.02 if SZ[j] else .09)+2/max(4,y1-y0)))))
            r=R[i].T@np.array([(u-W/2)/f,0,1.])
            if M and turnr: w=np.array([1/m[1]**2 for m in M]); s=(np.array([m[0] for m in M])*w).sum()/w.sum(); PM[j,i]=C[i,:2]+r[:2]*(s+SIZE[kind[j]][0]*.35); sM[j,i]=1/math.sqrt(w.sum())
            if Dm[j,i]>1: M.append((Dm[j,i],max(.6,Dm[j,i]*.13)))
            if not M: continue
            w=np.array([1/m[1]**2 for m in M]); s=(np.array([m[0] for m in M])*w).sum()/w.sum()
            if not turnr: hs.append((s,(y1-y0)/f*s if E[j,i,1] and E[j,i,3] else np.nan)); continue
            L0=SIZE[kind[j]][0]*.35; P0[j,i]=C[i,:2]+r[:2]*(s+L0); s0[j,i]=1/math.sqrt(w.sum())
        if not turnr and kind[j] in('car','truck') and len(hs) and ids[j] not in RV['kind'] and not SZ[j]:
            hv=np.array([h for s,h in sorted(hs) if np.isfinite(h)][:12]); hm=float(np.median(hv)) if len(hv) else 1.5; kind[j]='truck' if hm>2.6 else 'van' if hm>1.95 else 'car'
def smooth(p,s,acc=1.2):
    """path with small accelerations through uncertain points"""
    k=np.flatnonzero(s<1e5); a=k[0]; b=k[-1]+1; m=b-a; tt=tk[a:b]; wt=np.where(s[a:b]<1e5,1/s[a:b]**2,0); M=np.diag(wt)
    if m>2:
        G=np.zeros((m-2,m))
        for i in range(m-2): d0,d1=tt[i+1]-tt[i],tt[i+2]-tt[i+1]; q=(d0+d1)/2; G[i,i:i+3]=[1/d0/q,-(1/d0+1/d1)/q,1/d1/q]
        M=M+G.T@G*(np.median(np.diff(tt))/acc**2)*2
    return a,b,np.linalg.solve(M+np.eye(m)*1e-9,wt[:,None]*p[a:b]+1e-9*p[a:b])
XY=np.zeros((B,n,2)); span=np.zeros((B,n),bool)
for j in range(B):
    if (sM[j]<1e5).sum()<4: PM[j],sM[j]=P0[j],s0[j]
    a,b,x=smooth(PM[j],sM[j]); e=np.linalg.norm(x-PM[j,a:b],axis=1)/sM[j,a:b]; q=sM[j].copy(); q[a:b]=np.where(e>3.5,1e6,q[a:b]);
    if (q<1e5).sum()>=3: a2,b2,x2=smooth(PM[j],q); full=np.zeros((n,2)); full[a:b]=x; full[a2:b2]=x2; x=full[a:b]
    XY[j,a:b]=x; span[j,a:b]=True; XY[j,:a]=x[0]; XY[j,b:]=x[-1]
    # pictures before and after, in which only a part is visible: the movement goes on, and the rule for smooth movement counts there too
    k=np.flatnonzero(on[j]); m=min(6,b-a-1)
    if m>0:
        va,vb=(x[m]-x[0])/(tk[a+m]-tk[a]),(x[-1]-x[-1-m])/(tk[b-1]-tk[b-1-m])
        for i in range(k[0],a): XY[j,i]=x[0]+va*(tk[i]-tk[a]); span[j,i]=True
        for i in range(b,k[-1]+1): XY[j,i]=x[-1]+vb*(tk[i]-tk[b-1]); span[j,i]=True
# ---- joint fit; hypotheses: 0-3 parked with four start directions, 4 moving
to=lambda a: torch.tensor(np.asarray(a),dtype=torch.float32,device=dev); HY=5; Rt,tt_=to(R),to(t); Yt=to(Y); Et=to(E&on[...,None]); size0=to([[*(s or SIZE[k])] for k,s in zip(kind,SZ)]); tol=to([[*(((.06,.02,.02) if kind[j]=='truck' else (.015,.015,.02)) if SZ[j] else TIGHT[kind[j]])] for j in range(B)]); Ct=to(C); sp=torch.tensor(span,device=dev); dt=to(np.diff(tk)); hgt=torch.tensor(Hg,device=dev)[None,None]; unk=torch.tensor(UN,device=dev)[None,None]; pers=torch.tensor([k=='person' for k in kind],device=dev); D_=to(Dm); hpx=(Yt[...,3]-Yt[...,1]).clamp(min=6); wpx=(Yt[...,2]-Yt[...,0]).clamp(min=6)
sig=torch.stack([wpx*.025+1.5,hpx*.03+1.5,wpx*.025+1.5,hpx*.02+1.5],-1)
def zof(x,m=None): m=hgt if m is None else m; q=torch.stack([(x[...,0]-float(g['x0']))/S/(Hg.shape[1]-1)*2-1,(x[...,1]-float(g['y0']))/S/(Hg.shape[0]-1)*2-1],-1); return F.grid_sample(m,q.reshape(1,1,-1,2),align_corners=True,padding_mode='border').reshape(x.shape[:-1])
# outline points as parts of length, width, height: a car is round at the corners and narrow at the roof
s2=[-1,1]; CAR=[[a*.62,b*.9,0] for a in s2 for b in s2]+[[a,b*.6,.28] for a in s2 for b in s2]+[[a*.86,b*.97,.3] for a in s2 for b in s2]+[[a*.97,b*.55,.55] for a in s2 for b in s2]+[[a*.55,b,.55] for a in s2 for b in s2]+[[a,b*.62,1] for a in(-.66,.2) for b in s2]; BOX=[[a*.98,b*.95,e] for a in s2 for b in s2 for e in(.08,1)]+[[a*.7,b*.9,0] for a in s2 for b in s2]; MAN=[[a,0,.3] for a in s2]+[[0,b,.6] for b in s2]+[[a*.4,b*.4,0] for a in s2 for b in s2]+[[0,0,1.]]; Mx=max(len(CAR),len(BOX),len(MAN)); full=lambda l: l+[l[-1]]*(Mx-len(l)); sg=to([full(dict(car=CAR,van=BOX,truck=BOX,bus=BOX).get(k,MAN)) for k in kind])*to([.5,.5,1.])
# speeds measured from the movement of the pixels (motion.py); they count up to 45 m
mo=np.load(D+'motion.npz')['r']; VM=np.zeros((B,n,2)); VS=np.full((B,n),1e3)
for q,i,vx,vy,tr,md in mo:
    if int(q) in pos and md<45 and tr<2: VM[pos[int(q)],int(i)]=vx,vy; VS[pos[int(q)],int(i)]=max(.35,tr*1.3,md*.02)
flow=np.full(B,np.nan)
for j in range(B): m=VS[j]<100; flow[j]=np.linalg.norm(np.median(VM[j,m],0)) if m.sum()>=2 else np.nan
VMt,VSt=to(VM),to(VS)
def cost(XY_,Ya,ls,parts=False,still=True,up=None):
    """per road user: misfit of the box edges and of the distance"""
    Sz=torch.exp(ls); q=sg*Sz[:,None]; ca,sa=torch.cos(Ya),torch.sin(Ya); X=XY_[...,None,0]+ca[...,None]*q[:,None,:,0]-sa[...,None]*q[:,None,:,1]; Y2=XY_[...,None,1]+sa[...,None]*q[:,None,:,0]+ca[...,None]*q[:,None,:,1]; Z=(zof(XY_)+(0 if up is None else up))[...,None]+q[:,None,:,2]; pc=torch.einsum('nij,bnkj->bnki',Rt,torch.stack([X,Y2,Z],-1))+tt_[None,:,None]; dz=pc[...,2].clamp(min=.4); u=pc[...,0]/dz*f+W/2; v=pc[...,1]/dz*f+H/2
    pr=torch.stack([u.min(2)[0],v.min(2)[0],u.max(2)[0],v.max(2)[0]],-1); e=(pr-Yt)/sig; over=(e*SIDE).clamp(min=0)*(Ot&(Et==0)); e=e*Et; behind=(pc[...,2].min(2)[0]<.4).float(); r=torch.log1p(e**2/4)*4+torch.log1p(over**2/4)*2; r=r.sum(-1)*(1-behind)
    front=dz.min(2)[0]*.6+dz.mean(2)*.4; ed=(front-D_)/(.13*D_+.5)*(D_>1).float()*sp.float(); r=r+(.3*torch.log1p(ed**2/4)*4 if still else 0); return (r,e) if parts else r.sum(1)
SIDE=to([1.,1.,-1.,-1.]); Ot=torch.tensor(on,device=dev)[...,None] # an edge that is cut or hidden still says: the road user reaches at least so far
cv=torch.tensor(np.array(sorted(set(COVER)),int).reshape(-1,3),device=dev); print(len(cv),'times one road user covers another',flush=True)
def order(X,ls):
    """who covers another is nearer to the camera"""
    if not len(cv): return torch.zeros(B,device=dev)
    a,b,i=cv.T; far=lambda j: Rt[i,2,0]*X[j,i,0]+Rt[i,2,1]*X[j,i,1]; L_=torch.exp(ls); need=1.+.35*(L_[a,0]+L_[b,0]); e=(far(a)+need-far(b)).clamp(min=0); return torch.zeros(B,device=dev).index_add(0,b,torch.log1p(e**2/2)*2+.05*e**2)
pairs=[(a,b) for a in range(B) for b in range(a) if ids[a] not in RV['parked'] and ids[b] not in RV['parked'] and (span[a]&span[b]).any()]; pa=torch.tensor([p[0] for p in pairs],device=dev); pb=torch.tensor([p[1] for p in pairs],device=dev)
def apart(X,ls):
    d=((X[pa]-X[pb])**2).sum(-1).add(1e-4).sqrt(); need=(torch.exp(ls[pa,0])+torch.exp(ls[pb,0]))[:,None]*.5+1.5; both=(sp[pa]&sp[pb]).float(); ax=(X[pa,1:]-X[pa,:-1]); u=ax/(ax.norm(dim=-1,keepdim=True)+1e-4); q=X[pa]-X[pb]; side=(q[:,:-1,0]*u[...,1]-q[:,:-1,1]*u[...,0]).abs(); side=torch.cat([side,side[:,-1:]],1); e=((need-d).clamp(min=0)*(side<2.2)*both)**2; e=e.sum(1)*2; return torch.zeros(B,device=dev).index_add(0,pa,e)
def run(still,yaw0,steps):
    xy=to(XY).clone();
    if still: w=to(np.where(s0<1e5,1/s0**2,0)); xy=((to(P0)*w[...,None]).sum(1)/w.sum(1)[:,None].clamp(min=1e-9))[:,None]
    xy=xy.requires_grad_(); ya=yaw0.clone().requires_grad_(); ls=torch.log(size0).clone().requires_grad_(); up=torch.zeros(B,1 if still else n,device=dev,requires_grad=True); op=torch.optim.Adam([{'params':[up],'lr':.02},{'params':[xy],'lr':.06},{'params':[ya],'lr':.02},{'params':[ls],'lr':.004}]); w3=(sp[:,2:]&sp[:,1:-1]&sp[:,:-2]).float(); w2=(sp[:,1:]&sp[:,:-1]).float()
    for s in range(steps):
        X=xy.expand(B,n,2) if still else xy; Q=ya.expand(B,n) if still else ya; J=cost(X,Q,ls,still=still,up=up.expand(B,n))+(((ls-torch.log(size0))/tol)**2).sum(1)+((up.expand(B,n)/zof(X.detach(),unk))**2*sp).sum(1)/sp.sum(1).clamp(min=1)*3+(0 if still else ((((up[:,1:]-up[:,:-1])/dt)/.25)**2*w2).sum(1)*.3)
        if not still:
            ve=(X[:,1:]-X[:,:-1])/dt[:,None]+1e-4; ac=(ve[:,1:]-ve[:,:-1])/((dt[1:]+dt[:-1])/2)[:,None]; J=J+((torch.log1p((ac/1.6)**2)*.5+.06*(ac/1.6)**2).sum(-1)*w3).sum(1); J=J+apart(X,ls)+order(X,ls); v=(ve**2).sum(-1).sqrt(); vm=(X[:,2:]-X[:,:-2])/(dt[1:]+dt[:-1])[:,None]; J=J+.3*(torch.log1p(((vm-VMt[:,:-2])/VSt[:,:-2,None]/2)**2).sum(-1)*w3).sum(1); hd=torch.atan2(ve[...,1],ve[...,0]); mid=(Q[:,1:]+Q[:,:-1])/2; al=torch.sigmoid((v.detach()-1.2)*3)*w2*(~pers[:,None]).float(); J=J+(al*(1-torch.cos(hd-mid))*60).sum(1)+((((Q[:,1:]-Q[:,:-1])/dt)/.25)**2*w2).sum(1)*.05
        op.zero_grad(); J.sum().backward(); op.step()
        if s==int(steps*.6):
            for q in op.param_groups: q['lr']*=.25
    with torch.no_grad(): X=xy.expand(B,n,2) if still else xy; Q=ya.expand(B,n) if still else ya; _,e=cost(X,Q,ls,True,up=up.expand(B,n)); r=(torch.log1p(e**2/4)*4).sum((1,2))+(((ls-torch.log(size0))/tol)**2).sum(1); err=((e.abs()*Et).sum((1,2))/Et.sum((1,2)).clamp(min=1)); return r.cpu().numpy(),X.detach().cpu().numpy().copy(),Q.detach().cpu().numpy().copy(),torch.exp(ls).detach().cpu().numpy(),err.cpu().numpy(),up.expand(B,n).detach().cpu().numpy().copy()
t0=time.time(); mid=[int(np.flatnonzero(on[j])[on[j].sum()//2]) for j in range(B)]; road=np.array([math.atan2(R[i][2,1],R[i][2,0]) for i in mid]); res=[]
for a in (0,math.pi/2,math.pi/4,-math.pi/4): res.append(run(True,to(road+a)[:,None],900))
v=np.gradient(XY,tk,axis=1); h0=np.unwrap(np.arctan2(v[...,1],v[...,0]),axis=1); sl=np.linalg.norm(v,axis=2)<1.;
for j in range(B): ok=~sl[j]&span[j]; h0[j]=np.interp(np.arange(n),np.flatnonzero(ok),h0[j][ok]) if ok.any() else road[j]
res.append(run(False,to(h0),2200)); print('fitted in',round(time.time()-t0),'s',flush=True)
# ---- decision, list, picture from above
out=[]; vis=cv2.imread(D+'top.jpg'); vis=vis[::-1].copy() if vis is not None else None
for j,q in enumerate(ids):
    st=min(res[:4],key=lambda r:r[0][j]); mv=res[4]; k=np.flatnonzero(on[j]); way=float(np.linalg.norm(mv[1][j,k[-1]]-mv[1][j,k[0]])); speed=way/max(.2,tk[k[-1]]-tk[k[0]]); m=on[j].sum(); better=(st[0][j]-mv[0][j])/m
    known=np.isfinite(flow[j]); man=kind[j] in('person','bike'); still=(flow[j]<(.45 if man else 1.05)) if known else ((better<.45 and speed<3.) or way<1.2)
    few=(VS[j]<100).sum()<.25*m
    if still and known and (few or better>9): still=better<1.2 and speed<4
    if ids[j] in RV['parked']: still=True
    elif RV['parked'] or RV['none']: still=False if kind[j]!='person' else still
    r=st if still else mv; Sz=r[3][j]
    # a picture that shows only a sliver at its border says nothing about the place
    firm=np.flatnonzero(on[j]&(E[j].sum(1)>=2)); first,last=K[k[0]],K[k[-1]]; k=firm if len(firm)>=4 else k; d=np.linalg.norm(r[1][j,k]-C[k,:2],axis=1)
    out.append(dict(id=int(q),kind=kind[j],still=bool(still),size=[round(float(s),3) for s in Sz],keys=[K[i] for i in k],xy=np.round(r[1][j,k],3).tolist(),yaw=np.round(r[2][j,k],4).tolist(),up=np.round(r[5][j,k],3).tolist(),error=round(float(r[4][j]),2),speed=round(0. if still else speed,2),near=round(float(d.min()),1),pixels=int(A[j].max()),first=first,last=last))
    print(q,kind[j],'parked' if still else f'moves {speed:.1f} m/s',out[-1]['size'],'pictures',m,'near',out[-1]['near'],'m  misfit',out[-1]['error'],'over the ground map',out[-1]['up'][0],out[-1]['up'][-1],'gain of moving',round(float(better),2),'pixel speed',round(float(flow[j]),2),flush=True)
    if vis is not None:
        zt=np.load(D+'top.npz') if j==0 else zt; px=lambda p: (int((p[0]-zt['x0'])/.05),int((p[1]-zt['y0'])/.05)); col=(0,200,255) if still else (80,255,80)
        for i in (k[:1] if still else k[::10]): a=r[2][j,i]; p=r[1][j,i]; cv2.polylines(vis,[np.array([px(p+np.array([math.cos(a)*x-math.sin(a)*y,math.sin(a)*x+math.cos(a)*y])) for x,y in((Sz[0]/2,Sz[1]/2),(Sz[0]/2,-Sz[1]/2),(-Sz[0]/2,-Sz[1]/2),(-Sz[0]/2,Sz[1]/2))])],True,col,4)
        cv2.putText(vis,str(q),px(r[1][j,k[0]]),0,1.6,(255,255,255),4,bottomLeftOrigin=True)
json.dump(out,open(D+NAME+'.json','w')); print(len(out),'objects',sum(o['still'] for o in out),'parked')
if vis is not None: cv2.imwrite(D+NAME+'.jpg',cv2.resize(vis[::-1],None,fx=.4,fy=.4,interpolation=cv2.INTER_AREA),[1,90])
