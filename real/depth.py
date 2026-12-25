"""Dense depth for every picture: Depth Anything 3 (large, Apache 2.0) with the known cameras, 12 pictures at a time, then fitted to the measured points.
Sky: Depth Anything 3 metric.  python depth.py <clip> [size] -> <work>/<clip>/depth/<number>.npz (depth in m, trust, sky)"""
import sys, types, os, time, json, numpy as np, torch, cv2
sys.modules['depth_anything_3.utils.export']=types.SimpleNamespace(export=None)
from depth_anything_3.api import DepthAnything3
from common import *
c=sys.argv[1]; size=int(sys.argv[2]) if len(sys.argv)>2 else 756; z=np.load(WORK+c+'/scene.npz'); K,R,t,Kn=z['keys'],z['R'],z['t'],z['K']; out=WORK+c+'/depth'; os.makedirs(out,exist_ok=True); P=z['points'][(z['track']>=4)&(z['error']<1.2)]
E=np.tile(np.eye(4),(len(K),1,1)); E[:,:3,:3]=R; E[:,:3,3]=t; files=[f'{WORK}{c}/u/{k:05d}.jpg' for k in K]; dev='cuda'; t0=time.time()
again=len(sys.argv)>3; met=None if again else DepthAnything3.from_pretrained('depth-anything/DA3METRIC-LARGE').to(dev).eval(); sky={}
if again: sky={i:np.load(f'{out}/{K[i]:05d}.npz')['sky'].astype(np.float32) for i in range(len(K))}
with torch.inference_mode():
    for i in range(0 if not again else len(K),len(K)):
        q=met.inference([files[i]],process_res=644); s=q.sky[0] if getattr(q,'sky',None) is not None else None; sky[i]=None if s is None else np.asarray(s,np.float32); d0=np.asarray(q.depth[0])
        if i==0: print('metric model',d0.shape,None if s is None else (float(np.min(s)),float(np.max(s))),flush=True)
del met; torch.cuda.empty_cache(); print('sky',round(time.time()-t0),'s',flush=True)
net=DepthAnything3.from_pretrained('depth-anything/DA3-LARGE-1.1').to(dev).eval(); N,HOP=12,6; acc={}
todo=set(json.load(open(WORK+c+'/redo.json'))) if len(sys.argv)>3 else None  # numbers of single pictures to do again
for a in range(0,max(1,len(K)-N+HOP),HOP):
    ids=list(range(a,min(a+N,len(K))))
    if len(ids)<6: ids=list(range(len(K)-6,len(K)))
    if todo is not None and not todo&set(ids): 
        for i in [i for i in acc if i<a+HOP or a+N>=len(K)]: acc.pop(i)
        continue
    with torch.inference_mode(): q=net.inference([files[i] for i in ids],extrinsics=E[ids].astype(np.float32),intrinsics=np.tile(Kn,(len(ids),1,1)).astype(np.float32),process_res=size)
    d,cf=np.asarray(q.depth),np.asarray(q.conf); h,w=d.shape[1:]
    for j,i in enumerate(ids):
        # one factor per picture from the measured points that are near and visible (hidden ones lie behind the depth and fall out)
        X=P@R[i].T+t[i]; X=X[(X[:,2]>2)&(X[:,2]<70)]; u=X[:,0]/X[:,2]*Kn[0,0]+W/2; v=X[:,1]/X[:,2]*Kn[1,1]+H/2; ok=(u>4)&(u<W-4)&(v>4)&(v<745); iu=(u[ok]*w/W).astype(int); iv=(v[ok]*h/H).astype(int); y=np.log(X[ok,2]/d[j][iv,iu]); ww=1/np.maximum(X[ok,2],6); g=np.ones(len(y),bool)
        def wmed(a,b): o=np.argsort(a); q=np.cumsum(b[o]); return a[o][np.searchsorted(q,q[-1]*.45)]
        m0=0.
        for r in (9,.4,.2,.12,.1,.1): g=np.abs(y-m0)<r if r<9 else g; m0=wmed(y[g],ww[g]) if g.sum()>30 else m0
        A=np.array([np.exp(-m0),0.]); err=float(np.median(np.abs(y[g]-m0))) if g.any() else 9.
        dm=1/np.maximum(A[0]/d[j]+A[1],1/900); wgt=1-abs(j-(len(ids)-1)/2)/len(ids)*1.6; acc.setdefault(i,[]).append((wgt,dm,cf[j],err))
    for i in [i for i in acc if i<a+HOP or a+N>=len(K)]:
        L=acc.pop(i)
        if todo is not None and i not in todo: continue
        ws=np.array([l[0] for l in L]); D=1/sum(l[0]/l[1] for l in L)*ws.sum(); cfm=np.max([l[2] for l in L],0); dis=np.abs(np.log(L[0][1]/L[-1][1])) if len(L)>1 else np.zeros_like(D); sk=cv2.resize(sky[i],(D.shape[1],D.shape[0])) if sky[i] is not None else np.zeros_like(D)
        np.savez_compressed(f'{out}/{K[i]:05d}.npz',depth=D.astype(np.float16),conf=cfm.astype(np.float16),differ=dis.astype(np.float16),sky=sk.astype(np.float16)); 
        if i%40==0: print(i,'median error at measured points',round(L[0][3]*100,1),'%',D.shape,round(time.time()-t0),'s',flush=True)
