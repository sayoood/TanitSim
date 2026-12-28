"""Everything beside the houses as clean bodies: the ground (yard.py, yardfill.py), garden walls, fences and hedges (strips.py), plants (cards that turn to the viewer).
python street3d.py <folder> [clip]   -> extra.npz (triangles, picture places, material, card offsets, tar), extra.json (materials with picture, alpha)
strips.json may name for every strip: top: [[part of the length 0-1, height],..] outline, rows: [[h0,h1],..] rails (open between them), cut: [[u0,u1],..] metres that are left out, alpha: 1 = gaps between pales are open, fringe: height of the uneven upper edge of a hedge, trust: 1 = what the depth picture calls hidden is right all the same
posts.json: [{s, d, h, r?: radius, head?: length of a lamp arm towards the road, plates?: [[kind disc|tri|rect, size, height above the ground, height of a rect?],..] seen from behind, faces?, pole?: see signs.py}]
yard.json may have trees: [[from, to (metres from the nearest street), one per .. square metres, [pictures], [least, greatest height], haze, clumping -1..1],..]
cards.json: [{name, s, d, h: height, w?: width, pic: file in cut/, lift?, flip?}]"""
import sys, os, json, math, numpy as np, cv2
from scipy.ndimage import gaussian_filter
from scipy.spatial import cKDTree
from branches import load,corners
B=sys.argv[1]+'/'; y=np.load(B+'yard.npz'); P,Z,s0,s1,CE,WD,ws,wp,wt,road=y['P'],y['Z'],float(y['s0']),float(y['s1']),float(y['cell']),float(y['wide']),y['ws'],y['wp'],y['wt'],y['road']; T,U,M,O,K,FAR=[],[],[],[],[],[]; MT=[]; clip=sys.argv[2] if len(sys.argv)>2 else 'village'; MA,BR=load(clip,B); Z=MA.Z; far=0
BULK=[]   # large parts as arrays: triangles, picture places, material, tar, far
def mat(name,picture,alpha=False): MT.append(dict(name=name,picture=picture,colour=[.5,.5,.5],alpha=alpha)); return len(MT)-1
def quad(a,b,c,d,ua,ub,uc,ud,m,off=None,tar=0):
    for t,u,k in (((a,b,c),(ua,ub,uc),(0,1,2)),((a,c,d),(ua,uc,ud),(0,2,3))): T.append(t); U.append(u); M.append(m); O.append([off[i] for i in k] if off else [(0,0)]*3); K.append(tar); FAR.append(far)
def place(s,d): p=np.stack([np.interp(s,ws,wp[:,k]) for k in (0,1)],-1); t=np.stack([np.interp(s,ws,wt[:,k]) for k in (0,1)],-1); t/=np.linalg.norm(t,axis=-1,keepdims=True); return p+np.stack([-t[...,1],t[...,0]],-1)*np.asarray(d)[...,None]
def height(s,d): return cv2.remap(Z.astype(np.float32),((np.asarray(d,float)+WD)/CE).astype(np.float32).reshape(1,-1),((np.asarray(s,float)-s0)/CE).astype(np.float32).reshape(1,-1),cv2.INTER_LINEAR,borderMode=cv2.BORDER_REPLICATE)[0]
# ---- ground: fine near the road, coarser in the gardens; pictures of 60 m, the middle at full size, the gardens at half size. The same pieces lie again along the streets without film
J=json.load(open(B+'yard-pieces.json')); dot=float(y['dot']); IN=9.; os.makedirs(B+'made',exist_ok=True); nd=P.shape[1]; G4=[]
def hard():
    """1 where the ground is stone or asphalt, 0 on grass and earth (10 cm)"""
    im=np.hstack([cv2.imread(f'{B}full/yard-{i}.png') for i in range(J['pieces'])]); k=dot/.1; im=cv2.GaussianBlur(cv2.resize(im,None,fx=k,fy=k,interpolation=cv2.INTER_AREA).astype(np.float32),(0,0),2.); green=im[...,1]-(im[...,0]+im[...,2])/2; warm=im[...,2]-im[...,0]
    a=np.clip((5.6-green)/1.6,0,1)*np.clip((34-warm)/8,0,1); a=(cv2.medianBlur((a*255).astype(np.uint8),9)/255.).astype(np.float32); return cv2.GaussianBlur(a,(0,0),1.5)
HARD=hard()
def tones():
    """colour of the asphalt along the filmed street, for its left and its right half (every half metre): the phone changes its exposure and white balance on the way"""
    im=np.hstack([cv2.imread(f'{B}full/yard-{i}.png') for i in range(J['pieces'])]); n=int(im.shape[1]*dot/.5); out=np.zeros((n,2,3))
    for i in range(n):
        s=s0+(i+.5)*.5; x0=int(i*.5/dot); mid_=float(MA.middle(np.array([s]))[0])
        for j,(a,b_) in enumerate(((.35,2.5),(-2.5,-.35))):
            r0,r1=int((WD-mid_-b_)/dot),int((WD-mid_-a)/dot); q=im[max(r0,0):r1,x0:x0+int(.5/dot)].reshape(-1,3)[:,::-1]; out[i,j]=np.median(q,0)
    from scipy.ndimage import gaussian_filter1d,median_filter; return gaussian_filter1d(median_filter(out,(9,1,1),mode='nearest'),4.,axis=0,mode='nearest').clip(20)
TONE=tones(); EVEN=np.median(TONE,(0,1)); print('asphalt along the way',np.quantile(TONE.mean(2),[0,.1,.5,.9,1]).round(),'even',EVEN.round())
def tone(s,d):
    """colour of the asphalt at places of the filmed street"""
    i=(np.asarray(s,float)-s0)/.5-.5; k=np.clip((np.asarray(d,float)-MA.middle(np.asarray(s,float)))/3.2+.5,0,1)[...,None]; at=lambda j: np.stack([np.interp(i,np.arange(len(TONE)),TONE[:,j,c]) for c in range(3)],-1); return at(1)*(1-k)+at(0)*k
def bulk(X,uv,m,tar,far_,tn=None): # X: n,4,3 corners of quads, uv: n,4,2; tn: n,4,3 factors on the colour
    if len(X): i=np.array([[0,1,2],[0,2,3]]); BULK.append((X[:,i].reshape(-1,3,3),uv[:,i].reshape(-1,3,2),np.repeat(m,2),(tar[:,i].reshape(-1,3) if np.ndim(tar)==2 else np.repeat(np.repeat(tar,2)[:,None],3,1)).astype(np.float32),np.full(2*len(X),far_),(np.ones((2*len(X),3,3)) if tn is None else tn[:,i].reshape(-1,3,3)).astype(np.float32)))
for i in range(J['pieces']):
    im=cv2.imread(f'{B}full/yard-{i}.png'); a=int((WD-IN)/dot); b=im.shape[0]-a; bands=[('m',im[a-8:b+8],(a-8)*dot,(b+8)*dot,2),('l',cv2.resize(im[:a+16],None,fx=.5,fy=.5,interpolation=cv2.INTER_AREA),0.,(a+16)*dot,4),('r',cv2.resize(im[b-16:],None,fx=.5,fy=.5,interpolation=cv2.INTER_AREA),(b-16)*dot,im.shape[0]*dot,4)]; u0=s0+i*J['step']*dot; u1=u0+im.shape[1]*dot
    for n,q,v0,v1,st in bands:
        f=f'{B}made/yard-{i}{n}.png'; cv2.imwrite(f,q); m=mat(f'yard-{i}{n}',f); d1,d0=WD-v0-(0 if n=='l' else 8*dot if n=='m' else 16*dot),WD-v1+(0 if n=='r' else 8*dot if n=='m' else 16*dot); d1=min(d1,WD); d0=max(d0,-WD); S_=np.unique(np.r_[np.arange(u0,u1,CE*st),u1]); D_=np.unique(np.r_[np.arange(d0,d1,CE*st),d1]); A_,B_=np.meshgrid(np.arange(len(S_)-1),np.arange(len(D_)-1),indexing='ij'); s,t_,d,e=S_[A_].ravel(),S_[A_+1].ravel(),D_[B_].ravel(),D_[B_+1].ravel(); sd=np.stack([np.stack([s,d],1),np.stack([t_,d],1),np.stack([t_,e],1),np.stack([s,e],1)],1); uv=np.stack([(sd[...,0]-u0)/(u1-u0),1-((WD-sd[...,1])-v0)/(v1-v0)],-1); r=cv2.remap(HARD,((sd[...,0]-s0)/.1).astype(np.float32),((WD-sd[...,1])/.1).astype(np.float32),cv2.INTER_LINEAR,borderMode=cv2.BORDER_REPLICATE); G4.append((sd,uv,np.full(len(s),m),r))
G4=[np.concatenate([g[k] for g in G4]) for k in range(4)]; sd,uv4,m4,r4=G4; c4=sd.mean(1)
X=np.concatenate([MA.place(sd[...,0],sd[...,1]),(MA.height(sd[...,0],sd[...,1])-.05)[...,None]],-1); s_,d_,_=MA.at(X.mean(1)[:,:2]); own=np.abs(np.abs(d_)-np.abs(c4[:,1]))<.35; print('ground: folded parts left out',int((~own).sum()),'of',len(own)); bulk(X[own],uv4[own],m4[own],r4[own],0); GP=[X[own].mean(1)]
for b in BR:
    n_=0
    for k,(at,sa,sb,rev) in enumerate(b.pieces):
        EX_=.35; q=(sd[:,1,0]>sa-EX_)&(sd[:,0,0]<sb+EX_); sq=sd[q].copy(); uq=uv4[q].copy(); s0_,s1_=sq[:,:1,0].copy(),sq[:,1:2,0].copy(); u0_,u1_=uq[:,:1,0].copy(),uq[:,1:2,0].copy(); sq[...,0]=np.clip(sq[...,0],sa-EX_,sb+EX_); uq[...,0]=u0_+(u1_-u0_)*(sq[...,0]-s0_)/np.maximum(s1_-s0_,1e-9)   # neighbouring pieces overlap by 35 cm, so that no gap stays where their heights differ
        x,z_=b.put(k,sq[...,0],sq[...,1]); X=np.concatenate([x,(z_-.07-.006*(k%2))[...,None]],-1); mid=X.mean(1)[:,:2]; inn=np.all([MA.at(X[...,:2]+np.array(h_))[2].all(1) for h_ in ((.5,0),(-.5,0),(0,.5),(0,-.5))],0); on,_,_,lat,u=b.source(mid); keep=~inn&(np.abs(np.abs(lat)-np.abs(c4[q][:,1]-MA.middle(c4[q][:,0])))<.4)
        for o_ in BR:
            if o_ is not b: on2,_,_,l2,_=o_.source(mid); keep&=~(on2&(np.abs(l2)<np.abs(lat)))
        # all pieces of a street get one tone, and at its start that of the filmed street there
        a_=np.clip(b.source(X[...,:2].reshape(-1,2))[4].reshape(X.shape[:2])/14,0,1); a_=(a_*a_*(3-2*a_))[...,None]; s_j,d_j,_=MA.at(b.frame(np.zeros(1))[0]); want=tone(s_j,d_j)[0]*(1-a_)+EVEN*a_; tn=np.clip(want/tone(sq[...,0],sq[...,1]),.7,1.42)
        # both ends of a piece go down like a skirt, so that no gap opens where the next one lies higher; and what was cut away beside a kept part lies again a little lower, so that no crack stays between two cuts
        for c0,c1,edge_ in ((0,3,np.abs(sq[:,0,0]-(sa-EX_))<1e-6),(1,2,np.abs(sq[:,1,0]-(sb+EX_))<1e-6)):
            e_=np.flatnonzero(keep&edge_); Y=np.stack([X[e_,c0],X[e_,c1],X[e_,c1]-[0,0,.9],X[e_,c0]-[0,0,.9]],1); w_=[c0,c1,c1,c0]
            for o4 in ([0,1,2,3],[3,2,1,0]): bulk(Y[:,o4],uq[e_][:,w_][:,o4],m4[q][e_],r4[q][e_][:,w_][:,o4],1,tn[e_][:,w_][:,o4])
        gone=np.flatnonzero(~keep&(np.abs(lat)<4.5)&(u>-3)); gone=gone[cKDTree(mid[keep]).query(mid[gone])[0]<1.6] if keep.any() and len(gone) else gone; Y=X[gone]-[0,0,.05]; bulk(Y,uq[gone],m4[q][gone],r4[q][gone],1,tn[gone])
        bulk(X[keep],uq[keep],m4[q][keep],r4[q][keep],1,tn[keep]); GP.append(X[keep].mean(1)); n_+=int(keep.sum())
    print(b.name,'ground quads',n_)
GP=np.concatenate(GP)
# ---- meadow around everything: heights go on from the edges
C5=5.; lo=GP[:,:2].min(0)-230; hi=GP[:,:2].max(0)+230; nx,ny=((hi-lo)/C5).astype(int)+2; ij=((GP[:,:2]-lo)/C5).round().astype(int); cnt=np.zeros((nx,ny)); zs=np.zeros((nx,ny)); np.add.at(cnt,(ij[:,0],ij[:,1]),1); np.add.at(zs,(ij[:,0],ij[:,1]),GP[:,2]); w0=(cnt>0)*1.; z0=np.where(cnt>0,zs/np.maximum(cnt,1),0); base=np.zeros((nx,ny)); have=np.zeros((nx,ny))
for sg in (.7,1.5,3,6,12,24,60): a_n=gaussian_filter(w0,sg,mode='nearest'); a_v=gaussian_filter(z0*w0,sg,mode='nearest')/np.maximum(a_n,1e-12); k_=np.clip(a_n/.08,0,1)*(1-have); base+=a_v*k_; have+=k_
MZ=np.where(cnt>0,z0,gaussian_filter(base/np.maximum(have,1e-6),1.2,mode='nearest')); TG=cKDTree(GP[:,:2]); gx,gy=lo[0]+np.arange(nx)*C5,lo[1]+np.arange(ny)*C5; GX,GY=np.meshgrid(gx,gy,indexing='ij'); near_=TG.query(np.stack([GX,GY],-1).reshape(-1,2),distance_upper_bound=60)[0].reshape(nx,ny); wide_=cv2.erode((near_<1.2).astype(np.uint8),np.ones((3,3)))>0; MZ=np.where(wide_,MZ-.6,np.where(near_<1.2,MZ-.12,MZ))
yr=np.load(B+'yard-raw.npz'); yj=json.load(open(B+'yard.json')); from yardfill_patch import patch
f=B+'made/meadow.png'; cv2.imwrite(f,patch(yr,yj['src']['grass'],512)); mm=mat('meadow',f); I,J_=np.meshgrid(np.arange(nx-1),np.arange(ny-1),indexing='ij'); I,J_=I.ravel(),J_.ravel(); V=lambda i,j: np.stack([GX[i,j],GY[i,j],MZ[i,j]],-1); X=np.stack([V(I,J_),V(I+1,J_),V(I+1,J_+1),V(I,J_+1)],1); fr=lambda i: np.abs(((i/3.)%2)-1); uv=np.stack([np.stack([fr(a),fr(b_)],-1) for a,b_ in ((I,J_),(I+1,J_),(I+1,J_+1),(I,J_+1))],1); bulk(X,uv,np.full(len(X),mm),np.zeros(len(X),int),1); print('meadow quads',len(X))
np.savez(B+'land.npz',Z=MZ,lo=lo,step=C5)
def land(p): p=np.asarray(p,float); q=((p-lo)/C5).astype(np.float32); return cv2.remap(MZ.astype(np.float32),q[:,1].reshape(1,-1),q[:,0].reshape(1,-1),cv2.INTER_LINEAR,borderMode=cv2.BORDER_REPLICATE)[0]
HB=[corners(h,.8) for h in json.load(open(B+'houses.json'))+(json.load(open(B+'clones.json')) if os.path.exists(B+'clones.json') else [])]
def inhouse(p):
    r=np.zeros(len(p),bool)
    for k in MA.J.get('free',[]): r|=np.array([cv2.pointPolygonTest(np.float32(k),(float(a_),float(b_)),False)>=0 for a_,b_ in p])   # branches.json: places where no piece of another street may stand
    for k in HB: a_,b_=k[1]-k[0],k[3]-k[0]; q=p-k[0]; u=q@a_/(a_@a_); v=q@b_/(b_@b_); r|=(u>0)&(u<1)&(v>0)&(v<1)
    return r
# ---- strips
SH=json.load(open(B+'strips-shape.json'))
if MA.even is not None:   # walls and fences go up and down with the ground of evenroad.py
    from branches import Main
    MF=Main(B,film=True)
    for q_ in SH.values(): s_,d_,_=MA.at(np.array(q_['p'])); d_=np.clip(d_,-WD,WD); q_['foot']=(np.array(q_['foot'])+MA.height(s_,d_)-MF.height(s_,d_)).tolist()
def strip(q,p,n,foot,h,L,ln,m,keep):
    top=np.array(q.get('top',[[0,q['h']],[1,q['h']]]),float); tp=np.interp(ln,top[:,0],top[:,1])+.06; th=q.get('thick',.22); cuts=q.get('cut',[]); shown=lambda j: 0<=j<len(p)-1 and keep[j] and keep[j+1] and not any(c[0]<(ln[j]+ln[j+1])/2*L<c[1] for c in cuts)
    for h0,h1 in q.get('rows',[[-9,99]]):
        for i in range(len(p)-1):
            if not shown(i): continue
            b0,b1=[np.clip(h0+.06,0,tp[j]) for j in (i,i+1)]; t0,t1=[np.clip(h1+.06,0,tp[j]) for j in (i,i+1)]; X=lambda j,z,back: np.r_[p[j]-n[j]*(th if back else 0),foot[j]+z]; u=lambda j,z: (ln[j],z/h); left=np.cross(np.r_[p[i+1]-p[i],0],[0,0,1])[:2]@n[i]>0
            F=[(X(i,b0,0),X(i+1,b1,0),X(i+1,t1,0),X(i,t0,0),u(i,b0),u(i+1,b1),u(i+1,t1),u(i,t0)),(X(i+1,b1,1),X(i,b0,1),X(i,t0,1),X(i+1,t1,1),u(i+1,b1),u(i,b0),u(i,t0),u(i+1,t1)),(X(i,t0,0),X(i+1,t1,0),X(i+1,t1,1),X(i,t0,1),u(i,t0-.03),u(i+1,t1-.03),u(i+1,t1-.10),u(i,t0-.10))]
            if h0>0: F.append((X(i,b0,1),X(i+1,b1,1),X(i+1,b1,0),X(i,b0,0),u(i,b0+.02),u(i+1,b1+.02),u(i+1,b1+.06),u(i,b0+.06)))
            if not shown(i-1): F.append((X(i,b0,1),X(i,b0,0),X(i,t0,0),X(i,t0,1),u(i,b0),(min(ln[i]+th/L,1),b0/h),(min(ln[i]+th/L,1),t0/h),u(i,t0)))
            if not shown(i+1): F.append((X(i+1,b1,0),X(i+1,b1,1),X(i+1,t1,1),X(i+1,t1,0),(max(ln[i+1]-th/L,0),b1/h),u(i+1,b1),u(i+1,t1),(max(ln[i+1]-th/L,0),t1/h)))
            for f_ in F: quad(*(f_ if left else (f_[3],f_[2],f_[1],f_[0],f_[7],f_[6],f_[5],f_[4])),m)
def again(fn,s,d,z=None,clear=10.):
    """calls fn(branch, piece, places, heights, turned by, which) for everything that lies in a piece laid out elsewhere"""
    global far
    for b in BR:
        for k,(at,sa,sb,rev) in enumerate(b.pieces):
            q=(s>=sa)&(s<=sb)
            if not q.any(): continue
            x,h_=b.put(k,s,d,z); ok=q&(MA.T.query(x)[0]>clear)&~inhouse(x)
            for o_ in BR:
                if o_ is not b: ok&=o_.T.query(x)[0]>4.
            if ok.any(): far=1; fn(x,h_,b.turn(k,float(s[q].mean())),ok); far=0
for q in json.load(open(B+'strips.json')):
    e=SH[q['name']]; p,n,foot,h,L=np.array(e['p']),np.array(e['n']),np.array(e['foot']),e['h'],e['len']; a=cv2.imread(f"{B}tex/S_{q['name']}-front.png",-1); im=a[...,:3].astype(np.uint8); bad=(a[...,3]<200).astype(np.uint8)*(0 if q.get('trust') else 1)
    for w in q.get('hide',[]): bad[int((h-w[3])/.015):int((h-w[1])/.015),int(w[0]/.015):int(w[2]/.015)]=1
    if 'like' in q: # hidden parts take the picture of a free part of the strip
        w0,w1=q['like']; x=im[:,int(w0/.015):int(w1/.015)]; x=np.hstack([x,x[:,::-1]]); t=np.hstack([x]*(im.shape[1]//x.shape[1]+1))[:,:im.shape[1]]; k=cv2.GaussianBlur(cv2.dilate(bad,np.ones((9,9))).astype(np.float32),(0,0),3)[...,None]; im=(im*(1-k)+t*k).astype(np.uint8)
    elif bad.any(): im=cv2.inpaint(im,cv2.dilate(bad,np.ones((5,5))),7,cv2.INPAINT_TELEA)
    f=f"{B}made/S_{q['name']}.png"; al=np.full(im.shape[:2],255,np.uint8)
    if q.get('alpha'): # dark or light gaps between pales
        g=cv2.cvtColor(im,cv2.COLOR_BGR2GRAY).astype(np.float32); slow=cv2.GaussianBlur(g,(0,0),8); w=q['alpha'] if isinstance(q['alpha'],list) else [0,99]; row=np.arange(im.shape[0]); zone=((h-row*.015)>w[0])&((h-row*.015)<w[1]); al[(g<slow-q.get('gap',9))&zone[:,None]]=0; al=cv2.GaussianBlur(al,(0,0),.8)
    if q.get('fringe'): # a hedge has no straight upper edge
        rn=np.random.default_rng(len(q['name'])+im.shape[1]); w_=im.shape[1]; n_=sum(cv2.GaussianBlur(rn.normal(0,1,(1,w_)).astype(np.float32),(0,0),s_)[0]*g_*np.sqrt(s_)*1.9 for s_,g_ in ((2,.35),(9,.45),(40,.5))); edge=(np.clip(.45-n_*.33,0,1)*q['fringe']/.015); tq=np.array(q.get('top',[[0,q['h']],[1,q['h']]]),float); t_=(h-.06-np.interp(np.linspace(0,1,w_),tq[:,0],tq[:,1]))/.015; al=np.minimum(al,(np.clip(np.arange(im.shape[0])[:,None]-t_-edge,-1,1)*127.5+127.5).astype(np.uint8))
    cv2.imwrite(f,np.dstack([im,al])); m=mat('S_'+q['name'],f,bool(q.get('alpha') or q.get('fringe'))); ln=np.r_[0,np.cumsum(np.hypot(*np.diff(p,axis=0).T))]; ln=ln/ln[-1]; qe={**q,'thick':e['thick']}; strip(qe,p,n,foot,h,L,ln,m,np.ones(len(p),bool)); ss,dd,_=MA.at(p)
    def moved(x,h_,ang,ok,q=qe,n=n,h=h,L=L,ln=ln,m=m): c_,s_=math.cos(ang),math.sin(ang); strip(q,x,n@np.array([[c_,s_],[-s_,c_]]),h_,h,L,ln,m,ok)
    again(moved,ss,dd,foot)
# ---- lamp posts and the backs of signs
BURN=[]   # where they burn at night
if os.path.exists(B+'posts.json'):
    def plain(name,rgb): f=f'{B}made/{name}.png'; rn=np.random.default_rng(3); cv2.imwrite(f,np.clip(np.array(rgb[::-1])*255+cv2.GaussianBlur(rn.normal(0,10,(64,64)).astype(np.float32),(0,0),1.5)[...,None],0,255).astype(np.uint8)); return mat(name,f)
    zinc,dark,back=plain('post',(.50,.51,.52)),plain('lamp',(.36,.37,.39)),plain('signback',(.56,.57,.58)); Q4=((0,0),(1,0),(1,1),(0,1))
    def tube(a,b,r,m,n=8):
        d=(b-a)/np.linalg.norm(b-a); u=np.cross(d,[1,0,0] if abs(d[0])<.9 else [0,1,0]); u/=np.linalg.norm(u); w=np.cross(d,u); c=[(u*math.cos(2*math.pi*k/n)+w*math.sin(2*math.pi*k/n))*r for k in range(n)]
        for k in range(n): quad(a+c[k],a+c[(k+1)%n],b+c[(k+1)%n],b+c[k],*Q4,m)
    FACE={}
    def post(q,xy,z,ang,nr=0):
        p=np.r_[xy,z-.05]; _,t2=MA.frame(np.array([q['s']])); c_,s_=math.cos(ang),math.sin(ang); t=np.r_[np.array([[c_,-s_],[s_,c_]])@t2[0],0]; side=np.array([-t[1],t[0],0])*-np.sign(q['d']); r=q.get('r',.055); up=np.array([0,0,1.]); foot=p; w=np.cross(up,t); p=p-w*q.get('pole',0); e=p+up*q['h']; tube(p,e,r,zinc)
        if q.get('head'):
            a=e+side*q['head']+up*.25; BURN.append((a+side*.3-up*.06).round(2).tolist()); tube(e,a,r*.6,zinc); b=a+side*.55+up*.03; x=t*.13; z=up*.05
            for f_ in ((a-x-z,b-x-z,b+x-z,a+x-z),(a-x+z,a+x+z,b+x+z,b-x+z),(a-x-z,a-x+z,b-x+z,b-x-z),(a+x-z,b+x-z,b+x+z,a+x+z),(b-x-z,b-x+z,b+x+z,b+x-z)): quad(*f_,*Q4,dark); quad(*f_[::-1],*Q4,dark)
        for j,(kind,_,Q) in enumerate(q.get('faces',[])): # the film side shows the film (signs.py), the other side is plain
            f=f"{B}made/face-{q.get('name',nr)}-{j}.png"
            if (nr,j) not in FACE: FACE[nr,j]=mat(f"face-{q.get('name',nr)}-{j}",f)
            uv=[(.5+.5*math.cos(2*math.pi*i/24),.5+.5*math.sin(2*math.pi*i/24)) for i in range(24)] if kind=='disc' else {'tri':[(0,0),(1,0),(.5,1)],'itri':[(0,1),(.5,0),(1,1)],'diamond':[(0,.5),(.5,0),(1,.5),(.5,1)]}.get(kind,[(0,0),(1,0),(1,1),(0,1)]); Q=np.array(Q)
            V=[foot-w*float(x)+up*float(z_)-t*(.035+.004*j+r) for x,z_ in [((1-v)*((1-u)*Q[3]+u*Q[2])+v*((1-u)*Q[0]+u*Q[1])) for u,v in uv]]
            for i in range(1,len(V)-1):
                T.append((V[0],V[i],V[i+1])); U.append((uv[0],uv[i],uv[i+1])); M.append(FACE[nr,j]); O.append([(0,0)]*3); K.append(0); FAR.append(far)
                T.append((V[0]+t*.006,V[i+1]+t*.006,V[i]+t*.006)); U.append(((.5,.5),(.6,.5),(.6,.6))); M.append(back); O.append([(0,0)]*3); K.append(0); FAR.append(far)
        for k in q.get('plates',[]):
            c=p+up*k[2]+t*.03; s_=k[1]/2; w=np.cross(up,t); pts=[(math.cos(2*math.pi*i/20)*s_,math.sin(2*math.pi*i/20)*s_) for i in range(20)] if k[0]=='disc' else [(-s_,-s_*.86),(s_,-s_*.86),(0,s_*.86)] if k[0]=='tri' else [(-s_,-k[3]/2),(s_,-k[3]/2),(s_,k[3]/2),(-s_,k[3]/2)]; V=[c+w*a+up*b for a,b in pts]
            for i in range(1,len(V)-1):
                for tri in ((V[0],V[i],V[i+1]),): T.append(tri); U.append(((.5,.5),(.6,.5),(.6,.6))); M.append(back); O.append([(0,0)]*3); K.append(0); FAR.append(far)
    for nr,q in enumerate(json.load(open(B+'posts.json'))): s_,d_=np.array([q['s']]),np.array([q['d']]); post(q,MA.place(s_,d_)[0],float(MA.height(s_,d_)[0]),0.,nr); again(lambda x,h_,ang,ok,q=q,nr=nr: post(q,x[0],float(h_[0]),ang,nr),s_,d_,None,8.)
if os.path.exists(B+'posts.json'):   # traffic lights (scene.json): an arm to the nearest mast, or an own pole, behind every head
    SC=json.load(open(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))+'/public/real/'+clip+'/scene.json')); L_=json.load(open(B+'posts.json')); XY=np.array([MA.place(np.array([q['s']]),np.array([q['d']]))[0] for q in L_])
    for h_ in [h for g in SC.get('signals') or [] for h in g.get('heads',[])]:
        k_=h_.get('size',1); c=np.array([h_['x']-SC['origin']['x'],SC['origin']['z']-h_['z'],h_['y']]); back_=np.array([math.sin(h_['h']),math.cos(h_['h']),0]); c=c+back_*.1; far_=np.linalg.norm(XY-c[:2],axis=1); far_=np.where([q.get('h',0)>5 and not q.get('head') for q in L_],far_,99); i=int(far_.argmin())
        if far_[i]<8: g_=c+np.array([0,0,.30*k_]); m_=np.r_[XY[i],g_[2]]; tube(m_,g_+(g_-m_)/max(np.linalg.norm(g_-m_),.1)*.12,.045 if far_[i]>2 else .03,zinc)
        else: s_=np.linspace(MA.s0,MA.s1,4000) if hasattr(MA,'s0') else np.linspace(float(y['s0']),float(y['s1']),4000); a_=MA.place(s_,np.zeros_like(s_)); n_=MA.frame(s_)[1]; n_=np.stack([-n_[:,1],n_[:,0]],-1); d_=((c[:2]-a_)*n_).sum(1); j=int(np.argmin(np.linalg.norm(a_+n_*d_[:,None]-c[:2],axis=1)+abs(d_)*.02)); z_=float(MA.height(s_[j:j+1],d_[j:j+1])[0]); e_=np.array([math.cos(h_['h']),-math.sin(h_['h']),0])*.26*k_; tube(np.r_[c[:2]+e_[:2],z_-.1],c+e_+np.array([0,0,.6*k_]),.055,zinc); tube(c+e_+np.array([0,0,.3*k_]),c+np.array([0,0,.3*k_]),.03,zinc)
if BURN: json.dump([dict(x=p[0],y=p[1],z=p[2]) for p in BURN],open(os.environ['REAL_WORK']+'/'+clip+'/lamps-posts.json','w')); print('lamps on posts',len(BURN))
# ---- plants: upright cards that turn to the viewer; far away in the haze of the film
pics={}
def picture(n,mist=0.):
    f=f"{B}cut/{n}.png"
    if (n,mist) in pics: return pics[n,mist]
    if not os.path.exists(f): pics[n,mist]=None; print('no picture',n); return None
    a=cv2.imread(f,-1)
    if mist: a=cv2.resize(a,None,fx=.5,fy=.5,interpolation=cv2.INTER_AREA); a[...,:3]=np.clip(a[...,:3]*(1-mist)+np.array(HAZE)[::-1]*mist,0,255).astype(np.uint8); f=f"{B}made/{n}-{int(mist*100)}.png"; cv2.imwrite(f,a)
    pics[n,mist]=(mat(f'C_{n}-{int(mist*100)}' if mist else 'C_'+n,f,True),a.shape); return pics[n,mist]
HAZE=yj.get('haze',[206,209,216])
def card(pic,xy,z,h,flip,w=None):
    if not pic: return
    m,s_=pic; w=w or h*s_[1]/s_[0]; c=np.r_[xy,z-.05]; a,b=(1,0) if flip else (0,1); quad(c,c,c,c,(a,0),(b,0),(b,1),(a,1),m,off=[(-w/2,0),(w/2,0),(w/2,h),(-w/2,h)])
CL=json.load(open(B+'cards.json')) if os.path.exists(B+'cards.json') else []
for q in CL: s_,d_=np.array([float(q['s'])]),np.array([float(q['d'])]); pc=picture(q['pic']); lift=q.get('lift',0); card(pc,MA.place(s_,d_)[0],float(MA.height(s_,d_)[0])+lift,q['h'],q.get('flip'),q.get('w')); again(lambda x,h_,ang,ok,q=q,pc=pc,lift=lift: card(pc,x[0],float(h_[0])+lift,q['h'],not q.get('flip'),q.get('w')),s_,d_,None,8.)
TR=yj.get('trees',[])
if TR:
    rn=np.random.default_rng(11); far=1; LN=cKDTree(np.concatenate([MA.wp]+[b.p for b in BR])); n0=len(T); A_=float(np.prod(hi-lo)); pt=lo+rn.random((int(A_/16),2))*(hi-lo); dist=LN.query(pt)[0]; wave=sum(np.sin(pt@np.array(v)/w_+ph) for v,w_,ph in (((1,.3),23,0),((-.4,1),31,2),((.7,-.8),17,4)))/3
    for lo_,hi_,area,pics_,hs,mist,clump in TR:
        q=(dist>lo_)&(dist<hi_)&(rn.random(len(pt))<16./area)&(wave>clump); x=pt[q]; x=x[~inhouse(x)]; z=land(x)
        _,_,inn=MA.at(x); z=np.where(inn,MA.height(*MA.at(x)[:2]),z)
        for a,b_ in zip(x,z): n_=pics_[rn.integers(len(pics_))]; card(picture(n_,mist),a,b_,rn.uniform(*hs),bool(rn.integers(2)))
    far=0; print('trees around',(len(T)-n0)//2)
T,U,M,O,K,FAR=np.array(T,np.float32),np.array(U,np.float32),np.array(M),np.array(O,np.float32),np.array(K,np.uint8),np.array(FAR,np.uint8); BU=[np.concatenate([b_[k] for b_ in BULK]) for k in range(6)]
np.savez(B+'extra.npz',t=np.r_[BU[0].astype(np.float32),T],uv=np.r_[BU[1].astype(np.float32),U],m=np.r_[BU[2],M],off=np.r_[np.zeros((len(BU[0]),3,2),np.float32),O],tar=np.r_[BU[3].astype(np.float32),np.repeat(K[:,None],3,1).astype(np.float32)],far=np.r_[BU[4].astype(np.uint8),FAR],tone=np.r_[BU[5],np.ones((len(T),3,3),np.float32)]); json.dump(MT,open(B+'extra.json','w'),indent=1); print('all triangles',len(BU[0])+len(T),'materials',len(MT))
