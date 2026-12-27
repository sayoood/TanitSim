"""One clean surface of a street whose missing sides are modelled (blender/houses.py, street3d.py): the bodies, and the measured surface of the film only where no body stands.
The crumpled measured walls would throw crumpled shadows on the clean ones, and what was once imagined there has no place any more.
python clean.py <clip> <folder of blender/houses.py with faces.npz> <folder with extra.npz> <surface from the film alone (solid.py without new=)>
-> <work>/<clip>/street.npz (corners, faces, colours: for the light, houses.py), shell-clean.npz (the same with plants: for LiDAR and collisions, solids.py), public/real/<clip>/caster.bin (measured rest; the page adds the bodies)"""
import sys, os, json, struct, time, numpy as np, cv2, fast_simplification
from scipy.spatial import cKDTree
from scipy.ndimage import distance_transform_edt, binary_dilation, binary_fill_holes
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from common import *
c,src,more,film=sys.argv[1:5]; D=WORK+c+'/'; OUT='G:/Meine Ablage/SayBouBase/raw/Projects/TanitSimA/public/real/'+c+'/'; t0=time.time(); say=lambda *a: print(*a,round(time.time()-t0),'s',flush=True)
F=np.load(src+'/faces.npz'); E=np.load(more+'/extra.npz'); MH=json.load(open(src+'/materials.json')); ME=json.load(open(more+'/extra.json')); q=np.load(film); v,f,co=q['v'],q['f'],q['c']
card=np.abs(E['off']).sum((1,2))>0; name=np.array([m['name'] for m in ME]); kind=name[E['m']]; ground=np.array([n.startswith(('yard','meadow')) for n in name])[E['m']]&~card; other=~ground&~card
# ---- colours of the bodies: their pictures, seen from far away
def colours(uv,m,MT):
    out=np.full((len(uv),3,3),.5,np.float32)
    for j,p in enumerate(MT):
        k=np.flatnonzero(m==j)
        if not len(k): continue
        if not p['picture']: out[k]=p['colour']; continue
        im=cv2.imread(p['picture'],-1); im=cv2.resize(im,(max(2,im.shape[1]//24),max(2,im.shape[0]//24)),interpolation=cv2.INTER_AREA)[...,:3]; a=(uv[k,:,0]%1.0001*(im.shape[1]-1)).astype(int); b=((1-uv[k,:,1]%1.0001)*(im.shape[0]-1)).astype(int); out[k]=im[b.clip(0,im.shape[0]-1),a.clip(0,im.shape[1]-1),::-1]/255.
    return out
th,te=F['t'],E['t']; ch,ce=colours(F['uv'],F['m'],MH),colours(E['uv'],E['m'],ME)
def dots(t,step):
    """points all over the triangles, one every step"""
    a=np.linalg.norm(np.cross(t[:,1]-t[:,0],t[:,2]-t[:,0]),axis=1)/2; n=np.maximum(1,np.ceil(a/step**2)).astype(int); i=np.repeat(np.arange(len(t)),n); r=np.random.default_rng(1).random((len(i),2)); s=np.sqrt(r[:,:1]); w=np.c_[1-s,s*(1-r[:,1:]),s*r[:,1:]]; return (t[i]*w[:,:,None]).sum(1),i
near=~np.array(['@f' in h for h in F['house'].tolist()])   # clones far away stand where the film measured nothing
dh,_=dots(th[near],.12); ds,_=dots(te[other],.12); dg,_=dots(te[ground&(E['far']==0)],.12); say('bodies',len(th)+len(te),'triangles; dots',len(dh),len(ds),len(dg))
# ---- height of the modelled ground and of the roofs, 20 cm
S=.2; lo=np.minimum(v[:,:2].min(0),dg[:,:2].min(0))-1; nx,ny=np.ceil((np.maximum(v[:,:2].max(0),dg[:,:2].max(0))+1-lo)/S).astype(int); cell=lambda p: (((p[:,1]-lo[1])/S).astype(int).clip(0,ny-1),((p[:,0]-lo[0])/S).astype(int).clip(0,nx-1)); G=np.full((ny,nx),-99.,np.float32); np.maximum.at(G,cell(dg),dg[:,2]); off,ix=distance_transform_edt(G<-90,return_indices=True); G=np.where(off*S<.7,G[ix[0],ix[1]],np.nan)
T=np.full((ny,nx),-99.,np.float32); np.maximum.at(T,cell(dh),dh[:,2]); inside=binary_fill_holes(T>-90); d,ix=distance_transform_edt(T<-90,return_indices=True); T=T[ix[0],ix[1]]; hull=distance_transform_edt(~inside)*S
b,a=cell(v); g=G[b,a]; known=np.isfinite(g); drop=known&(v[:,2]<g+.32); n0=int(drop.sum()); drop|=(hull[b,a]<.9)&(v[:,2]<T[b,a]+.9); n1=int(drop.sum())
u=np.flatnonzero(~drop); drop[u[cKDTree(ds).query(v[u],distance_upper_bound=.5,workers=8)[0]<.5]]=True; n2=int(drop.sum())
# plants that stand here as pictures: what the film measured of them goes, their own picture throws the shadow
k=np.flatnonzero(card); at=te[k][:,0]; half=np.abs(E['off'][k,:,0]).max(1); top=at[:,2]+E['off'][k,:,1].max(1); P,first=np.unique(np.round(at,2),axis=0,return_index=True); half,top,at=half[first],top[first],at[first]; u=np.flatnonzero(~drop); tr=cKDTree(v[u][:,:2])
for p,r,z in zip(at,half,top):
    i=u[tr.query_ball_point(p[:2],min(r*.8,3.))]; drop[i[(v[i,2]<z+.5)]]=True
say('measured corners',len(v),'gone: ground',n0,'houses',n1-n0,'walls and posts',n2-n1,'plants',int(drop.sum())-n2)
f=f[~drop[f].any(1)]; _,lab=connected_components(coo_matrix((np.ones(len(f),np.int8),(f[:,0],f[:,1])),(len(v),len(v))),directed=False); size=np.bincount(lab[f[:,0]],minlength=lab.max()+1); f=f[size[lab[f[:,0]]]>=600]; used=np.unique(f); r=np.full(len(v),-1); r[used]=np.arange(len(used)); v,co,f=v[used],co[used],r[f]; say('measured rest',len(v),'corners',len(f),'faces')
def join(*parts):
    V,C,N,n=[],[],[],0
    for x,y,z in parts: V.append(x); C.append(y); N.append(z+n); n+=len(x)
    return np.concatenate(V).astype(np.float32),np.concatenate(C).astype(np.float32),np.concatenate(N).astype(np.int32)
soup=lambda t,k: (t.reshape(-1,3),k.reshape(-1,3),np.arange(len(t)*3).reshape(-1,3))
def weld(V,C,N):
    _,i,j=np.unique(np.round(V*200).astype(np.int64),axis=0,return_index=True,return_inverse=True); N=j.reshape(-1)[N]; ok=(N[:,0]!=N[:,1])&(N[:,1]!=N[:,2])&(N[:,0]!=N[:,2]); return V[i],C[i],N[ok]
V,C,N=join((v,co,f),soup(th,ch),soup(te[~card],ce[~card])); np.savez(D+'street.npz',v=V,f=N,c=C); say('street',len(V),'corners',len(N),'faces')
# plants as two crossed pictures: enough for LiDAR and for a car that runs into a hedge
i=np.flatnonzero(card&(E['far']==0)); X=[te[i]+np.stack([E['off'][i,:,0]*x,E['off'][i,:,0]*y,E['off'][i,:,1]],-1) for x,y in ((1,0),(0,1))]; V,C,N=join((v,co,f),soup(th[near],ch[near]),soup(te[~card&(E['far']==0)],ce[~card&(E['far']==0)]),soup(X[0],ce[i]),soup(X[1],ce[i])); V,C,N=weld(V,C,N); solid=np.r_[v,dh,ds,dots(np.concatenate(X)*1.,.12)[0] if len(i) else v[:0]]; np.savez(D+'shell-clean.npz',v=V,f=N,c=C,p=solid.astype(np.float32)); say('for LiDAR',len(V),'corners')
w,h=v,f
if len(h)>260000: w,h=fast_simplification.simplify(v.astype(np.float32),f.astype(np.int32),target_count=260000,agg=5)
b=np.r_[w.min(0),w.max(0)].astype(np.float32); u=np.round((w-b[:3])/(b[3:]-b[:3])*65535).astype(np.uint16)
with open(OUT+'caster.bin','wb') as o: o.write(struct.pack('<III',0x31485354,len(w),len(h))+b.tobytes()+h.astype(np.uint32).tobytes()+u.tobytes()+np.full((len(w),3),128,np.uint8).tobytes())
say('caster',len(w),'corners',len(h),'faces',round(os.path.getsize(OUT+'caster.bin')/1e6,1),'MB')
