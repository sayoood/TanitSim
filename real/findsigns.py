"""Every sign face among the modelled bodies, found by comparing its picture with the pictures of the posts (signs.py): python findsigns.py <clip folder with houses.bin> <street folder with posts.json and made/> <out.json>"""
import sys,os,json,numpy as np,cv2
from PIL import Image
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from ortho import read
F,b,res=sys.argv[1]+'/',sys.argv[2],sys.argv[3]; h,o=read(F); P=o['pos']; I=o['index'][:h['triangles']-h['soft']].astype(np.int64); T=P[I]; n=np.cross(T[:,1]-T[:,0],T[:,2]-T[:,0]); a=np.linalg.norm(n,axis=1); up=np.abs(n[:,1])/(a+1e-12); sel=np.flatnonzero((up<.25)&(a/2<7)&(a/2>1e-5)&(o['card'][I[:,0]]==0).all(1))
key=np.round(T[sel]*500).astype(np.int64).reshape(-1,3); un,inv=np.unique(key,axis=0,return_inverse=True); inv=inv.reshape(-1,3); pg=np.round(o['uv'][I[sel,0],2]).astype(int); m=len(sel); g=coo_matrix((np.ones(m*3),(np.repeat(np.arange(m),3),inv.ravel())),shape=(m,len(un))); A=(g@g.T).tocoo(); same=(pg[A.row]==pg[A.col])&((n[sel][A.row]*n[sel][A.col]).sum(1)/(a[sel][A.row]*a[sel][A.col])>.98); k,lab=connected_components(coo_matrix((np.ones(same.sum()),(A.row[same],A.col[same])),shape=(m,m)),directed=False)
pages=[np.array(Image.open(F+p).convert('RGB')) for p in h['pages']]; N=h['page']; faces=[]
for i,q in enumerate(json.load(open(b+'/posts.json'))):
    for j,f in enumerate(q.get('faces',[])):
        im=cv2.imread(f"{b}/made/face-{q.get('name',i)}-{j}.png"); Q=np.array(f[2]); faces.append((i,j,f[0],im[:,:,::-1],np.linalg.norm(Q[0]-Q[1]),np.linalg.norm(Q[0]-Q[3])))
cnt=np.bincount(lab); out=[]; order=np.argsort(lab); st=np.r_[0,np.cumsum(cnt)]; want={'disc':22,'tri':1,'itri':1,'diamond':2,'rect':2}
for q in range(k):
    if cnt[q] not in (1,2,22): continue
    t=sel[order[st[q]:st[q+1]]]; v=I[t].ravel(); uv=o['uv'][v]; X=P[v]; lo,hi=uv[:,:2].min(0),uv[:,:2].max(0); s=(hi-lo)*N; ht=np.ptp(X[:,1]); wd=np.linalg.norm(np.ptp(X[:,[0,2]],axis=0))
    if s.min()<6 or s.max()>1300: continue
    cr=pages[int(round(uv[0,2]))][int(lo[1]*N):int(np.ceil(hi[1]*N)),int(lo[0]*N):int(np.ceil(hi[0]*N))]
    best=(0,None)
    for f in faces:
        if want[f[2]]!=cnt[q] or abs(ht/f[5]-1)>.12 or abs(wd/f[4]-1)>.12: continue
        z=cv2.resize(cr,(40,40),interpolation=cv2.INTER_AREA).astype(float).ravel(); y=cv2.resize(f[3],(40,40),interpolation=cv2.INTER_AREA).astype(float).ravel(); r=np.corrcoef(z,y)[0,1]
        if r>best[0]: best=(r,f)
    if best[0]>.8: f=best[1]; nn=n[t].sum(0); nn/=np.linalg.norm(nn); out.append({'face':[f[0],f[1]],'kind':f[2],'r':round(best[0],3),'mid':((X.min(0)+X.max(0))/2).round(3).tolist(),'n':nn.round(4).tolist(),'w':round(float(wd),3),'h':round(float(ht),3),'v':v.tolist(),'t':t.tolist()})
print('components',k,'signs',len(out)); import collections; print(collections.Counter(tuple(q['face']) for q in out)); json.dump(out,open(res,'w'))
for q in out[:6]: print({k:v for k,v in q.items() if k!='v'})
