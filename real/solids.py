"""Second half of shell.py: makes the surface light, writes it for the browser, and finds everything a car can hit (walls, houses, trees, poles) as boxes.
python solids.py <clip> [faces=220000]  ->  public/real/<clip>/shell.bin, <work>/<clip>/solids.json, shell.jpg"""
import sys, os, json, math, struct, numpy as np, cv2, fast_simplification
from scipy.spatial import cKDTree
from scipy import ndimage
from common import *
c=sys.argv[1]; o=dict(faces=220000)
for a in sys.argv[2:]: k,v=a.split('='); o[k]=int(v)
D=WORK+c+'/'; OUT='G:/Meine Ablage/SayBouBase/raw/Projects/TanitSimA/public/real/'+c+'/'; q=np.load(D+'shell-clean.npz' if os.path.exists(D+'shell-clean.npz') else rawfile(c)); V,F_,C=q['v'],q['f'],q['c']; EVEN=q['p'] if 'p' in q.files else None; g={k:v for k,v in np.load(pageground(c)).items()}; gs=float(g['step'])  # unpacked once: every g[...] of the file would unpack it again
def gz(x,y): i=np.clip((x-g['x0'])/gs,0,g['height'].shape[1]-1).astype(int); j=np.clip((y-g['y0'])/gs,0,g['height'].shape[0]-1).astype(int); return g['height'][j,i]
# crumbs that float in the air go away
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
e=np.r_[F_[:,[0,1]],F_[:,[1,2]]]; n,lab=connected_components(coo_matrix((np.ones(len(e),np.int8),(e[:,0],e[:,1])),shape=(len(V),len(V))),directed=False); size=np.bincount(lab); keep=size[lab]>(400 if EVEN is None else 0); F_=F_[keep[F_].all(1)]; used=np.unique(F_); re=np.full(len(V),-1); re[used]=np.arange(len(used)); V,C,F_=V[used],C[used],re[F_]; print('surface',len(V),len(F_))
# inside a lane stands nothing: vehicles are objects of their own (cut.py), what is left above the road there are smears of points seen from the side
LANES=[np.array(l['p'])[:,:2] for l in json.load(open(D+'lanes.json'))]; fine=np.concatenate([np.stack([np.interp(np.arange(0,s[-1],.25),s,p[:,k]) for k in (0,1)],1) for p in LANES for s in [np.r_[0,np.cumsum(np.linalg.norm(np.diff(p,axis=0),axis=1))]]]); up=V[:,2]-gz(V[:,0],V[:,1]); bad=(up>.12)&(up<3.2)&(cKDTree(fine).query(V[:,:2],distance_upper_bound=1.5,workers=8)[0]<1.45); F_=F_[~bad[F_].any(1)]; used=np.unique(F_); re=np.full(len(V),-1); re[used]=np.arange(len(used)); V,C,F_=V[used],C[used],re[F_]; print('smears above the lanes removed',int(bad.sum()))
v,f=V,F_
if len(F_)>o['faces']: v,f=fast_simplification.simplify(V.astype(np.float32),F_.astype(np.int32),target_count=o['faces'],agg=5.)
col=C[cKDTree(V).query(v)[1]]; lo,hi=v.min(0),v.max(0); pos=np.round((v-lo)/(hi-lo)*65535).astype(np.uint16); rgb=np.clip(np.round(col*255),0,255).astype(np.uint8)
# map frame to TaniWorld: x east, y up, z south; the third axis is turned by the reader
with open(OUT+'shell.bin','wb') as fo: fo.write(struct.pack('<III',0x31485354,len(v),len(f))+np.r_[lo,hi].astype(np.float32).tobytes()+f.astype(np.uint32).tobytes()+pos.tobytes()+rgb.tobytes())
print('shell.bin',len(v),'points',len(f),'faces',round(os.path.getsize(OUT+'shell.bin')/1e6,1),'MB')
# ---- boxes: cells with something between knee and roof height
# (a modelled wall has corners only at its ends: clean.py gives points spread evenly over it)
if EVEN is not None: up=EVEN[:,2]-gz(EVEN[:,0],EVEN[:,1]); V=EVEN[~((up>.12)&(up<3.2)&(cKDTree(fine).query(EVEN[:,:2],distance_upper_bound=1.5,workers=8)[0]<1.45))]
S=.25; h=V[:,2]-gz(V[:,0],V[:,1]); m=(h>.35)&(h<2.); x0,y0=V[:,:2].min(0); nx,ny=np.ceil((V[:,:2].max(0)-(x0,y0))/S).astype(int)+1; ix=((V[m,0]-x0)/S).astype(int); iy=((V[m,1]-y0)/S).astype(int); cnt=np.zeros((ny,nx),int); np.add.at(cnt,(iy,ix),1); hi_=np.zeros((ny,nx),np.float32); m2=(h>.35)&(h<9); np.maximum.at(hi_,(((V[m2,1]-y0)/S).astype(int),((V[m2,0]-x0)/S).astype(int)),h[m2]); occ=cnt>=4
z=np.load(D+'scene.npz'); free=np.zeros_like(occ,np.uint8); px=lambda p: tuple(int(round(v)) for v in ((p[0]-x0)/S,(p[1]-y0)/S))
for a,b in zip(z['C'][:-1],z['C'][1:]): cv2.line(free,px(a),px(b),1,int(2.2/S))
for q in json.load(open(D+'objects.json')):
    if not q['still'] and q['kind']!='person':
        for a,b in zip(q['xy'][:-1],q['xy'][1:]): cv2.line(free,px(a),px(b),1,int(2.2/S))
    if q['still']: cv2.circle(free,px(q['xy'][0]),int(q['size'][0]*.55/S),1,-1)
for p in LANES:
    for a,b in zip(p[:-1],p[1:]): cv2.line(free,px(a),px(b),1,int(2.9/S))
occ&=free==0; lab,n=ndimage.label(occ,np.ones((3,3))); size=np.bincount(lab.ravel()); occ&=size[lab]>=3; way=np.concatenate([np.array(l['p'])[:,:2] for l in json.load(open(D+'lanes.json'))]); t=cKDTree(way); left=occ.copy(); out=[]
for j,i in np.argwhere(occ):
    if not left[j,i]: continue
    a=i
    while a+1<nx and left[j,a+1] and a-i<40: a+=1
    b=j
    while b+1<ny and left[b+1,i:a+1].all() and b-j<40: b+=1
    a2=i; b2=j
    while b2+1<ny and left[b2+1,i] and b2-j<40: b2+=1
    while a2+1<nx and left[j:b2+1,a2+1].all() and a2-i<40: a2+=1
    if (a2-i+1)*(b2-j+1)>(a-i+1)*(b-j+1): a,b=a2,b2
    left[j:b+1,i:a+1]=False; x,y=x0+(i+a+1)/2*S,y0+(j+b+1)/2*S
    if t.query((x,y))[0]>26: continue
    out.append(dict(kind='wall',x=round(float(x),2),y=round(float(y),2),w=round((a-i+1)*S,2),l=round((b-j+1)*S,2),h=0,base=round(float(gz(np.array(x),np.array(y))),2),height=round(float(np.percentile(hi_[j:b+1,i:a+1],80)),2)))
json.dump(out,open(D+'solids.json','w')); d=t.query(np.array([[b['x'],b['y']] for b in out]))[0]; print(len(out),'boxes; nearest to a lane middle',np.sort(d)[:12].round(2))
vis=np.zeros((ny,nx,3),np.uint8); vis[occ]=(200,200,200); vis[free>0]=(60,90,60)
for p in way[::3]: cv2.circle(vis,px(p),1,(0,160,255),-1)
for b,q in zip(out,d):
    if q<2: cv2.circle(vis,px((b['x'],b['y'])),6,(0,0,255),2)
cv2.imwrite(D+'shell.jpg',vis[::-1],[1,92])
