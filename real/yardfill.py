"""Completes the ground picture of yard.py: keeps the film where it is really ground (kept areas), continues the rest with the right material taken from the film itself.
python yardfill.py <folder with yard-raw.npz, yard.json> [clip]   -> full/yard-<n>.png (pieces of 60 m, d from the left edge down)
yard.json: {keep:[polygon in (s,d),..], drop:[polygon,..], src:{name:[s0,s1,d0,d1]}, areas:[[name, polygon],..], rest: name; later areas win; holes: name for gaps inside the road;
dull: 0..1 how much colour the road loses (a wet road shows the sky and the brake lights of that moment, not its own colour), vivid: [polygon,..] painted areas that keep it; stone: [names] made grey;
lines: [{p:[[s,d],..], w: width, clear: half width of the strip that is laid new, dash?: [length, period, first]},..] painted lines that the measuring made wavy;
kerbs: [{p:[[s,d],..] smooth way through these places, w?: width of the stone, side?: 1 | -1 on which side of the way the gutter lies}] kerbs that the film shows at a wrong place}"""
import sys, os, json, numpy as np, cv2
from concurrent.futures import ThreadPoolExecutor
from dress import quilt
B=sys.argv[1]+'/'; q=np.load(B+'yard-raw.npz'); J=json.load(open(B+'yard.json')); img=q['img'][...,::-1].astype(np.float32); seen=q['seen']; s0,dot,wide=float(q['s0']),float(q['dot']),float(q['wide']); H,W=seen.shape
def poly(p): m=np.zeros((H,W),np.uint8); cv2.fillPoly(m,[np.round([[(s-s0)/dot,(wide-d)/dot] for s,d in p]).astype(np.int32)],1); return m>0
keep=np.zeros((H,W),bool)
for p in J['keep']: keep|=poly(p)
for p in J.get('drop',[]): keep&=~poly(p)
known=keep&seen; known=cv2.morphologyEx(known.astype(np.uint8),cv2.MORPH_OPEN,np.ones((9,9)))>0; known=cv2.erode(known.astype(np.uint8),np.ones((3,3)))>0
names=list(J['src']); kind=np.full((H,W),names.index(J['rest']),np.uint8)
for n,p in J['areas']: kind[poly(p)]=names.index(n)
def patch(n):
    a,b,c,d=J['src'][n]; x=img[int((wide-d)/dot):int((wide-c)/dot),int((a-s0)/dot):int((b-s0)/dot)].copy(); low=cv2.GaussianBlur(x,(0,0),18,borderType=cv2.BORDER_REFLECT); return x-low+(.35*low+.65*np.median(x.reshape(-1,3),0) if n in J.get('uneven',[]) else np.median(x.reshape(-1,3),0))
SRC=[patch(n) for n in names]
for j,n in enumerate(names):
    if n in J.get('stone',[]): m_=np.median(SRC[j].reshape(-1,3),0); SRC[j]=SRC[j]+(m_.mean()+.25*(m_-m_.mean())-m_)
[print(n,p.shape[:2],np.median(p.reshape(-1,3),0).round()[::-1]) for n,p in zip(names,SRC)]
rd=np.zeros((H,W),bool)
for p in J.get('road',[]): rd|=poly(p)
if J.get('holes'): kind[rd]=names.index(J['holes'])
if J.get('dull'):
    dull=rd.copy()
    for p in J.get('greyed',[]): dull|=poly(p)   # pavements and paths that shine as well
    dull&=known
    for p in J.get('vivid',[]): dull&=~poly(p)
    m_=cv2.erode(dull.astype(np.uint8),np.ones((3,3)))>0; med_=np.median(img[m_][::97],0); med_=med_-med_.mean(); grey=img.mean(-1,keepdims=True); w_=cv2.GaussianBlur(dull.astype(np.float32),(0,0),4)[...,None]*float(J['dull']); img=(img*(1-w_)+(grey+med_)*w_).astype(np.float32); print('colour of the road without reflections',med_.round(1)[::-1])
def strip(q_):
    """the ground along a painted line: columns, rows, how far across (dots)"""
    p=np.array(q_['p'],float); xs_=np.arange(max(0,int((p[0,0]-s0)/dot)),min(W,int((p[-1,0]-s0)/dot))); from_=(wide-np.interp(s0+(xs_+.5)*dot,p[:,0],p[:,1]))/dot; c_=int(q_['clear']/dot); y_=np.arange(-c_-6,c_+7)[:,None]; at_=np.clip(np.round(from_)[None,:]+y_,0,H-1).astype(int); return xs_,from_,c_,y_,at_,np.broadcast_to(xs_[None],at_.shape)
if J.get('lines'):   # the old line goes: the lane on its left and its right closes over it
    lum_=img.mean(-1); free_=known&(lum_-cv2.GaussianBlur(lum_,(0,0),22)<12); free_=cv2.erode(free_.astype(np.uint8),np.ones((5,9)))>0
    for q_ in J['lines']:
        xs_,from_,c_,y_,at_,X_=strip(q_); up_=np.clip(at_-2*c_-14,0,H-1); dn_=np.clip(at_+2*c_+14,0,H-1); k_=np.clip((y_+c_)/(2.*c_),.02,.98); a_,b_=(1-k_)*free_[up_,X_],k_*free_[dn_,X_]; g_=lambda x: cv2.GaussianBlur(x.astype(np.float32),(0,0),sigmaX=40,sigmaY=3); low_=g_(img[up_,X_]*a_[...,None]+img[dn_,X_]*b_[...,None])/np.maximum(g_(a_+b_),1e-3)[...,None]; ok_=g_(a_+b_)>.05
        fine_=np.where(free_[up_,X_][...,None],img[up_,X_]-cv2.GaussianBlur(img[up_,X_],(0,0),6),np.where(free_[dn_,X_][...,None],img[dn_,X_]-cv2.GaussianBlur(img[dn_,X_],(0,0),6),0)); e_=(np.clip((c_+6-np.abs(y_))/6.,0,1)*ok_)[...,None]; img[at_,X_]=img[at_,X_]*(1-e_)+(low_+np.clip(fine_,-14,14))*e_; known[at_,X_]|=(np.abs(y_)<=c_)&ok_
def paintlines(o):
    for q_ in J.get('lines',[]):
        xs_,from_,c_,y_,at_,X_=strip(q_); ln=np.clip(q_['w']/2/dot+.8-np.abs(at_-from_[None]),0,1)
        if q_.get('dash'): a_,b_,f_=q_['dash']; ph=(s0+(xs_+.5)*dot-f_)%b_; ln=ln*np.clip(np.minimum(ph,a_-ph)/.05,0,1)[None]
        n1_=cv2.GaussianBlur(np.random.default_rng(4).normal(size=ln.shape).astype(np.float32),(0,0),3)*6; ln=(ln*np.clip(.86+n1_*.12,.45,1))[...,None]; o[at_,X_]=o[at_,X_]*(1-ln)+np.array(q_.get('colour',[196,198,197]))[::-1]*ln
# gaps in the road (where filmed cars drove) are closed with the same lane a little before and after: wheel tracks and tones run on
lm=img.mean(-1); mark=(lm-cv2.GaussianBlur(lm,(0,0),22)>16)&rd; mark=cv2.dilate(mark.astype(np.uint8),np.ones((5,9)))>0   # painted lines are never copied
n_,lab_,st_,_=cv2.connectedComponentsWithStats(cv2.dilate((rd&~known).astype(np.uint8),np.ones((25,61))),connectivity=8); closed=0
for i in range(1,n_):
    x,y,w_,h_=st_[i,:4]
    if w_*dot>27: continue
    m=(lab_[y:y+h_,x:x+w_]==i)&rd[y:y+h_,x:x+w_]&~known[y:y+h_,x:x+w_]
    if not m.any(): continue
    k=np.linspace(0,1,w_)[None,:]; k=np.broadcast_to(k*k*(3-2*k),(h_,w_)); S_=[]
    for sg,wt in ((-1,1-k),(1,k)):
        for lag in (w_+12,w_+90,2*w_+40):   # the first shift that knows most of the gap
            a0=x+sg*lag
            if a0<0 or a0+w_>W: continue
            kn=known[y:y+h_,a0:a0+w_]&~mark[y:y+h_,a0:a0+w_]
            if (kn&m).sum()>.9*m.sum(): S_.append((img[y:y+h_,a0:a0+w_].copy(),wt*kn)); break
    if not S_: continue
    ws_=sum(s[1] for s in S_); t=sum(s[0]*s[1][...,None] for s in S_)/np.maximum(ws_,1e-4)[...,None]; m&=ws_>1e-3; closed+=int(m.sum())
    # the tone of the piece goes over into what lies before and after it, row by row, and its edge is soft
    o_=img[y:y+h_,x:x+w_]; kn=known[y:y+h_,x:x+w_]&(ws_>1e-3); far_=max(12,w_//8); dv=(o_-t)*kn[...,None]; g1=lambda a: cv2.GaussianBlur(a.astype(np.float32),(0,0),6,borderType=cv2.BORDER_REPLICATE)
    side_=[g1(np.repeat(dv[:,q].sum(1,keepdims=True),2,1))[:,:1]/np.maximum(g1(np.repeat(kn[:,q].sum(1)[:,None,None].astype(np.float32),2,1)).reshape(h_,2,-1)[:,:1],1e-3) for q in (slice(0,far_),slice(-far_,None))]; k3=np.linspace(0,1,w_)[None,:,None]; t=t+np.clip(side_[0]*(1-k3)+side_[1]*k3,-25,25)
    soft_=np.clip(cv2.GaussianBlur(cv2.dilate(m.astype(np.uint8),np.ones((9,9))).astype(np.float32),(0,0),3)*1.6,0,1); soft_=np.where(m,1,soft_*(ws_>1e-3)*(rd&~mark)[y:y+h_,x:x+w_])[...,None]; o_[:]=o_*(1-soft_)+t*soft_; known[y:y+h_,x:x+w_]|=m
print('road closed from the same lane',round(closed*dot*dot,1),'m2, left',round(float((rd&~known).sum())*dot*dot,1),'m2')
# slow differences of brightness on the road (shadows of filmed cars, neighbouring pictures): every lane takes its usual brightness of the 40 m around
f=8; sm=lambda a: cv2.resize(a.astype(np.float32),(W//f,H//f),interpolation=cv2.INTER_AREA); k_=sm(known&rd); L=sm(img.mean(-1)*(known&rd)); b=lambda a,x,y: cv2.GaussianBlur(a,(0,0),sigmaX=x,sigmaY=y,borderType=cv2.BORDER_REPLICATE); n1,n2=b(k_,2.2,1.2),b(k_,70,1.6); g=np.clip((b(L,70,1.6)/np.maximum(n2,1e-3))/np.maximum(b(L,2.2,1.2)/np.maximum(n1,1e-3),5),.7,1.9); g=np.where((n1>.05)&(n2>.02),g,1).astype(np.float32); g=cv2.resize(1+(g-1)*.85,(W,H),interpolation=cv2.INTER_LINEAR); img=np.where((known&rd)[...,None],img*g[...,None],img)
# dark spots of less than 2 m on the road (reflections, traces of filmed cars) are lifted to the usual brightness around them; what is bright, the markings, stays
q4=4; small=lambda a: cv2.resize(a.astype(np.float32),(W//q4,H//q4),interpolation=cv2.INTER_AREA); kr=small(known&rd); lum=np.where(kr>.5,small(img.mean(-1)*(known&rd))/np.maximum(kr,1e-3),0); med=cv2.medianBlur(np.clip(lum,0,255).astype(np.uint8),35).astype(np.float32); fine_=cv2.GaussianBlur(lum,(0,0),1.6); gain=np.where((kr>.9)&(med>10)&(fine_>5),np.clip(med*.965/np.maximum(fine_,5),1,1.7),1).astype(np.float32); gain=cv2.resize(cv2.GaussianBlur(gain,(0,0),1.2),(W,H),interpolation=cv2.INTER_LINEAR); img=np.where((known&rd)[...,None],img*gain[...,None],img)
out=img.copy(); step=2000
def piece(x0):
    a,b=max(0,x0-60),min(W,x0+step+60); o=img[:,a:b].copy(); k=known[:,a:b].copy(); kd=kind[:,a:b]
    for j,s in enumerate(SRC):
        m=(kd==j)&~k
        if not m.any(): continue
        want=k|m; t=quilt(np.where(k[...,None],o,0),k|~want,s,j*1000+x0,block=64,lap=18,pick=1.6); o[m]=t[m]; k|=m
    return x0,a,o
known_all=known
with ThreadPoolExecutor(6) as ex:
    for x0,a,o in ex.map(piece,range(0,W,step)): e=min(W,x0+step); out[:,x0:e]=o[:,x0-a:e-a]
paintlines(out)
# where a side street begins (or the way before and after the film) nothing is known: the piece of the filmed street that is laid there (branches.py) goes on into this picture
if os.path.exists(B+'branches.json'):
    from branches import load
    yd=np.load(B+'yard.npz'); m_,BR=load(sys.argv[2] if len(sys.argv)>2 else 'village',B); CE=float(yd['cell']); xs=((np.arange(W)+.5)*dot/CE).astype(np.float32); ys=((2*wide-(np.arange(H)+.5)*dot)/CE).astype(np.float32); PP=yd['P']; hold=cv2.GaussianBlur(cv2.dilate(known.astype(np.uint8),np.ones((15,15))).astype(np.float32),(0,0),9)
    for b_ in BR:
        on,_,_,lat,u=b_.source(PP); wd=float(b_.q.get('paint',9)); on&=(np.abs(lat)<wd+1)
        if not on.any(): continue
        a0,a1=np.flatnonzero(on.any(1))[[0,-1]]; x0,x1=max(0,int(a0*CE/dot)-8),min(W,int(a1*CE/dot)+8); c0,c1=np.flatnonzero(on.any(0))[[0,-1]]; r0,r1=max(0,int((2*wide-c1*CE)/dot)-8),min(H,int((2*wide-c0*CE)/dot)+8); gx,gy=np.broadcast_to(ys[r0:r1,None],(r1-r0,x1-x0)).astype(np.float32),np.broadcast_to(xs[None,x0:x1],(r1-r0,x1-x0)).astype(np.float32); up=lambda a: cv2.remap(a.astype(np.float32),gx,gy,cv2.INTER_LINEAR); U_,A_,O_=up(u),up(lat),up(on)
        for at,sa,sb,rev in b_.pieces:
            q=(U_>=at)&(U_<at+sb-sa)&(O_>.98)&(np.abs(A_)<wd)
            if not q.any(): continue
            ss=np.where(rev,sb-(U_-at),sa+U_-at); dd=m_.middle(ss)+(-A_ if rev else A_); t=cv2.remap(out,((ss-s0)/dot).astype(np.float32),((wide-dd)/dot).astype(np.float32),cv2.INTER_LINEAR); k=((1-hold[r0:r1,x0:x1])*np.clip((wd-np.abs(A_))/1.,0,1)*q)[...,None]; out[r0:r1,x0:x1]=out[r0:r1,x0:x1]*(1-k)+t*k
# filled places of the road take the slow tone of the film around them
q_=rd&~known; f=8
if q_.any():
    def low(x,m,s): w=sm(m); return np.stack([b(sm(x[...,k]*m),s*1.6,s) for k in range(3)],-1)/np.maximum(b(w,s*1.6,s),1e-4)[...,None],b(w,s*1.6,s)
    A,wa=low(img,known&rd,9); F_,wf=low(out,q_,3); w=(np.clip(wa/.04,0,1)*np.clip(wf/.02,0,1))[...,None]; add=cv2.resize(((A-F_)*w).astype(np.float32),(W,H),interpolation=cv2.INTER_LINEAR); soft=cv2.GaussianBlur(q_.astype(np.float32),(0,0),3)[...,None]*q_[...,None]; out=out+add*soft
for q_ in J.get('kerbs',[]):
    from scipy.interpolate import PchipInterpolator
    p=np.array(q_['p'],float); l_=np.r_[0,np.cumsum(np.hypot(*np.diff(p,axis=0).T))]; t_=np.arange(0,l_[-1],.05); c_=np.stack([PchipInterpolator(l_,p[:,k])(t_) for k in (0,1)],1); uv=np.stack([(c_[:,0]-s0)/dot,(wide-c_[:,1])/dot],1); a_,b_=np.floor(uv.min(0)-40).astype(int),np.ceil(uv.max(0)+40).astype(int); X_,Y_=np.meshgrid(np.arange(a_[0],b_[0]),np.arange(a_[1],b_[1])); from scipy.spatial import cKDTree
    n_,i_=cKDTree(uv).query(np.stack([X_.ravel(),Y_.ravel()],1)); tn=np.gradient(uv,axis=0); tn/=np.linalg.norm(tn,axis=1)[:,None]; r_=np.stack([X_.ravel(),Y_.ravel()],1)-uv[i_]; lat=((tn[i_,0]*r_[:,1]-tn[i_,1]*r_[:,0])*q_.get('side',1)*dot).reshape(X_.shape); al=t_[i_].reshape(X_.shape); far_=(n_.reshape(X_.shape)*dot>np.abs(lat)+.03); w_=q_.get('w',.15); rn=np.random.default_rng(7); noise=cv2.GaussianBlur(rn.normal(size=X_.shape).astype(np.float32),(0,0),1.2)*9+cv2.GaussianBlur(rn.normal(size=X_.shape).astype(np.float32),(0,0),9)*40
    ends=np.clip(np.minimum(al,l_[-1]-al)/.5,0,1)*~far_; stone=np.clip((w_/2-np.abs(lat))/dot+.5,0,1)*ends; gutter=np.exp(-np.clip(lat-w_/2,0,9)/.16)*(lat>w_/2)*ends*.45; joint=1-.35*np.exp(-(((al+.5)%1-.5)/.012)**2); o_=out[a_[1]:b_[1],a_[0]:b_[0]]; o_=o_*(1-gutter[...,None]); out[a_[1]:b_[1],a_[0]:b_[0]]=o_*(1-stone[...,None])+((np.array(q_.get('colour',[128,127,122]))[::-1]+noise[...,None])*joint[...,None])*stone[...,None]
os.makedirs(B+'full',exist_ok=True); [os.remove(B+'full/'+f) for f in os.listdir(B+'full') if f.startswith('yard-')]
for i,x0 in enumerate(range(0,W,step)): cv2.imwrite(f'{B}full/yard-{i}.png',np.clip(out[:,x0:x0+step],0,255).astype(np.uint8))
json.dump(dict(step=step,pieces=len(range(0,W,step)),width=W),open(B+'yard-pieces.json','w')); print('from the film',round(float(known.mean()),2))
