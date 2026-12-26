"""Colour rules of all painted looks for the page (lookfield.py): one rule per half metre of the street and one per road user.
python looks.py <clip> <world> <actors or -> <folder with painted looks and list.json> [skip=look,...] [sky=1|only] [more=<folder of looknet.py>]     sky=1: also the sky of every look, put together from the painted pictures
-> public/real/<clip>/looks.bin; entry _rule (number of the rule of every point, and in the upper 6 bits how strongly it glows at night: lit windows) in <work>/<clip>/<world>/styles.pt"""
import sys, os, json, time, struct, numpy as np, torch
from concurrent.futures import ThreadPoolExecutor
from common import *
from lookfield import *
c,world,actors,folder,*rest=sys.argv[1:]; o=dict(skip='',sky='0',clouds=WORK+'skies',more=''); [o.__setitem__(*a.split('=',1)) for a in rest]; D=WORK+c+'/'; OUT='G:/Meine Ablage/SayBouBase/raw/Projects/TanitSimA/public/real/'+c+'/'; t0=time.time(); P=Pairs(c,folder); names=P.names(); W0=torch.load(D+world+'/world.pt',map_location='cpu',weights_only=False); P.tone=W0.get('look')
with ThreadPoolExecutor(10) as p: I=dict(zip(names,p.map(P.load,names)))
s=W0['splats']; X=s['means'].numpy().astype(np.float32); k=code(X,STEP[0]); cells,own,n=np.unique(k,return_inverse=True,return_counts=True); mid=np.stack([np.bincount(own,X[:,a]) for a in range(3)],-1)/n[:,None]; A=torch.load(D+actors+'/actors.pt',map_location='cpu',weights_only=False) if actors!='-' else None; ids=list(A['ids']) if A is not None else []
# more pictures of the same looks, painted by our own network (looknet.py) from other places: they count half
SETS=[(P,I,names,1.)]
if o['more'] and o['sky']!='only':
    P2=Pairs(c,o['more']); P2.tone=P.tone; n2=[q for q in P2.names() if q not in names]
    with ThreadPoolExecutor(10) as p: SETS=[(P,I,names,2.),(P2,dict(zip(n2,p.map(P2.load,n2))),n2,4.)]
C=cellsof([J[q][1][J[q][2]] for _,J,nn,_ in SETS for q in nn]); print('pictures',len(names),'rules',len(cells),'road users',len(ids),round(time.time()-t0),'s',flush=True); looks=[q for q in ('evening','night','rain','snow','sun','autumn') if os.path.isdir(f'{folder}/{q}') and q not in o['skip'].split(',')]
GLOW=np.array([1.,.70,.36]); glow=np.zeros(len(X),np.float32); near=np.zeros(len(X),np.float32)
def windows(F):
    """lit windows of the painted night: warm bright spots that no rule explains, put on the points seen there; the nearest picture decides"""
    for q in names:
        a,inside=P.painted('night',q)
        if a is None: continue
        im,Y,ok,lab=I[q]; m=ok&inside&(lab==0)
        if q.isdigit(): i=int(np.flatnonzero(P.keys==int(q))[0]); K=P.z['K']; R,E=P.z['R'][i],P.z['C'][i]; x0,y0,x1,y1=P.box; fx=float(K[0,0])*P.w/(x1-x0); fy=float(K[1,1])*P.h/(y1-y0); cx=(K[0,2]-x0)*P.w/(x1-x0); cy=(K[1,2]-y0)*P.h/(y1-y0)
        else: v=next(v for v in P.L['streets'] if v['name']==q); R,E=np.array(v['M']),np.array(v['X']); fx=fy=P.L['f']; cx=P.w/2; cy=P.L['cy']*P.h
        a=a/255.; r=np.zeros_like(a); r[m]=apply(F.rules(Y[m]),im[m]/255.); e=((a-r)/GLOW).mean(2); d=(Y-E)@R[2]; eye=float(E[2])
        lit=m&(e>.16)&(a.max(2)>.5)&(a[...,0]-a[...,2]>.12)&(Y[...,2]>eye-.9)&(d<55); lit=cv2.morphologyEx(lit.astype(np.uint8),cv2.MORPH_CLOSE,np.ones((3,3))); n_,b,st,_=cv2.connectedComponentsWithStats(lit); big=np.array([0]+[1 if 14<=st[j,4]<=5200 and st[j,4]>.45*st[j,2]*st[j,3] else 0 for j in range(1,n_)]); e=np.where(big[b]>0,np.clip(e,0,1),0).astype(np.float32); e=cv2.dilate(e,np.ones((3,3)))
        V=(X-E.astype(np.float32))@R.T.astype(np.float32); z_=V[:,2]; j=np.flatnonzero((z_>1.5)&(z_<55)); u=np.round(V[j,0]/z_[j]*fx+cx-.5).astype(int); w=np.round(V[j,1]/z_[j]*fy+cy-.5).astype(int); k_=(u>=3)&(w>=3)&(u<P.w-3)&(w<P.h-3); j,u,w=j[k_],u[k_],w[k_]; k_=(np.abs(d[w,u]-z_[j])<.12+.03*z_[j])&m[w,u]; j,u,w=j[k_],u[k_],w[k_]; score=1/z_[j]; k_=score>near[j]; glow[j[k_]]=e[w[k_],u[k_]]; near[j[k_]]=score[k_]
thin=np.zeros((4096,4096),bool); thin[::2,::2]=True   # of the many network pictures every fourth pixel is enough, with four times the weight
def bright(R):
    """the painted pictures in the sun have painted shadows; the page makes its own. So no place of a white wall may get much darker than the usual white wall"""
    st=torch.load(D+world+'/styles.pt',weights_only=False).get('_light')
    if st is None: return R
    c0=s['sh0'].numpy()*.28209479+.5
    m=np.stack([np.bincount(own,c0[:,a]) for a in range(3)],-1)/n[:,None]; up=np.abs(np.bincount(own,st['normal'].numpy()[:,2])/n); white=(m.mean(1)>.55)&(np.ptp(m,1)<.10)&(up<.35); y=(np.c_[m,np.ones(len(m))][:,None]@R)[:,0].mean(1); want=np.median(y[white])*.96; g=np.where(white,np.clip(want/np.maximum(y,.05),1,1.8),1.); print('white wall places',int(white.sum()),'made brighter',int((g>1.02).sum()),flush=True); return R*g[:,None,None]
def one(look):
    F=Field(C); U=[[np.zeros((4,4)),np.zeros((4,3))] for _ in ids]
    for P_,I_,q,k_ in [(P_,I_,q,k_) for P_,I_,nn,k_ in SETS for q in nn]:
        a,inside=P_.painted(look,q)
        if a is None: continue
        im,Y,ok,lab=I_[q]; eye=P.z['C'][np.flatnonzero(P.keys==int(q))[0]] if q.isdigit() else np.array(next(v for v in P_.L['streets'] if v['name']==q)['X']); d=np.linalg.norm(Y-eye,axis=-1); m=ok&inside&(lab==0)&(d<60); m&=True if I_ is I else thin[:m.shape[0],:m.shape[1]]; F.add(Y[m],im[m]/255.,a[m]/255.,k_/(1+(d[m]/12)**2))
        for j,u in enumerate(ids):
            m=ok&inside&(lab==u); g0=k_ if I_ is I else 1.
            if m.sum()>150: v=np.c_[im[m]/255.,np.ones(int(m.sum()))]; g=g0*min(1.,4000/m.sum()); U[j][0]+=g*v.T@v; U[j][1]+=g*v.T@(a[m]/255.)
    F.solve(); F.contrast(); windows(F) if look=='night' else None; R=F.rules(mid.astype(np.float32)); R=bright(R) if look=='sun' else R; pull=np.diag([.12,.12,.12,1.])*1500; return look,np.r_[R,np.stack([np.linalg.solve(a+pull,b+pull@F.whole) for a,b in U]).reshape(-1,4,3) if ids else np.zeros((0,4,3))].astype(np.float16),F.whole
if o['sky']!='only':
  with ThreadPoolExecutor(2) as p: done=list(p.map(one,looks))
if o['sky']!='only':
  head=json.dumps(dict(count=len(cells)+len(ids),looks=looks,whole={l:[round(float(v),5) for v in w.reshape(-1)] for l,_,w in done})).encode(); head+=b' '*(-len(head)%4)
  with open(OUT+'looks.bin','wb') as f: f.write(struct.pack('<II',0x534b4f4c,len(head))+head); [f.write(r.tobytes()) for _,r,_ in done]
f=D+world+'/styles.pt'; out=torch.load(f) if os.path.exists(f) else {}
if o['sky']!='0':
    # colours of the sky by height, from all painted pictures of the street; the clouds come from skies.py
    S_={l:np.zeros((1024*4096,3)) for l in looks}; N_={l:np.zeros(1024*4096) for l in looks}; v_,u_=np.mgrid[0:P.h,0:P.w].astype(np.float32); edge=np.ones_like(u_)
    for q in names:
        if q.isdigit(): i=int(np.flatnonzero(P.keys==int(q))[0]); K=P.z['K']; x0,y0,x1,y1=P.box; R=P.z['R'][i]; r=np.stack([(x0+(u_+.5)*(x1-x0)/P.w-K[0,2])/K[0,0],(y0+(v_+.5)*(y1-y0)/P.h-K[1,2])/K[1,1],np.ones_like(u_)],-1); z=np.load(f'{D}depth/{int(q):05d}.npz')['sky']; hh,ww=z.shape; sk=cv2.remap(z.astype(np.float32),(x0+(u_+.5)*(x1-x0)/P.w)*ww/W-.5,(y0+(v_+.5)*(y1-y0)/P.h)*hh/H-.5,cv2.INTER_LINEAR)>.97
        else: e=next(e for e in P.L['streets'] if e['name']==q); R=np.array(e['M']); r=np.stack([(u_+.5-P.w/2)/P.L['f'],(v_+.5-P.L['cy']*P.h)/P.L['f'],np.ones_like(u_)],-1); sk=~I[q][2]
        sk=cv2.erode(sk.astype(np.uint8),np.ones((9,9)),borderValue=1)>0; r=r[sk]@R; r/=np.linalg.norm(r,axis=1,keepdims=True); up=r[:,2]>-.02; r=r[up]; w=edge[sk][up]; k=np.clip((.5-np.arcsin(np.clip(r[:,2],-1,1))/np.pi)*1024,0,1023).astype(int)*4096+((np.arctan2(r[:,0],r[:,1])/np.pi+1)/2*4096).astype(int)%4096
        for l in looks:
            p_,inside=P.painted(l,q)
            if p_ is None: continue
            q_=(cv2.resize(p_,(P.w//4,P.h//4),interpolation=cv2.INTER_AREA)/255.).mean(2).astype(np.float32); m_=cv2.resize(sk.astype(np.float32),(P.w//4,P.h//4),interpolation=cv2.INTER_AREA); wide=cv2.GaussianBlur(q_*m_,(0,0),14)/np.maximum(cv2.GaussianBlur(m_,(0,0),14),1e-3); e_=p_.mean(2)/255.-cv2.resize(wide,(P.w,P.h),interpolation=cv2.INTER_LINEAR); bad=cv2.dilate(((e_<-.09)|(e_>(.07 if l=='night' else .30))).astype(np.uint8),np.ones((11,11)))>0   # poles, wires and roofs that the sky mask missed; lamps at night
            c_=p_[sk][up]/255.; g=w*(inside&~bad)[sk][up]; N_[l]+=np.bincount(k,g,1024*4096); S_[l]+=np.stack([np.bincount(k,g*c_[:,j],1024*4096) for j in range(3)],-1)
    e_=(.5-(np.arange(1024)+.5)/1024)*180
    for l in looks:
        n=N_[l].reshape(1024,4096).sum(1); m=S_[l].reshape(1024,4096,3).sum(1); ok=(n>2000)&(e_>1.5); g_=lambda a: cv2.GaussianBlur(a.astype(np.float64).reshape(1024,-1),(1,0),sigmaX=.01,sigmaY=6); want=g_(m*ok[:,None])/np.maximum(g_((n*ok)[:,None]),1e-6); r_=np.flatnonzero(ok); want[:r_[0]]=want[r_[0]:r_[0]+12].mean(0); want[r_[-1]:]=want[r_[-1]-5:r_[-1]].mean(0)
        # the night sky of skies.py has a far town at its lower edge
        a=rgb(f"{o['clouds']}/{l}.png").astype(np.float32)/255.; h,w=a.shape[:2]; y=np.clip((1-e_/55)*h-.5,0,h-1).astype(np.float32); X_,Y_=np.meshgrid(((np.arange(4096)+.5)*w/4096-.5).astype(np.float32),y); b=cv2.remap(a,X_,Y_,cv2.INTER_AREA if w<4096 else cv2.INTER_LINEAR,borderMode=cv2.BORDER_REPLICATE)
        # the painted pictures give the broad colour of every height, the wide sky gives only the clouds
        ring=np.concatenate([b[:,-1024:],b,b[:,:1024]],1); small=cv2.GaussianBlur(cv2.resize(ring,(ring.shape[1]//8,ring.shape[0]),interpolation=cv2.INTER_AREA),(0,0),sigmaX=28,sigmaY=10); d=b-cv2.resize(small,(ring.shape[1],ring.shape[0]),interpolation=cv2.INTER_LINEAR)[:,1024:-1024]
        high=np.clip((e_-40)/30,0,1)[:,None,None]; low=(np.clip((e_-7)/8,0,1)*.35 if l=='night' else np.clip(e_/2.5,0,1))[:,None,None]; out[l]=dict(sky=torch.from_numpy(np.clip(want[:,None]+d*(1-high)*low,0,1).astype(np.float32)).permute(2,0,1)[None],full=True)
if o['sky']!='only': out['_rule']=dict(world=torch.from_numpy(own.astype(np.int64)|np.round(np.clip(glow,0,1)*63).astype(np.int64)<<26),users=(A['splats']['oid'].round().long()+len(cells)) if A is not None else None)
torch.save(out,f); print('points that glow at night',int((glow>.1).sum())); print('looks',looks,round(os.path.getsize(OUT+'looks.bin')/1e6,1),'MB',round(time.time()-t0),'s')
