"""One clean solid surface of a filmed street, straight from the measured distances of every film picture and of the pictures of the new streets.
python solid.py <clip> <library of cpp/light.cpp + cpp/fuse.cpp> [new=<folder of dense.py>] [cell=0.1] [far=45]  ->  <work>/<clip>/solid.npz (corners, faces, colours)
The ground comes from the measured height map: distances that end close to it are put onto it."""
import sys, os, json, time, math, ctypes, numpy as np, cv2
from concurrent.futures import ThreadPoolExecutor
from common import *
P_=ctypes.c_void_p; ptr=lambda a: a.ctypes.data_as(P_)
c,lib,*rest=sys.argv[1:]; o=dict(new='',cell='.1',far='45',out=''); [o.__setitem__(*a.split('=',1)) for a in rest]; D=WORK+c+'/'; z=np.load(D+'scene.npz'); keys=z['keys']; K=z['K']; g=np.load(groundfile(c)); hood=cv2.imread(D+'uhood.png',0)>0
G=g['height'].astype(np.float32); GM=cv2.erode(g['mask'].astype(np.uint8),np.ones((3,3))).astype(np.float32) if 'mask' in g else np.ones_like(G); gx,gy,gs=float(g['x0']),float(g['y0']),float(g['step'])
def land(d,R,C,f,cx,cy):
    """distances that end up to 25 cm above or below the measured ground are moved onto it"""
    h,w=d.shape; y,x=np.mgrid[0:h,0:w].astype(np.float32); l=np.stack([(x+.5-cx)/f,(y+.5-cy)/f,np.ones_like(x)],-1)@R.astype(np.float32); X=l*d[...,None]+C.astype(np.float32); u=((X[...,0]-gx)/gs).astype(np.float32); v=((X[...,1]-gy)/gs).astype(np.float32); s=lambda a,q: cv2.remap(a,u,v,cv2.INTER_LINEAR,borderMode=cv2.BORDER_CONSTANT,borderValue=q); t=s(G,-99.); m=s(GM,0.); e=X[...,2]-t; k=np.clip((.3-np.abs(e))/.1,0,1)*(m>.99)*(l[...,2]<-.03); q=(t-C[2])/np.minimum(l[...,2],-.02); return np.where((k>0)&(q>.3)&(q<60),d+(q-d)*k,d).astype(np.float32)
def edges(d,ok): inv=1/np.maximum(d,.3); j=cv2.dilate((np.abs(cv2.morphologyEx(inv,cv2.MORPH_GRADIENT,np.ones((3,3))))*d>.09).astype(np.uint8),np.ones((3,3)))>0; ok=ok&~j; ok[:4]=ok[-3:]=False; ok[:,:4]=ok[:,-4:]=False; return np.where(ok,d,0).astype(np.float32)
def film(i):
    k=int(keys[i]); q=np.load(f'{D}depth/{k:05d}.npz'); d,cf,sk=[q[a].astype(np.float32) for a in ('depth','conf','sky')]; h,w=d.shape; small=lambda m: cv2.resize(m.astype(np.uint8),(w,h),interpolation=cv2.INTER_NEAREST)>0; lab=small(cv2.dilate((label(c,k)>0).astype(np.uint8),np.ones((17,17)))); lens=[K[0,0]*w/W,K[0,2]*w/W,K[1,2]*h/H]; ok=(sk<.3)&(cf>1.15)&~lab&~small(cv2.dilate(hood.astype(np.uint8),np.ones((9,9)))); im=cv2.cvtColor(cv2.resize(cv2.imread(f'{D}u/{k:05d}.jpg'),(w,h),interpolation=cv2.INTER_AREA),cv2.COLOR_BGR2RGB); return z['R'][i],z['C'][i],lens,land(edges(d,ok),z['R'][i],z['C'][i],*lens),im,1.
def new(v):
    q=np.load(v['picture'][:-4]+'.npz'); d=q['depth'].astype(np.float32)[::2,::2]; h,w=d.shape; ok=(d>.4)&(d<90); M,X=np.array(v['M']),np.array(v['X']); lens=[v['f']/2,w/2,v['cy']*v['h']/2]; ok&=~(q['real'].astype(np.float32)[::2,::2]<-.5); im=cv2.cvtColor(cv2.resize(cv2.imread(v['picture']),(w,h),interpolation=cv2.INTER_AREA),cv2.COLOR_BGR2RGB); return M,X,lens,land(edges(d,ok),M,X,*lens),im,.04
t0=time.time()
with ThreadPoolExecutor(12) as p: A=list(p.map(film,range(len(keys)))); A+=list(p.map(new,json.load(open(f"{D}{o['new']}/views.json")))) if o['new'] else []
print(len(A),'pictures',round(time.time()-t0,1),'s',flush=True); L=ctypes.CDLL(lib); L.fuse_open.restype=P_; L.fuse_size.restype=L.fuse_run.restype=ctypes.c_int64; q=P_(L.fuse_open(ctypes.c_float(float(o['cell'])),ctypes.c_float(float(o['far'])))); hold=[]
for R,C,lens,d,im,t in A:
    pose=np.concatenate([np.asarray(R).reshape(-1),np.asarray(C)]).astype(np.float32); le=np.array(lens,np.float32); d=np.ascontiguousarray(d); im=np.ascontiguousarray(im); hold+=[d,im]; L.fuse_picture(q,ptr(pose),ptr(le),d.shape[1],d.shape[0],ptr(d),ptr(im),ctypes.c_float(t))
L.fuse_run(q,ctypes.c_float(3.2*float(o['cell'])),ctypes.c_float(.012),3); n,m,b=[L.fuse_size(q,i) for i in range(3)]; print('blocks',b,'corners',n,'faces',m,round(time.time()-t0,1),'s',flush=True)
v=np.zeros((n,3),np.float32); co=np.zeros((n,3),np.float32); f=np.zeros((m,3),np.int32); s=np.zeros(n,np.float32); L.fuse_get(q,ptr(v),ptr(co),ptr(f),ptr(s)); L.fuse_close(q)
# a patch that stands in front of what the film clearly sees can not be there. Every corner is looked at from every picture:
# 'on': the picture measured a surface just here; 'before': the picture looked through this place to something further away
def votes(p):
    R,C,lens,d,im,w=p; h_,w_=d.shape; R=np.asarray(R,np.float32); q=(v-np.asarray(C,np.float32))@R.T; e=q[:,2]; ok=(e>.5)&(e<60); u=np.where(ok,q[:,0]/np.where(ok,e,1)*lens[0]+lens[1],-1).astype(np.int32); r=np.where(ok,q[:,1]/np.where(ok,e,1)*lens[0]+lens[2],-1).astype(np.int32); ok&=(u>=2)&(r>=2)&(u<w_-2)&(r<h_-2); i=np.flatnonzero(ok); a,b=u[i],r[i]
    # the nearest and the farthest distance in the small window: an edge is no proof
    near=cv2.erode(np.where(d>0,d,0),np.ones((5,5)))[b,a]; z_=e[i]; m=d[b,a]; return i,(near>0)&(z_<near*.88-.35),(m>0)&(np.abs(z_-m)<.12+.05*m)
before=np.zeros(len(v),np.int32); on=np.zeros(len(v),np.int32)
with ThreadPoolExecutor(8) as p:
    for i,a,b in p.map(votes,A[:len(keys)]): before[i[a]]+=1; on[i[b]]+=1
gone=before>2+1.5*on; f=f[~gone[f].any(1)]; m=len(f); print('patches that the film looks through:',int(gone.sum()),'corners, faces left',m,round(time.time()-t0,1),'s',flush=True)
# loose crumbs are no surface: pieces with fewer than 300 faces go
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
_,lab=connected_components(coo_matrix((np.ones(m,np.int8),(f[:,0],f[:,1])),(n,n)),directed=False); size=np.bincount(lab[f[:,0]],minlength=lab.max()+1); f=f[size[lab[f[:,0]]]>=300]; used=np.unique(f); r=np.full(n,-1,np.int32); r[used]=np.arange(len(used)); v,co,s,f=v[used],co[used],s[used],r[f]
np.savez(o['out'] or D+'solid.npz',v=v,f=f,c=co,seen=s); print('surface',len(v),'corners',len(f),'faces',round(time.time()-t0,1),'s')
