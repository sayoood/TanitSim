"""Bodies of the houses (blender/houses.py) for the page: corners with picture place, turn, way of the film, light and colour rule -> public/real/<clip>/houses.bin and its picture pages.
python houses.py <clip> <world> <folder of blender/houses.py with faces.npz and materials.json> [folder of street3d.py with extra.npz] [dot=0.02] [page=4096]
Seen from the way of the film a body is not drawn (limit per corner), so the filmed views stay as they were (src/real-houses.js)."""
import sys, os, json, math, struct, numpy as np, cv2, torch
from scipy.spatial import cKDTree
from common import *
c,world,src,*r=sys.argv[1:]; more=r.pop(0)+'/' if r and '=' not in r[0] else None; o=dict(dot=.02,page=4096,quality=92); [o.__setitem__(k,float(v)) for k,v in (a.split('=') for a in r)]; D=WORK+c+'/'; OUT=PUBLIC+c+'/'; F=np.load(src+'/faces.npz'); MT=json.load(open(src+'/materials.json')); PG=int(o['page']); nh=len(MT); EX=np.load(more+'extra.npz') if more else None; MT=[dict(q,scale=.02/o['dot']) for q in MT]+([dict(q,scale=1.) for q in json.load(open(more+'extra.json'))] if more else [])
# ---- picture pages: every texture with a rim of repeated edge pixels, so that small versions do not mix neighbours
GAP=24; items=[]
for j,m in enumerate(MT):
    ma=None
    if m['picture']: a=cv2.imread(m['picture'],-1); ma=a[...,3] if m.get('alpha') and a.shape[2]==4 else None; k=m['scale']; im=a[...,:3]; im=cv2.resize(im,None,fx=k,fy=k,interpolation=cv2.INTER_AREA) if k<1 else im
    else: rn=np.random.default_rng(j); im=np.clip(np.array(m['colour'])[::-1]*255+cv2.GaussianBlur(rn.normal(0,14,(64,64,1)).astype(np.float32),(0,0),1.2)[...,None],0,255).astype(np.uint8)
    if ma is not None: # colours run on under the open parts, so that no foreign colour comes in at the edges
        from scipy.ndimage import distance_transform_edt as edt; ix=edt(ma<140,return_distances=False,return_indices=True); im=im[ix[0],ix[1]]
    items.append((j,im,ma))
pages=[]; clear=[]; place={}; x=y=high=0; pages.append(np.zeros((PG,PG,3),np.uint8)); clear.append(np.full((PG,PG),255,np.uint8))
for j,im,ma in sorted(items,key=lambda q:-q[1].shape[0]):
    h,w=im.shape[:2]; H_,W_=h+2*GAP,w+2*GAP; assert W_<=PG and H_<=PG
    if x+W_>PG: x,y,high=0,y+high,0
    if y+H_>PG: pages.append(np.zeros((PG,PG,3),np.uint8)); clear.append(np.full((PG,PG),255,np.uint8)); x=y=high=0
    pages[-1][y:y+H_,x:x+W_]=cv2.copyMakeBorder(im,GAP,GAP,GAP,GAP,cv2.BORDER_REPLICATE); place[j]=(len(pages)-1,x+GAP,y+GAP,w,h); clear[-1][y:y+H_,x:x+W_]=cv2.copyMakeBorder(ma,GAP,GAP,GAP,GAP,cv2.BORDER_CONSTANT,value=0) if ma is not None else 255; x+=W_; high=max(high,H_)
# ---- corners: large faces are divided, so that light and rules can change along a wall
tri=F['t'].astype(np.float64); uv=F['uv'].astype(np.float64); mt=F['m']; V=[]; U=[]; M=[]; N=[]; AG=[]   # AG: a body that stands here a second time (branches.py) or far away
def split(t,u,m,n,ag):
    e=[np.linalg.norm(t[(i+1)%3]-t[i]) for i in range(3)]; i=int(np.argmax(e))
    if e[i]<(4.5 if ag else 1.6): V.append(t); U.append(u); M.append(m); N.append(n); AG.append(ag); return
    j,k=(i+1)%3,(i+2)%3; a,b=(t[i]+t[j])/2,(u[i]+u[j])/2; split(np.stack([t[i],a,t[k]]),np.stack([u[i],b,u[k]]),m,n,ag); split(np.stack([a,t[j],t[k]]),np.stack([b,u[j],u[k]]),m,n,ag)
for t,u,m,hn in zip(tri,uv,mt,F['house']):
    n=np.cross(t[1]-t[0],t[2]-t[0]); l=np.linalg.norm(n)
    if l>1e-9: split(t,u,int(m),n/l,'@' in str(hn))
V=np.array(V).reshape(-1,3); U=np.array(U).reshape(-1,2); M=np.repeat(M,3); N=np.repeat(np.array(N),3,0); AG=np.repeat(np.array(AG),3); OF=np.zeros((len(V),2)); TR=np.zeros(len(V)); TN=np.ones((len(V),3))
if EX is not None: # ground, strips, cards: divided already. A card has one place for all corners and turns to the viewer
    t=EX['t'].astype(np.float64); n=np.cross(t[:,1]-t[:,0],t[:,2]-t[:,0]); l=np.linalg.norm(n,axis=1,keepdims=True); card=np.abs(EX['off']).sum((1,2))>0; n=np.where(card[:,None],0,n/np.maximum(l,1e-9)); g=card|(l[:,0]>1e-9); t,n=t[g],n[g]; V=np.r_[V,t.reshape(-1,3)]; U=np.r_[U,EX['uv'][g].reshape(-1,2)]; M=np.r_[M,np.repeat(EX['m'][g]+nh,3)]; yard=np.array([q['name'].startswith('yard-') for q in MT])[EX['m'][g]+nh]; N=np.r_[N,np.repeat(np.where(((n[:,2]>.6)|yard)[:,None],[0,0,1.],n),3,0)]; OF=np.r_[OF,EX['off'][g].reshape(-1,2)]; TR=np.r_[TR,EX['tar'][g].reshape(-1)]; AG=np.r_[AG,np.repeat(EX['far'][g]>0,3)]; TN=np.r_[TN,EX['tone'][g].reshape(-1,3) if 'tone' in EX.files else np.ones((3*int(g.sum()),3))]
key=np.c_[np.round(V*1000),np.round(U*20000),M,np.round(N*50),np.round(OF*100),np.round(TR*255),AG,np.round(TN*100)].astype(np.int64); _,first,ix=np.unique(key,axis=0,return_index=True,return_inverse=True); V,U,M,N,OF,TR,TN,AG=V[first],U[first],M[first],N[first],OF[first],TR[first],TN[first],AG[first].astype(bool); CARD=np.abs(OF).sum(1)>0; ix=ix.reshape(-1); q=np.array([place[m] for m in M]); at=np.c_[(q[:,1]+U[:,0]*q[:,3])/PG,(q[:,2]+(1-U[:,1])*q[:,4])/PG,q[:,0]].astype(np.float32)
# ---- way of the film: mean direction to the cameras that had this corner in view and in front of it, and the widest angle to one of them
z=np.load(D+'scene.npz'); ps=np.load(D+'pose.npz') if os.path.exists(D+'pose.npz') else z; R,C,K=ps['R'],ps['C'],z['K']; S=np.zeros((len(V),3)); near=np.ones(len(V)); dirs=[]; least=np.full(len(V),1e3); reach=np.where(AG,400,200); hood=cv2.imread(D+'uhood.png',0)>0   # what the bonnet hid, the film did not see
rim=130; kc=np.flatnonzero(CARD); half=np.zeros(len(V)); tall=np.zeros(len(V))
if len(kc): _,gr=np.unique(np.round(V[kc]*200).astype(np.int64),axis=0,return_inverse=True); gr=gr.reshape(-1); a_=np.zeros(gr.max()+1); b_=np.zeros(gr.max()+1); np.maximum.at(a_,gr,np.abs(OF[kc,0])); np.maximum.at(b_,gr,OF[kc,1]); half[kc]=a_[gr]; tall[kc]=b_[gr]
top_=np.flatnonzero((hood[:,::40]).mean(1)<.03).max() if hood is not None else H
def crown(p,l):
    """does any part of a plant reach into the picture? Its root may lie beside or behind the edge while the crown still hangs in. It always turns to the viewer: left end, middle, right end"""
    x,y,zc=p[kc].T; w=half[kc]; h=np.maximum(np.hypot(x,zc),.1); ok=np.zeros(len(kc),bool)
    for s in (-1,0,1): u,v=x+s*w*zc/h,zc-s*w*x/h; d=np.maximum(v,.3); ok|=(v>.3)&(np.abs(u*K[0,0]/d+K[0,2]-W/2)<W/2+60)&((y-tall[kc])*K[1,1]/d+K[1,2]<top_)&(y*K[1,1]/d+K[1,2]>0)
    return ok&(l[kc]<reach[kc])
LAND=(N[:,2]>.6)&(M>=nh)   # ground in the picture counts as filmed even at a very flat angle: a bank that rises towards the camera is only ever seen like that
for i in range(len(C)):
    e=C[i]-V; l=np.linalg.norm(e,axis=1); p=-e@R[i].T; ok=(p[:,2]>1.)&(l<reach)&(np.abs(p[:,0]*K[0,0]/np.maximum(p[:,2],.1)+K[0,2]-W/2)<W/2+rim)&(np.abs(p[:,1]*K[1,1]/np.maximum(p[:,2],.1)+K[1,2]-H/2)<H/2+rim)&(((e*N).sum(1)/l>.03)|CARD|LAND); ok&=~hood[np.clip(p[:,1]*K[1,1]/np.maximum(p[:,2],.1)+K[1,2],0,H-1).astype(int),np.clip(p[:,0]*K[0,0]/np.maximum(p[:,2],.1)+K[0,2],0,W-1).astype(int)]; ok[kc]=crown(p,l) if len(kc) else False; d=np.where(ok[:,None],e/l[:,None],0); S+=d; least=np.where(ok,np.minimum(least,l),least); dirs.append((ok,d.astype(np.float32)))
size=np.linalg.norm(S,axis=1); seen=size>1e-6; A=S/np.maximum(size,1e-9)[:,None]
for ok,d in dirs: near=np.where(ok,np.minimum(near,(d*A).sum(1)),near)
limit=np.where(seen,np.minimum(np.arccos(np.clip(near,-1,1))+math.radians(8),math.radians(120)),0); flat=LAND; limit[flat]=math.radians(43)   # the ground: like the points of carpet.py
if more:
    F_=np.stack([R[j_,2] for j_ in cKDTree(C[:,:2]).query(V[flat,:2],k=5)[1].T]).mean(0); F_[:,2]=0; F_/=np.linalg.norm(F_,axis=1,keepdims=True); real_=least[flat]<900
    # a steep piece of ground belongs to the wall or kerb before it, which the film saw: it must not stand in front of the film points of that wall
    q_=ix.reshape(-1,3); q_=q_[flat[q_].all(1)]; steep=np.zeros(len(V),bool); steep[q_[np.ptp(V[q_][:,:,2],axis=1)>.3]]=True; real_|=steep[flat]; S[flat]=-F_*real_[:,None]; size[flat]=real_; seen[flat]=real_; A=S/np.maximum(size,1e-9)[:,None]; A[~seen]=0
    w_=np.ones(int(flat.sum())) # where the way bends, earlier pictures saw the ground from other sides than the nearest ones: the limit is wide enough for all of them
    for ok,d in dirs: w_=np.where(ok[flat]&((d[flat]*N[flat]).sum(1)>.03),np.minimum(w_,(d[flat]*A[flat]).sum(1)),w_)   # very flat views say that the ground was filmed, not how far to the side its points hold
    limit[flat]=np.maximum(limit[flat],np.minimum(np.arccos(np.clip(w_,-1,1))+math.radians(8),math.radians(95))); print('ground: limit',np.degrees(np.quantile(limit[flat&seen],[.05,.5,.95])).round(),'steep corners',int(steep.sum())); print('corners',len(V),'triangles',len(ix)//3,'seen by the film',round(float(seen.mean()),2),'limit',np.degrees(np.quantile(limit[seen],[.05,.5,.95])).round())
# ---- light and colour rule: from the filmed points of the same wall. A wall that the film never saw has the picture of another one, and takes the light and the rules of that place too
Q=torch.load(D+world+'/world.pt',map_location='cpu',weights_only=False); P=Q['splats']['means'].numpy(); nf=int(Q.get('filmed',len(P))); st=torch.load(D+world+'/styles.pt',map_location='cpu',weights_only=False); L=st['_light']; RULES='_rule' in st and os.path.exists(OUT+'looks.bin'); rule=st['_rule']['world'].numpy().astype(np.uint32) if RULES else np.zeros(len(P),np.uint32)   # a clip without looks yet: geometry and paint only
twin=V.copy()
for m in range(len(MT)): # the place on the seen face that has the same picture place
    a=np.flatnonzero((M==m)&seen&~AG); b=np.flatnonzero((M==m)&(~seen|AG))
    if MT[m]['picture'] and len(a)>3 and len(b): _,j=cKDTree(U[a]*np.array([10,5])).query(U[b]*np.array([10,5])); twin[b]=V[a[j]]
def rules():
    """looks.bin of looks.py: numbers of every rule for every look, 12 each"""
    b=open(OUT+'looks.bin','rb').read(); _,n=struct.unpack('<II',b[:8]); h=json.loads(b[8:8+n]); m=h['rules'] if 'rules' in h else h['count']; return np.stack([np.frombuffer(b,np.float16,m*12,8+n+i*m*24).reshape(m,12) for i in range(len(h['looks']))],1).astype(np.float32)
def pick():
    """filmed point whose colour rule a corner takes. Out of the 64 points near its place, those of nearly the same colour are asked what every look would make of the colour of this corner;
    the corner takes the one that stands in the middle of the answers, and the answers of its neighbours count too: no wall gets the rule of the hedge before it, no spot falls out of its surrounding"""
    tone=np.zeros((len(V),3),np.float32)
    for m in range(len(MT)):
        k=np.flatnonzero(M==m)
        if len(k)==0: continue
        im=cv2.imread(MT[m]['picture'])[...,::-1].astype(np.float32) if MT[m]['picture'] else np.full((8,8,3),np.array(MT[m]['colour'])*255,np.float32); s_=max(1,int(min(im.shape[:2])//40)); im=cv2.resize(im,(max(2,im.shape[1]//s_),max(2,im.shape[0]//s_)),interpolation=cv2.INTER_AREA); tone[k]=im[((1-U[k,1]%1.0001)*(im.shape[0]-1)).astype(int).clip(0,im.shape[0]-1),((U[k,0]%1.0001)*(im.shape[1]-1)).astype(int).clip(0,im.shape[1]-1)]
    tone*=TN; at_=twin.copy(); road=flat&(TR>.5); f0=(Q['splats']['sh0'][:nf].numpy()*.28209479+.5).clip(0,1)*255; lies=L['normal'].numpy()[:nf][good,2]>.8; g0=np.load(groundfile(c)); iy=((P[good,1]-g0['y0'])/float(g0['step'])).astype(int).clip(0,g0['height'].shape[0]-1); ixx=((P[good,0]-g0['x0'])/float(g0['step'])).astype(int).clip(0,g0['height'].shape[1]-1); low=np.abs(P[good,2]-g0['height'][iy,ixx])<.25
    if more: # asphalt of a street without film takes the rule of the filmed road where that street begins
        wy=np.load(more+'yard.npz')['wp']; k=np.flatnonzero(road&AG); at_[k,:2]=wy[cKDTree(wy).query(V[k,:2])[1]]; tar_=lies&low&(cKDTree(wy).query(P[good,:2],workers=8)[0]<2.6)
    else: tar_=lies&low
    RT=rules(); near_=np.zeros((len(V),64),np.int64)
    for who,pts,dim in ((road,tar_,2),(flat&~road,lies&low,2),(~flat,~low,3)):
        k,q=np.flatnonzero(who),good[pts]
        if len(k): near_[k]=q[cKDTree(P[q][:,:dim]).query(at_[k,:dim],k=64,workers=8)[1]]
    # a wall that the film saw only through trees has no point of its own colour near it: then the walls of the whole street are asked, the likest first
    k=np.flatnonzero(~flat); far_=k[[np.partition(np.linalg.norm(f0[near_[i]]-tone[i],axis=1),15)[15]>24 for i in k]]; body_=~flat&~CARD&~AG&(M<nh); wall_=good[~low&(cKDTree(V[body_]).query(P[good],distance_upper_bound=1.3,workers=8)[0]<1.2)]; print('corners without a point of their colour near them',len(far_),'of',len(k))
    if len(far_): near_[far_]=wall_[cKDTree(np.c_[f0[wall_]/9,P[wall_]/40]).query(np.c_[tone[far_]/9,at_[far_]/40],k=64,workers=8)[1]]
    # one wall, one set of rules: a leaf or a lamp that stood before one spot of it in a painted picture must not leave a stain there. All corners of a wall ask the same 64 points, spread evenly over what its corners found
    for m in range(nh):
        k=np.flatnonzero(M==m)
        if len(k)<4: continue
        q=near_[k].reshape(-1); d_=np.linalg.norm(f0[q]-np.repeat(tone[k],64,0),axis=1); q=q[d_<=max(20,np.quantile(d_,.25))]; q=q[np.argsort(P[q,2],kind='stable')]; near_[k]=q[np.linspace(0,len(q)-1,64).astype(int)]
    best=np.zeros(len(V),np.int64); mid=np.zeros((len(V),RT.shape[1]*3),np.float32); like=np.zeros((len(V),64),np.float32)
    def answers(s): A_=RT[rule[near_[s]]&0x3ffffff].reshape(len(near_[s]),64,-1,4,3); return (A_[...,0,:]*(tone[s][:,None,None,:1]/255)+A_[...,1,:]*(tone[s][:,None,None,1:2]/255)+A_[...,2,:]*(tone[s][:,None,None,2:]/255)+A_[...,3,:]).clip(0,1).reshape(len(near_[s]),64,-1)
    for a in range(0,len(V),20000):
        s=slice(a,a+20000); d_=np.linalg.norm(f0[near_[s]]-tone[s][:,None],axis=2); like[s]=d_; ok=d_<=np.maximum(np.partition(d_,15,axis=1)[:,15:16],20); y_=answers(s); mid[s]=np.nanmedian(np.where(ok[...,None],y_,np.nan),1)
    for m in range(len(MT)): # neighbours on the same picture
        k=np.flatnonzero(M==m)
        if len(k)>8: j_=cKDTree(at_[k]).query(at_[k],k=min(24,len(k)),workers=8)[1]; mid[k]=np.median(mid[k][j_],1)
    for a in range(0,len(V),20000): s=slice(a,a+20000); e_=np.abs(answers(s)-mid[s][:,None]).mean(2)*255+.15*like[s]; best[s]=near_[s][np.arange(len(e_)),e_.argmin(1)]
    for m in range(nh): # and the whole wall takes the one that fits all its corners best: what changes along a wall comes from its picture and from the light
        k=np.flatnonzero(M==m)
        if len(k)>3: best[k]=near_[k[0]][sum(np.abs(answers(k[a:a+20000])-mid[k[a:a+20000]][:,None]).mean(2).sum(0) for a in range(0,len(k),20000)).argmin()]
    return best
NEEDLES=('spruce','conifer','cypress','thuja','fir','yew'); GREEN=dict(autumn=(.40,.50,.28),sun=(.42,.56,.30))   # colour of needles per brightness of the frosted picture
def seasons(rl):
    """A plant that was filmed in white frost carries leaves in autumn and summer. The rules of the filmed trees know that change (painted pictures): of all rules, those that make the warmest colour of frost in autumn.
    Each plant gets one rule, near the middle of the group, so that neighbours differ a little. Needles are dark green under the frost. No painted picture shows that well enough, so these rules are made here (NEEDLES,
    set by eye) and stand at the end of looks.bin; in all other looks they are the rules that the plants had before"""
    b=open(OUT+'looks.bin','rb').read(); n0=struct.unpack('<II',b[:8])[1]; h=json.loads(b[8:8+n0]); looks=h['looks']; was=h['count']; count=was-h.get('own',0)
    if not REVIEW[c].get('frost') or not len(kc) or not {'autumn','sun'}<=set(looks): return rl
    white=set()
    for m in np.unique(M[kc]):
        a=cv2.imread(MT[m]['picture'],-1); p=a[a[...,3]>200][:,:3].astype(np.float32)/255; hi=p[p.mean(1)>=np.quantile(p.mean(1),.6)]
        if hi.mean()>.38 and np.ptp(hi.mean(0))<.07: white.add(int(m))
    RT=rules().reshape(-1,len(looks),4,3); T_=np.array([[.30,.31,.32,1],[.55,.55,.57,1],[.78,.78,.80,1]],np.float32); used=np.unique(rule[good]&0x3ffffff); used=used[np.isfinite(RT[used]).all((1,2,3))]; Y=np.einsum('ti,rlij->rltj',T_,RT[used]).clip(0,1); a,s=Y[:,looks.index('autumn')],Y[:,looks.index('sun')]
    rng=np.random.default_rng(7); k=np.argsort(a[:,2,2]-a[:,2,0])[:max(60,len(a)//50)]; y=Y[k].reshape(len(k),-1); k=k[np.argsort(np.abs(y-np.median(y,0)).mean(1))[:60]]; print('frost becomes leaves: autumn',Y[k][:,looks.index('autumn')].mean(0).round(2).tolist(),'summer',Y[k][:,looks.index('sun')].mean(0).round(2).tolist())
    own=[]; n=[0,0]; order=np.argsort(gr,kind='stable'); parts=np.split(kc[order],np.flatnonzero(np.diff(gr[order]))+1); base=RT[np.array([rl[p[0]] for p in parts if int(M[p[0]]) in white and any(w in str(MT[int(M[p[0]])]['name']) for w in NEEDLES)] or [0])]; base=base[np.abs(base-np.median(base,0)).reshape(len(base),-1).mean(1).argmin()]
    for f_ in (.88,1.,1.13):
        r_=base.copy()
        for l,s_ in GREEN.items(): r_[looks.index(l)]=np.r_[np.outer([.3,.59,.11],np.array(s_)*f_),[[0,.004,0]]]
        own.append(r_)
    for p in parts:
        m=int(M[p[0]])
        if m not in white: continue
        pine=any(w in str(MT[m]['name']) for w in NEEDLES); rl[p]=count+rng.integers(3) if pine else used[k[rng.integers(len(k))]]; n[pine]+=1
    print('plants in frost: with leaves',n[0],'with needles',n[1],'of',len(parts)); h['count']=count+3; h['own']=3; t=json.dumps(h).encode(); t+=b' '*(-(8+len(t))%4); R_=np.concatenate([RT[:count],np.stack(own)]).astype(np.float16)
    with open(OUT+'looks.bin','wb') as q: q.write(b[:4]+struct.pack('<I',len(t))+t); [q.write(R_[:,i].tobytes()) for i in range(len(looks))]
    return rl
good=np.flatnonzero(np.asarray(torch.sigmoid(Q['splats']['opacities'][:nf]).numpy())>.3); tree=cKDTree(P[good]); d,j=tree.query(twin,k=8); j=good[j]; w=1/(d+.05)**2; w/=w.sum(1,keepdims=True); med=lambda a: (a[j]*w).sum(1); sky=np.clip(med(L['open'].numpy()),.12,1); cloud=np.clip(med(L['cloud'].numpy()),.12,1.25); up=np.where(CARD,.3001,N[:,2]); under=up<-.2; sky=np.where(up>.3,np.maximum(sky,.8),np.where(under,.12,np.clip(sky,.3,.55))); cloud=np.where(up>.3,np.maximum(cloud,.75),np.where(under,.22,np.clip(cloud,.35,.6))); rl=seasons(rule[pick()]&0x3ffffff) if RULES else np.zeros(len(V),np.uint32)
# with a clean surface of the street (clean.py) the light is worked out at the body itself: how much sky a corner sees, and the light it got under the cloud
if os.path.exists(D+'street.npz'):
    from lightlib import Street,CLOUD,lin
    q=np.load(D+'street.npz'); ls=Street(WORK+'light.dll',q['v'],lin(q['c']),q['f']); ls.own(CLOUD); ls.light(CLOUD); t3=ix.reshape(-1,3); mid=np.zeros((len(V),3)); cnt=np.bincount(ix,minlength=len(V)); cen=V[t3].mean(1); [np.add.at(mid,t3[:,k],cen) for k in range(3)]; mid=mid/np.maximum(cnt,1)[:,None]-V; mid-=(mid*N).sum(1,keepdims=True)*N; mid/=np.maximum(np.linalg.norm(mid,axis=1,keepdims=True),.3)   # a step into the own face, never through it
    a0,b0=ls.given(np.where(CARD[:,None],V+np.c_[OF*[0,0],np.maximum(OF[:,1],.6)],V+mid*.12),np.where(CARD[:,None],[0,0,1.],N),CLOUD); a0,b0=np.clip(a0,.06,1),np.clip(b0.mean(1),.1,1.25); say=lambda n,x: len(x) and print(n,[round(float(y),2) for y in np.quantile(x,[.05,.25,.5,.75,.95])])
    for n,m in (('ground',flat),('walls',~flat&~CARD&(np.abs(N[:,2])<.3)),('roofs',~flat&~CARD&(N[:,2]>.3)),('plants',CARD)): say(n+' sky before',sky[m]); say(n+' sky now',a0[m]); say(n+' cloud before',cloud[m]); say(n+' cloud now',b0[m])
    # where two pieces of ground lie on each other the lower corners are covered: they get the light of the free ones next to them
    i_=np.flatnonzero(flat); d_,j_=cKDTree(V[i_]).query(V[i_],k=24,distance_upper_bound=1.6,workers=8); g_=lambda x: np.r_[x[i_],0.][j_]; hid=a0[i_]<.55*np.quantile(np.where(np.isfinite(d_),g_(a0),a0[i_][:,None]),.8,axis=1); up_=[np.quantile(np.where(np.isfinite(d_),g_(x),x[i_][:,None]),.8,axis=1) for x in (a0,b0)]; a0[i_[hid]],b0[i_[hid]]=up_[0][hid],up_[1][hid]; print('covered corners of the ground',int(hid.sum()),'of',len(i_))
    sky,cloud=a0,b0
CLOSE=np.where(seen&(least>np.where(flat,1.5,10))&(least<900),np.clip(np.floor(least*.99),1,255),0)   # nearer than this the film never came: the body shows from there on, whatever the direction (m; the film points go shortly after, clearhouses.py; ground that no picture ever showed is always drawn)
UP=np.array([[1,0,0],[0,0,-1],[0,1,0.]]); s8=lambda a: np.clip(np.round(a*127),-127,127).astype(np.int8); pos=(V@UP).astype(np.float32)
tri_=ix.reshape(-1,3).copy(); A[~seen]=0
# a triangle with a corner that the film saw and one that it never saw would be hidden along a strip between them: it gets corners of its own and always shows
k_=seen[tri_]; mixed=k_.any(1)&~k_.all(1); own=np.unique(tri_[mixed][k_[mixed]]); new_=np.full(len(V),-1); new_[own]=len(V)+np.arange(len(own)); q_=tri_[mixed]; tri_[mixed]=np.where(new_[q_]>=0,new_[q_],q_); more_=lambda a: np.concatenate([a,a[own]]); n0=len(V); V,N,M,OF,TR,TN,A,limit,CLOSE,sky,cloud,rl,at,pos=[more_(a) for a in (V,N,M,OF,TR,TN,A,limit,CLOSE,sky,cloud,rl,at,pos)]; A[n0:]=0; CLOSE[n0:]=0; print('triangles half seen by the film',int(mixed.sum()))
# a surface a little below the filmed ground, always there: film points of the ground are thin in places, and what shines through must be this ground, not the meadow far below (nor loose points under it).
# Road, kerb, walk and grass beside the filmed way, everywhere the film came near enough that its points end before the clean ground begins
filmed=np.array([str(m.get('name','')).startswith('yard-') for m in MT]); kn=np.zeros(len(V),bool); kn[:len(flat)]=flat&~AG&seen&((TR[:len(flat)]>.5)|filmed[M[:len(flat)]]&(least<15)); q_=tri_[kn[tri_].all(1)]; un=np.unique(q_); new_=np.zeros(len(V),int); new_[un]=len(V)+np.arange(len(un)); tri_=np.r_[tri_,new_[q_]]; n1=len(V); V,N,M,OF,TR,TN,A,limit,CLOSE,sky,cloud,rl,at,pos=[np.concatenate([a,a[un]]) for a in (V,N,M,OF,TR,TN,A,limit,CLOSE,sky,cloud,rl,at,pos)]; A[n1:]=0; CLOSE[n1:]=1; pos[n1:,1]-=.08; V[n1:,2]-=.08; print('ground below the filmed ground: triangles',len(q_))
open_=np.array([bool(m.get('alpha')) for m in MT])[M]; soft=open_[tri_[:,0]]; tri_=np.r_[tri_[~soft],tri_[soft]]; ix=tri_.reshape(-1); arr=[pos,at,np.c_[s8(N@UP),np.zeros(len(V),np.int8)],np.c_[s8(A@UP),np.round(limit/math.pi*254-127).astype(np.int8)],np.c_[np.round(sky*255),np.round(np.clip(cloud/1.25,0,1)*255),TR*255,CLOSE].astype(np.uint8),OF.astype(np.float32),rl.astype(np.uint32),ix.astype(np.uint32),np.c_[np.clip(np.round(TN*128),0,255),np.zeros(len(V))].astype(np.uint8)]   # last: factors on the colour, 128 = 1
names=[]
for i,p in enumerate(pages): n=f'houses-{i}.jpg'; cv2.imwrite(OUT+n,p,[cv2.IMWRITE_JPEG_QUALITY,int(o['quality'])]); names.append(n)
holes=[]
for i,p in enumerate(clear): n=f'houses-{i}a.png'; holes.append(n if (p<255).any() else None); cv2.imwrite(OUT+n,p,[cv2.IMWRITE_PNG_COMPRESSION,9]) if holes[-1] else (os.remove(OUT+n) if os.path.exists(OUT+n) else None)
# the picture from the sun has to hold what stands near the ways: corners in cells of 12 m along them, low and high
way=np.concatenate([np.array(l['p'])[:,:2] for l in json.load(open(D+'lanes.json'))]); nw=cKDTree(way).query(V[:,:2],workers=8)[0]<26; box=np.unique(np.round(np.c_[V[nw,:2],V[nw,2]*2]/12).astype(int),axis=0)*[12,12,6]; box=[[int(x),int(z_),int(-y)] for x,y,z_ in box]
head=json.dumps(dict(box=box,tone=1,corners=len(V),triangles=len(ix)//3,soft=int(soft.sum()),page=PG,pages=names,holes=holes,houses=sorted(set(F['house'].tolist())))).encode(); head+=b' '*(-len(head)%4)
with open(OUT+'houses.bin','wb') as f: f.write(struct.pack('<II',0x31534f48,len(head))+head); [f.write(a.tobytes()+b'\0'*(-a.nbytes%4)) for a in arr]
print('pages',len(pages),'rows used on the last',y+high,'MB',round(sum(os.path.getsize(OUT+n) for n in names+[h_ for h_ in holes if h_]+['houses.bin'])/1e6,1))
