"""The ground of a filmed street as one clean surface: road, pavements, gardens and yards, with the colours of the film at 3 cm. Laid out along the way (s) and beside it (d).
python yard.py <clip> <folder with way.npz, houses.json, tone.npz> [dot=0.03] [wide=26] [s0=..] [s1=..]   -> yard.npz (heights, places), full/yard-<n>.png (pieces of 60 m)
Heights: the lowest measured surface at a place (solid.npz), the road from the ground map. Colours: from the film picture that came closest and saw the place. What no picture saw is continued from its surroundings."""
import sys, os, json, math, numpy as np, cv2
from concurrent.futures import ThreadPoolExecutor
from scipy.spatial import cKDTree
from scipy.ndimage import distance_transform_edt, gaussian_filter, median_filter
from common import *
from dots import undot
from pattern import moves
c,B,*r=sys.argv[1:]; B+='/'; o=dict(dot=.03,wide=26.,s0=-1e9,s1=1e9,cell=.25); [o.__setitem__(k,float(v)) for k,v in (a.split('=') for a in r)]; D=WORK+c+'/'; z=np.load(D+'scene.npz'); ps=np.load(D+'pose.npz') if os.path.exists(D+'pose.npz') else z; R,C,K,keys=ps['R'],ps['C'],z['K'],z['keys']; n=len(keys); w=np.load(B+'way.npz'); g=np.load(groundfile(c)); HS=json.load(open(B+'houses.json')); G=float(g['step'])
# ---- the way, a little longer at both ends
ws,wp,wt=w['s'],w['p'],w['t']; ds=float(ws[1]-ws[0]); m=int(12/ds); e=int(45/ds); a_=np.arange(m,0,-1)[:,None]*ds; b_=np.arange(1,e+1)[:,None]*ds; t0=wt[:8].mean(0); t0/=np.linalg.norm(t0); t1=wt[-8:].mean(0); t1/=np.linalg.norm(t1); wp=np.r_[wp[0]-a_*t0,wp,wp[-1]+b_*t1]; ws=np.r_[ws[0]-a_[:,0],ws,ws[-1]+b_[:,0]]; wt=np.stack([gaussian_filter(np.r_[np.tile(t0,(m,1)),wt,np.tile(t1,(e,1))][:,k],6,mode='nearest') for k in (0,1)],1); wt/=np.linalg.norm(wt,axis=1,keepdims=True); s0,s1=max(ws[0],o['s0']),min(ws[-1],o['s1'])
def place(s,d): p=np.stack([np.interp(s,ws,wp[:,k]) for k in (0,1)],-1); t=np.stack([np.interp(s,ws,wt[:,k]) for k in (0,1)],-1); t/=np.linalg.norm(t,axis=-1,keepdims=True); return p+np.stack([-t[...,1],t[...,0]],-1)*d[...,None]
at=lambda a,p,i=cv2.INTER_LINEAR: cv2.remap(a.astype(np.float32),((p[...,0]-g['x0'])/G).astype(np.float32),((p[...,1]-g['y0'])/G).astype(np.float32),i,borderMode=cv2.BORDER_REPLICATE)
# ---- heights on a grid of 25 cm
CE=o['cell']; gs=np.arange(s0,s1+CE/2,CE); gd=np.arange(-o['wide'],o['wide']+CE/2,CE); SS,DD=np.meshgrid(gs,gd,indexing='ij'); P=place(SS,DD); road=at(g['mask'],P,cv2.INTER_NEAREST)>.5; H0=at(g['height'],P); DR=json.load(open(B+'dress.json')) if os.path.exists(B+'dress.json') else {}; YJ=json.load(open(B+'yard.json')) if os.path.exists(B+'yard.json') else {}; mid=at(g['height'],place(gs,np.zeros_like(gs))[:,None])  # height of the middle of the road
v=np.load(D+'solid.npz')['v']; T=cKDTree(v[:,:2].astype(np.float32)); q=P.reshape(-1,2); Z=np.full(len(q),np.nan,np.float32)
for j in range(0,len(q),20000):
    for i,l in enumerate(T.query_ball_point(q[j:j+20000],.38,workers=8)):
        if len(l)>3: y=np.sort(v[l,2]); Z[j+i]=y[len(y)//12]
Z=Z.reshape(SS.shape); up=Z-mid; inside=np.zeros(Z.shape,bool)
for h in HS: d_=P-np.array(h['o']); x=d_@np.array(h['X']); y=d_@np.array(h['Y']); inside|=(x>-.3)&(x<h['Lx']+.3)&(y>-.3)&(y<h['Ly']+.3)
ok=np.isfinite(Z)&(up>-1.2)&(up<1.7)&~inside&~road
# levels given by hand (above the middle of the road), and the foot of every wall as the film shows it (dress.json: base)
def cells(p): m=np.zeros(Z.shape,np.uint8); cv2.fillPoly(m,[np.round([[(d+o['wide'])/CE,(s-s0)/CE] for s,d in p]).astype(np.int32)],1); return m>0
HAND=np.zeros(Z.shape,bool); LEVEL=np.zeros(Z.shape,bool)
for p,a in YJ.get('level',[]):
    m=cells(p)&~road
    if a is None: ok&=~m
    else: Z=np.where(m,mid+a,Z); ok|=m; HAND|=m; LEVEL|=m
PT_=cKDTree(P.reshape(-1,2))
for k,q_ in DR.items():
    h=next((h for h in HS if k.startswith(h['name']+'-')),None); part=k.split('-')[1]
    if h is None or 'base' not in q_ or part not in ('near','street'): continue
    top=h['eaves']+(0 if h.get('roof')=='hip' or (part=='near')==(h['ridge']=='y') else (h['Lx'] if part=='street' else h['Ly'])/2*math.tan(math.radians(h['tilt']))); zb=top-q_['base']; u=np.arange(0,h['Ly'] if part=='near' else h['Lx'],.12); A_,B_=np.array(h['X']),np.array(h['Y'])
    for off in (.15,.4,.7,1.,1.3): p=np.array(h['o'])+(B_ if part=='near' else A_)*u[:,None]-(A_ if part=='near' else B_)*off; k_=PT_.query(p)[1]; i_,j_=np.unravel_index(np.unique(k_),Z.shape); f_=~road[i_,j_]; Z[i_[f_],j_[f_]]=zb; ok[i_[f_],j_[f_]]=True; HAND[i_[f_],j_[f_]]=True
Z=np.where(road,H0,Z); ok|=road
# lower envelope over 1.5 m where the surface is rough (hedges, cars), then smooth; far places take the height of the nearest known one
f=np.where(ok,Z,9e3).astype(np.float32); low=cv2.erode(f,np.ones((7,7),np.uint8)); low=np.where(low>8e3,np.nan,low); rough=~road&~HAND&(np.where(ok,Z,np.inf)-np.nan_to_num(low,nan=-1e3)>.22); ok&=~rough; 
# gaps: from fine to coarse, every place takes the mean of what is known within the smallest reach that knows anything; heights above the way, so that slopes of the street stay
rel=np.where(ok,np.nan_to_num(Z-mid),0.); wgt=ok*np.where(HAND,6.,1.); base=np.zeros(Z.shape); have=np.zeros(Z.shape)
for sg in (1.2,2.5,5,10,20,40,90): a_n=gaussian_filter(wgt,sg,mode='nearest'); a_v=gaussian_filter(rel*wgt,sg,mode='nearest')/np.maximum(a_n,1e-9); k_=np.clip(a_n/.05,0,1)*(1-have); base+=a_v*k_; have+=k_
S2=base/np.maximum(have,1e-6); e_=lambda n: cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(n,n)); S2=cv2.morphologyEx(cv2.morphologyEx(S2.astype(np.float32),cv2.MORPH_OPEN,e_(27)),cv2.MORPH_CLOSE,e_(17)); S2=gaussian_filter(S2,3.4,mode='nearest')+mid   # heaps narrower than 7 m are bushes and cars, not ground
S2=np.where(HAND,gaussian_filter(np.where(HAND,np.nan_to_num(Z),S2),.8),S2); Z=np.where(road,Z,S2); 
# beside the road the ground rises or falls by at most a quarter of the distance; only a garden wall (strips.json) holds more earth, as much as it is high
edge,near_=distance_transform_edt(~road,return_indices=True); edge=edge*CE; foot_=H0[near_[0],near_[1]]; hold=np.zeros(Z.shape)
for q_ in (json.load(open(B+'strips.json')) if os.path.exists(B+'strips.json') else []):
    l_=np.array(q_['p'],float); l_=l_[np.argsort(l_[:,0])]; ln_=np.r_[0,np.cumsum(np.hypot(*np.diff(np.array(q_['p'],float),axis=0).T))]; sd=np.sign(np.mean(l_[:,1])) or 1.; in_=(gs>=l_[0,0]-.3)&(gs<=l_[-1,0]+.3); dl=np.interp(gs,l_[:,0],l_[:,1]); u_=np.interp(gs,l_[:,0],np.sort(ln_)); in_&=~np.any([(u_>c_[0])&(u_<c_[1]) for c_ in q_.get('cut',[])] or [np.zeros(len(gs),bool)],axis=0)
    top_=np.array(q_.get('top',[[0,q_['h']],[1,q_['h']]]),float); hh=np.interp(u_/ln_[-1],top_[:,0],top_[:,1])-.06 if 'alpha' not in q_ else np.full(len(gs),float(q_['alpha'][0]))
    if 'rows' in q_: hh=np.minimum(hh,q_['rows'][0][1]-.06)
    hold=np.where(in_[:,None]&(DD*sd>dl[:,None]*sd+.1),np.maximum(hold,hh[:,None]),hold)
hold=gaussian_filter(hold,(3,.6),mode='nearest'); far_=np.maximum(edge-.8,0); S3=np.clip(S2,foot_-.12-.18*far_,foot_+.14+.16*far_+hold); S2=np.where(LEVEL|road,S2,gaussian_filter(S3,(3,.8),mode='nearest')); Z=np.where(road,Z,S2)
k=np.clip(edge/1.,0,1); Z=np.where(road,Z,Z*k+(1-k)*np.where(np.abs(Z-H0)<.5,H0,Z)); 
if os.path.exists(B+'branches.json'): # where a side street or the way before and after the film begins, the ground goes over into it
    from branches import load
    _,BR=load(c,B,dict(Z=Z,s0=s0,s1=s1,cell=CE,wide=o['wide'],ws=ws,wp=wp,wt=wt)); sure=np.clip(gaussian_filter(ok*1.,3,mode='nearest')/.25,0,1)
    for b_ in BR:
        on,bs,bd,lat,bu=b_.source(P); wd=float(b_.q.get('paint',9)); zb=np.interp(bu,b_.u,b_.z)+b_.rise(bs,bd,lat,bu); k=np.clip((wd+3-np.abs(lat))/3,0,1)*on*(1-sure)*~road; k=gaussian_filter(k,2,mode='nearest')*on*~road; Z=Z*(1-k)+zb*k
print('heights known',round(float(ok.mean()),2),'highest garden above the road',round(float(np.nanquantile((Z-mid)[~road],.98)),2),flush=True)
# ---- colours
DOT=o['dot']; nu,nv=int((s1-s0)/DOT),int(2*o['wide']/DOT); TN=np.load(B+'tone.npz'); look=TN['look']; glass=TN['glass'].astype(np.float32); dark=TN['dark'].astype(np.float32); dots=np.load(D+'dots.npy',mmap_mode='r'); PT=np.load(D+'pattern.npy').astype(np.float32)/255 if os.path.exists(D+'pattern-at.npz') else None; MV=moves(D,n) if PT is not None else None; hood=cv2.dilate((cv2.imread(D+'uhood.png',0)>0).astype(np.uint8),np.ones((9,9)))>0; hood|=cv2.dilate(hood.astype(np.uint8),np.ones((141,1),np.uint8))>0   # the strip above the bonnet is darker
def clean(i):
    I=undot(cv2.imread(f'{D}u/{keys[i]:05d}.jpg')[...,::-1].astype(np.float32),dots[i])/255; return (((I-glass)/dark-(cv2.warpAffine(PT,np.float32([[1,0,MV[i,0]],[0,1,MV[i,1]]]),(W,H),borderMode=cv2.BORDER_REPLICATE)*float(MV[i,2]) if PT is not None else 0)-look[i,3:])/np.exp(look[i,:3])).astype(np.float32)
sums=np.zeros((nv,nu,3),np.float32); wsum=np.zeros((nv,nu),np.float32); cs=np.array([ws[np.linalg.norm(wp-C[i,:2],axis=1).argmin()] for i in range(n)])
def one(i):
    a,b=cs[i]+1.6,cs[i]+26; u0,u1=max(0,int((a-s0)/DOT)),min(nu,int((b-s0)/DOT))
    if u1-u0<8: return None
    s_=s0+(np.arange(u0,u1)+.5)*DOT; d_=o['wide']-(np.arange(nv)+.5)*DOT; step=8; S_,D_=np.meshgrid(np.r_[s_[::step],s_[-1]],np.r_[d_[::step],d_[-1]]); p=place(S_,D_); h=cv2.remap(Z.astype(np.float32),((D_+o['wide'])/CE).astype(np.float32),((S_-s0)/CE).astype(np.float32),cv2.INTER_LINEAR); X=np.concatenate([p,h[...,None]],-1)-C[i]; y=X@R[i].T; d3=np.maximum(y[...,2],.2); full=lambda q: cv2.remap(q.astype(np.float32),np.broadcast_to(np.arange(u1-u0)/step,(nv,u1-u0)).astype(np.float32),np.broadcast_to((np.arange(nv)/step)[:,None],(nv,u1-u0)).astype(np.float32),cv2.INTER_LINEAR,borderMode=cv2.BORDER_REPLICATE); d=full(y[...,2]); x=full(y[...,0]/d3*K[0,0]+K[0,2]); yy=full(y[...,1]/d3*K[1,1]+K[1,2]); ok=(d>1.6)&(x>25)&(x<W-25)&(yy>15)&(yy<H-3)
    m=np.fromfile(f'{D}plates/{i:04d}.map',np.uint8).reshape(216,384,2); far=.5*np.exp((m[...,0].astype(np.float32)-1)/254*math.log(400)); far[m[...,0]==0]=0; fm=cv2.remap(far,(x/5-.5).astype(np.float32),(yy/5-.5).astype(np.float32),cv2.INTER_NEAREST); ok&=np.abs(fm/np.maximum(d,.1)-1)<.16; lab=cv2.dilate((label(c,keys[i])>0).astype(np.uint8),np.ones((35,35)))|hood; ok&=cv2.remap(lab.astype(np.uint8),x,yy,cv2.INTER_NEAREST)==0
    if ok.sum()<50: return None
    t=cv2.remap(clean(i),x,yy,cv2.INTER_LINEAR); return u0,u1,t,(ok/np.maximum(d,1)**7).astype(np.float32)   # the nearest picture decides, so nothing blurs
with ThreadPoolExecutor(6) as ex:
    for j in range(0,n,24):
        for e in ex.map(one,range(j,min(n,j+24))):
            if e: u0,u1,t,w_=e; sums[:,u0:u1]+=t*w_[...,None]; wsum[:,u0:u1]+=w_
seen=wsum>0; img=np.where(seen[...,None],sums/np.maximum(wsum,1e-20)[...,None],0); print('colours from the film',round(float(seen.mean()),2),flush=True)
np.savez_compressed(B+'yard-raw.npz',img=(np.clip(img,0,1)*255).astype(np.uint8),seen=seen,s0=s0,s1=s1,dot=DOT,wide=o['wide']); np.savez(B+'yard.npz',P=P.astype(np.float32),Z=Z.astype(np.float32),road=road,s0=s0,s1=s1,cell=CE,wide=o['wide'],dot=DOT,ws=ws,wp=wp,wt=wt)
