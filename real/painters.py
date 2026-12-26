"""Which painter makes a street that the film never entered look most like the film? Same 3D shapes, same cameras, several painters.
python painters.py <clip> <folder of the views (npz with M, X, depth)> <out.json> <weights of the Inception network> <name=folder> ...
With - instead of the folder of the views only kid and sharp are measured (pictures of a finished world at places nobody painted, drawat.py).
Four numbers per painter, all on pictures of the same focal length:
 kid    distance to real film pictures of the village (kernel distance of Inception features, 299 pixel cuts at full detail; smaller is better), with film against film as the floor
 sharp  strength of the finest detail compared with the film (1 = like the film)
 place  share of blocks whose edges stay within 2 pixels of the 3D shapes (points drawn from the same place)
 agree  how well a place looks the same in two neighbouring pictures (correlation of fine detail after moving the pixels with the measured distance; 1 = the same)"""
import sys, os, json, glob, numpy as np, torch, cv2, types
from common import *
c,views,out,weights,*sets=sys.argv[1:]; D=WORK+c+'/'; torch.set_num_threads(6); src=open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'side.py'),encoding='utf8').read(); m=types.ModuleType('net'); a=src.index('def network():'); b=src.index('N=network()'); exec('import torch,torch.nn.functional as F\ndev="cpu"\nweights=%r\n'%weights+src[a:b],m.__dict__); N=m.network().to('cpu').eval()
only=views=='-'; names=[os.path.basename(f)[:-4] for f in sorted(glob.glob(sets[0].split('=')[1]+'/*.png' if only else views+'/*.npz'))]; Q={} if only else {n:{k:v for k,v in np.load(f'{views}/{n}.npz').items()} for n in names}; F0=850.; rng=np.random.default_rng(1)
def cuts(im): h,w=im.shape[:2]; return [im[y:y+299,x:x+299] for y in (0,h-299) for x in np.linspace(0,w-299,5).astype(int)]
@torch.no_grad()
def features(ims): x=torch.from_numpy(np.stack([q for im in ims for q in cuts(im)])).permute(0,3,1,2).float()/255; return torch.cat([N(x[i:i+20]*2-1) for i in range(0,len(x),20)]).double().numpy()
def kid(a,b,parts=100,n=100):
    k=lambda x,y:(x@y.T/x.shape[1]+1)**3; v=[]
    for _ in range(parts): x=a[rng.choice(len(a),min(n,len(a)),False)]; y=b[rng.choice(len(b),min(n,len(b)),False)]; p,q,r=k(x,x),k(y,y),k(x,y); i,j=len(x),len(y); v.append((p.sum()-np.trace(p))/(i*(i-1))+(q.sum()-np.trace(q))/(j*(j-1))-2*r.mean())
    return round(float(np.mean(v))*1000,1),round(float(np.std(v))*1000,1)
grey=lambda im: cv2.cvtColor(im,cv2.COLOR_RGB2GRAY).astype(np.float32); rgb=lambda f: cv2.cvtColor(cv2.imread(f),cv2.COLOR_BGR2RGB)
def detail(g): return g-cv2.GaussianBlur(g,(0,0),1.6)
z=np.load(D+'scene.npz'); s=F0/float(z['K'][0,0]); W2,H2=round(W*s),round(H*s); top=0; low=int(780*s); keys=z['keys']; film=[cv2.resize(rgb(f'{D}u/{k:05d}.jpg'),(W2,H2),interpolation=cv2.INTER_AREA)[:low] for k in keys[5::9]]
ff=features(film); half=np.repeat(np.arange(len(film))//3%2,10); level=float(np.mean([np.abs(detail(grey(i))).mean() for i in film])); res={'film against film':dict(kid=kid(ff[half==0],ff[half==1]),sharp=1.,pictures=len(film))}; print(res,flush=True)
shape={} if only else {n:grey(rgb(f'{views}/{n}-points.png')) for n in names}
def place(n,g):
    """blocks of 64 pixels with clear edges: where does the edge picture fit best?"""
    e=lambda q: cv2.magnitude(cv2.Sobel(cv2.GaussianBlur(q,(0,0),1.5),cv2.CV_32F,1,0),cv2.Sobel(cv2.GaussianBlur(q,(0,0),1.5),cv2.CV_32F,0,1)); a,b=e(shape[n]),e(g); ok=[]
    for y in range(16,a.shape[0]-80,48):
        for x in range(16,a.shape[1]-80,48):
            t=a[y:y+64,x:x+64]
            if t.std()<18: continue
            r=cv2.matchTemplate(b[y-12:y+76,x-12:x+76],t,cv2.TM_CCOEFF_NORMED); _,v,_,p=cv2.minMaxLoc(r); ok.append(max(abs(p[0]-12),abs(p[1]-12))<=2 if v>.25 else False)
    return ok
def agree(n,k,A,B):
    """fine detail of picture k looked up from picture n"""
    q,p=Q[n],Q[k]; h,w=q['depth'].shape; K=np.array([[F0,0,w/2],[0,F0,h*.46],[0,0,1.]]); y,x=np.mgrid[0:h,0:w]; d=q['depth'].astype(np.float32); X=((np.stack([(x+.5-w/2)/F0,(y+.5-h*.46)/F0,np.ones_like(x)],-1)*d[...,None])@q['M']+q['X']-p['X'])@p['M'].T; u,v=X[...,0]/np.maximum(X[...,2],.1)*F0+w/2-.5,X[...,1]/np.maximum(X[...,2],.1)*F0+h*.46-.5; r=lambda im: cv2.remap(im.astype(np.float32),u.astype(np.float32),v.astype(np.float32),cv2.INTER_LINEAR,borderValue=0)
    ok=(d>1)&(d<45)&(X[...,2]>1)&(u>2)&(v>2)&(u<w-3)&(v<h-3); ok&=np.abs(r(p['depth'].astype(np.float32))-X[...,2])<.06*X[...,2]; g=lambda im: im-cv2.GaussianBlur(im,(0,0),6); a,b=g(cv2.GaussianBlur(A,(0,0),1.2)),g(cv2.GaussianBlur(r(B),(0,0),1.2)); ok=cv2.erode(ok.astype(np.uint8),np.ones((13,13)))>0; v_=[]
    for y0 in range(0,h-48,48):
        for x0 in range(0,w-48,48):
            s_=(slice(y0,y0+48),slice(x0,x0+48)); o=ok[s_]
            if o.mean()<.8 or a[s_][o].std()<4: continue
            i,j=a[s_][o]-a[s_][o].mean(),b[s_][o]-b[s_][o].mean(); v_.append(float((i*j).sum()/np.sqrt((i*i).sum()*(j*j).sum()+1e-6)))
    return v_
G={'in':[n for n in names if n[1]=='f'],'back':[n for n in names if n[1]=='b'],'all':names}
for q in sets:
    name,folder=q.split('='); im={}
    for n in names: f=next((g for g in (f'{folder}/{n}{e}' for e in (sys_ for sys_ in ('-points.png','.png','.jpg') if ('points' in name)==('points' in sys_))) if os.path.exists(g)),None); i=rgb(f); h,w=i.shape[:2] if only else Q[n]['depth'].shape; im[n]=i if i.shape[:2]==(h,w) else cv2.resize(i,(w,h),interpolation=cv2.INTER_AREA)
    r={}
    for g,l in G.items():
        f=features([im[n] for n in l]) if g!='all' else np.concatenate(fs); fs=[f] if g=='in' else fs+[f] if g=='back' else fs
        if only: r[g]=dict(kid=kid(f,ff),sharp=round(float(np.mean([np.abs(detail(grey(im[n]))).mean() for n in l]))/level,2),pictures=len(l)); continue
        pl=[v for n in l for v in place(n,grey(im[n]))]; ag=[v for a,b in zip(l,l[1:]) if a[:2]==b[:2] for v in agree(b,a,grey(im[b]),grey(im[a]))+agree(a,b,grey(im[a]),grey(im[b]))]
        r[g]=dict(kid=kid(f,ff),sharp=round(float(np.mean([np.abs(detail(grey(im[n]))).mean() for n in l]))/level,2),place=round(float(np.mean(pl)),3),agree=round(float(np.median(ag)),3),blocks=[len(pl),len(ag)],pictures=len(l))
    res[name]=r; print(name,r,flush=True); json.dump(res,open(out,'w'),indent=1)
