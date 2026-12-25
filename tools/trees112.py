# Bakes photographed trees and undergrowth (transparent pictures) into
# public/trees-c.jpg (colour, bled over the border), public/trees-a.jpg
# (coverage) and src/tree-data.js. Usage: python trees112.py <folder with png>
import sys,json,numpy as np
from PIL import Image
from scipy import ndimage as nd
src=sys.argv[1].rstrip('/')+'/';Q=1024
# name, real height in metres, kind
TREES=[('spruce',22,'fir'),('spruce2',20,'fir'),('pine',18,'fir'),('pine2',22,'fir'),('birch',15,'leaf'),('oak',15,'leaf'),('linden',13,'street'),('maple',11,'street'),
 ('beech',14,'leaf'),('plane',14,'street'),('hazel',3.2,'shrub'),('elder',2.7,'shrub'),('oakbare',15,'bare'),('lindenbare',13,'bare'),('topleaf',1,'top'),('topfir',1,'top')]
LOW=[('fern',1.0),('drygrass',.95),('greengrass',.45),('heather',.4),('brush',.8),('stump',.6)]
def load(n):
    a=np.asarray(Image.open(src+('poplar' if n=='plane' else n)+'.png').convert('RGBA')).astype(np.float32)/255
    m=a[...,3]>.5;lab,k=nd.label(nd.binary_dilation(m,iterations=3))
    if k>1:s=nd.sum(m,lab,range(1,k+1));keep=np.isin(lab,1+np.flatnonzero(s>s.max()*.002));a[...,3]*=keep
    return a
def bleed(a):
    # nearest opaque colour, then blurred, so filtering never picks up black
    m=a[...,3]>.6;i=nd.distance_transform_edt(~m,return_distances=False,return_indices=True);c=a[...,:3][i[0],i[1]]
    b=np.stack([nd.gaussian_filter(c[...,k],6) for k in range(3)],-1);w=np.clip(a[...,3:4]*1.6,0,1);return c*w+b*(1-w)
def cell(a,top=False,W=Q,H=Q):
    m=a[...,3]>.4;y=np.flatnonzero(m.any(1));x=np.flatnonzero(m.any(0));y0,y1,x0,x1=y[0],y[-1]+1,x[0],x[-1]+1;h=y1-y0
    if top:cx=(x0+x1)/2;half=max(h,x1-x0)/2+4;cy=(y0+y1)/2;y0,y1=int(cy-half),int(cy+half)
    else:
        base=m[int(y1-h*.03):y1];cx=np.average(np.arange(m.shape[1]),weights=base.sum(0)+1e-6);half=max(cx-x0,x1-cx)+6;y0-=6
    x0,x1=int(cx-half),int(cx+half);p=max(0,-x0,-y0,x1-a.shape[1],y1-a.shape[0]);b=np.pad(a,((p,p),(p,p),(0,0)));b=b[y0+p:y1+p,x0+p:x1+p]
    c=bleed(b);out=np.dstack([c,b[...,3]]);im=[Image.fromarray((np.clip(out[...,k],0,1)*255).astype(np.uint8)).resize((W,H),Image.LANCZOS) for k in range(4)]
    o=np.dstack([np.asarray(i) for i in im]);mm=b[...,3]>.4;wide=mm.sum(1)/mm.shape[1];n=len(wide);stem=0.
    if not top:
        w=wide[::-1];s=np.flatnonzero(w>.22);stem=float(s[0]/n) if len(s) else 0.
    lum=c[mm].mean(0);return o,b.shape[1]/b.shape[0],stem,lum
C=np.zeros((Q*4,Q*4,3),np.uint8);A=np.zeros((Q*4,Q*4),np.uint8);T=[]
for i,(n,h,k) in enumerate(TREES):
    o,asp,stem,lum=cell(load(n),k=='top');y,x=divmod(i,4);C[y*Q:y*Q+Q,x*Q:x*Q+Q]=o[...,:3];A[y*Q:y*Q+Q,x*Q:x*Q+Q]=o[...,3]
    T.append(dict(name=n,kind=k,H=h,aspect=round(asp,3),stem=round(stem,3)));print(n,round(asp,3),round(stem,3),lum.round(3))
Image.fromarray(C).save('public/trees-c.jpg',quality=88,optimize=True);Image.fromarray(A).save('public/trees-a.jpg',quality=90,optimize=True)
S=512;C=np.zeros((S*2,S*3,4),np.uint8);L=[]
for i,(n,h) in enumerate(LOW):
    o,asp,_,lum=cell(load(n),False,S,S);y,x=divmod(i,3);o[:2]=0;o[...,3][:,:2]=0;o[...,3][:,-2:]=0;C[y*S:y*S+S,x*S:x*S+S]=o;L.append(dict(name=n,H=h,aspect=round(asp,3)));print(n,round(asp,3))
Image.fromarray(C).save('public/trees-low.png',optimize=True)
open('src/tree-data.js','w',newline='\n').write('// Written by tools/trees112.py. Order = cells of trees-c.jpg / trees-low.png.\nexport const PHOTO_TREES='+json.dumps(T)+'\nexport const PHOTO_LOW='+json.dumps(L)+'\n')
