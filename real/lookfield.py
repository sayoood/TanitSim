"""Looks as a field of colour rules. Pairs of pictures (film, and the same picture painted in another weather or light) say how the colour changes at a place of the street.
For every half metre a rule with 12 numbers (new colour = 3 x 3 matrix x old colour + 3 numbers) is computed in closed form from all pixels of all pairs that show the place;
where little is known the rule of the wider surroundings holds (2 m, 8 m, whole street). The page applies the rule to the sharp picture, so nothing moves and nothing blurs.
Used by looks.py; as a program: python lookfield.py <clip> <folder with looks and list.json>   tests on pictures left out"""
import sys, os, json, math, time, numpy as np, cv2
from concurrent.futures import ThreadPoolExecutor
from common import *
STEP=(.5,2.,8.); PULL=tuple(float(v) for v in os.environ.get('PULL','30,120,800').split(','))   # size of the cells; how many pixels of doubt pull a rule towards the wider one
def rgb(f,size=None): im=cv2.cvtColor(cv2.imread(f),cv2.COLOR_BGR2RGB); return im if size is None or im.shape[1::-1]==tuple(size) else cv2.resize(im,tuple(size),interpolation=cv2.INTER_AREA)
class Pairs:
    """painted pictures with the place of every pixel"""
    def __init__(s,c,folder,streets='f31b'):
        s.D=WORK+c+'/'; s.c=c; s.F=folder; s.L=json.load(open(folder+'/list.json')); s.w,s.h=s.L['size']; s.box=s.L['box']; z=np.load(s.D+'scene.npz'); s.z=z; s.keys=z['keys']; s.hood=cv2.resize(cv2.imread(s.D+'uhood.png',0)[s.box[1]:s.box[3],s.box[0]:s.box[2]],(s.w,s.h),interpolation=cv2.INTER_NEAREST)>0; s.streets=streets; s.tone=None
    def film(s,k):
        i=int(np.flatnonzero(s.keys==k)[0]); x0,y0,x1,y1=s.box; K=s.z['K']; f=float(K[0,0]); q=np.load(f'{s.D}depth/{k:05d}.npz'); v,u=np.mgrid[0:s.h,0:s.w].astype(np.float32); U=x0+(u+.5)*(x1-x0)/s.w; V=y0+(v+.5)*(y1-y0)/s.h; hh,ww=q['depth'].shape; g=lambda a,m=cv2.INTER_LINEAR: cv2.remap(a.astype(np.float32),U*ww/W-.5,V*hh/H-.5,m,borderMode=cv2.BORDER_REPLICATE); d=g(q['depth']); sky=g(q['sky']); lab=cv2.resize(label(s.c,k)[y0:y1,x0:x1],(s.w,s.h),interpolation=cv2.INTER_NEAREST)
        X=np.stack([(U-K[0,2])/f*d,(V-K[1,2])/f*d,d],-1)@s.z['R'][i]+s.z['C'][i]; im=rgb(f'{s.D}u/{k:05d}.jpg')[y0:y1,x0:x1]
        # the phone changes its colours while it films (world.pt: look). The rules start from the steady colours of the points
        if s.tone is not None: t=np.array(s.tone[i],np.float32); im=(np.clip((im/255.-t[3:])/np.exp(t[:3]),0,1)*255+.5).astype(np.uint8)
        return im,X.astype(np.float32),(sky<.05)&~s.hood,lab
    def street(s,v):
        own=f"{s.F}/base/{v['name']}"; own=own if os.path.exists(own+'.npz') else None; q=np.load(own+'.npz' if own else f"{s.D}{s.streets}/{v['name']}-new.npz"); d=q['depth'].astype(np.float32); sky=(q['sky']>0) if 'sky' in q else (q['real'].astype(np.float32)<-.5); hh,ww=d.shape; y,x=np.mgrid[0:hh,0:ww].astype(np.float32); X=np.stack([(x+.5-ww/2)/s.L['f']*d,(y+.5-s.L['cy']*s.h)/s.L['f']*d,d],-1)@np.array(v['M'])+np.array(v['X']); f=own+'.png' if own else next(p for p in (f"{s.F}/../src2/{v['name']}.png",f"{s.F}/../src/{v['name']}.png") if os.path.exists(p)); return rgb(f,(ww,hh)),X.astype(np.float32),~sky,np.zeros((hh,ww),np.int32)
    def names(s): return [f'{k:05d}' for k in s.L['film']]+[v['name'] for v in s.L['streets']]
    def load(s,n):
        im,X,ok,lab=s.film(int(n)) if n.isdigit() else s.street(next(v for v in s.L['streets'] if v['name']==n)); im=im if im.shape[1]==s.w else cv2.resize(im,(s.w,s.h),interpolation=cv2.INTER_AREA); return im,X,ok,lab
    def painted(s,look,n):
        f=f'{s.F}/{look}/{n}.png'
        if not os.path.exists(f): return None,None
        a=rgb(f,(s.w,s.h)); m=f'{s.F}/{look}/{n}-inside.png'; return a,(cv2.resize(cv2.imread(m,0),(s.w,s.h),interpolation=cv2.INTER_NEAREST)>250) if os.path.exists(m) else np.ones((s.h,s.w),bool)
def code(X,step): i=np.floor(X/step).astype(np.int64)+(1<<20); return i[...,0]<<42|i[...,1]<<21|i[...,2]
class Field:
    """sums per cell on three sizes, then rules from coarse to fine"""
    def __init__(s,cells): s.cells=cells; s.n=[len(c) for c in cells]; s.A=[np.zeros((n+1,4,4)) for n in s.n]; s.B=[np.zeros((n+1,4,3)) for n in s.n]; s.Q=[np.zeros((n+1,3)) for n in s.n]; s.M=None; s.more=1.
    def at(s,l,X): k=code(X,STEP[l]); i=np.searchsorted(s.cells[l],k); i=np.minimum(i,s.n[l]-1); return np.where(s.cells[l][i]==k,i,s.n[l])
    def add(s,X,c,p,w):
        v=np.c_[c,np.ones(len(c))]
        for l in range(3):
            i=s.at(l,X); m=s.n[l]+1
            for a in range(4):
                for b in range(a,4): q=np.bincount(i,w*v[:,a]*v[:,b],m); s.A[l][:,a,b]+=q; s.A[l][:,b,a]=s.A[l][:,a,b]
                for b in range(3): s.B[l][:,a,b]+=np.bincount(i,w*v[:,a]*p[:,b],m)
            for b in range(3): s.Q[l][:,b]+=np.bincount(i,w*p[:,b]**2,m)
    def solve(s):
        A,B=s.A[2].sum(0),s.B[2].sum(0); M=np.linalg.solve(A+np.eye(4)*1e-3*A[3,3],B+np.eye(4,3)*1e-3*A[3,3]); s.whole=M; up=np.broadcast_to(M,(s.n[2]+1,4,3)).copy(); s.M=[None]*3; prior=np.diag([.12,.12,.12,1.])
        for l in (2,1,0):
            if l<2: c=(np.stack([s.cells[l]>>42,s.cells[l]>>21&(1<<21)-1,s.cells[l]&(1<<21)-1],-1)-(1<<20)+.5)*STEP[l]; up=np.r_[s.M[l+1][s.at(l+1,c)],s.whole[None]]
            P=prior*PULL[l]; s.M[l]=np.linalg.solve(s.A[l]+P,s.B[l]+P@up); s.M[l][-1]=s.whole
        return s.M[0]
    def contrast(s,most=1.45):
        """A rule from averages is always a little flat, because painted lines never lie exactly on filmed ones. Every rule is turned up around the mean colour of its place
        until the contrast inside the cells (2 m) is as strong as in the painted pictures."""
        n=s.A[1][:,3,3]; ok=n>400; m=s.A[1][ok][:,:3,3]/n[ok,None]; S=s.A[1][ok][:,:3,:3]/n[ok,None,None]-m[:,:,None]*m[:,None,:]; p=s.B[1][ok][:,3]/n[ok,None]; vp=s.Q[1][ok]/n[ok,None]-p*p; M=s.M[1][ok][:,:3]; vm=np.einsum('nia,nij,nja->na',M,S,M); s.more=float(np.clip(np.sqrt((n[ok]*vp.sum(1)).sum()/(n[ok]*vm.sum(1)).sum()),1,most))
        for l in range(3):
            N=s.A[l][:,3,3]; far=(s.A[2].sum(0)[:3,3]/s.A[2].sum(0)[3,3]); x=(s.A[l][:,:3,3]+far*20)/(N+20)[:,None]
            if l<2: c=(np.stack([s.cells[l]>>42,s.cells[l]>>21&(1<<21)-1,s.cells[l]&(1<<21)-1],-1)-(1<<20)+.5)*STEP[l]; i=np.r_[s.at(l+1,c),s.n[l+1]]; X=s.A[l+1]; x=(s.A[l][:,:3,3]+(X[i][:,:3,3]+far*20)/(X[i][:,3,3]+20)[:,None]*60)/(N+60)[:,None]
            s.M[l]=s.M[l].copy(); s.M[l][:,3]+=(1-s.more)*np.einsum('ni,nia->na',x,s.M[l][:,:3]); s.M[l][:,:3]*=s.more
        return s.more
    def rules(s,X,smooth=True):
        """rule at places: the eight cells around, softly mixed; cells without own pixels take the wider rule"""
        M=s.M[0].reshape(-1,12); wide=lambda X: next_(s,X); f=X/STEP[0]-.5; i0=np.floor(f); t=(f-i0).astype(np.float32); out=np.zeros((len(X),12),np.float32); W_=np.zeros(len(X),np.float32)
        for a in range(8):
            o=np.array([a&1,a>>1&1,a>>2]); i=s.at(0,(i0+o+.5)*STEP[0]); g=np.where(o,t,1-t).prod(1)*(i<s.n[0]); out+=M[i]*g[:,None]; W_+=g
        bad=W_<.05; r=out/np.maximum(W_,1e-6)[:,None]
        if bad.any(): i=s.at(1,X[bad]); r[bad]=np.where((i<s.n[1])[:,None],s.M[1].reshape(-1,12)[i],s.M[2].reshape(-1,12)[s.at(2,X[bad])])
        return r.reshape(-1,4,3)
def cellsof(Xs): return [np.unique(np.concatenate([np.unique(code(X,q)) for X in Xs])) for q in STEP]
def apply(M,c): return np.einsum('ni,nij->nj',np.c_[c,np.ones(len(c),np.float32)],M)
if __name__=='__main__':
    c,folder=sys.argv[1:3]; P=Pairs(c,folder); names=P.names(); t0=time.time()
    with ThreadPoolExecutor(8) as p: I=dict(zip(names,p.map(P.load,names)))
    held=names[4::9]; cells=cellsof([I[n][1][I[n][2]] for n in names]); print('pictures',len(names),'left out',held,'cells',[len(q) for q in cells],round(time.time()-t0),'s',flush=True); rep={}
    for look in [q for q in ('evening','night','rain','snow','sun','autumn') if os.path.isdir(f'{folder}/{q}')]:
        F=Field(cells)
        for n in names:
            if n in held: continue
            a,inside=P.painted(look,n)
            if a is None: continue
            im,X,ok,lab=I[n]; m=ok&inside&(lab==0); d=np.linalg.norm(X-(P.z['C'][np.flatnonzero(P.keys==int(n))[0]] if n.isdigit() else np.array(next(v for v in P.L['streets'] if v['name']==n)['X'])),axis=-1); m&=d<60; F.add(X[m],im[m]/255.,a[m]/255.,1/(1+(d[m]/12)**2))
        F.solve(); e=[]; sheet=[]
        for n in held:
            a,inside=P.painted(look,n)
            if a is None: continue
            im,X,ok,lab=I[n]; m=ok&inside; r=im/255.; r[m]=apply(F.rules(X[m]),im[m]/255.); r=np.clip(r,0,1); g=np.clip(apply(np.broadcast_to(F.whole,(int(m.sum()),4,3)),im[m]/255.),0,1); q=a[m]/255.; e.append([np.abs(g-q).mean()*255,np.abs(r[m]-q).mean()*255,-10*np.log10(((g-q)**2).mean()),-10*np.log10(((r[m]-q)**2).mean())]); out=(r*255).astype(np.uint8); out[~ok]=a[~ok]; sheet.append(np.hstack([im,out,a]))
        e=np.mean(e,0).round(2); rep[look]=dict(one_rule=[float(e[0]),float(e[2])],field=[float(e[1]),float(e[3])]); print(look,'difference (of 255), dB: one rule for all',e[0],e[2],' field',e[1],e[3],round(time.time()-t0),'s',flush=True); cv2.imwrite(f'{WORK}{c}/field-{look}.jpg',cv2.cvtColor(np.vstack([cv2.resize(q,(1800,257),interpolation=cv2.INTER_AREA) for q in sheet]),cv2.COLOR_RGB2BGR),[1,90])
    json.dump(rep,open(f'{WORK}{c}/field.json','w'),indent=1)
